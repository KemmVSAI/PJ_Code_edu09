"""Workflow tools — agent đọc trạng thái session + điều phối pipeline W1–W4
(user feedback 05/12: "mọi người thích chatbot, làm luôn agent với tất cả chức năng").

Ranh giới thiết kế (giữ nguyên kiến trúc 2 đường LLM — CLAUDE.md):
- Tool ĐỌC (get_session_status / list_corpus / list_screening_pending): gọi
  thẳng session_store — deterministic, không LLM, session isolation qua
  current_session_id (cùng ContextVar với search_knowledge).
- Tool HÀNH ĐỘNG (request_screening / generate_draft_tool): gọi ĐÚNG service
  pipeline (screening_service / generator_service) — kết quả lưu store, hiển
  thị ở tab tương ứng. Agent = tay điều khiển, pipeline = máy móc.
- CẤM (không có tool): accept/review quyết định HITL (FR-SCRN-04 — quyết định
  cuối thuộc người dùng), tạo approval snapshot, export (FR-APR-01..09 —
  snapshot bất biến phải qua UI với hash/corpus_version kiểm soát).
"""

from __future__ import annotations

from langchain_core.tools import tool

from src.agents.tools.knowledge import current_session_id


@tool
def get_session_status() -> str:
    """Report the current session's progress: research question, working set
    size, screening progress, confirmed corpus size, latest draft status.

    Use when the user asks about their progress ("còn mấy bài chưa duyệt?",
    "session đang ở đâu?", "corpus có bao nhiêu bài?").

    Returns:
        A compact status summary, or NO_SESSION when no session is active.
    """
    session_id = current_session_id.get("")
    if not session_id:
        return "NO_SESSION: no active session — the user must open or create a session first."
    try:
        from src.services.session_store import (
            get_corpus,
            get_latest_draft,
            get_session,
            get_working_set,
            list_screening,
        )

        session = get_session(session_id)
        if session is None:
            return f"NOT_FOUND: session {session_id} does not exist."

        working = get_working_set(session_id)
        screenings = list_screening(session_id)
        corpus = get_corpus(session_id)
        draft = get_latest_draft(session_id)

        # Screening progress theo review_status (HITL): pending = đã có nhãn AI
        # nhưng người dùng chưa Accept/Reject/Override.
        decided = [s for s in screenings if s.get("review_status") in ("Accepted", "Rejected", "Overridden")]
        pending_review = [
            s
            for s in screenings
            if s.get("classification_status") == "completed"
            and s.get("review_status") not in ("Accepted", "Rejected", "Overridden")
        ]
        lines = [
            f"Research question: {session.get('research_question', '(empty)')}",
            f"Working set: {len(working)} paper(s)",
            f"Screening: {len(screenings)} screened, {len(pending_review)} awaiting your review, {len(decided)} decided",
            f"Confirmed corpus: {len(corpus)} paper(s) (corpus_version {session.get('corpus_version', 0)})",
        ]
        if pending_review:
            titles = [s.get("paper_id", "?") for s in pending_review[:5]]
            extra = "" if len(pending_review) <= 5 else f" (+{len(pending_review) - 5} more)"
            lines.append(f"Papers awaiting review: {', '.join(titles)}{extra}")
        if draft is None:
            lines.append("Draft: none yet — generate after screening review is done")
        else:
            lines.append(
                f"Draft: id {draft.get('draft_id', '?')} — status {draft.get('status', '?')}"
                f", {draft.get('unsupported_count', '?')} unsupported claim(s)"
            )
        return "\n".join(lines)
    except Exception as exc:  # noqa: BLE001 — lỗi tool là dữ kiện cho vòng reason
        return f"TOOL_ERROR: {exc}"


@tool
def list_corpus() -> str:
    """List the papers currently in the Confirmed Corpus (papers the user has
    included after AI screening + human review).

    Use when the user asks which papers made it into the corpus ("corpus có
    những bài nào?", "which papers did I include?").

    Returns:
        Numbered paper list (title, year, venue), or a diagnostic.
    """
    session_id = current_session_id.get("")
    if not session_id:
        return "NO_SESSION: no active session — cannot list the corpus."
    try:
        from src.services.session_store import get_corpus

        corpus = get_corpus(session_id)
        if not corpus:
            return (
                "CORPUS_EMPTY: no papers included yet. The user screens papers in the "
                "Screening tab and includes the relevant ones."
            )
        lines = []
        for i, p in enumerate(corpus, start=1):
            year = p.year or "n/a"
            lines.append(f"{i}. {p.title} ({year}, {p.venue or 'no venue'})")
        return f"Confirmed Corpus — {len(corpus)} paper(s):\n" + "\n".join(lines)
    except Exception as exc:  # noqa: BLE001
        return f"TOOL_ERROR: {exc}"


@tool
def list_screening_pending() -> str:
    """List screened papers still awaiting the user's Accept/Reject/Override
    decision, with the AI label for each.

    Use when the user asks what needs reviewing ("còn bài nào phải duyệt?",
    "what's pending?"). The DECISION belongs to the user — the agent can only
    report, never accept/reject on their behalf (FR-SCRN-04).

    Returns:
        Paper + AI label + short reason per pending item, or a diagnostic.
    """
    session_id = current_session_id.get("")
    if not session_id:
        return "NO_SESSION: no active session — cannot list pending reviews."
    try:
        from src.services.session_store import get_working_set, list_screening

        screenings = list_screening(session_id)
        pending = [
            s
            for s in screenings
            if s.get("classification_status") == "completed"
            and s.get("review_status") not in ("Accepted", "Rejected", "Overridden")
        ]
        if not pending:
            return (
                "ALL_REVIEWED: no papers awaiting review. "
                "(Insufficient Evidence items also need the user's decision — check the Screening tab.)"
            )
        working = {p.paper_id: p for p in get_working_set(session_id)}
        lines = []
        for s in pending[:10]:
            title = working.get(s["paper_id"]).title if s["paper_id"] in working else s["paper_id"]
            label = s.get("ai_classification") or "(no label)"
            reason = (s.get("reason") or "")[:120]
            lines.append(f"- {title} → AI: {label}" + (f" | {reason}" if reason else ""))
        extra = "" if len(pending) <= 10 else f"\n(+{len(pending) - 10} more)"
        return (
            f"{len(pending)} paper(s) awaiting your review (Accept / Reject / Override "
            "in the Screening tab):\n" + "\n".join(lines) + extra
        )
    except Exception as exc:  # noqa: BLE001
        return f"TOOL_ERROR: {exc}"


@tool
def run_screening(paper_ids: str | list[str] | None = None) -> str:
    """Run AI Screening (LLM classification) on Working Set papers through the
    real pipeline. Results appear in the Screening tab for human review.

    Use ONLY when the user EXPLICITLY asks the agent to screen in THIS message
    ("screen các bài giúp tôi", "chạy AI screening", "screen paper A và B").
    An informational question ("còn mấy bài chưa duyệt?") is NOT a screening
    request — answer it with get_session_status / list_screening_pending
    instead. NEVER call this to decide relevance yourself — the pipeline +
    human review own that (FR-SCRN-01..04).

    Args:
        paper_ids: OpenAlex IDs to screen — a comma-separated string
            (e.g. "W123,W456") OR a list of IDs, limited to exactly what the
            user asked. Pass "all" only when the user asked to screen every
            unscreened paper ("screen các bài giúp tôi" without naming IDs).
            Omitting paper_ids means "all" — never omit unless the user asked
            for the whole working set.

    Returns:
        Per-paper outcome (AI label or failed status — never a fake label),
        plus a reminder that the user must still review in the Screening tab.
    """
    session_id = current_session_id.get("")
    if not session_id:
        return "NO_SESSION: no active session — cannot run screening."
    try:
        import asyncio

        from src.services import screening as screening_service
        from src.services.session_store import get_session, get_working_set, list_screening, save_screening_result

        session = get_session(session_id)
        if session is None:
            return f"NOT_FOUND: session {session_id} does not exist."

        working = {p.paper_id: p for p in get_working_set(session_id)}
        # Coerce args: model free gửi đủ kiểu (str, list, None, dict rỗng) —
        # hợp lệ hóa về string trước khi xử lý (live audit 05/12: validation
        # error khi agent gửi thiếu/sai kiểu arg).
        if isinstance(paper_ids, (list, tuple)):
            ids_text = ",".join(str(x).strip() for x in paper_ids if str(x).strip())
        else:
            ids_text = str(paper_ids or "").strip()
        ids_arg = ids_text.lower()
        # Quy tắc an toàn (user feedback 05/12 mục 2):
        # - "all"/None: CHỈ paper trong working set CHƯA có screening result
        #   (chưa quyết định HITL — paper đã quyết định không bị quét lại).
        # - Danh sách ID: dedupe + chỉ đúng ID được chỉ định; ID lạ → từ chối
        #   tường minh (không mở rộng phạm vi hành động).
        # - Paper đã có quyết định HITL (Accepted/Rejected/Overridden): KHÔNG
        #   ghi đè quyết định của người dùng — báo rõ trong kết quả.
        decided_status = ("Accepted", "Rejected", "Overridden")
        skipped_note = ""
        existing = {s["paper_id"]: s for s in list_screening(session_id)}
        if ids_arg in ("all", ""):
            targets = [p for pid, p in working.items() if pid not in existing][:10]
        else:
            seen: set[str] = set()
            wanted: list[str] = []
            for pid in (x.strip() for x in ids_text.split(",")):
                if pid and pid not in seen:
                    seen.add(pid)
                    wanted.append(pid)
            missing = [pid for pid in wanted if pid not in working]
            if missing:
                return f"NOT_IN_WORKING_SET: {missing} — these papers were never added to the session."
            already_decided = [pid for pid in wanted if existing.get(pid, {}).get("review_status") in decided_status]
            if already_decided and len(already_decided) == len(wanted):
                return (
                    f"ALREADY_DECIDED: {already_decided} — the user already made the final "
                    "Accept/Reject/Override decision for these papers. The agent must not "
                    "re-screen or overwrite it (FR-SCRN-04)."
                )
            targets = [working[pid] for pid in wanted if pid not in already_decided][:10]
            if already_decided:
                # Screen phần chưa quyết định, báo phần đã quyết định là bỏ qua
                skipped_note = (
                    f" (skipped already-decided: {already_decided} — HITL decision is not overwritten)"
                )
            else:
                skipped_note = ""
        if not targets:
            return "NOTHING_TO_SCREEN: every Working Set paper already has a completed screening result."

        # Đi qua ĐÚNG pipeline: classify_paper (LLM + retry + fail-loudly status),
        # save qua save_screening_result — cùng đường endpoint /screen, không phải chép logic.
        async def _run():
            outcomes = await asyncio.gather(
                *(screening_service.classify_paper(p, session["research_question"]) for p in targets)
            )
            return outcomes

        try:
            asyncio.get_running_loop()
            import concurrent.futures

            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                outcomes = pool.submit(asyncio.run, _run()).result()
        except RuntimeError:
            outcomes = asyncio.run(_run())

        lines = []
        for paper, outcome in zip(targets, outcomes):
            # Defense-in-depth: paper có quyết định HITL trong lúc screen chạy
            # (user bấm giữa chừng) → KHÔNG ghi đè kết quả của họ.
            if existing.get(paper.paper_id, {}).get("review_status") in decided_status:
                lines.append(f"- {paper.title[:70]} → SKIPPED (user already decided)")
                continue
            save_screening_result(
                session_id,
                paper.paper_id,
                classification_status=outcome["classification_status"],
                classification_error=outcome.get("classification_error", ""),
                ai_classification=outcome.get("ai_classification"),
                reason=outcome.get("reason", ""),
                evidence=outcome.get("evidence"),
            )
            label = outcome.get("ai_classification") or f"{outcome['classification_status']}: {outcome.get('classification_error', '')[:80]}"
            lines.append(f"- {paper.title[:70]} → {label}")
        skipped = skipped_note
        screened_count = sum(1 for line_out in lines if "SKIPPED" not in line_out)
        return (
            f"Screening done for {screened_count} paper(s)"
            f"{skipped}. Results are in the Screening tab — "
            "the USER must now review (Accept/Reject/Override); the agent cannot decide for them.\n"
            + "\n".join(lines)
        )
    except Exception as exc:  # noqa: BLE001
        return f"TOOL_ERROR: {exc}"


@tool
def generate_synthesis() -> str:
    """Generate the literature-review synthesis draft (Comparison Matrix +
    Synthesis + claims) from the Confirmed Corpus through the real pipeline.

    Use ONLY when the user explicitly asks ("sinh bản nháp", "generate the
    draft") AND the corpus already has summaries. The draft lands in the
    Review & Export tab; approval/export remain UI-only (FR-APR-*).

    Returns:
        Draft outcome (status, draft id, unsupported-claim count) or a
        diagnostic telling what is missing (empty corpus / generation failed).
    """
    session_id = current_session_id.get("")
    if not session_id:
        return "NO_SESSION: no active session — cannot generate a draft."
    try:
        import asyncio

        from src.services.generator_service import generate_draft
        from src.services.session_store import (
            get_corpus,
            get_session,
            list_gap_investigations,
            list_summaries,
            save_draft,
        )

        session = get_session(session_id)
        if session is None:
            return f"NOT_FOUND: session {session_id} does not exist."
        corpus = get_corpus(session_id)
        if not corpus:
            return (
                "CORPUS_EMPTY: cannot generate — the Confirmed Corpus is empty. "
                "Screen and include papers first."
            )

        summaries = {s["paper_id"]: s for s in list_summaries(session_id)}
        verified_gaps = [
            gap for gap in list_gap_investigations(session_id)
            if gap["status"] == "bounded_gap" and not gap["stale"]
        ]

        # generate_draft là async — tool chạy trong ngữ cảnh khác nhau (test trực
        # tiếp / threadpool LangChain trong event loop của agent) → cùng pattern
        # search_openalex (bug 02/12): không loop → asyncio.run; trong loop →
        # thread phụ riêng.
        async def _run():
            if verified_gaps:
                return await generate_draft(session["research_question"], corpus, summaries, verified_gaps=verified_gaps)
            return await generate_draft(session["research_question"], corpus, summaries)

        try:
            asyncio.get_running_loop()
        except RuntimeError:
            result = asyncio.run(_run())
        else:
            import concurrent.futures

            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                result = pool.submit(asyncio.run, _run()).result()

        saved_draft_id = None
        status = result.get("generation_status")
        if status == "completed":
            # Chỉ lưu khi hoàn thành — generation failed KHÔNG tạo draft rỗng
            # trong store (fail-loudly, khác BE /generate lưu cả failed: tool
            # trả diagnostics về agent để user retry, không để rác "Pending
            # Review" content-rỗng làm rối tab Review & Export).
            saved = save_draft(
                session_id,
                {
                    "content": result.get("draft_markdown", ""),
                    "matrix": result.get("matrix", []),
                    "claims": result.get("claims", []),
                    "unsupported_count": result.get("unsupported_count", 0),
                    "corpus_version": session["corpus_version"],
                },
            )
            saved_draft_id = saved.get("draft_id")

        if status != "completed":
            err = (result.get("generation_error") or "")[:120]
            return (
                f"GENERATION_{status.upper()}: {err} — this is a technical failure, no "
                "fake draft was created (fail-loudly). Retry later when the LLM provider recovers."
            )
        return (
            f"DRAFT_CREATED: draft id {saved_draft_id}, {len(result.get('claims', []))} claim(s), "
            f"{result.get('unsupported_count', 0)} unsupported. Open the Review & Export tab to "
            "edit, approve (Approval Snapshot) and export. Approval/export are UI-only — "
            "the agent cannot approve on the user's behalf."
        )
    except Exception as exc:  # noqa: BLE001
        return f"TOOL_ERROR: {exc}"


TOOLS = [get_session_status, list_corpus, list_screening_pending, run_screening, generate_synthesis]
