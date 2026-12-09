"""Test API W1 — session + search + working set (PRD v1.1 mục 12, AC-01/02).

Mock-first: OPENALEX_MOCK=1 trong conftest nên không gọi network thật.
"""

import pytest


@pytest.mark.asyncio
async def test_create_session(client):
    resp = await client.post("/api/v1/sessions", json={"message": "RAG giảm hallucination thế nào?"})
    assert resp.status_code == 201  # POST create → 201 Created (ownership: user từ token)
    data = resp.json()
    assert data["session_id"]
    assert data["research_question"] == "RAG giảm hallucination thế nào?"
    assert data["corpus_version"] == 1
    assert data["user_id"]  # session thuộc về user test


@pytest.mark.asyncio
async def test_create_session_requires_auth(anon_client):
    """Hướng B: không token → không được tạo session."""
    resp = await anon_client.post("/api/v1/sessions", json={"message": "q"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_sessions_scoped_to_user(client, anon_client):
    """Hướng B: user A tạo session — user B không thấy qua list."""
    created = (await client.post("/api/v1/sessions", json={"message": "session cua A"})).json()
    # user khác (anon) không thấy session của A trong list.
    # Dùng client mới với user khác để kiểm tra ownership thực tế:
    import uuid

    from httpx import ASGITransport, AsyncClient

    from tests.conftest import app  # noqa: F401 — đã import qua conftest

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac_b:
        reg = await ac_b.post(
            "/api/v1/auth/register",
            json={"email": f"t-{uuid.uuid4().hex[:8]}@test.dev", "display_name": "B", "password": "password123"},
        )
        ac_b.headers["Authorization"] = f"Bearer {reg.json()['token']}"
        resp_b = await ac_b.get("/api/v1/sessions?limit=50")
        ids_b = [s["session_id"] for s in resp_b.json()]
        assert created["session_id"] not in ids_b  # B KHÔNG thấy session của A
    # A thấy session của mình
    resp_a = await client.get("/api/v1/sessions?limit=50")
    assert created["session_id"] in [s["session_id"] for s in resp_a.json()]


@pytest.mark.asyncio
async def test_get_session_404(client):
    resp = await client.get("/api/v1/sessions/nonexistent")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_session_after_create(client):
    created = (await client.post("/api/v1/sessions", json={"message": "q"})).json()
    resp = await client.get(f"/api/v1/sessions/{created['session_id']}")
    assert resp.status_code == 200
    assert resp.json()["session_id"] == created["session_id"]


@pytest.mark.asyncio
async def test_update_session_question(client):
    """PATCH /sessions/{id} đổi research_question (sync search query — feedback
    01/12: query user phải chảy ngược lại session, không thì Dashboard hiện
    placeholder mãi). GET sau PATCH phải trả question mới."""
    created = (await client.post("/api/v1/sessions", json={"message": "old question"})).json()
    sid = created["session_id"]
    resp = await client.patch(f"/api/v1/sessions/{sid}", json={"research_question": "new real question"})
    assert resp.status_code == 200
    assert resp.json()["research_question"] == "new real question"
    detail = (await client.get(f"/api/v1/sessions/{sid}")).json()
    assert detail["research_question"] == "new real question"


@pytest.mark.asyncio
async def test_update_session_unknown_404(client):
    resp = await client.patch("/api/v1/sessions/nope", json={"research_question": "x"})
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_search_returns_normalized_papers(client):
    session = (await client.post("/api/v1/sessions", json={"message": "q"})).json()["session_id"]
    resp = await client.post("/api/v1/search", json={"session_id": session, "query": "RAG hallucination"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["error"] == ""
    assert len(data["results"]) >= 1
    paper = data["results"][0]
    assert paper["paper_id"].startswith("W")
    assert paper["source_type"] in ("metadata_only", "abstract")
    assert paper["session_id"] == ""  # chưa thêm vào session


@pytest.mark.asyncio
async def test_search_invalid_session(client):
    resp = await client.post("/api/v1/search", json={"session_id": "nope", "query": "x"})
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_add_papers_dedupe(client):
    """AC-01.4/AC-02.1: paper trùng chỉ một entry trong session."""
    session = (await client.post("/api/v1/sessions", json={"message": "q"})).json()["session_id"]
    search = (await client.post("/api/v1/search", json={"session_id": session, "query": "RAG"})).json()
    ids = [p["paper_id"] for p in search["results"][:2]]

    first = (await client.post("/api/v1/sessions/papers", json={"session_id": session, "paper_ids": ids})).json()
    assert len(first["added"]) == 2
    assert first["skipped_duplicates"] == []

    second = (await client.post("/api/v1/sessions/papers", json={"session_id": session, "paper_ids": ids})).json()
    assert second["added"] == []
    assert sorted(second["skipped_duplicates"]) == sorted(ids)
    assert len(second["working_set"]) == 2


@pytest.mark.asyncio
async def test_working_set_isolated_per_session(client):
    """AC-02: paper gắn đúng session, không xuất hiện ở session khác."""
    s1 = (await client.post("/api/v1/sessions", json={"message": "q1"})).json()["session_id"]
    s2 = (await client.post("/api/v1/sessions", json={"message": "q2"})).json()["session_id"]
    ids = [
        p["paper_id"]
        for p in (await client.post("/api/v1/search", json={"session_id": s1, "query": "x"})).json()["results"][:1]
    ]

    await client.post("/api/v1/sessions/papers", json={"session_id": s1, "paper_ids": ids})
    ws1 = (await client.get(f"/api/v1/sessions/{s1}/papers")).json()
    ws2 = (await client.get(f"/api/v1/sessions/{s2}/papers")).json()
    assert len(ws1) == 1 and ws1[0]["session_id"] == s1
    assert ws2 == []


@pytest.mark.asyncio
async def test_list_sessions_no_token_401(client):
    """Session-management route được bảo vệ: không token trả 401 rõ ràng."""
    own = (await client.post("/api/v1/sessions", json={"message": "user session"})).json()
    from httpx import ASGITransport, AsyncClient

    from src.main import app as _app

    transport = ASGITransport(app=_app)
    async with AsyncClient(transport=transport, base_url="http://test") as anon:
        resp = await anon.get("/api/v1/sessions?limit=100")
    assert resp.status_code == 401
    assert own["session_id"] not in resp.text
