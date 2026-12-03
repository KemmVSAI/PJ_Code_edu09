"""Rate limit bucket "session" — anti-spam tạo session rác (feedback 01/12).

Flow mới (bỏ form New Session): bấm New Session tạo session trống ngay. User
quay lại Dashboard bấm tiếp = N session placeholder → FE tái sử dụng session
trống + BE rate limit POST/PATCH /sessions 10/phút.
"""

from fastapi.testclient import TestClient

from src.api.rate_limit import bucket_for
from src.main import app

client = TestClient(app)


def test_bucket_for_session_paths():
    """Chỉ GHI (POST/PATCH) rơi vào bucket session — GET/DELETE tự do."""
    assert bucket_for("/api/v1/sessions", "POST") == "session"
    assert bucket_for("/api/v1/sessions/abc", "PATCH") == "session"
    # GET/HEAD/DELETE đọc/dọn — KHÔNG đếm (feedback 02/12: Dashboard↔session
    # chuyển tab refetch GET liên tục → 429 oan với bucket 10/phút)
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


def test_create_session_rate_limited(monkeypatch):
    """POST /sessions vượt 10/phút → 429 (anti-spam session rác)."""
    from src.api import rate_limit as rl

    # Đảm bảo APP_ENV != test để enforce chạy... không được: conftest set test.
    # Enforce rate limit thủ công: gọi limiter trực tiếp.
    limiter = rl.SlidingWindowLimiter()
    codes = []
    for i in range(12):
        allowed, _ = limiter.check("test-user-spam", "session")
        codes.append(allowed)
    assert codes[:10] == [True] * 10
    assert codes[10] is False and codes[11] is False
