"""Rate limit tests — Security & Anti-spam (yêu cầu hoàn thiện trước pilot).

Rate limit bị BYPASS khi APP_ENV=test (conftest set để suite không vỡ) — test
này override APP_ENV=development tạm thời + dùng limiter instance riêng để
không đếm chéo.
"""
from __future__ import annotations

import pytest

from src.api.rate_limit import BUCKET_LIMITS, SlidingWindowLimiter, bucket_for
from src.config import get_settings


def test_bucket_mapping_covers_security_endpoints():
    """Mọi endpoint nhóm nhạy cảm phải map vào bucket."""
    assert bucket_for("/api/v1/auth/login") == "auth"
    assert bucket_for("/api/v1/auth/register") == "auth"
    assert bucket_for("/api/v1/search") == "search"
    assert bucket_for("/api/v1/screen") == "screen"
    assert bucket_for("/api/v1/rag") == "rag"
    assert bucket_for("/api/v1/generate") == "draft"
    assert bucket_for("/api/v1/export") == "draft"
    assert bucket_for("/api/v1/chat") == "chat"
    assert bucket_for("/api/v1/chat/resume") == "chat"
    # không limit: health + GET đọc nhẹ
    assert bucket_for("/health") is None
    assert bucket_for("/api/v1/status") is None


def test_sliding_window_blocks_over_limit():
    limiter = SlidingWindowLimiter()
    limit, _ = BUCKET_LIMITS["auth"]
    # trong limit → allowed
    for _ in range(limit):
        allowed, _ = limiter.check("test-user", "auth")
        assert allowed
    # vượt → blocked + retry_after > 0
    allowed, retry_after = limiter.check("test-user", "auth")
    assert not allowed
    assert retry_after >= 1.0


def test_sliding_window_per_key_isolated():
    limiter = SlidingWindowLimiter()
    for _ in range(BUCKET_LIMITS["auth"][0]):
        limiter.check("user-a", "auth")
    # user khác không bị ảnh hưởng
    allowed, _ = limiter.check("user-b", "auth")
    assert allowed


def test_sliding_window_window_expiry():
    import time

    limiter = SlidingWindowLimiter()
    # giả lập window hết hạn: hits cũ hơn window → popleft
    key = "expiry-test"
    limiter._hits[f"auth:{key}"].append(time.monotonic() - BUCKET_LIMITS["auth"][1] - 1)
    allowed, _ = limiter.check(key, "auth")
    assert allowed


def test_buckets_have_positive_limits():
    for bucket, (limit, window) in BUCKET_LIMITS.items():
        assert limit > 0, bucket
        assert window > 0, bucket


# ---------------------------------------------------------------------------
# Integration — 429 thật qua HTTP (override APP_ENV=development tạm thời)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_http_429_on_login_spam(monkeypatch):
    """Login spam quá 10/phút → 429 + Retry-After header."""

    from httpx import ASGITransport, AsyncClient

    monkeypatch.setenv("APP_ENV", "development")  # bật rate limit
    get_settings.cache_clear()  # Settings lru_cache — phải clear để đọc env mới

    from src.api.rate_limit import limiter
    from src.main import app  # import SAU khi set env

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            payload = {"email": "spam@t.dev", "password": "x"}
            codes = []
            for _ in range(BUCKET_LIMITS["auth"][0] + 2):
                resp = await ac.post("/api/v1/auth/login", json=payload)
                codes.append(resp.status_code)
            assert 429 in codes
            assert codes[-1] == 429
            assert codes[: BUCKET_LIMITS["auth"][0]].count(401) == BUCKET_LIMITS["auth"][0]
    finally:
        get_settings.cache_clear()
        limiter._hits.clear()  # dọn bucket test
