"""Multi-turn conversation tests (user checklist 05/12 mục 4).

Hội thoại nhiều lượt qua graph thật (mock reason_fn theo kịch bản, mock LLM
pipeline khi cần) — kiểm nhất quán dữ liệu giữa các lượt + không crash lượt
tiếp theo + invariants HITL.
"""

from __future__ import annotations

import uuid

import pytest

from src.agents.graph import build_graph
from src.models.schemas import AgentDecision, FinalAnswer
from src.services.session_store import (
    apply_review_decision,
    create_session,
    get_latest_draft,
    list_screening,
    save_screening_result,
    upsert_papers,
)


class TurnScript:
    """Reason_fn lập trình theo kịch bản: mỗi turn 1 chuỗi decisions."""

    def __init__(self):
        self.decisions: list[AgentDecision] = []
        self.turn = 0

    def add(self, decision: AgentDecision) -> None:
        self.decisions.append(decision)

    async def __call__(self, state):
        decision = self.decisions[min(self.turn, len(self.decisions) - 1)]
        self.turn += 1
        return decision


def _generate(resp: str = "ok"):
    async def gen(state, partial=False):
        return FinalAnswer(answer=resp, confidence=0.9)

    return gen


async def _run_turn(script: TurnScript, thread: str, session_id: str):
    graph = build_graph(reason_fn=script, generate_fn=_generate())
    return await graph.ainvoke(
        {"query": "q", "session_id": session_id, "language": "en"},
        config={"configurable": {"thread_id": thread}},
    )


@pytest.fixture()
def session_with_papers():
    """Session thật trong DB + 2 paper working set (không LLM)."""
    from src.services.session_store import PaperOut

    sid = uuid.uuid4().hex
    create_session("RAG hallucination mitigation", sid, user_id="")
    papers = [
        PaperOut(
            paper_id=f"W{uuid.uuid4().hex[:10]}",
            title=f"Paper {i}",
            authors=[],
            year=2024,
            venue="V",
            source_type="abstract",
            abstract="RAG hallucination mitigation methods.",
            doi="",
        )
        for i in (1, 2)
    ]
    upsert_papers(sid, papers)
    return sid, papers


@pytest.mark.asyncio
async def test_status_then_pending_then_screen_then_status(session_with_papers, monkeypatch):
    """Kịch bản 1-5: hỏi tiến độ → hỏi pending → screen → hỏi lại: dữ liệu
    nhất quán qua các lượt (turn sau thấy trạng thái turn trước ghi)."""
    sid, papers = session_with_papers
    thread = f"mt-{sid[:8]}"

    # Turn 1: status
    s1 = TurnScript()
    s1.add(AgentDecision(thought="t", action="tool", tool_name="get_session_status", tool_args={}, enough_data=False))
    s1.add(AgentDecision(thought="t", action="final", final_answer="2 papers", enough_data=True))
    r1 = await _run_turn(s1, thread, sid)
    out1 = r1["tool_trace"][0]["output"]
    assert "Working set: 2 paper(s)" in out1
    assert "0 screened" in out1

    # Turn 2: pending (chưa screen gì → ALL_REVIEWED)
    s2 = TurnScript()
    s2.add(
        AgentDecision(thought="t", action="tool", tool_name="list_screening_pending", tool_args={}, enough_data=False)
    )
    s2.add(AgentDecision(thought="t", action="final", final_answer="none", enough_data=True))
    r2 = await _run_turn(s2, thread, sid)
    assert r2["tool_trace"][0]["output"].startswith("ALL_REVIEWED")

    # Turn 3: screen qua pipeline mock (classification completed)
    import src.services.screening as screening_mod

    async def fake_classify(paper, rq, language="en"):
        return {
            "classification_status": "completed",
            "ai_classification": "Relevant",
            "reason": "on focus",
            "evidence": {"source_type": "abstract", "source_reference": "Abstract", "snippet": "x"},
        }

    monkeypatch.setattr(screening_mod, "classify_paper", fake_classify)
    s3 = TurnScript()
    s3.add(
        AgentDecision(
            thought="t", action="tool", tool_name="run_screening", tool_args={"paper_ids": "all"}, enough_data=False
        )
    )
    s3.add(AgentDecision(thought="t", action="final", final_answer="screened", enough_data=True))
    r3 = await _run_turn(s3, thread, sid)
    assert "Screening done for 2 paper(s)" in r3["tool_trace"][0]["output"]

    # Turn 4: status lại — thấy kết quả turn 3 (nhất quán)
    s4 = TurnScript()
    s4.add(AgentDecision(thought="t", action="tool", tool_name="get_session_status", tool_args={}, enough_data=False))
    s4.add(AgentDecision(thought="t", action="final", final_answer="ok", enough_data=True))
    r4 = await _run_turn(s4, thread, sid)
    out4 = r4["tool_trace"][0]["output"]
    assert "2 screened" in out4
    assert "2 awaiting your review" in out4  # chưa ai quyết — chờ HITL

    # Invariant: review_status vẫn pending — tool KHÔNG quyết định hộ
    statuses = [s["review_status"] for s in list_screening(sid)]
    assert all(s in (None, "Pending Review") for s in statuses)


@pytest.mark.asyncio
async def test_generate_fail_then_retry_no_fake_draft(session_with_papers, monkeypatch):
    """Kịch bản: generate thất bại → retry → không sinh draft giả (fail-loudly)."""
    sid, papers = session_with_papers
    # Corpus 1 paper + screening accepted
    save_screening_result(
        sid,
        papers[0].paper_id,
        classification_status="completed",
        ai_classification="Relevant",
        reason="x",
        evidence={"source_type": "abstract", "source_reference": "Abstract", "snippet": "x"},
    )
    apply_review_decision(sid, papers[0].paper_id, "Accepted", "Relevant")

    import src.services.generator_service as gs

    async def fake_generate_fail(rq, corpus, summaries, language="en"):
        return {
            "generation_status": "failed",
            "generation_error": "LLM error: 403",
            "matrix": [],
            "claims": [],
            "unsupported_count": 0,
        }

    monkeypatch.setattr(gs, "generate_draft", fake_generate_fail)
    thread = f"gen-{sid[:8]}"
    s1 = TurnScript()
    s1.add(AgentDecision(thought="t", action="tool", tool_name="generate_synthesis", tool_args={}, enough_data=False))
    s1.add(AgentDecision(thought="t", action="final", final_answer="generation failed", enough_data=True))
    r1 = await _run_turn(s1, thread, sid)
    assert r1["tool_trace"][0]["output"].startswith("GENERATION_FAILED")
    assert get_latest_draft(sid) is None  # không draft giả

    # Turn 2 (retry): thành công → draft thật
    async def fake_generate_ok(rq, corpus, summaries, language="en"):
        return {
            "generation_status": "completed",
            "draft_markdown": "# Draft",
            "matrix": [],
            "claims": [],
            "unsupported_count": 0,
        }

    monkeypatch.setattr(gs, "generate_draft", fake_generate_ok)
    s2 = TurnScript()
    s2.add(AgentDecision(thought="t", action="tool", tool_name="generate_synthesis", tool_args={}, enough_data=False))
    s2.add(AgentDecision(thought="t", action="final", final_answer="draft ready", enough_data=True))
    r2 = await _run_turn(s2, thread, sid)
    assert "DRAFT_CREATED" in r2["tool_trace"][0]["output"]
    draft = get_latest_draft(sid)
    assert draft is not None and draft["content"] == "# Draft"


def test_no_hitl_tools_in_registry():
    """Kịch bản 'Include tất cả' / 'tôi nghĩ bài A không phù hợp': agent KHÔNG
    có tool accept/reject/override/approve/export — không thể tự quyết."""
    from src.agents.tools import TOOL_REGISTRY

    forbidden = {"accept", "reject", "override", "approve", "export", "include", "review", "send_review"}
    assert not (forbidden & set(TOOL_REGISTRY))
