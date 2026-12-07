"""Session creation and question edits are not rate limited."""

from src.api.rate_limit import bucket_for


def test_bucket_for_session_paths():
    """Creating sessions and updating their questions stay unrestricted."""
    assert bucket_for("/api/v1/sessions", "POST") is None
    assert bucket_for("/api/v1/sessions/abc", "PATCH") is None
    assert bucket_for("/api/v1/sessions", "GET") is None
    assert bucket_for("/api/v1/sessions/abc", "GET") is None
    assert bucket_for("/api/v1/sessions/abc", "DELETE") is None
    assert bucket_for("/api/v1/sessions/abc", "HEAD") is None
    # Thêm paper: bucket "search" (cùng nhịp add-sau-search — audit spam 01/12)
    assert bucket_for("/api/v1/sessions/papers", "POST") == "search"
    assert bucket_for("/api/v1/rank", "POST") == "search"
    # /translate GỌI LLM THẬT — phải rate limit như summary
    assert bucket_for("/api/v1/translate", "POST") == "summary"
    # Sub-resource đọc/việc không LLM khác vẫn tự do
    assert bucket_for("/api/v1/sessions/abc/papers", "GET") is None
    assert bucket_for("/api/v1/sessions/abc/summaries", "GET") is None
    # GET /chat/history: đọc — reloadSessionData gọi mỗi lần vào tab (feedback
    # 02/12: chuyển tab nhanh → 429 oan). POST /chat vẫn bucket chat.
    assert bucket_for("/api/v1/chat/history", "GET") is None
    assert bucket_for("/api/v1/chat/history", "POST") == "chat"
    assert bucket_for("/api/v1/chat", "POST") == "chat"
