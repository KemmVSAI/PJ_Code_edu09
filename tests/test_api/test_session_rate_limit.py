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
    """Chỉ POST create + PATCH/GET/DELETE theo id rơi vào bucket session."""
    assert bucket_for("/api/v1/sessions") == "session"
    assert bucket_for("/api/v1/sessions/abc") == "session"
    # Thêm paper: bucket "search" (cùng nhịp add-sau-search — audit spam 01/12)
    assert bucket_for("/api/v1/sessions/papers") == "search"
    assert bucket_for("/api/v1/rank") == "search"
    # /translate GỌI LLM THẬT — phải rate limit như summary
    assert bucket_for("/api/v1/translate") == "summary"
    # Sub-resource đọc/việc không LLM khác vẫn tự do
    assert bucket_for("/api/v1/sessions/abc/papers") is None
    assert bucket_for("/api/v1/sessions/abc/summaries") is None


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
