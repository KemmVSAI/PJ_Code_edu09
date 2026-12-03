"""Literature Review Generator service — W4 theo PRD v1.1 mục 11.2 (Generator).

Quy tắc bắt buộc (PRD):
- Comparison Matrix: một dòng mỗi paper trong corpus, kể cả chưa có Summary;
  giá trị thiếu → "Not available"; không suy diễn (FR-GEN-01).
- Synthesis chỉ dùng Summary + Evidence Chunk của corpus hiện hành, trong
  phạm vi Research Question; không đủ evidence → ghi rõ giới hạn/abstain (FR-GEN-02).
- Generated Claim: factual/synthesis/interpretation; claim phải có citation +
  evidence; claim unsupported không được nằm trong nội dung duyệt (FR-GEN-03/06).
- Generator KHÔNG lấy input từ RAG Q&A, không phụ thuộc RAG history (FR-GEN-02).
"""

from __future__ import annotations

import logging
import re
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from src.services.llm import get_llm, limited_ainvoke
from src.services.session_store import PaperOut

logger = logging.getLogger("ai20k.generator")

NOT_AVAILABLE = "Not available"


# ---------------------------------------------------------------------------
# Comparison Matrix — dựng trực tiếp từ Summary, không LLM (deterministic)
# ---------------------------------------------------------------------------


def build_matrix(papers: list[PaperOut], summaries: dict[str, dict], language: str = "en") -> list[dict]:
    """Một dòng mỗi paper trong corpus; thiếu → 'Not available' (FR-GEN-01).

    Summary lấy từ store nếu có; paper chưa có Summary → tất cả trường nội dung
    Not available (không gọi LLM lấp chỗ trống).
    """
    rows = []
    not_available = "Không có thông tin" if language == "vi" else NOT_AVAILABLE
    for paper in papers:
        summary = summaries.get(paper.paper_id)
        fields = summary.get("fields", {}) if summary else {}
        row = {
            "paper_id": paper.paper_id,
            "title": paper.title,
            "year": paper.year if paper.year else not_available,
            "venue": paper.venue or not_available,
            "source_type": paper.source_type,
        }
        for field in ("Research Objective", "Methodology", "Dataset", "Results", "Limitations"):
            f = fields.get(field)
            if f and not f.get("not_mentioned") and f.get("value"):
                row[field] = f["value"]
            else:
                row[field] = not_available
        rows.append(row)
    return rows


# ---------------------------------------------------------------------------
# Synthesis Draft + Generated Claims
# ---------------------------------------------------------------------------


class GeneratedClaim(BaseModel):
    claim_text: str = Field(..., min_length=1)
    claim_type: Literal["factual", "synthesis", "interpretation"]
    citation_titles: list[str] = Field(default_factory=list, description="Title các paper hỗ trợ claim")
    evidence_snippets: list[str] = Field(default_factory=list, description="Snippet nguyên văn hỗ trợ")


class SynthesisDraft(BaseModel):
    title: str = Field("Literature Review Synthesis", description="Tiêu đề bản nháp")
    draft_markdown: str = Field(..., min_length=1, description="Nội dung synthesis dạng Markdown")
    claims: list[GeneratedClaim] = Field(default_factory=list)


_GEN_PROMPT = """Write a SHORT Literature Review Synthesis (300-500 words) for the Research
Question, based ONLY on the Summaries and Evidence of the papers below.

Research Question: {research_question}

Per-paper data:
{papers_block}

Requirements:
- WRITE THE SYNTHESIS IN {output_language}. Keep source titles and verbatim evidence snippets unchanged.
- Every information-bearing sentence (claim) must cite its source as [P1], [P2]... (paper index in the list above).
- Do NOT use outside knowledge; when facts are missing state the limitation clearly, no inference.
- Research gap only within the papers above ("no paper covers X").
- NO REPETITION: each sentence introduces NEW information. Never restate the same
  limitation/gap in different words. If the corpus has one paper, say the limitation ONCE,
  then spend the rest on what that paper DOES report (objective, methodology, findings).
- For each claim, evidence_snippets must be VERBATIM quotes copied from the Per-paper
  data above — never invent or paraphrase a source description.
- Return EXACTLY one JSON:
{{
  "title": "{draft_title}",
  "draft_markdown": "...synthesis content using [P1]-style citations...",
  "claims": [
    {{"claim_text": "...", "claim_type": "factual|synthesis|interpretation",
     "citation_titles": ["Paper title..."], "evidence_snippets": ["..."]}}
  ]
}}

Claim rules:
- factual: one source, quotes specific information; synthesis: combines >=2 sources; interpretation:
  your reading BASED on the evidence (must have citation_titles).
- Every claim needs at least one citation_titles pointing to a paper title in the list.
- Do not create claims without support in the data above.
"""


def _papers_block(papers: list[PaperOut], summaries: dict[str, dict]) -> str:
    """Prompt compact: chỉ gửi trường CÓ nội dung (tiết kiệm prompt tokens —
    OpenRouter free-tier giới hạn cả input tokens theo credit)."""
    blocks = []
    for i, paper in enumerate(papers, start=1):
        summary = summaries.get(paper.paper_id)
        fields = summary.get("fields", {}) if summary else {}
        parts = [f"[P{i}] {paper.title[:60]} ({paper.year or 'n/a'}) {paper.source_type}"]
        for field in ("Research Objective", "Methodology", "Dataset", "Results", "Limitations"):
            f = fields.get(field)
            if f and not f.get("not_mentioned") and f.get("value"):
                parts.append(f"{field}: {f['value'][:120]}")
        blocks.append(" | ".join(parts))
    return "\n".join(blocks)


# ---------------------------------------------------------------------------
# NLI check (FB-10 — LLM-judge song song: "evidence có thực sự hỗ trợ claim?")
# Chạy SAU khi resolve citations, TRƯỚC khi return. Claim bị hạ grade nếu
# judge kết luận weak/contradicted → approval gate tự chặn (tận dụng FR-APR-09).
# Lỗi judge → bỏ qua (không hạ) — NLI là lớp tăng cường, không phải bắt buộc.
# ---------------------------------------------------------------------------

_NLI_PROMPT = """You are a strict Natural Language Inference judge for academic writing.
Given a CLAIM and EVIDENCE passages from the same papers, decide whether the
evidence actually SUPPORTS the claim.

CLAIM: {claim}
EVIDENCE:
{evidence}

Verdict rules:
- "supported": evidence directly states what the claim asserts.
- "weak": evidence is related but does NOT directly support the claim (overreach,
  extrapolation, or missing specifics).
- "contradicted": evidence conflicts with the claim.

Return EXACTLY one JSON: {{"verdict": "supported"|"weak"|"contradicted", "reason": "<one sentence>"}}
"""


async def nli_check_claims(claims: list[dict]) -> list[dict]:
    """LLM-judge song song từng claim (có citation) vs evidence. Fail-safe:
    lỗi judge → giữ nguyên grade. Claim weak → partially_supported;
    contradicted → unsupported (approval gate chặn theo FR-APR-09)."""
    import asyncio
    import json as _json

    to_check = [c for c in claims if c["support_status"] != "unsupported" and c["evidence_snippets"]]
    if not to_check:
        return claims

    async def judge_one(claim: dict) -> None:
        sep = chr(10) + "---" + chr(10)
        evidence = sep.join(f"- {s[:400]}" for s in claim["evidence_snippets"][:3])
        prompt = _NLI_PROMPT.format(claim=claim["claim_text"][:500], evidence=evidence)
        try:
            llm = get_llm("judge")  # cascade router: judge ≠ generate (anti self-preference)
            resp = await limited_ainvoke(llm, prompt)
            content = resp.content if hasattr(resp, "content") else str(resp)
            text = content.strip()
            if text.startswith("```"):
                text = text.split("```")[1].removeprefix("json").strip()
            verdict = _json.loads(text).get("verdict", "")
            if verdict == "weak" and claim["support_status"] == "supported":
                claim["support_status"] = "partially_supported"
                claim["nli_note"] = "NLI judge: evidence related but not directly supporting (weak)"
            elif verdict == "contradicted":
                claim["support_status"] = "unsupported"
                claim["nli_note"] = "NLI judge: evidence contradicts the claim"
        except Exception as exc:  # noqa: BLE001 — judge fail-safe
            logger.warning("NLI judge fail-safe (claim giữ nguyên grade): %s", str(exc)[:80])

    await asyncio.gather(*(judge_one(c) for c in to_check))
    return claims




def _resolve_claim_citations(
    claims: list[GeneratedClaim], papers: list[PaperOut], summaries: dict[str, dict]
) -> list[dict]:
    """Chuẩn hóa citation của claim về paper_id + chunk; claim không resolve được
    nguồn → support_status = unsupported (FR-GEN-03/06).

    Model free đôi khi bỏ citation_titles và chỉ nhúng chỉ-dẫn vào claim_text —
    fallback trích các format phổ biến (review PR #11): [P1], [1], (Paper 1),
    Ref 1, Paper 1. Chỉ số > số paper trong corpus bị bỏ qua (không bịa nguồn).
    """
    by_lower_title = {p.title.strip().lower(): p for p in papers}
    by_index: dict[str, PaperOut] = {}
    for i, p in enumerate(papers, start=1):
        by_index[f"p{i}"] = p
    n_papers = len(papers)
    resolved = []
    for claim in claims:
        paper_ids: list[str] = []
        seen_ids: set[str] = set()

        def _add_paper(paper: PaperOut | None) -> None:
            if paper is not None and paper.paper_id not in seen_ids:
                seen_ids.add(paper.paper_id)
                paper_ids.append(paper.paper_id)

        def _add_by_number(num: int) -> None:
            # 1-based index vào corpus; ngoài phạm vi → bỏ (không resolve sai)
            if 1 <= num <= n_papers:
                _add_paper(by_index.get(f"p{num}"))

        for cite in claim.citation_titles:
            _add_paper(by_lower_title.get(cite.strip().lower()))
            m = re.match(r"^p?(\d+)$", cite.strip().lower())
            if m:
                _add_by_number(int(m.group(1)))
        # Fallback: chỉ-dẫn nhúng trong claim_text — [P1], [1], (Paper 1),
        # Ref 1, Paper 1 (case-insensitive, review PR #11 regex fragility)
        text_lower = claim.claim_text.lower()
        for m in re.finditer(r"\[p?(\d+)\]", text_lower):
            _add_by_number(int(m.group(1)))
        for m in re.finditer(r"(?:\b(?:paper|ref)\s*|\()(\d{1,2})(?:\)|\b)", text_lower):
            _add_by_number(int(m.group(1)))
        # Fallback cuối (eval-evidence BUG-G): model free thỉnh thoảng bỏ citation
        # hoàn toàn nhưng NHÚC TÊN PAPER trong claim_text ("The provided source is
        # Corrective Retrieval Augmented Generation (2026)"). Nếu claim mention
        # title của paper trong corpus → resolve về paper đó — không phải bịa:
        # tên được trích từ chính claim + tồn tại trong corpus.
        if not paper_ids:
            for p in papers:
                t = p.title.strip().lower()
                if len(t) >= 10 and t in text_lower:
                    _add_paper(p)
                    break
        has_evidence = bool(claim.evidence_snippets) or bool(paper_ids)
        support = (
            "supported"
            if (paper_ids and claim.claim_type in ("factual", "synthesis"))
            else ("partially_supported" if claim.claim_type == "interpretation" and paper_ids else "unsupported")
        )
        if not has_evidence:
            support = "unsupported"

        # Verify evidence_snippets (eval-evidence user report): model free thỉnh
        # thoảng sinh snippet mô tả nguồn ("Corrective RAG (2026) abstract") thay vì
        # trích abstract thật. Nếu snippet KHÔNG xuất hiện (fuzzy) trong abstract/
        # summary của paper đã resolve → thay bằng chunk thật từ corpus để passage
        # hiển thị luôn là dữ liệu có thật, không phải placeholder model tự tạo.
        verified_snippets: list[str] = []
        abstracts = {p.paper_id: (p.abstract or "").lower() for p in papers}
        summary_texts = {
            pid: " ".join(
                (f.get("value") or "")
                for f in (summaries.get(pid, {}).get("fields", {}) or {}).values()
            ).lower()
            for pid in abstracts
        }
        for snippet in claim.evidence_snippets:
            snip = snippet.strip().lower()
            if not snip:
                continue
            sources = [abstracts[pid] for pid in paper_ids if pid in abstracts] or list(abstracts.values())
            sources += [summary_texts[pid] for pid in paper_ids if pid in summary_texts]
            # fuzzy: mọi từ ≥4 ký tự của snippet phải xuất hiện trong nguồn thật
            words = [w for w in re.findall(r"[a-zA-Z]{4,}", snip)]
            ok = any(all(w in src for w in words) for src in sources) if words else False
            if ok:
                verified_snippets.append(snippet)
        if paper_ids and not verified_snippets:
            # Model bịa snippet → thay bằng abstract thật (cắt đoạn đầu) của paper
            # đã resolve — dữ liệu có thật trong session, không phải placeholder.
            for pid in paper_ids:
                real_abstract = next((p.abstract for p in papers if p.paper_id == pid), "")
                if real_abstract:
                    verified_snippets.append(real_abstract[:300])
                    break

        resolved.append(
            {
                "claim_text": claim.claim_text,
                "claim_type": claim.claim_type,
                "paper_ids": paper_ids,
                "evidence_snippets": verified_snippets or claim.evidence_snippets,
                "support_status": support,
            }
        )
    return resolved


async def generate_draft(
    research_question: str,
    papers: list[PaperOut],
    summaries: dict[str, dict],
    language: str = "en",
) -> dict:
    """Tạo Synthesis Draft + claims từ Summary của corpus (FR-GEN-02/03).

    Trả: {draft_markdown, matrix, claims, generation_status}.
    Lỗi LLM sau retry → generation_status failed, không có draft giả.
    """
    matrix = build_matrix(papers, summaries, language)
    llm = get_llm("generate")
    prompt = _GEN_PROMPT.format(
        research_question=research_question,
        papers_block=_papers_block(papers, summaries),
        output_language="Vietnamese" if language == "vi" else "English",
        draft_title="Tổng hợp nghiên cứu" if language == "vi" else "Literature Review Synthesis",
    )

    last_error = ""
    for attempt in range(2):
        try:
            resp = await limited_ainvoke(llm, prompt)
            content = resp.content if hasattr(resp, "content") else str(resp)
            text = content.strip()
            if text.startswith("```"):
                text = text.split("```")[1].removeprefix("json").strip()
            out = SynthesisDraft.model_validate_json(text)
            claims = _resolve_claim_citations(out.claims, papers, summaries)
            # NLI judge song song (FB-10): hạ grade claim evidence không hỗ trợ
            claims = await nli_check_claims(claims)
            unsupported = [c for c in claims if c["support_status"] == "unsupported"]
            return {
                "generation_status": "completed",
                "draft_markdown": out.draft_markdown,
                "matrix": matrix,
                "claims": claims,
                "unsupported_count": len(unsupported),
            }
        except ValidationError as exc:
            last_error = f"Schema validation failed (attempt {attempt + 1}): {exc.error_count()} error(s)"
            logger.warning("generate: %s", last_error)
        except Exception as exc:  # noqa: BLE001
            last_error = f"LLM error (attempt {attempt + 1}): {exc}"
            logger.warning("generate: %s", last_error)

    return {
        "generation_status": "timeout" if "timeout" in last_error.lower() else "failed",
        "generation_error": last_error,
        "matrix": matrix,
        "claims": [],
        "unsupported_count": 0,
    }
