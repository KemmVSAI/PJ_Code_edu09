"""API contract tests cho POST /api/v1/rank (Paper Ranking Engine).

Chạy không cần LLM/OpenAlex — mock papers qua session_store trực tiếp.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from src.main import app
from src.models.schemas import PaperOut
from src.services import session_store

client = TestClient(app)


def _mk_session_with_papers() -> str:
    import uuid

    sid = session_store.create_session("RAG hallucination mitigation", uuid.uuid4().hex, "")["session_id"]
    papers = [
        PaperOut(
            paper_id="WT1",
            title="Adaptive RAG hallucination mitigation framework",
            authors=["A"],
            year=2025,
            venue="V",
            doi="",
            source_type="abstract",
            abstract="We propose an adaptive retrieval-augmented generation framework "
            "mitigating hallucination with experiments on benchmarks.",
            openalex_url="",
        ),
        PaperOut(
            paper_id="WT2",
            title="Protein folding deep learning",
            authors=["B"],
            year=2019,
            venue="V",
            doi="",
            source_type="abstract",
            abstract="Protein structure prediction with transformers.",
            openalex_url="",
        ),
        PaperOut(
            paper_id="WT3",
            title="Metadata only study",
            authors=["C"],
            year=None,
            venue="",
            doi="",
            source_type="metadata_only",
            abstract="",
            openalex_url="",
        ),
    ]
    session_store.upsert_papers(sid, papers)
    return sid


def test_rank_200_with_ranks_sorted():
    sid = _mk_session_with_papers()
    r = client.post("/api/v1/rank", json={"session_id": sid})
    assert r.status_code == 200
    d = r.json()
    assert d["research_question"] == "RAG hallucination mitigation"
    assert len(d["ranked"]) == 3
    scores = [p["total_score"] for p in d["ranked"] if p["total_score"] is not None]
    assert scores == sorted(scores, reverse=True)
    # rank 1..n cho paper có điểm; 0 cho paper không đủ dữ kiện
    for p in d["ranked"]:
        if p["total_score"] is not None:
            assert p["rank"] >= 1
    # ranks là 1-based liên tiếp cho các paper có điểm
    ranks = sorted(p["rank"] for p in d["ranked"] if p["rank"] > 0)
    assert ranks == list(range(1, len(ranks) + 1))


def test_rank_components_present():
    sid = _mk_session_with_papers()
    d = client.post("/api/v1/rank", json={"session_id": sid}).json()
    for p in d["ranked"]:
        comps = {c["component"]: c for c in p["components"]}
        assert set(comps) == {"semantic", "keyword", "methodology", "recency"}
        # metadata-only paper: methodology unavailable, KHÔNG bịa điểm
        if p["paper_id"] == "WT3":
            assert comps["methodology"]["available"] is False
            assert comps["methodology"]["score"] is None
            assert p["data_complete"] is False


def test_rank_custom_weights_normalized():
    sid = _mk_session_with_papers()
    r = client.post(
        "/api/v1/rank",
        json={"session_id": sid, "weights": {"semantic": 50, "keyword": 30, "methodology": 15, "recency": 5}},
    )
    assert r.status_code == 200
    for p in r.json()["ranked"]:
        applied = sum(c["weight_applied"] for c in p["components"] if c["available"])
        assert abs(applied - 1.0) < 1e-6


def test_rank_partial_weights_use_defaults_for_missing_components():
    sid = _mk_session_with_papers()
    partial = client.post(
        "/api/v1/rank",
        json={"session_id": sid, "weights": {"semantic": 0.70}},
    )
    complete = client.post(
        "/api/v1/rank",
        json={
            "session_id": sid,
            "weights": {
                "semantic": 0.70,
                "keyword": 0.25,
                "methodology": 0.20,
                "recency": 0.10,
            },
        },
    )
    assert partial.status_code == 200
    assert partial.json()["ranked"] == complete.json()["ranked"]


def test_rank_zero_weights_422():
    sid = _mk_session_with_papers()
    r = client.post(
        "/api/v1/rank",
        json={"session_id": sid, "weights": {"semantic": 0, "keyword": 0, "methodology": 0, "recency": 0}},
    )
    assert r.status_code == 422


def test_rank_unknown_session_404():
    r = client.post("/api/v1/rank", json={"session_id": "no-such-session"})
    assert r.status_code == 404


def test_rank_unknown_paper_404():
    sid = _mk_session_with_papers()
    r = client.post("/api/v1/rank", json={"session_id": sid, "paper_ids": ["NOPE"]})
    assert r.status_code == 404


def test_rank_subset_only_returns_requested():
    sid = _mk_session_with_papers()
    d = client.post("/api/v1/rank", json={"session_id": sid, "paper_ids": ["WT1", "WT2"]}).json()
    assert {p["paper_id"] for p in d["ranked"]} == {"WT1", "WT2"}


def test_rank_empty_working_set_returns_empty_list():
    import uuid

    sid = session_store.create_session("empty session", uuid.uuid4().hex, "")["session_id"]
    r = client.post("/api/v1/rank", json={"session_id": sid})
    assert r.status_code == 200
    assert r.json()["ranked"] == []


def test_rank_does_not_mutate_screening_or_corpus():
    """Ranking là read-only — không đổi screening status hay corpus (task PHẦN 2)."""
    sid = _mk_session_with_papers()
    before_screening = client.get(f"/api/v1/sessions/{sid}/screening").json()
    before_corpus = client.get(f"/api/v1/sessions/{sid}/corpus").json()
    client.post("/api/v1/rank", json={"session_id": sid})
    assert client.get(f"/api/v1/sessions/{sid}/screening").json() == before_screening
    assert client.get(f"/api/v1/sessions/{sid}/corpus").json() == before_corpus
