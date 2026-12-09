"""BE↔FE consistency (user checklist 05/12 mục 5): action_hint mapping +
SSE/non-stream cùng cấu trúc + nhiều tool 1 lượt lấy hint theo tool cuối."""

from __future__ import annotations

from src.api.routes import _to_chat_response


def test_action_hint_matches_tool():
    r = _to_chat_response(
        {"tool_trace": [{"tool": "run_screening", "args": {}, "output": "ok"}], "response": "done"}, "s1"
    )
    assert r.action_hint == "screening"


def test_action_hint_generate_maps_compare():
    r = _to_chat_response(
        {"tool_trace": [{"tool": "generate_synthesis", "args": {}, "output": "ok"}], "response": "done"}, "s1"
    )
    assert r.action_hint == "compare"


def test_action_hint_last_workflow_tool_wins():
    """Một lượt nhiều tool — hint theo workflow tool CUỐI (không nhầm tab)."""
    r = _to_chat_response(
        {
            "tool_trace": [
                {"tool": "run_screening", "args": {}, "output": "ok"},
                {"tool": "get_session_status", "args": {}, "output": "ok"},
                {"tool": "generate_synthesis", "args": {}, "output": "ok"},
            ],
            "response": "done",
        },
        "s1",
    )
    assert r.action_hint == "compare"


def test_action_hint_empty_without_workflow_tool():
    r = _to_chat_response(
        {"tool_trace": [{"tool": "search_knowledge", "args": {}, "output": "ok"}], "response": "done"}, "s1"
    )
    assert r.action_hint == ""


def test_openalex_query_and_action_hint_coexist():
    r = _to_chat_response(
        {
            "tool_trace": [
                {"tool": "search_openalex", "args": {"query": "rag"}, "output": "ok"},
                {"tool": "run_screening", "args": {}, "output": "ok"},
            ],
            "response": "done",
        },
        "s1",
    )
    assert r.openalex_query == "rag"
    assert r.action_hint == "screening"


def test_sse_done_events_carry_action_hint():
    """SSE và non-stream cùng cấu trúc: mọi yield 'done' trong routes.py phải có
    action_hint (tránh FE thiếu nút deep-link trên 1 trong 2 đường)."""
    import re

    routes = open("src/api/routes.py", encoding="utf-8").read()
    dones = re.findall(r"yield _sse\(\s*\{\s*['\"]type['\"]:\s*['\"]done['\"][^}]+\}\s*\)", routes, re.DOTALL)
    assert dones, "không tìm thấy SSE done event trong routes.py"
    for event in dones:
        assert re.search(r"['\"]action_hint['\"]:", event), f"SSE done thiếu action_hint: {event}"


def test_stream_collects_tool_trace_from_act_node():
    """Regression (audit round 4): finalize update chỉ có response+stage — không
    gom tool_trace từ act update thì action_hint/openalex_query luôn rỗng trên
    SSE path (non-stream ainvoke trả state đầy đủ, không gặp)."""
    # Mô phỏng logic gom trong event_stream: act update ghi đè, finalize không có
    streamed_tool_trace = []
    updates = [
        ("act", {"tool_trace": [{"tool": "run_screening", "args": {}, "output": "ok"}], "stage": "act"}),
        ("finalize", {"response": "done", "stage": "finalize"}),
    ]
    final_result = {}
    for node_name, update in updates:
        if node_name == "act" and update and update.get("tool_trace"):
            streamed_tool_trace = update["tool_trace"]
        if node_name in ("finalize", "finalize_with_partial", "human_review"):
            final_result = update or {}
    if final_result and streamed_tool_trace and "tool_trace" not in final_result:
        final_result["tool_trace"] = streamed_tool_trace
    response = _to_chat_response(final_result, "s1")
    assert response.action_hint == "screening"
    assert response.analysis  # trace gom được → analysis không rỗng
