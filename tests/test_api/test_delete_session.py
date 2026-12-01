"""Session deletion removes dependent data and enforces ownership."""

import threading
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from src.main import app
from src.models.schemas import PaperOut
from src.services import auth_service, session_store


@pytest.fixture
def isolated_db(tmp_path, monkeypatch):
    db_path = tmp_path / "session-delete.db"
    for module in (session_store, auth_service):
        monkeypatch.setattr(module, "_db_file", lambda path=db_path: path)
        module._LOCAL = threading.local()
    yield
    for module in (session_store, auth_service):
        connection = getattr(module._LOCAL, "conn", None)
        if connection is not None:
            connection.close()
        module._LOCAL = threading.local()


async def register(client: AsyncClient, name: str) -> str:
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": f"{name}-{uuid4().hex}@test.dev", "display_name": name, "password": "password123"},
    )
    assert response.status_code == 201
    return response.json()["token"]


@pytest.mark.asyncio
async def test_delete_session_removes_dependents_without_touching_other_users(isolated_db):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        owner = await register(client, "owner")
        stranger = await register(client, "stranger")
        owner_headers = {"Authorization": f"Bearer {owner}"}
        stranger_headers = {"Authorization": f"Bearer {stranger}"}
        sid = (await client.post("/api/v1/sessions", json={"message": "Delete me"}, headers=owner_headers)).json()[
            "session_id"
        ]
        other_sid = (
            await client.post("/api/v1/sessions", json={"message": "Keep me"}, headers=stranger_headers)
        ).json()["session_id"]
        paper_id = "W12345"
        session_store.upsert_papers(
            sid,
            [
                PaperOut(
                    paper_id=paper_id,
                    title="Paper",
                    authors=["A"],
                    year=2025,
                    venue="V",
                    doi="",
                    abstract="Abstract",
                    source_type="abstract",
                    openalex_url="",
                )
            ],
        )
        conn = session_store._conn()
        conn.execute(
            "INSERT INTO screening_result (session_id, paper_id, classification_status) VALUES (?, ?, 'completed')",
            (sid, paper_id),
        )
        conn.execute(
            "INSERT INTO paper_summary (session_id, paper_id, summary_status, generated_at) "
            "VALUES (?, ?, 'completed', '2026-01-01')",
            (sid, paper_id),
        )
        conn.execute(
            "INSERT INTO rag_exchange (session_id, question, answer, answer_status, corpus_version, created_at) "
            "VALUES (?, 'Q', 'A', 'sufficient_evidence', 1, '2026-01-01')",
            (sid,),
        )
        conn.execute(
            "INSERT INTO chat_message (session_id, role, content, created_at) "
            "VALUES (?, 'user', 'Hello', '2026-01-01')",
            (sid,),
        )
        draft_id = conn.execute(
            "INSERT INTO review_draft (session_id, content, corpus_version, created_at, updated_at) "
            "VALUES (?, 'Draft', 1, '2026-01-01', '2026-01-01') RETURNING draft_id",
            (sid,),
        ).fetchone()[0]
        approval_id = conn.execute(
            "INSERT INTO approval_snapshot (session_id, draft_id, approved_content_snapshot, "
            "approved_content_hash, approved_corpus_version, approved_at) "
            "VALUES (?, ?, '{}', 'hash', 1, '2026-01-01') RETURNING approval_id",
            (sid, draft_id),
        ).fetchone()[0]
        conn.execute(
            "INSERT INTO export_record (approval_id, file_name, export_file_hash, exported_at) "
            "VALUES (?, 'review.docx', 'hash', '2026-01-01')",
            (approval_id,),
        )
        conn.commit()

        assert (await client.delete(f"/api/v1/sessions/{sid}")).status_code == 401
        assert (await client.delete(f"/api/v1/sessions/{sid}", headers=stranger_headers)).status_code == 404
        assert (await client.get(f"/api/v1/sessions/{sid}", headers=owner_headers)).status_code == 200

        deleted = await client.delete(f"/api/v1/sessions/{sid}", headers=owner_headers)
        assert deleted.status_code == 204
        assert (await client.delete(f"/api/v1/sessions/{sid}", headers=owner_headers)).status_code == 404
        assert (await client.get(f"/api/v1/sessions/{sid}", headers=owner_headers)).status_code == 404
        assert (await client.get(f"/api/v1/sessions/{other_sid}", headers=stranger_headers)).status_code == 200
        assert sid not in [
            s["session_id"] for s in (await client.get("/api/v1/sessions", headers=owner_headers)).json()
        ]
        for table in (
            "research_session",
            "paper",
            "screening_result",
            "paper_summary",
            "rag_exchange",
            "chat_message",
            "review_draft",
            "approval_snapshot",
        ):
            assert conn.execute(f"SELECT COUNT(*) FROM {table} WHERE session_id = ?", (sid,)).fetchone()[0] == 0
        assert (
            conn.execute("SELECT COUNT(*) FROM export_record WHERE approval_id = ?", (approval_id,)).fetchone()[0] == 0
        )
