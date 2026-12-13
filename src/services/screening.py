"""Smart Screening service — W2 theo PRD v1.1 mục 11.2 (Screening, Review).

Quy tắc bắt buộc (PRD):
- AI trả 1 trong 4 nhãn: Relevant / Partially Relevant / Not Relevant /
  Insufficient Evidence, kèm reason + evidence (source type + snippet nguyên văn).
- Tách classification_status (thực thi) khỏi review_status (nghiệp vụ):
  lỗi kỹ thuật KHÔNG biến thành nhãn nghiệp vụ.
- Output LLM validate theo schema; không hợp lệ retry 1 lần; vẫn lỗi →
  classification_status = failed/timeout, paper CHƯA có ai_classification.
- Dùng Research Question của session + metadata/abstract đã lưu;
  LLM classify model rẻ (cascade router).
"""

from __future__ import annotations

import asyncio
import logging
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from src.config import get_settings
from src.services.llm import get_llm, limited_ainvoke
from src.services.session_store import PaperOut

logger = logging.getLogger("ai20k.screening")

ClassificationLabel = Literal["Relevant", "Partially Relevant", "Not Relevant", "Insufficient Evidence"]


class ScreeningEvidence(BaseModel):
    """Evidence truy xuất được của một phân loại — FR-SCRN-02."""

    source_type: Literal["metadata_only", "abstract"]
    source_reference: str = Field(..., description="Trường metadata hoặc đoạn abstract nguồn")
    snippet: str = Field("", description="Trích nguyên văn AI thực sự dùng, khi có")


class ScreeningResult(BaseModel):
    """Output LLM — validate theo schema trước khi lưu (FR-SCRN-09)."""

    ai_classification: ClassificationLabel
    reason: str = Field(..., min_length=1)
    evidence: ScreeningEvidence


_SCREENING_PROMPT = """You are a research-paper screening assistant. Assess the relevance
between the paper and the research question, using ONLY the data given — do not infer beyond it.

Research Question: {research_question}

Paper:
- Title: {title}
- Authors: {authors}
- Year: {year}
- Venue: {venue}
- Source type: {source_type}
- Abstract: {abstract}

Return EXACTLY one JSON object (no markdown, no explanation) matching this schema:
{{
  "ai_classification": "Relevant" | "Partially Relevant" | "Not Relevant" | "Insufficient Evidence",
  "reason": "<short rationale in {output_language}, based only on the data above>",
  "evidence": {{
    "source_type": "{source_type}",
    "source_reference": "<name of the field or passage used>",
    "snippet": "<VERBATIM quote of the data you used; empty string if no abstract>"
  }}
}}

Rules — read in order:
1. "Insufficient Evidence" when there is NO abstract (metadata only: title/authors/venue) AND
   the title alone does not conclusively place it outside the question's scope. Without
   content you cannot conclude — even if you suspect it is unrelated. This is abstention.
   Example: empty abstract + title "Deep learning for protein folding" (off-topic) ->
   still choose "Insufficient Evidence", because deciding "not relevant" needs content.
   Choose "Not Relevant" only when the abstract is EMPTY and the title DIRECTLY asserts
   irrelevance to the question's topic.
2. "Partially Relevant" when the paper only touches PART of the question's scope: same
   background field (e.g. LLM, evaluation) but does not directly address the question's
   focus. Choose "Relevant" only when the paper DIRECTLY addresses the question's focus.
   THE DECIDING QUESTION: does the paper's own contribution sit ON the question's focus?
   A contribution ON the focus stays "Relevant" even when its evaluation domain is
   broader; a contribution OFF the focus stays "Partially Relevant" even when it
   mentions the focus terms (RAG, hallucination) in motivation or experiments.
   Few-shot calibration examples (observed error cases — follow these exactly):
   + A paper PROPOSING a new mitigation technique FOR RAG (e.g. an RL framework with a
     hallucination-grading model, evaluated on RAG benchmarks) → "Relevant"
     (proposing mitigation IS directly addressing mitigation — do not downgrade
     just because it also evaluates).
   + A paper PROPOSING a correction method for unreliable retrieved context in RAG →
     "Relevant" (fixing unreliable context IS a mitigation technique).
   + A paper PROPOSING a hallucination-mitigation method for LLM GENERATION IN GENERAL
     (no RAG/retrieval in the contribution: generic RL fine-tuning for faithfulness,
     synthetic-task training, confidence-based decoding) even if it EVALUATES on RAG
     benchmarks → "Partially Relevant" (mitigation for general LLM generation is
     adjacent to, not on, the RAG-mitigation focus).
   + A paper PROPOSING faithful reasoning over KNOWLEDGE GRAPHS (graph-constrained
     decoding) → "Partially Relevant" (KG reasoning shares the faithfulness goal but
     the contribution is structured-knowledge reasoning, not RAG hallucination
     mitigation).
   + A paper BENCHMARKING/EVALUATING existing RAG systems or diagnosing RAG
     hallucination challenges → "Partially Relevant" only when mitigation is not
     studied; if the benchmark directly measures the question's focus (e.g. an RAG
     hallucination/faithfulness benchmark) it may still inform mitigation — judge by
     whether findings translate into the focus, default "Partially Relevant" for
     pure evaluation.
   + A SURVEY OF the question's focus (e.g. a survey of RAG hallucination mitigation)
     → "Relevant"; a GENERAL RAG survey with one section on the focus → "Partially
     Relevant"; a RAG-attribution/faithfulness-evaluation paper whose contribution is
     ON measuring the focus → "Relevant".
3. "Not Relevant" only when data is sufficient (abstract present) and irrelevance is certain.
   A paper on faithful TEXT GENERATION or CONVERSATIONAL SEARCH with no RAG/hallucination
   content in the abstract → "Not Relevant" (adjacent field, not the question's scope).
- snippet must be a verbatim quote, not rewritten; empty string when no abstract.
"""


def _paper_payload(paper: PaperOut, research_question: str, language: str = "en") -> str:
    return _SCREENING_PROMPT.format(
        research_question=research_question,
        output_language="Vietnamese" if language == "vi" else "English",
        title=paper.title,
        authors=", ".join(paper.authors[:5]) or "n/a",
        year=paper.year or "n/a",
        venue=paper.venue or "n/a",
        source_type=paper.source_type,
        abstract=(paper.abstract[:2000] if paper.abstract else "(no abstract — metadata only)"),
    )


async def classify_paper(paper: PaperOut, research_question: str, language: str = "en") -> dict:
    """Phân loại một paper. Trả dict với 2 trường bắt buộc theo PRD:

    - Thành công: {"classification_status": "completed", "ai_classification": ...,
      "reason", "evidence"}
    - Lỗi kỹ thuật sau retry: {"classification_status": "failed"|"timeout",
      "classification_error": ...} — KHÔNG có nhãn nghiệp vụ giả.

    Retry theo loại lỗi (PRD AC-03: "lỗi schema retry một lần"):
    - Schema sai (model trả JSON lệch cấu trúc): tối đa 2 attempt — ràng buộc PRD.
    - Lỗi transient provider (429/402/403 capacity/503/timeout): tối đa 3 attempt
      với backoff tăng dần — Gemini free-tier 403/503 transient báo cáo user
      05/12 ("AI suggestion lỗi, bấm lại thì được"): bấm lại = 1 attempt nữa tự
      nhiên thành công, nên retry trong cùng request thay vì bắt user bấm tay.
    """
    llm = get_llm("classify")
    prompt = _paper_payload(paper, research_question, language)
    settings = get_settings()

    last_error = ""
    schema_attempts = 0
    transient_attempts = 0
    # Tổng attempt vô hạn theo lý thuyết nhưng 2 nhánh đều có trần — vòng lặp
    # thoát khi cả 2 trần cạn (schema 2, transient 3).
    while True:
        if last_error:
            await asyncio.sleep(
                settings.screening_retry_backoff_seconds
                * (transient_attempts if _is_transient_error(last_error) else 1)
            )
        try:
            resp = await limited_ainvoke(llm, prompt)
            content = resp.content if hasattr(resp, "content") else str(resp)
            # Tách JSON khỏi trường hợp LLM bọc markdown fence
            text = content.strip()
            if text.startswith("```"):
                text = text.split("```")[1].removeprefix("json").strip()
            result = ScreeningResult.model_validate_json(text)
            return {
                "classification_status": "completed",
                "ai_classification": result.ai_classification,
                "reason": result.reason,
                "evidence": result.evidence.model_dump(),
            }
        except ValidationError as exc:
            schema_attempts += 1
            last_error = f"Schema validation failed (attempt {schema_attempts}): {exc.error_count()} error(s)"
            logger.warning("screening %s: %s", paper.paper_id, last_error)
            if schema_attempts >= 2:  # PRD AC-03: retry schema đúng 1 lần
                break
        except Exception as exc:  # noqa: BLE001 — LLM/network lỗi kỹ thuật
            transient_attempts += 1
            last_error = f"LLM error (attempt {transient_attempts}): {exc}"
            logger.warning("screening %s: %s", paper.paper_id, last_error)
            # Transient (403/429/503/timeout) cho thêm 1 lần nữa (tổng 3) —
            # schema error KHÔNG hưởng nhánh này (trần riêng ở trên).
            if transient_attempts >= (3 if _is_transient_error(last_error) else 2):
                break

    # Sau retry vẫn lỗi → trạng thái thực thi, không gán nhãn nghiệp vụ (FR-SCRN-08)
    # "timed out" (OpenAI SDK) lẫn "timeout" (httpx) đều là timeout.
    err_lower = last_error.lower()
    status = "timeout" if ("timeout" in err_lower or "timed out" in err_lower) else "failed"
    code = next((code for code in ("429", "403", "402") if code in last_error), None)
    message = "AI đang tạm thời không khả dụng. Vui lòng thử lại."
    return {"classification_status": status, "classification_error": f"{message} ({code})" if code else message}


def _is_transient_error(error_text: str) -> bool:
    """Lỗi provider THƯỜNG TỜI (retry lại được) — 429/402/403 capacity/503/
    timeout/connection. Ngược lại (schema, auth sai cứng...) → không retry thêm."""
    t = error_text.lower()
    return any(code in t for code in ("429", "402", "403", "503", "timeout", "timed out", "connection"))


async def screen_papers(papers: list[PaperOut], research_question: str) -> list[dict]:
    """Phân loại batch — mặc định 10 paper/batch theo PRD mục 10.3."""
    results = []
    for paper in papers:
        result = await classify_paper(paper, research_question)
        results.append({"paper_id": paper.paper_id, "title": paper.title, **result})
    return results


def summarize_batch(results: list[dict]) -> dict:
    """Thống kê nhanh cho UI: đếm theo nhãn + số lỗi kỹ thuật (không trộn)."""
    labels: dict[str, int] = {}
    failures = 0
    for r in results:
        if r.get("classification_status") == "completed":
            label = r["ai_classification"]
            labels[label] = labels.get(label, 0) + 1
        else:
            failures += 1
    return {"labels": labels, "technical_failures": failures, "total": len(results)}
