"""Evidence Chunk + RAG service — W4 theo PRD v1.1 mục 11.2 (RAG).

Quy tắc bắt buộc (PRD):
- Evidence Chunk: trích NGUYÊN VĂN từ abstract đã lưu, source_type luôn
  'abstract'; segmentation deterministic (chia theo câu, gộp ~2 câu/chunk).
- answer_status ∈ {sufficient_evidence, insufficient_evidence, no_matching_evidence}.
- Evidence truy xuất từ corpus hiện hành; câu hỏi ngoài phạm vi →
  no_matching_evidence + citations rỗng, KHÔNG suy diễn.
- RAG Exchange lưu corpus_version + evidence snapshot tại thời điểm hỏi.
- Điểm retrieval không hiển thị như độ chính xác.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from src.services.llm import get_llm, limited_ainvoke
from src.services.session_store import PaperOut

logger = logging.getLogger("ai20k.rag")

AnswerStatus = Literal["sufficient_evidence", "insufficient_evidence", "no_matching_evidence"]


@dataclass
class EvidenceChunk:
    chunk_id: str
    paper_id: str
    session_id: str
    content: str
    position: int  # index câu bắt đầu trong abstract


def build_chunks(paper: PaperOut, session_id: str, max_words: int = 60) -> list[EvidenceChunk]:
    """Chia abstract thành chunks theo câu — deterministic, dễ kiểm thử.

    Gộp câu liền kề tới khi vượt max_words; câu quá dài đứng riêng.
    Paper metadata-only → không có chunk.
    """
    if paper.source_type != "abstract" or not paper.abstract.strip():
        return []
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", paper.abstract.strip()) if s.strip()]
    chunks: list[EvidenceChunk] = []
    buf: list[str] = []
    buf_start = 0
    for i, sentence in enumerate(sentences):
        if not buf:
            buf_start = i
        buf.append(sentence)
        if sum(len(s.split()) for s in buf) >= max_words:
            chunks.append(
                EvidenceChunk(
                    chunk_id=f"{paper.paper_id}_c{len(chunks) + 1}",
                    paper_id=paper.paper_id,
                    session_id=session_id,
                    content=" ".join(buf),
                    position=buf_start,
                )
            )
            buf = []
    if buf:
        chunks.append(
            EvidenceChunk(
                chunk_id=f"{paper.paper_id}_c{len(chunks) + 1}",
                paper_id=paper.paper_id,
                session_id=session_id,
                content=" ".join(buf),
                position=buf_start,
            )
        )
    return chunks


def _retrieval_terms(text: str) -> set[str]:
    # Keep numeric identifiers and measurements. Match regular English plurals
    # in both directions without stripping suffixes from acronyms like "SARS".
    terms = set(re.findall(r"\w{2,}", text.casefold()))
    return terms | {t[:-1] for t in terms if len(t) > 4 and t.endswith("s") and not t.endswith(("ss", "is", "us"))}


def keyword_retrieve(chunks: list[EvidenceChunk], question: str, top_k: int = 5) -> list[tuple[EvidenceChunk, float]]:
    """Retrieval từ khóa đơn giản, deterministic — đủ cho MVP (PRD mục 8: DB chunk store).

    Điểm chỉ dùng để sắp xếp nội bộ, KHÔNG hiển thị như độ tin cậy (FR-RAG-09).
    """
    if not chunks:
        return []
    # A broad comparison needs representation across papers, even if the word
    # "studies" occurs in only one of their abstracts.
    if re.fullmatch(
        r"(?:compare (?:the )?(?:studies|papers)|so sánh (?:các )?(?:nghiên cứu|bài báo))[?.! ]*",
        question.strip(),
        re.IGNORECASE,
    ):
        first = {}
        for chunk in chunks:
            first.setdefault(chunk.paper_id, chunk)
        return [(chunk, 0.0) for chunk in list(first.values())[:top_k]]

    stop = {
        "the",
        "a",
        "an",
        "of",
        "in",
        "and",
        "or",
        "to",
        "is",
        "are",
        "for",
        "with",
        "on",
        "la",
        "cua",
        "va",
        "cac",
        "cho",
        "trong",
        "khi",
        "nhung",
        "là",
        "của",
        "và",
        "các",
        "những",
        "với",
        "được",
        "một",
    }
    q_terms = _retrieval_terms(question) - stop
    # Cross-language cues for quantitative evidence in English abstracts.
    lower = question.casefold()
    if re.search(r"cỡ mẫu|kích thước mẫu|sample size|bao nhiêu (?:người|bệnh nhân)", lower):
        q_terms.update("participants patients subjects cohort enrolled recruited sample samples respondents".split())
    if re.search(r"thực nghiệm|thí nghiệm|experiments?", lower):
        q_terms.update("experiment experiments experimental evaluated datasets trial trials benchmark".split())
    scored: list[tuple[EvidenceChunk, float]] = []
    for chunk in chunks:
        c_terms = _retrieval_terms(chunk.content)
        overlap = len(q_terms & c_terms)
        score = overlap / (len(q_terms) or 1)
        if score > 0:
            scored.append((chunk, score))
    scored.sort(key=lambda x: x[1], reverse=True)
    # Surface one matching passage per study before taking more from the same paper.
    first = {}
    extra = []
    for item in scored:
        pid = item[0].paper_id
        if pid in first:
            extra.append(item)
        else:
            first[pid] = item
    return [*first.values(), *extra][:top_k]


class RAGAnswer(BaseModel):
    """Output LLM — schema validation trước khi trả (PRD mục 11.2 RAG)."""

    answer_status: AnswerStatus
    answer: str = Field(..., min_length=1)
    used_chunk_ids: list[str] = Field(default_factory=list)


_RAG_PROMPT = """Answer the question using ONLY the evidence passages below (verbatim
quotes from the corpus papers' abstracts). Do NOT use outside knowledge.

Research Question: {research_question}
Question: {question}

Evidence chunks (format [chunk_id] content):
{evidence}

Return EXACTLY one JSON:
{{
  "answer_status": "sufficient_evidence" | "insufficient_evidence" | "no_matching_evidence",
  "answer": "<the answer IN {output_language}; when evidence is insufficient state the limitation clearly, do NOT infer>",
  "used_chunk_ids": ["<only the chunks actually used>"]
}}

Rules:
- sufficient_evidence: evidence answers the question directly; answer MUST cite [chunk_id].
- insufficient_evidence: related but not conclusive — state clearly what is missing.
- no_matching_evidence: no chunk relates to the question.
"""


def _extract_citations(answer: str) -> list[str]:
    return re.findall(r"\[(?:cite:)?(\w[\w.]*)\]", answer)


async def answer_question(
    question: str,
    research_question: str,
    chunks_with_paper: list[tuple[EvidenceChunk, PaperOut]],
    corpus_version: int,
    language: str = "en",
) -> dict:
    """Trả lời câu hỏi trên corpus — tuân theo 3 answer_status + evidence contract.

    Trả dict: answer_status, answer, citations (list[{paper_id, chunk_id, snippet,
    source_type}]), corpus_version. Không có evidence phù hợp → citations rỗng.
    """
    # 1. Retrieval
    all_chunks = [c for c, _ in chunks_with_paper]
    paper_by_id = {p.paper_id: p for _, p in chunks_with_paper}
    retrieved = keyword_retrieve(all_chunks, question, top_k=10)

    # 2. Không có chunk nào khớp → no_matching_evidence, citations rỗng (FR-RAG-06/08)
    if not retrieved:
        return {
            "answer_status": "no_matching_evidence",
            "answer": (
                "Không tìm thấy bằng chứng phù hợp trong kho bài báo đã xác nhận cho câu hỏi này."
                if language == "vi"
                else "No matching evidence found in the Confirmed Corpus for this question."
            ),
            "citations": [],
            "corpus_version": corpus_version,
        }

    evidence_block = "\n".join(f"[{c.chunk_id}] {c.content}" for c, _ in retrieved)
    prompt = _RAG_PROMPT.format(
        research_question=research_question,
        question=question,
        evidence=evidence_block,
        output_language="Vietnamese" if language == "vi" else "English",
    )

    # Task "classify" (model rẻ, non-reasoning) thay vì "generate": RAG answer
    # là trích dẫn evidence nguyên văn, không sáng tạo — model classify đủ chất
    # lượng và nhanh ~7x (BUG-02: flint reasoning 12.4s vs particle 1.7s),
    # giữ target <15s của PRD 13.1 với dư địa lớn.
    llm = get_llm("classify")
    last_error = ""
    for attempt in range(2):
        try:
            resp = await limited_ainvoke(llm, prompt)
            content = resp.content if hasattr(resp, "content") else str(resp)
            text = content.strip()
            if text.startswith("```"):
                text = text.split("```")[1].removeprefix("json").strip()
            out = RAGAnswer.model_validate_json(text)

            # 3. Chỉ giữ citation trỏ tới chunk có thật; không chunk nào dùng →
            #    hạ về no_matching_evidence + citations rỗng (FR-RAG-06)
            chunk_by_id = {c.chunk_id: c for c, _ in retrieved}
            citations = []
            for cid in dict.fromkeys([*out.used_chunk_ids, *_extract_citations(out.answer)]):
                chunk = chunk_by_id.get(cid)
                if chunk is None:
                    continue
                paper = paper_by_id[chunk.paper_id]
                citations.append(
                    {
                        "paper_id": chunk.paper_id,
                        "chunk_id": chunk.chunk_id,
                        "snippet": chunk.content,
                        "source_type": paper.source_type,
                        "title": paper.title,
                    }
                )
            status = out.answer_status
            if status == "sufficient_evidence" and not citations:
                status = "no_matching_evidence"
                out_answer = (
                    "Không tìm thấy bằng chứng phù hợp trong kho bài báo đã xác nhận cho câu hỏi này."
                    if language == "vi"
                    else "No matching evidence found in the Confirmed Corpus for this question."
                )
            else:
                out_answer = out.answer
            return {
                "answer_status": status,
                "answer": out_answer,
                "citations": citations,
                "corpus_version": corpus_version,
            }
        except ValidationError as exc:
            last_error = f"Schema validation failed (attempt {attempt + 1}): {exc.error_count()} error(s)"
            logger.warning("rag: %s", last_error)
        except Exception as exc:  # noqa: BLE001
            last_error = f"LLM error (attempt {attempt + 1}): {exc}"
            logger.warning("rag: %s", last_error)

    status = "timeout" if "timeout" in last_error.lower() else "failed"
    return {
        "answer_status": "failed",
        "answer": "Chưa thể trả lời lúc này. Vui lòng thử lại."
        if language == "vi"
        else "Unable to answer. Please retry.",
        "citations": [],
        "corpus_version": corpus_version,
    }


def rag_answer_to_json(result: dict) -> str:
    return json.dumps(result, ensure_ascii=False)
