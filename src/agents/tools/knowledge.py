"""Tools cho agent (C1). Hai tool mẫu:

- `calculate`: arithmetic an toàn (AST, KHÔNG dùng eval) — giữ từ template cũ.
- `search_knowledge`: tool RAG trả kết quả + citation (inspire team 006 citation
  contract). Mock-first; thay body khi có vector store.

Pattern LangChain `@tool` → agent có thể gọi qua tool-calling (ReAct).
"""

from __future__ import annotations

import ast
import contextvars
import operator

from langchain_core.tools import tool

# Session context cho tool — routes set trước agent.ainvoke để search_knowledge
# truy vấn Confirmed Corpus của đúng session (session isolation, PRD 13.2).
current_session_id: contextvars.ContextVar[str] = contextvars.ContextVar("current_session_id", default="")

# Query cuối mỗi session — search_knowledge merge khi query mới chứa đại từ
# (code-based rewriting, không phụ thuộc model free tự quyết).
_last_query_by_session: dict[str, str] = {}


# Safe operator mapping (KHÔNG dùng eval — defense against injection).
_SAFE_OPERATORS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}


@tool
def search_knowledge(query: str) -> str:
    """Search the session's Confirmed Corpus. Returns passages with citations [cite:chunk_id].

    Args:
        query: The information need, phrased concretely (avoid pronouns — include
            the topic name, e.g. "Corrective RAG contributions" not "its contributions").

    Returns:
        Passages + citation ids, or a diagnostic (CORPUS_EMPTY / NO_SESSION...).
    """
    # Wire thật: 2 tầng retrieval trên Confirmed Corpus của session:
    #   Tầng 1 — keyword_retrieve (BM25-like overlap, cùng engine với Evidence RAG).
    #   Tầng 2 — semantic fallback: TF-IDF cosine (ranking_service) khi tầng 1 miss —
    #   xử lý query diễn đạt khác từ ngữ abstract ("main contributions" ↔ "we propose/
    #   demonstrate"). Query rewriting (đại từ → chủ đề) là trách nhiệm của reason node
    #   (prev_query trong context).
    session_id = current_session_id.get("")
    if not session_id:
        return "NO_SESSION: no active session — cannot search the corpus."

    # Code-based query rewrite: query có đại từ ("it", "its", "that", "this" đứng
    # đầu/cô lập) → merge với last_query của session (vd "its contributions" +
    # "What is CRAG about?" → "Corrective Retrieval Augmented Generation contributions").
    import re as _re

    effective_query = query
    prev = _last_query_by_session.get(session_id, "")
    if prev and _re.search(r"(it|its|that|this|they|their)", query, _re.I):
        # Bỏ stop đại từ khỏi merge, giữ query mới + topic từ query cũ
        effective_query = f"{query} {prev}"

    # Lưu query hiện tại làm last cho lượt sau (chỉ khi không phải đại từ thuần)
    if not _re.fullmatch(r"(tell|what|how|give)\s+(me\s+)?(its|it|that|this).*", query, _re.I):
        _last_query_by_session[session_id] = query

    try:
        from src.services.rag_service import build_chunks, keyword_retrieve
        from src.services.ranking_service import TfidfIndex
        from src.services.session_store import get_corpus

        corpus = get_corpus(session_id)
        if not corpus:
            return (
                "CORPUS_EMPTY: the Confirmed Corpus is empty. Screen and include "
                "papers first, then ask again."
            )
        chunks_with_paper = []
        titles: dict[str, str] = {}
        for paper in corpus:
            titles[paper.paper_id] = paper.title
            chunks_with_paper.extend(build_chunks(paper, session_id))

        retrieved = keyword_retrieve(chunks_with_paper, effective_query, top_k=3)
        if not retrieved:
            # Tầng 2 — semantic: TF-IDF cosine giữa query và từng chunk
            texts = [c.content for c in chunks_with_paper]
            index = TfidfIndex(texts + [effective_query])
            scored = sorted(
                ((index.similarity(effective_query, i), i) for i in range(len(texts))),
                key=lambda pair: -pair[0],
            )
            # Ngưỡng cosine thấp (>0.05) — chỉ loại chunk hoàn toàn không liên quan
            retrieved = [
                (chunks_with_paper[i], score * 100)
                for score, i in scored[:3]
                if score > 0.05
            ]
            if not retrieved:
                # Tầng 3 — context fallback: cả 2 tầng miss (từ ngữ query không
                # xuất hiện trong abstract — giới hạn lexical của TF-IDF/BM25).
                # Trả chunks đầu corpus với nhãn rõ để agent trả lời trung thực
                # ("corpus không nói trực tiếp về X; các paper này về Y") —
                # KHÔNG phải bịa: agent vẫn phải dẫn citation + nói giới hạn.
                retrieved = [(chunks_with_paper[i], 0.0) for i in range(min(3, len(chunks_with_paper)))]
                if not retrieved:
                    return "CORPUS_EMPTY: no chunks could be built from the corpus."
                lines = []
                for chunk, _score in retrieved:
                    title = titles.get(chunk.paper_id, "unknown paper")
                    lines.append(
                        f"[cite:{chunk.chunk_id}] (from: {title}) {chunk.content}"
                    )
                return (
                    "NO_DIRECT_MATCH: no chunk directly matches this query. The corpus "
                    "covers these topics instead:\n\n" + "\n\n".join(lines)
                )

        lines = []
        for chunk, _score in retrieved:
            title = titles.get(chunk.paper_id, "unknown paper")
            lines.append(f"[cite:{chunk.chunk_id}] (from: {title}) {chunk.content}")
        return "\n\n".join(lines)
    except Exception as exc:  # noqa: BLE001 — lỗi tool là dữ kiện cho vòng reason
        return f"TOOL_ERROR: {exc}"


@tool
def search_openalex(query: str, max_results: int = 5) -> str:
    """Search OpenAlex (academic papers) for papers matching a natural-language query.

    Use this when the user asks to FIND/SEARCH for papers (e.g. "tìm giúp tôi các bài
    về RAG giảm hallucination") — NOT for questions about papers already in the
    session (those belong in search_knowledge). Convert the user's natural-language
    request into concise English keywords first (OpenAlex works best with keywords,
    not full sentences).

    Args:
        query: Search keywords in English, e.g. "retrieval augmented generation
            hallucination mitigation".
        max_results: 1-10 papers to return. Default 5.

    Returns:
        Numbered list of papers (title, year, venue, OpenAlex ID, DOI) with a
        hint that the user can add them to the session via the Search tab.
    """
    session_id = current_session_id.get("")
    if not session_id:
        return "NO_SESSION: no active session — cannot search OpenAlex."
    try:
        import asyncio

        from src.services import openalex as openalex_service

        n = max(1, min(int(max_results), 10))
        # openalex_service.search là async. Tool chạy 2 ngữ cảnh khác nhau:
        # (a) test trực tiếp / threadpool LangChain — không có loop → asyncio.run;
        # (b) act_node trong event loop của agent → asyncio.run BỊ TỪ CHỐI
        #     ("cannot be called from a running event loop", bug 02/12) →
        #     dùng loop đang chạy qua run_coroutine_threadsafe là sai ngữ cảnh;
        #     giải pháp đúng: tạo event loop riêng trong thread phụ.
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            papers, total = asyncio.run(openalex_service.search(query, n))
        else:
            import concurrent.futures

            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                papers, total = pool.submit(
                    asyncio.run, openalex_service.search(query, n)
                ).result()
    except Exception as exc:  # noqa: BLE001 — lỗi tool là dữ kiện cho vòng reason
        return f"TOOL_ERROR: OpenAlex search failed: {exc}"

    if not papers:
        return (
            f"NO_RESULTS: OpenAlex returned no papers for '{query}'. Suggest the user "
            "try broader or different keywords in the Academic Search tab."
        )

    lines = []
    for i, p in enumerate(papers, start=1):
        meta = [f"{i}. {p.title}"]
        meta.append(f"   Year: {p.year or 'n/a'} | Venue: {p.venue or 'n/a'}")
        meta.append(f"   OpenAlex ID: {p.paper_id}" + (f" | DOI: {p.doi}" if p.doi else ""))
        access = "open access" if p.open_access == "open" else ("closed access" if p.open_access == "closed" else "")
        if access:
            meta.append(f"   {access}")
        lines.append("\n".join(meta))
    return (
        f"OpenAlex found {total:,} papers total; showing top {len(papers)} for '{query}':\n\n"
        + "\n\n".join(lines)
        + "\n\nTo add any of these papers to the session, the user clicks Add to session "
        "in the Academic Search tab (search the same keywords there), then runs AI "
        "Screening to include them in the corpus."
    )


@tool
def calculate(expression: str) -> str:
    """Tính biểu thức toán an toàn (không eval). Hỗ trợ + - * / // % ** và ngoặc.

    Args:
        expression: Biểu thức, vd "2 + 3 * 4".

    Returns:
        Kết quả.
    """
    try:
        tree = ast.parse(expression, mode="eval")
        return str(_eval_node(tree.body))
    except (SyntaxError, ValueError, TypeError, ZeroDivisionError) as e:
        return f"Lỗi tính toán: {e}"


def _eval_node(node: ast.AST) -> float:
    if isinstance(node, ast.Constant):
        if isinstance(node.value, (int, float)):
            return node.value
        raise ValueError(f"Unsupported constant: {type(node.value)}")
    if isinstance(node, ast.UnaryOp):
        op = _SAFE_OPERATORS.get(type(node.op))
        if op is None:
            raise ValueError(f"Unsupported op: {type(node.op).__name__}")
        return op(_eval_node(node.operand))
    if isinstance(node, ast.BinOp):
        op = _SAFE_OPERATORS.get(type(node.op))
        if op is None:
            raise ValueError(f"Unsupported op: {type(node.op).__name__}")
        return op(_eval_node(node.left), _eval_node(node.right))
    raise ValueError(f"Unsupported expression: {type(node).__name__}")


TOOLS = [search_knowledge, search_openalex, calculate]
