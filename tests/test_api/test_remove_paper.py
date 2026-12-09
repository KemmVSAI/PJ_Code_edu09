"""Removing a collected paper must persist across session reloads."""

from uuid import uuid4

from fastapi.testclient import TestClient

from src.main import app
from src.models.schemas import PaperOut
from src.services import session_store

client = TestClient(app)


def _session_with_paper(paper_id: str) -> str:
    sid = session_store.create_session("Removal test", uuid4().hex, "")["session_id"]
    session_store.upsert_papers(
        sid,
        [
            PaperOut(
                paper_id=paper_id,
                title="Original paper",
                authors=["A"],
                year=2026,
                venue="V",
                doi="",
                source_type="abstract",
                abstract="Original abstract",
                openalex_url="",
            )
        ],
    )
    return sid


def test_removal_persists_and_clears_derived_data():
    paper_id = f"remove-{uuid4().hex}"
    sid = _session_with_paper(paper_id)
    other_sid = _session_with_paper(paper_id)
    session_store.save_screening_result(sid, paper_id, "completed", ai_classification="Relevant")
    session_store.save_summary(
        sid,
        paper_id,
        {
            "summary_status": "completed",
            "fields": {},
            "source_type": "abstract",
        },
    )
    session_store.apply_review_decision(sid, paper_id, "Accepted", "Relevant")
    version_before = session_store.get_session(sid)["corpus_version"]

    deleted = client.delete(f"/api/v1/sessions/{sid}/papers/{paper_id}")
    assert deleted.status_code == 200
    assert deleted.json()["removed"] is True
    assert client.get(f"/api/v1/sessions/{sid}/papers").json() == []
    assert session_store.get_screening(sid, paper_id) is None
    assert session_store.get_summary(sid, paper_id) is None
    assert session_store.get_corpus(sid) == []
    assert session_store.get_session(sid)["corpus_version"] == version_before + 1
    assert len(client.get(f"/api/v1/sessions/{other_sid}/papers").json()) == 1

    new_paper = PaperOut(
        paper_id=f"new-{uuid4().hex}",
        title="New paper",
        authors=["B"],
        year=2026,
        venue="V",
        doi="",
        source_type="abstract",
        abstract="New abstract",
        openalex_url="",
    )
    session_store.upsert_papers(sid, [new_paper])
    after_add = client.get(f"/api/v1/sessions/{sid}/papers").json()
    assert [paper["paper_id"] for paper in after_add] == [new_paper.paper_id]

    assert client.delete(f"/api/v1/sessions/{sid}/papers/{paper_id}").status_code == 404
