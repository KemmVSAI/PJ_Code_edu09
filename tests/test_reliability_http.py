"""Kiểm chứng reliability qua HTTP thật và fault injection không cần LLM thật.

Các fixture dưới đây cô lập cả research/auth DB bằng monkeypatch tại seam
``_db_file``; không đụng ``data/app.db`` và không gọi mạng ngoài.
"""

from __future__ import annotations

import importlib
import json
import threading
import uuid

import httpx
import pytest
from httpx import ASGITransport, AsyncClient

from src.main import app
from src.services import auth_service, session_store
from tests.test_reliability import _mk_paper


@pytest.fixture()
def isolated_http_db(tmp_path, monkeypatch):
    db_path = tmp_path / "http-reliability.db"
    monkeypatch.setattr(session_store, "_db_file", lambda: db_path)
    monkeypatch.setattr(auth_service, "_db_file", lambda: db_path)
    session_store._LOCAL = threading.local()
    auth_service._LOCAL = threading.local()
    session_store._conn()
    auth_service._conn()
    yield db_path
    for module in (session_store, auth_service):
        conn = getattr(module._LOCAL, "conn", None)
        if conn is not None:
            conn.close()
        module._LOCAL = threading.local()


async def _register(client: AsyncClient, name: str) -> str:
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": f"{name}-{uuid.uuid4().hex}@test.dev", "display_name": name, "password": "password123"},
    )
    assert response.status_code == 201, response.text
    return response.json()["token"]


def _bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


class TestFaultInjectionHTTP:
    async def test_openalex_timeout_has_error_no_partial_results(self, isolated_http_db, monkeypatch):
        """Timeout thật của httpx MockTransport → error rõ ràng, không trả paper dở."""
        from src.services import openalex

        async def timeout_request(request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("OpenAlex fault-injection timeout", request=request)

        transport = httpx.MockTransport(timeout_request)
        real_async_client = openalex.httpx.AsyncClient
        monkeypatch.setattr(
            "src.services.openalex.httpx.AsyncClient",
            lambda **kwargs: real_async_client(transport=transport, **kwargs),
        )
        monkeypatch.delenv("OPENALEX_MOCK", raising=False)
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            token = await _register(client, "openalex-timeout")
            sid = (await client.post("/api/v1/sessions", json={"message": "RQ"}, headers=_bearer(token))).json()[
                "session_id"
            ]
            response = await client.post(
                "/api/v1/search", json={"session_id": sid, "query": "RAG"}, headers=_bearer(token)
            )
        assert response.status_code == 200
        body = response.json()
        assert body["results"] == []
        assert body["total_results"] == 0
        assert "OpenAlex không khả dụng" in body["error"]
        assert "timeout" in body["error"].lower()

    async def test_llm_timeout_is_terminal_not_business_label(self, isolated_http_db, monkeypatch):
        from src.services import screening

        class SlowLLM:
            calls = 0

            async def ainvoke(self, _prompt):
                self.calls += 1
                raise httpx.ReadTimeout("LLM fault-injection timeout")

        llm = SlowLLM()
        monkeypatch.setattr(screening, "get_llm", lambda _task: llm)
        monkeypatch.setattr(screening.asyncio, "sleep", lambda _seconds: _no_sleep())
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            token = await _register(client, "llm-timeout")
            sid = (await client.post("/api/v1/sessions", json={"message": "RQ"}, headers=_bearer(token))).json()[
                "session_id"
            ]
            session_store.upsert_papers(sid, [_mk_paper("W-TIMEOUT")])
            response = await client.post(
                "/api/v1/screen", json={"session_id": sid, "paper_ids": ["W-TIMEOUT"]}, headers=_bearer(token)
            )
        assert response.status_code == 200
        item = next(item for item in response.json()["results"] if item["paper_id"] == "W-TIMEOUT")
        assert item["classification_status"] == "timeout"
        assert item["ai_classification"] is None
        # 05/12: timeout là transient → 3 attempts (như 429)
        assert llm.calls == 3

    async def test_429_terminal_after_bounded_retry_and_fallback_config(self, isolated_http_db, monkeypatch):
        from src.config import get_settings
        from src.services import screening
        from src.services.llm import get_llm

        class RateLimited:
            calls = 0

            async def ainvoke(self, _prompt):
                self.calls += 1
                raise RuntimeError("Error code: 429 - rate limited")

        fake = RateLimited()
        sleeps: list[float] = []

        async def no_sleep(seconds: float) -> None:
            sleeps.append(seconds)

        monkeypatch.setattr(screening, "get_llm", lambda _task: fake)
        monkeypatch.setattr(screening.asyncio, "sleep", no_sleep)
        outcome = await screening.classify_paper(_mk_paper("W429"), "RQ")
        assert outcome["classification_status"] == "failed"
        assert outcome.get("ai_classification") is None
        assert "429" in outcome["classification_error"]
        # 05/12: transient 429 → 3 attempts (backoff tăng dần) — Gemini
        # capacity transient 403/429 là 90% lỗi retry-thành-công khi user
        # bấm lại; 3 attempts trong 1 request thay vì bắt user bấm tay.
        assert fake.calls == 3
        assert len(sleeps) == 2

        configured = get_llm("classify")
        settings = get_settings()
        assert configured.max_retries == settings.llm_max_retries <= 2
        assert configured.request_timeout == settings.llm_request_timeout_seconds == 60.0
        # extra_body fallback chain chỉ có trên openrouter (gemini/openai
        # không nhận trường "models" — bug 03/12)
        extra = configured.extra_body or {}
        if settings.llm_provider == "openrouter":
            assert extra.get("models") == settings.llm_fallback_models
        else:
            assert "models" not in extra

    async def test_malformed_then_valid_json_succeeds_without_fake_data(self, isolated_http_db, monkeypatch):
        from src.services import screening

        class RecoveringLLM:
            calls = 0

            async def ainvoke(self, _prompt):
                self.calls += 1
                if self.calls == 1:
                    return type("Response", (), {"content": "{not-json"})()
                return type(
                    "Response",
                    (),
                    {
                        "content": json.dumps(
                            {
                                "ai_classification": "Relevant",
                                "reason": "Abstract directly addresses the research question.",
                                "evidence": {
                                    "source_type": "abstract",
                                    "source_reference": "abstract",
                                    "snippet": "RAG hallucination",
                                },
                            }
                        )
                    },
                )()

        llm = RecoveringLLM()
        monkeypatch.setattr(screening, "get_llm", lambda _task: llm)
        monkeypatch.setattr(screening.asyncio, "sleep", lambda _seconds: _no_sleep())
        outcome = await screening.classify_paper(_mk_paper("WJSON"), "RQ")
        assert outcome["classification_status"] == "completed"
        assert outcome["reason"] == "Abstract directly addresses the research question."
        assert llm.calls == 2

    async def test_schema_error_twice_is_failed(self, isolated_http_db, monkeypatch):
        from src.services import screening

        class InvalidSchema:
            calls = 0

            async def ainvoke(self, _prompt):
                self.calls += 1
                return type("Response", (), {"content": '{"ai_classification":"Relevant"}'})()

        llm = InvalidSchema()
        monkeypatch.setattr(screening, "get_llm", lambda _task: llm)
        monkeypatch.setattr(screening.asyncio, "sleep", lambda _seconds: _no_sleep())
        outcome = await screening.classify_paper(_mk_paper("WSCHEMA"), "RQ")
        assert outcome["classification_status"] == "failed"
        assert outcome.get("ai_classification") is None
        assert llm.calls == 2


async def _no_sleep() -> None:
    return None


class TestAuthenticationAndIsolationHTTP:
    async def test_protected_session_routes_require_401(self, isolated_http_db):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            create = await client.post("/api/v1/sessions", json={"message": "RQ"})
            listing = await client.get("/api/v1/sessions")
            me = await client.get("/api/v1/auth/me")
            assert create.status_code == 401
            assert listing.status_code == 401
            assert me.status_code == 401

    async def test_invalid_bearer_token_is_401_not_anonymous_legacy_access(self, isolated_http_db):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            token = await _register(client, "real-user")
            sid = (await client.post("/api/v1/sessions", json={"message": "private"}, headers=_bearer(token))).json()[
                "session_id"
            ]
            response = await client.get(
                f"/api/v1/sessions/{sid}", headers={"Authorization": "Bearer invalid-test-token"}
            )
        assert response.status_code == 401
        assert sid not in response.text

    async def test_anonymous_legacy_access_cannot_read_user_session(self, isolated_http_db):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            token = await _register(client, "private-user")
            sid = (await client.post("/api/v1/sessions", json={"message": "private"}, headers=_bearer(token))).json()[
                "session_id"
            ]
            response = await client.get(f"/api/v1/sessions/{sid}")
        assert response.status_code == 404

    async def test_authenticated_users_cannot_read_or_list_legacy_sessions(self, isolated_http_db):
        legacy = session_store.create_session("legacy private RQ", f"legacy-{uuid.uuid4().hex}")
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            token = await _register(client, "authenticated-user")
            response = await client.get(f"/api/v1/sessions/{legacy['session_id']}", headers=_bearer(token))
            listing = await client.get("/api/v1/sessions", headers=_bearer(token))
        assert response.status_code == 404
        assert listing.status_code == 200
        assert legacy["session_id"] not in {session["session_id"] for session in listing.json()}

    async def test_cross_user_session_access_returns_404(self, isolated_http_db):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            token_a = await _register(client, "owner-a")
            token_b = await _register(client, "other-b")
            sid = (await client.post("/api/v1/sessions", json={"message": "private"}, headers=_bearer(token_a))).json()[
                "session_id"
            ]
            response = await client.get(f"/api/v1/sessions/{sid}", headers=_bearer(token_b))
            papers = await client.get(f"/api/v1/sessions/{sid}/papers", headers=_bearer(token_b))
            assert response.status_code == 404
            assert papers.status_code == 404
            assert response.json()["detail"] == "Session does not exist"

    async def test_new_http_client_restores_complete_session(self, isolated_http_db):
        """HTTP client mới mô phỏng reload; token + dữ liệu SQLite vẫn khôi phục."""
        token = ""
        sid = ""
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as first:
            token = await _register(first, "reload-user")
            sid = (await first.post("/api/v1/sessions", json={"message": "reload RQ"}, headers=_bearer(token))).json()[
                "session_id"
            ]
            session_store.upsert_papers(sid, [_mk_paper("W-RELOAD")])
            session_store.save_screening_result(
                sid,
                "W-RELOAD",
                "completed",
                "",
                "Relevant",
                "reason",
                {"source_type": "abstract", "source_reference": "abstract", "snippet": "RAG hallucination"},
            )
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as refreshed:
            me = await refreshed.get("/api/v1/auth/me", headers=_bearer(token))
            session = await refreshed.get(f"/api/v1/sessions/{sid}", headers=_bearer(token))
            papers = await refreshed.get(f"/api/v1/sessions/{sid}/papers", headers=_bearer(token))
            screening = await refreshed.get(f"/api/v1/sessions/{sid}/screening", headers=_bearer(token))
        assert me.status_code == session.status_code == papers.status_code == screening.status_code == 200
        assert session.json()["research_question"] == "reload RQ"
        assert [paper["paper_id"] for paper in papers.json()] == ["W-RELOAD"]
        assert screening.json()[0]["ai_classification"] == "Relevant"

    async def test_new_connections_restore_after_backend_restart(self, isolated_http_db, monkeypatch):
        """Đóng mọi connection rồi tạo lại = persistence qua restart backend."""
        token = ""
        sid = ""
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as before:
            token = await _register(before, "restart-user")
            sid = (
                await before.post("/api/v1/sessions", json={"message": "restart RQ"}, headers=_bearer(token))
            ).json()["session_id"]
            session_store.upsert_papers(sid, [_mk_paper("W-RESTART")])
        for module in (session_store, auth_service):
            conn = getattr(module._LOCAL, "conn", None)
            if conn is not None:
                conn.close()
            module._LOCAL = threading.local()
        importlib.reload(session_store)
        importlib.reload(auth_service)
        monkeypatch.setattr(session_store, "_db_file", lambda: isolated_http_db)
        monkeypatch.setattr(auth_service, "_db_file", lambda: isolated_http_db)
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as after:
            me = await after.get("/api/v1/auth/me", headers=_bearer(token))
            session = await after.get(f"/api/v1/sessions/{sid}", headers=_bearer(token))
            papers = await after.get(f"/api/v1/sessions/{sid}/papers", headers=_bearer(token))
        assert me.status_code == 200
        assert session.json()["session_id"] == sid
        assert papers.json()[0]["paper_id"] == "W-RESTART"
