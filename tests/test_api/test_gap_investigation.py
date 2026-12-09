"""Regression coverage for bounded gap claims and their audit trail."""

import pytest

from src.models.schemas import PaperOut
from src.services import gap_service, session_store
from src.services.openalex import OpenAlexError


async def _session_with_corpus(client):
    sid = (await client.post("/api/v1/sessions", json={"message": "RAG hallucination research"})).json()["session_id"]
    paper = PaperOut(paper_id="W-CORPUS", title="Baseline paper", abstract="A baseline study.", source_type="abstract")
    session_store.upsert_papers(sid, [paper])
    session_store.save_screening_result(sid, paper.paper_id, "completed", ai_classification="Relevant")
    session_store.apply_review_decision(sid, paper.paper_id, "Accepted", "Relevant")
    return sid


def _payload(sid):
    return {
        "session_id": sid,
        "hypothesis": "No study evaluates this approach in Vietnamese schools",
        "search_query": "RAG Vietnamese schools evaluation",
        "eligibility_criteria": "Empirical evaluation in Vietnamese schools",
    }


@pytest.mark.asyncio
async def test_gap_counterexample_review_and_audit(client, monkeypatch):
    sid = await _session_with_corpus(client)

    async def prepare(_query):
        return "RAG Vietnamese schools", None, None, True, {"broader": "RAG Vietnam education"}

    async def search(query, limit, **_filters):
        return [
            PaperOut(
                paper_id="W-OTHER",
                title="Vietnam school study",
                abstract="We evaluated RAG in Vietnamese schools.",
                source_type="abstract",
                openalex_url="https://openalex.org/W-OTHER",
            )
        ], 1

    monkeypatch.setattr(gap_service.query_preprocess, "prepare_search", prepare)
    monkeypatch.setattr(gap_service.openalex_service, "search", search)
    response = await client.post(f"/api/v1/sessions/{sid}/gaps", json=_payload(sid))
    assert response.status_code == 200
    gap = response.json()
    assert [run["query"] for run in gap["search_runs"]] == ["RAG Vietnamese schools", "RAG Vietnam education"]
    assert all(run["searched_at"] and run["source"] == "OpenAlex" for run in gap["search_runs"])
    assert gap["eligibility_criteria"] == "Empirical evaluation in Vietnamese schools"
    assert len(gap["papers"]) == 1  # deduplicated across searches
    gap_id = gap["gap_id"]
    assert (
        await client.post(f"/api/v1/sessions/{sid}/gaps/{gap_id}/finalize", json={"status": "bounded_gap"})
    ).status_code == 409
    path = f"/api/v1/sessions/{sid}/gaps/{gap_id}/papers/W-OTHER"
    assert (await client.put(path, json={"decision": "addresses"})).status_code == 409
    reviewed = (await client.put(path, json={"decision": "addresses", "note": "Matches population and method."})).json()
    assert reviewed["assessment"] == "counterexample_found"
    assert (
        await client.post(f"/api/v1/sessions/{sid}/gaps/{gap_id}/finalize", json={"status": "bounded_gap"})
    ).status_code == 409
    approved = await client.post(f"/api/v1/sessions/{sid}/gaps/{gap_id}/finalize", json={"status": "refuted"})
    assert approved.status_code == 200
    assert approved.json()["status"] == "refuted"
    assert (await client.get(f"/api/v1/sessions/{sid}/gaps/{gap_id}")).json()["papers"][0]["review"]["note"]


@pytest.mark.asyncio
async def test_zero_results_is_bounded_and_corpus_change_stales_it(client, monkeypatch):
    sid = await _session_with_corpus(client)

    async def prepare(query):
        return query, None, None, False, {}

    async def search(_query, _limit, **_filters):
        return [], 0

    monkeypatch.setattr(gap_service.query_preprocess, "prepare_search", prepare)
    monkeypatch.setattr(gap_service.openalex_service, "search", search)
    created = (await client.post(f"/api/v1/sessions/{sid}/gaps", json=_payload(sid))).json()
    assert created["assessment"] == "no_counterexample_in_searched_results"
    gap_id = created["gap_id"]
    assert (
        await client.post(f"/api/v1/sessions/{sid}/gaps/{gap_id}/finalize", json={"status": "bounded_gap"})
    ).status_code == 200
    session_store.remove_paper(sid, "W-CORPUS")
    stale = (await client.get(f"/api/v1/sessions/{sid}/gaps/{gap_id}")).json()
    assert stale["assessment"] == "stale_corpus"
    assert (
        await client.post(f"/api/v1/sessions/{sid}/gaps/{gap_id}/finalize", json={"status": "bounded_gap"})
    ).status_code == 409


@pytest.mark.asyncio
async def test_search_error_cannot_be_approved(client, monkeypatch):
    sid = await _session_with_corpus(client)

    async def prepare(query):
        return query, None, None, False, {}

    async def search(_query, _limit, **_filters):
        raise OpenAlexError("offline")

    monkeypatch.setattr(gap_service.query_preprocess, "prepare_search", prepare)
    monkeypatch.setattr(gap_service.openalex_service, "search", search)
    created = (await client.post(f"/api/v1/sessions/{sid}/gaps", json=_payload(sid))).json()
    assert created["assessment"] == "search_incomplete"
    assert created["search_runs"][0]["error"]
    assert (
        await client.post(f"/api/v1/sessions/{sid}/gaps/{created['gap_id']}/finalize", json={"status": "bounded_gap"})
    ).status_code == 409
