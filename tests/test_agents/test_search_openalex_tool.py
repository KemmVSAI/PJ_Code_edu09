"""Tool search_openalex — agent tìm bài báo qua prompt tự nhiên (feedback 02/12).

Test mock-first: OPENALEX_MOCK=1 trong conftest → không gọi OpenAlex thật.
"""

from src.agents.tools.knowledge import current_session_id, search_openalex


def _with_session(fn, session_id: str):
    token = current_session_id.set(session_id)
    try:
        return fn
    finally:
        current_session_id.reset(token)


def test_search_openalex_returns_papers_with_ids():
    token = current_session_id.set("test-session")
    try:
        result = search_openalex.invoke({"query": "retrieval augmented generation"})
    finally:
        current_session_id.reset(token)
    # Mock trả 2 paper có abstract + 1 metadata-only
    assert "OpenAlex ID" in result
    assert "W10000001" in result  # mock paper ID
    assert "NO_SESSION" not in result
    assert "TOOL_ERROR" not in result


def test_search_openalex_max_results_clamped():
    token = current_session_id.set("test-session")
    try:
        result = search_openalex.invoke({"query": "anything", "max_results": 50})
    finally:
        current_session_id.reset(token)
    # Mock chỉ có 3 works — nhưng clamp phải hoạt động không crash
    assert isinstance(result, str) and result


def test_search_openalex_no_session_guard():
    token = current_session_id.set("")
    try:
        result = search_openalex.invoke({"query": "anything"})
    finally:
        current_session_id.reset(token)
    assert result.startswith("NO_SESSION")


def test_search_openalex_hint_add_to_session():
    """Kết quả phải hướng dẫn user cách đưa paper vào session."""
    token = current_session_id.set("test-session")
    try:
        result = search_openalex.invoke({"query": "rag"})
    finally:
        current_session_id.reset(token)
    assert "Academic Search" in result


def test_search_openalex_inside_event_loop():
    """Bug 02/12: act_node gọi tool trong event loop của agent — asyncio.run()
    bị từ chối → TOOL_ERROR. Phải chạy được qua thread phụ."""
    import asyncio

    from src.agents.tools.knowledge import current_session_id, search_openalex

    async def run_in_loop():
        token = current_session_id.set("s-loop-test")
        try:
            # tool.invoke sync — gọi trực tiếp trong loop (như act_node)
            return search_openalex.invoke({"query": "rag hallucination"})
        finally:
            current_session_id.reset(token)

    result = asyncio.run(run_in_loop())
    assert "TOOL_ERROR" not in result, result[:200]
    assert "OpenAlex" in result
