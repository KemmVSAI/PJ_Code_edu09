"""Workflow tools (feedback 05/12): agent đọc trạng thái session + điều phối
pipeline W1–W3 qua đúng service. Test không cần API key:

- Tool đọc: get_session_status / list_corpus / list_screening_pending — mock
  session_store, kiểm tra tổng hợp đúng + session isolation (NO_SESSION).
- Tool hành động: run_screening / generate_synthesis — mock service pipeline,
  kiểm tra gọi ĐÚNG service (không chép logic), kết quả lưu store, và
  generation failed → báo lỗi kỹ thuật không tạo draft giả (fail-loudly).
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest

import src.agents.tools.workflow as wf
from src.agents.tools import TOOL_REGISTRY


@pytest.fixture(autouse=True)
def _session(monkeypatch):
    """Mỗi test có 1 session id active qua ContextVar."""
    token = wf.current_session_id.set("sess-1")
    yield
    wf.current_session_id.reset(token)


def _patch_store(monkeypatch, **overrides):
    """Mock session_store — các hàm tool đọc dùng. Override theo tên."""
    defaults = dict(
        get_session=lambda sid: {
            "session_id": sid,
            "research_question": "RAG hallucination mitigation",
            "corpus_version": 3,
        }
        if sid == "sess-1"
        else None,
        get_working_set=lambda sid: [
            SimpleNamespace(paper_id="W1", title="Paper One"),
            SimpleNamespace(paper_id="W2", title="Paper Two"),
        ],
        list_screening=lambda sid: [
            {
                "paper_id": "W1",
                "classification_status": "completed",
                "ai_classification": "Relevant",
                "reason": "directly addresses mitigation",
                "review_status": None,
            },
            {
                "paper_id": "W2",
                "classification_status": "completed",
                "ai_classification": "Not Relevant",
                "reason": "off scope",
                "review_status": "Rejected",
            },
        ],
        get_corpus=lambda sid: [
            SimpleNamespace(paper_id="W1", title="Paper One", year=2024, venue="Venue A")
        ],
        get_latest_draft=lambda sid: None,
    )
    store = SimpleNamespace(**{**defaults, **overrides})
    assert store is not None  # chỉ để dùng biến — patch bên dưới qua module paths
    monkeypatch.setattr("src.services.session_store.get_session", store.get_session)
    monkeypatch.setattr("src.services.session_store.get_working_set", store.get_working_set)
    monkeypatch.setattr("src.services.session_store.list_screening", store.list_screening)
    monkeypatch.setattr("src.services.session_store.get_corpus", store.get_corpus)
    monkeypatch.setattr("src.services.session_store.get_latest_draft", store.get_latest_draft)
    # Import bên trong tool dùng `from src.services.session_store import ...`
    # → mọi tên bổ sung override phải set cùng lúc trên module.
    for name, value in overrides.items():
        monkeypatch.setattr(f"src.services.session_store.{name}", value)
    return store


def test_registry_contains_workflow_tools():
    assert {
        "get_session_status",
        "list_corpus",
        "list_screening_pending",
        "run_screening",
        "generate_synthesis",
    } <= set(TOOL_REGISTRY)


def test_get_session_status_counts_pending_and_decided(monkeypatch):
    _patch_store(monkeypatch)
    out = TOOL_REGISTRY["get_session_status"].invoke({})
    assert "1 awaiting your review" in out
    assert "1 decided" in out
    assert "Confirmed corpus: 1 paper(s) (corpus_version 3)" in out
    assert "Draft: none yet" in out
    assert "RAG hallucination mitigation" in out


def test_get_session_status_no_session():
    wf.current_session_id.set("")
    out = TOOL_REGISTRY["get_session_status"].invoke({})
    assert out.startswith("NO_SESSION")


def test_get_session_status_unknown_session(monkeypatch):
    wf.current_session_id.set("ghost")
    _patch_store(monkeypatch)
    out = TOOL_REGISTRY["get_session_status"].invoke({})
    assert out.startswith("NOT_FOUND")


def test_list_corpus_lists_included_papers(monkeypatch):
    _patch_store(monkeypatch)
    out = TOOL_REGISTRY["list_corpus"].invoke({})
    assert "1 paper(s)" in out
    assert "Paper One (2024, Venue A)" in out


def test_list_corpus_empty(monkeypatch):
    _patch_store(monkeypatch, get_corpus=lambda sid: [])
    out = TOOL_REGISTRY["list_corpus"].invoke({})
    assert out.startswith("CORPUS_EMPTY")


def test_list_screening_pending_shows_ai_labels(monkeypatch):
    _patch_store(monkeypatch)
    out = TOOL_REGISTRY["list_screening_pending"].invoke({})
    assert "1 paper(s) awaiting" in out
    assert "Paper One" in out
    assert "AI: Relevant" in out
    # Paper W2 đã Rejected — không nằm trong pending
    assert "Paper Two" not in out


def test_list_screening_pending_all_reviewed(monkeypatch):
    _patch_store(
        monkeypatch,
        list_screening=lambda sid: [
            {
                "paper_id": "W1",
                "classification_status": "completed",
                "ai_classification": "Relevant",
                "reason": "",
                "review_status": "Accepted",
            }
        ],
    )
    out = TOOL_REGISTRY["list_screening_pending"].invoke({})
    assert out.startswith("ALL_REVIEWED")


def test_run_screening_uses_pipeline_service_and_saves(monkeypatch):
    _patch_store(monkeypatch)
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: saved.append((sid, pid, kw["ai_classification"])),
    )
    monkeypatch.setattr(
        "src.services.session_store.list_screening", lambda sid: []
    )  # chưa screen gì → "all" chọn cả 2
    monkeypatch.setattr(
        "src.services.screening.classify_paper",
        lambda paper, rq, language="en": _async_return(
            {
                "classification_status": "completed",
                "ai_classification": "Relevant",
                "reason": "on focus",
                "evidence": {"source_type": "abstract", "source_reference": "Abstract", "snippet": "x"},
            }
        ),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "W1"})
    assert "Screening done for 1 paper(s)" in out
    assert "Paper One" in out
    assert "USER must now review" in out
    assert saved == [("sess-1", "W1", "Relevant")]


def test_run_screening_rejects_unknown_paper(monkeypatch):
    _patch_store(monkeypatch)
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "W999"})
    assert out.startswith("NOT_IN_WORKING_SET")


def test_run_screening_nothing_to_screen(monkeypatch):
    # Cả 2 paper đã có screening → "all" → NOTHING_TO_SCREEN
    _patch_store(monkeypatch)
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "all"})
    assert out.startswith("NOTHING_TO_SCREEN")


def test_generate_synthesis_completed_saves_draft(monkeypatch):
    _patch_store(monkeypatch)
    monkeypatch.setattr(
        "src.services.session_store.list_summaries",
        lambda sid: [{"paper_id": "W1", "fields": {}}],
    )
    monkeypatch.setattr(
        "src.services.session_store.save_draft",
        lambda sid, draft: {**draft, "draft_id": 42},
    )
    saved = {}
    monkeypatch.setattr(
        "src.services.session_store.save_draft",
        lambda sid, draft: saved.update(draft) or {**draft, "draft_id": 42},
    )

    async def fake_generate(rq, papers, summaries, language="en"):
        return {
            "generation_status": "completed",
            "draft_markdown": "# Draft",
            "matrix": [],
            "claims": [{"claim_text": "x", "support_status": "supported"}],
            "unsupported_count": 0,
        }

    # generate_draft import trong tool — patch trên module nguồn
    import src.services.generator_service as gs

    monkeypatch.setattr(gs, "generate_draft", fake_generate)
    out = TOOL_REGISTRY["generate_synthesis"].invoke({})
    assert "DRAFT_CREATED: draft id 42" in out
    assert "1 claim(s)" in out
    assert "Review & Export tab" in out
    assert saved.get("content") == "# Draft"


def test_generate_synthesis_failed_no_fake_draft(monkeypatch):
    """Fail-loudly: LLM lỗi → GENERATION_FAILED, không tạo draft giả."""
    _patch_store(monkeypatch)
    monkeypatch.setattr(
        "src.services.session_store.list_summaries", lambda sid: [{"paper_id": "W1", "fields": {}}]
    )
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_draft", lambda sid, draft: saved.append(draft) or {**draft, "draft_id": 1}
    )
    import src.services.generator_service as gs

    async def fake_generate(rq, papers, summaries, language="en"):
        return {
            "generation_status": "failed",
            "generation_error": "LLM error: 403",
            "matrix": [],
            "claims": [],
            "unsupported_count": 0,
        }

    monkeypatch.setattr(gs, "generate_draft", fake_generate)
    out = TOOL_REGISTRY["generate_synthesis"].invoke({})
    assert out.startswith("GENERATION_FAILED")
    assert "no fake draft" in out
    assert saved == []  # failed → KHÔNG lưu draft rỗng


def test_generate_synthesis_empty_corpus(monkeypatch):
    _patch_store(monkeypatch, get_corpus=lambda sid: [])
    out = TOOL_REGISTRY["generate_synthesis"].invoke({})
    assert out.startswith("CORPUS_EMPTY")


def _async_return(value):
    import asyncio

    fut = asyncio.Future()
    fut.set_result(value)
    return fut


def test_run_screening_accepts_list_arg(monkeypatch):
    """Agent gửi paper_ids dạng list — tool coerce được (live audit 05/12)."""
    _patch_store(monkeypatch, list_screening=lambda sid: [])  # chưa quyết định gì
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: saved.append((sid, pid, kw["ai_classification"])),
    )
    monkeypatch.setattr(
        "src.services.screening.classify_paper",
        lambda paper, rq, language="en": _async_return(
            {
                "classification_status": "completed",
                "ai_classification": "Relevant",
                "reason": "on focus",
                "evidence": {"source_type": "abstract", "source_reference": "Abstract", "snippet": "x"},
            }
        ),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": ["W1", "W2"]})
    assert "Screening done for 2 paper(s)" in out
    assert sorted(pid for _, pid, _ in saved) == ["W1", "W2"]


def test_run_screening_missing_arg_defaults_to_all(monkeypatch):
    """Agent gọi không truyền arg — mặc định 'all' thay vì validation error."""
    _patch_store(monkeypatch)
    monkeypatch.setattr("src.services.session_store.list_screening", lambda sid: [])
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: None,
    )
    monkeypatch.setattr(
        "src.services.screening.classify_paper",
        lambda paper, rq, language="en": _async_return(
            {
                "classification_status": "completed",
                "ai_classification": "Relevant",
                "reason": "on focus",
                "evidence": {"source_type": "abstract", "source_reference": "Abstract", "snippet": "x"},
            }
        ),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({})
    assert "Screening done for 2 paper(s)" in out


def test_reason_prompt_format_with_json_braces():
    """Regression (live audit 05/12): JSON example trong prompt text
    ({"paper_ids": "all"}) va chạm .format() → KeyError '"paper_ids"' crash
    reason node ở lượt chat THỨ 2 (khi tool_trace có run_screening). Prompt
    phải format được với mọi state."""
    from src.agents.nodes.reason_node import _build_prompt

    state = {
        "query": "screen papers",
        "prev_query": "kiểm tra tiến độ",
        "tool_trace": [
            {"tool": "run_screening", "args": {"paper_ids": "all"}, "output": "Screening done for 2 paper(s)."},
            {"tool": "get_session_status", "args": {}, "output": "Working set: 2"},
        ],
        "iteration_count": 2,
        "max_iterations": 8,
    }
    prompt = _build_prompt(state)  # KeyError trước khi fix
    assert "paper_ids" in prompt
    assert "{{" not in prompt  # braces đã consume bởi .format()


def test_run_screening_all_decided_rejects(monkeypatch):
    """Mục 2 + 3: paper đã quyết định HITL — KHÔNG screen lại, KHÔNG ghi đè."""
    _patch_store(monkeypatch)  # W2 đã Rejected trong fixture
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: saved.append(pid),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "W2"})
    assert out.startswith("ALREADY_DECIDED")
    assert saved == []


def test_run_screening_mixed_decided_and_new(monkeypatch):
    """Danh sách gồm cả paper đã quyết định + chưa: screen phần mới, skip phần cũ."""
    _patch_store(monkeypatch)  # W1 pending, W2 Rejected
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: saved.append(pid),
    )
    monkeypatch.setattr(
        "src.services.screening.classify_paper",
        lambda paper, rq, language="en": _async_return(
            {
                "classification_status": "completed",
                "ai_classification": "Relevant",
                "reason": "on focus",
                "evidence": {"source_type": "abstract", "source_reference": "Abstract", "snippet": "x"},
            }
        ),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "W1,W2"})
    assert "skipped already-decided" in out  # W2 bị bỏ qua tường minh
    assert saved == ["sess-1", "W1"] or saved == [("sess-1", "W1")] or saved == ["W1"]


def test_run_screening_dedupes_ids(monkeypatch):
    """ID trùng trong danh sách — chỉ screen 1 lần."""
    _patch_store(monkeypatch, list_screening=lambda sid: [])
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: saved.append(pid),
    )
    monkeypatch.setattr(
        "src.services.screening.classify_paper",
        lambda paper, rq, language="en": _async_return(
            {
                "classification_status": "completed",
                "ai_classification": "Relevant",
                "reason": "x",
                "evidence": {"source_type": "abstract", "source_reference": "Abstract", "snippet": "x"},
            }
        ),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "W1,W1,W2,W2"})
    assert "Screening done for 2 paper(s)" in out
    assert sorted(str(s) for s in saved) == ["W1", "W2"]


def test_run_screening_rejects_foreign_id(monkeypatch):
    """ID ngoài session/working set — từ chối tường minh (mục 3: không vượt quyền)."""
    _patch_store(monkeypatch)
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: saved.append(pid),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "W1,W99999999"})
    assert out.startswith("NOT_IN_WORKING_SET")
    assert "W99999999" in out
    assert saved == []


def test_run_screening_all_only_unscreened(monkeypatch):
    """'all' chỉ lấy paper CHƯA có screening result — đã screen/đã quyết định
    không bị quét lại (mục 2: 'all' không mở rộng phạm vi)."""
    _patch_store(monkeypatch)  # W1 + W2 đều đã có screening (W1 pending, W2 Rejected)
    saved = []
    monkeypatch.setattr(
        "src.services.session_store.save_screening_result",
        lambda sid, pid, **kw: saved.append(pid),
    )
    out = TOOL_REGISTRY["run_screening"].invoke({"paper_ids": "all"})
    assert out.startswith("NOTHING_TO_SCREEN")
    assert saved == []


def test_generate_synthesis_never_touches_existing_draft(monkeypatch):
    """Mục 3: generate_synthesis INSERT draft mới — không ghi đè draft user
    đang chỉnh sửa (save_draft là INSERT-only, draft_id mới)."""
    _patch_store(monkeypatch)
    calls = []
    monkeypatch.setattr(
        "src.services.session_store.list_summaries",
        lambda sid: [{"paper_id": "W1", "fields": {}}],
    )

    def fake_save(sid, draft):
        calls.append(draft)
        return {**draft, "draft_id": 99}

    monkeypatch.setattr("src.services.session_store.save_draft", fake_save)
    import src.services.generator_service as gs

    async def fake_generate(rq, papers, summaries, language="en"):
        return {
            "generation_status": "completed",
            "draft_markdown": "# New",
            "matrix": [],
            "claims": [],
            "unsupported_count": 0,
        }

    monkeypatch.setattr(gs, "generate_draft", fake_generate)
    out = TOOL_REGISTRY["generate_synthesis"].invoke({})
    assert "DRAFT_CREATED: draft id 99" in out
    # save_draft được gọi 1 lần với draft MỚI — không tham chiếu draft_id cũ
    assert len(calls) == 1 and "draft_id" not in calls[0]
