"""Test /metrics bearer guard — production scrape auth (Grafana Cloud).

METRICS_BEARER_TOKEN rỗng (mặc định dev/test) → /metrics public.
Đặt token (env var, pydantic BaseSettings đọc mỗi lần get_settings()) →
/metrics yêu cầu Authorization: Bearer <token> (hoặc Basic password=<token>)
— 401 JSON khi thiếu/sai (fail-loudly).
"""

import pytest

from src.config import get_settings
from src.main import app


def _client():
    from fastapi.testclient import TestClient

    return TestClient(app)


@pytest.fixture(autouse=True)
def _reset_settings_cache():
    """get_settings() là lru_cache — import src.main lúc module load đã khóa
    Settings với env lúc đó. Mỗi test set env xong phải clear cache để
    guard đọc đúng token mới (không thì luôn đọc bản cache rỗng)."""
    yield
    get_settings.cache_clear()


def test_metrics_public_when_no_token_configured(monkeypatch):
    """Mặc định (token rỗng — dev/test): /metrics public như trước."""
    monkeypatch.setenv("METRICS_BEARER_TOKEN", "")
    get_settings.cache_clear()
    client = _client()
    resp = client.get("/metrics")
    assert resp.status_code == 200
    assert "# TYPE llm_calls_total" in resp.text


def test_metrics_requires_bearer_when_token_configured(monkeypatch):
    monkeypatch.setenv("METRICS_BEARER_TOKEN", "secret-token-123")
    get_settings.cache_clear()
    client = _client()
    # thiếu header → 401
    resp = client.get("/metrics")
    assert resp.status_code == 401
    assert "METRICS_BEARER_TOKEN" in resp.json()["detail"]
    # sai token → 401
    assert client.get("/metrics", headers={"Authorization": "Bearer wrong"}).status_code == 401
    # đúng token → 200 + metrics body
    ok = client.get("/metrics", headers={"Authorization": "Bearer secret-token-123"})
    assert ok.status_code == 200
    assert "# TYPE llm_calls_total" in ok.text


def test_metrics_accepts_basic_auth_password_token(monkeypatch):
    """Prometheus basic_auth: username bất kỳ, password = token."""
    import base64

    monkeypatch.setenv("METRICS_BEARER_TOKEN", "secret-token-123")
    get_settings.cache_clear()
    client = _client()
    basic = base64.b64encode(b"anyuser:secret-token-123").decode()
    ok = client.get("/metrics", headers={"Authorization": f"Basic {basic}"})
    assert ok.status_code == 200

    # Basic sai password → 401
    bad = base64.b64encode(b"anyuser:nope").decode()
    assert client.get("/metrics", headers={"Authorization": f"Basic {bad}"}).status_code == 401


def test_metrics_guard_only_scopes_metrics_path(monkeypatch):
    """Token cấu hình nhưng /health KHÔNG bị đòi token (healthcheck container)."""
    monkeypatch.setenv("METRICS_BEARER_TOKEN", "secret-token-123")
    get_settings.cache_clear()
    client = _client()
    assert client.get("/health").status_code == 200
    assert client.get("/health").json()["status"] == "ok"


def test_metrics_401_has_www_authenticate_header(monkeypatch):
    """WWW-Authenticate hướng dẫn scraper dạng credential nào được chấp nhận."""
    monkeypatch.setenv("METRICS_BEARER_TOKEN", "t")
    get_settings.cache_clear()
    client = _client()
    resp = client.get("/metrics")
    assert resp.status_code == 401
    assert "Bearer" in resp.headers.get("www-authenticate", "")
