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
- For comparisons or a multi-paper corpus, contrast results from multiple relevant studies and
  cite each study separately. State limitations if only one study addresses the question.
- Copy evidence_snippets only from the original Abstract passages, never paraphrased summary fields.
- Every information-bearing sentence (claim) must cite its source as [P1], [P2]... (paper index in the list above).
- Do NOT use outside knowledge; when facts are missing state the limitation clearly, no inference.
- Do not assert any research gap or absence of studies. Confirmed gap findings are attached separately by the application.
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
- Every claim must assert something a source DOES say — ABSOLUTELY NO NEGATIVE CLAIMS
  in the claims list. Do NOT create claims like "no paper covers X", "the reviewed
  literature does not mention X", "none of the studies address X" — even when true.
   Do not put such claims anywhere in draft_markdown or claims. They require
   a separate bounded search and researcher review.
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
        if paper.abstract:
            parts.append(f"Abstract: {paper.abstract[:1600]}")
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
    contradicted → unsupported (approval gate chặn theo FR-APR-09).

    gap_note (claim phủ định có nguồn, user report 05/12) BỎ QUA NLI —
    không thể verify bằng verbatim evidence, grade đã gán ở gap-note step.
    """
    import asyncio
    import json as _json

    to_check = [
        c
        for c in claims
        if c.get("claim_type") != "gap_note"
        and ((c["support_status"] != "unsupported" and c["evidence_snippets"]) or c.get("_candidate_passage"))
    ]
    if not to_check:
        for claim in claims:
            claim.pop("_candidate_passage", None)
        return claims

    async def judge_one(claim: dict) -> None:
        sep = chr(10) + "---" + chr(10)
        candidate = claim.get("_candidate_passage")
        passages = [candidate] if candidate else claim["evidence_snippets"][:3]
        evidence = sep.join(f"- {s[:400]}" for s in passages)
        prompt = _NLI_PROMPT.format(claim=claim["claim_text"][:500], evidence=evidence)
        try:
            llm = get_llm("judge")  # cascade router: judge ≠ generate (anti self-preference)
            resp = await limited_ainvoke(llm, prompt)
            content = resp.content if hasattr(resp, "content") else str(resp)
            text = content.strip()
            if text.startswith("```"):
                text = text.split("```")[1].removeprefix("json").strip()
            verdict = _json.loads(text).get("verdict", "")
            if verdict == "supported" and candidate:
                claim["evidence_snippets"].append(candidate)
                claim["support_status"] = (
                    "supported" if claim["claim_type"] in ("factual", "synthesis") else "partially_supported"
                )
                claim["nli_note"] = "Verified against a verbatim abstract passage."
            elif verdict == "weak":
                if candidate:
                    claim["nli_note"] = "Abstract passage is related but does not directly support the claim."
                elif claim["support_status"] == "supported":
                    claim["support_status"] = "partially_supported"
                    claim["nli_note"] = "NLI judge: evidence related but not directly supporting (weak)"
            elif verdict == "contradicted":
                claim["support_status"] = "unsupported"
                claim["nli_note"] = "NLI judge: evidence contradicts the claim"
        except Exception as exc:  # noqa: BLE001 — judge fail-safe
            logger.warning("NLI judge fail-safe (claim giữ nguyên grade): %s", str(exc)[:80])
            if candidate:
                claim["nli_note"] = "Candidate abstract passage could not be verified."

    await asyncio.gather(*(judge_one(c) for c in to_check))
    for claim in claims:
        claim.pop("_candidate_passage", None)
    return claims


def _resolve_claim_citations(
    claims: list[GeneratedClaim], papers: list[PaperOut], summaries: dict[str, dict]
) -> list[dict]:
    """Chuẩn hóa citation của claim về paper_id + chunk; claim không resolve được
    nguồn → support_status = unsupported (FR-GEN-03/06).

    Model free đôi khi bỏ citation_titles và chỉ nhúng chỉ-dẫn vào claim_text —
    fallback trích các format phổ biến (review PR #11): [P1], [1], (Paper 1),
    Ref 1, Paper 1. Chỉ số > số paper trong corpus bị bỏ qua (không bịa nguồn).

    Negative claim (user report 05/12) được phân loại ở
    `_apply_gap_note_to_negative_claims` — chạy SAU hàm này trong generate_draft.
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
            # Fallback title-mention (feedback PR #11): claim nhắc tên paper.
            for p in papers:
                t = p.title.strip().lower()
                if len(t) >= 10 and t in text_lower:
                    _add_paper(p)
                    break
        # Fallback thứ 3 (audit live 05/12 — draft 1237): model free thi thoảng bỏ cả
        # citation_titles lẫn chỉ-dẫn nhúng, nhưng evidence_snippets là TRÍCH DẪN THẬT
        # từ summary/abstract của một paper trong corpus. Match fuzzy mọi từ ≥4 ký tự
        # của snippet đầu vào từng paper → resolve về paper đó. Không phải bịa nguồn:
        # snippet có thật trong dữ liệu của chính paper → nguồn xác định từ corpus.
        # (Kết hợp merge lesy: contiguous-check của lesy dùng cho VERIFY quote — chặt
        # hơn fuzzy; evidence-match fallback giữ fuzzy vì mục đích là TÌM paper.)
        if not paper_ids and claim.evidence_snippets:
            snip_words = [w for w in re.findall(r"[a-zA-Z]{4,}", claim.evidence_snippets[0].lower())]
            if snip_words:
                abstracts_fb = {p.paper_id: (p.abstract or "").lower() for p in papers}
                summary_texts_fb = {
                    pid: " ".join(
                        (f.get("value") or "") for f in (summaries.get(pid, {}).get("fields", {}) or {}).values()
                    ).lower()
                    for pid in abstracts_fb
                }
                for p in papers:
                    src_texts = [abstracts_fb[p.paper_id], summary_texts_fb.get(p.paper_id, "")]
                    if any(all(w in src for w in snip_words) for src in src_texts if src):
                        _add_paper(p)
                        break
        # A translated summary is not a verbatim source passage.
        verified_snippets: list[str] = []
        sources = [p.abstract for p in papers if p.paper_id in paper_ids and p.abstract]
        for snippet in claim.evidence_snippets:
            snip = snippet.strip().lower()
            if not snip:
                continue
            # Preserve punctuation in numbers and return the exact original span.
            if len(snip.split()) < 3:
                continue
            pattern = r"(?<!\w)" + r"\s+".join(re.escape(word) for word in snip.split()) + r"(?!\w)"
            for source in sources:
                match = re.search(pattern, source, re.IGNORECASE)
                if match:
                    verified_snippets.append(match.group())
                    break
        # Keep a recovered abstract sentence separate from verified evidence.
        # Only the NLI judge may promote this candidate to evidence_snippets.
        candidate_passage = None
        if not verified_snippets and paper_ids:
            claim_terms = set(re.findall(r"[a-zA-Z]{2,}", claim.claim_text.lower()))
            for paper in papers:
                if paper.paper_id not in paper_ids or not paper.abstract:
                    continue
                sentences = re.split(r"(?<=[.!?])\s+", paper.abstract.strip())
                ranked = sorted(
                    sentences,
                    key=lambda sentence: len(claim_terms & set(re.findall(r"[a-zA-Z]{2,}", sentence.lower()))),
                    reverse=True,
                )
                if ranked and len(claim_terms & set(re.findall(r"[a-zA-Z]{2,}", ranked[0].lower()))) >= 2:
                    candidate_passage = ranked[0]
                    break
        invalid_reference = any(
            not 1 <= int(number) <= n_papers for number in re.findall(r"\[p?(\d+)\]", text_lower)
        )
        if invalid_reference:
            verified_snippets.clear()
            candidate_passage = None
        has_evidence = bool(paper_ids and verified_snippets)
        support = (
            "supported"
            if (has_evidence and claim.claim_type in ("factual", "synthesis"))
            else ("partially_supported" if has_evidence and claim.claim_type == "interpretation" else "unsupported")
        )

        if invalid_reference:
            nli_note = "Citation index is outside the current corpus."
        elif candidate_passage:
            nli_note = "Candidate passage recovered from abstract; semantic verification pending."
        elif not has_evidence:
            nli_note = "No passage could be extracted from the cited paper's abstract."
        else:
            nli_note = ""

        resolved.append(
            {
                "claim_text": claim.claim_text,
                "claim_type": claim.claim_type,
                "paper_ids": paper_ids,
                "evidence_snippets": verified_snippets,
                **({"_candidate_passage": candidate_passage} if candidate_passage else {}),
                "nli_note": nli_note,
                "support_status": support,
            }
        )
    return resolved


def _apply_gap_note_to_negative_claims(resolved_claims: list[dict]) -> list[dict]:
    """Negative claim (user report 05/12): claim phủ định tuyệt đối không thể
    verify bằng evidence verbatim → không bao giờ được coi là Supported.

    - Có citation hợp lệ → claim_type "gap_note" + partially_supported + nli_note
      (gap là nhận định phán đoán trong phạm vi corpus, người đọc tự xác nhận) —
      KHÔNG chặn export.
    - Không citation → unsupported (giữ hành vi chặn FR-APR-09: không có nguồn
      thì không vào nội dung duyệt).
    """
    negative_pattern = re.compile(
        r"(?:no paper|none of the (?:papers|studies|works)|the (?:reviewed |studied )?"
        r"(?:literature|papers|studies|corpus)|the corpus|the sources?)\s+(?:does\s+not|do\s+not|did\s+not|doesn'?t|don'?t|"
        r"never|fails? to|omits?|lack[s]?|lack(?:ed|ing)?|cannot|can\s?not)\b"
        r"|(?:does not|do not|doesn'?t|don'?t)\s+(?:cover|mention|address|report|discuss|include|study|examine|investigate|evaluate)\b"
        r"|(?:not|no)\s+(?:mentioned|discussed|covered|addressed|reported|studied|examined|investigated|evaluated)\s+(?:by|in|across)\b"
        r"|(?:không|chưa)\s+(?:tài liệu|bài báo|nghiên cứu|công trình)\s+nào\s+(?:đề cập|nói|trình bày|bàn|nghiên cứu|phân tích|đánh giá|xem xét|khảo sát)\b"
        r"|không\s+(?:đề cập|nói đến|trình bày|phân tích|đánh giá)\s+(?:về|thông tin)\b"
        r"|(?:tài liệu|bài báo)\s+(?:đều\s+)?không\s+(?:đề cập|nói|trình bày|phân tích|bàn|nghiên cứu)\b",
        re.IGNORECASE,
    )
    for claim in resolved_claims:
        if claim.get("claim_type") == "gap_note":
            continue  # idempotent — đã xử lý
        if not negative_pattern.search(claim["claim_text"]):
            continue
        if claim.get("paper_ids"):
            claim["claim_type"] = "gap_note"
            claim["support_status"] = "partially_supported"
            claim["nli_note"] = (
                "Research gap — claim phủ định phạm vi corpus, không thể chứng minh "
                "bằng evidence verbatim; người đọc tự xác nhận khi đọc synthesis."
            )
    return resolved_claims


async def generate_draft(
    research_question: str,
    papers: list[PaperOut],
    summaries: dict[str, dict],
    language: str = "en",
    verified_gaps: list[dict] | None = None,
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
            if re.search(
                r"research\s+gap|khoảng\s+trống\s+nghiên\s+cứu"
                r"|(?:no\s+papers?|none\s+of\s+the\s+(?:papers|studies))\s+(?:address|study|examine|cover)"
                r"|(?:chưa\s+có|không\s+có)\s+(?:bài\s+báo|nghiên\s+cứu)\s+nào",
                out.draft_markdown,
                re.IGNORECASE,
            ):
                raise ValueError("Model generated an unverified research-gap statement")
            claims = _resolve_claim_citations(out.claims, papers, summaries)
            if (
                attempt == 0
                and sum(bool(p.abstract) for p in papers) > 1
                and re.search(r"compare|comparison|so sánh|đối chiếu", research_question, re.IGNORECASE)
            ):
                covered = {pid for claim in claims for pid in claim["paper_ids"]}
                if len(covered) < 2:
                    prompt += (
                        "\nThe previous draft used fewer than two studies. Compare other relevant studies "
                        "and cite their original evidence. Do not cite irrelevant studies to meet a quota."
                    )
                    continue
            # Negative claim (user report 05/12): phân loại gap_note TRƯỚC NLI —
            # NLI không chấm gap_note (không thể verify bằng verbatim evidence).
            claims = _apply_gap_note_to_negative_claims(claims)
            for claim in claims:
                if claim.get("claim_type") == "gap_note":
                    claim["support_status"] = "unsupported"
                    claim["nli_note"] = "Gap cần quy trình tìm phản chứng và người dùng duyệt riêng."
            # NLI judge song song (FB-10): hạ grade claim evidence không hỗ trợ
            claims = await nli_check_claims(claims)
            unsupported = [c for c in claims if c["support_status"] == "unsupported"]
            return {
                "generation_status": "completed",
                "draft_markdown": _append_verified_gaps(out.draft_markdown, verified_gaps or [], language),
                "matrix": matrix,
                "claims": claims,
                "unsupported_count": len(unsupported),
            }
        except ValidationError as exc:
            last_error = f"Schema validation failed (attempt {attempt + 1}): {exc.error_count()} error(s)"
            logger.warning("generate: %s", last_error)
        except Exception as exc:  # noqa: BLE001
            if "unverified research-gap" in str(exc):
                last_error = "Model generated an unverified research-gap statement"
            elif "timeout" in str(exc).lower():
                last_error = "Draft generation timeout"
            else:
                last_error = "AI service unavailable. Please retry."
            logger.warning("generate: %s", last_error)

    return {
        "generation_status": "timeout" if "timeout" in last_error.lower() else "failed",
        "generation_error": last_error,
        "matrix": matrix,
        "claims": [],
        "unsupported_count": 0,
    }


def _append_verified_gaps(draft: str, gaps: list[dict], language: str) -> str:
    """Attach only user-finalized findings, with bounded scope and audit IDs."""
    if not gaps:
        return draft
    heading = "Khoảng trống đã kiểm tra" if language == "vi" else "Reviewed gap hypotheses"
    lines = [draft.rstrip(), f"\n## {heading}"]
    for gap in gaps:
        statement = gap["hypothesis"].strip().replace("\n", " ")
        if language == "vi":
            lines.append(
                f"- Gap #{gap['gap_id']}: {statement}. Chưa thấy bài phản chứng trong các kết quả OpenAlex "
                f"đã tải và duyệt; không khẳng định toàn lĩnh vực chưa có nghiên cứu."
            )
        else:
            lines.append(
                f"- Gap #{gap['gap_id']}: {statement}. No counterexample was found among the loaded "
                f"and reviewed OpenAlex results; this does not establish absence across the field."
            )
    return "\n".join(lines)
