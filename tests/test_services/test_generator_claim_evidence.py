import asyncio
from types import SimpleNamespace

from src.services.generator_service import GeneratedClaim, _resolve_claim_citations, nli_check_claims
from src.services.session_store import PaperOut


def _paper() -> PaperOut:
    return PaperOut(
        paper_id="W1",
        title="Retrieval augmented generation",
        authors=[],
        year=2024,
        venue="",
        doi="",
        abstract="Retrieval augmented generation combines search with language models.",
        source_type="abstract",
    )


def test_citation_without_verifiable_evidence_is_unsupported():
    result = _resolve_claim_citations(
        [
            GeneratedClaim(
                claim_text="The system improves all outcomes.",
                claim_type="factual",
                citation_titles=["Retrieval augmented generation"],
                evidence_snippets=["This unrelated invented evidence says nothing."],
            )
        ],
        [_paper()],
        {},
    )[0]

    assert result["paper_ids"] == ["W1"]
    assert result["support_status"] == "unsupported"
    assert result["evidence_snippets"] == []


def test_stitched_source_words_are_not_a_verbatim_quote():
    result = _resolve_claim_citations(
        [
            GeneratedClaim(
                claim_text="Retrieval augmented generation combines search with language models.",
                claim_type="factual",
                citation_titles=["Retrieval augmented generation"],
                evidence_snippets=["Language models combine retrieval with search."],
            )
        ],
        [_paper()],
        {},
    )[0]

    assert result["support_status"] == "unsupported"
    assert result["evidence_snippets"] == []


def test_verbatim_evidence_can_support_cited_claim():
    result = _resolve_claim_citations(
        [
            GeneratedClaim(
                claim_text="Retrieval augmented generation combines search and language models.",
                claim_type="factual",
                citation_titles=["Retrieval augmented generation"],
                evidence_snippets=[
                    "Retrieval augmented generation combines search with language models."
                ],
            )
        ],
        [_paper()],
        {},
    )[0]

    assert result["support_status"] == "supported"
    assert len(result["evidence_snippets"]) == 1


def test_recovered_abstract_passage_is_only_evidence_after_judge_approval(monkeypatch):
    import src.services.generator_service as generator_service

    result = _resolve_claim_citations(
        [
            GeneratedClaim(
                claim_text="Retrieval augmented generation combines search and language models.",
                claim_type="factual",
                citation_titles=["Retrieval augmented generation"],
                evidence_snippets=["Language models use search."],
            )
        ],
        [_paper()],
        {},
    )[0]
    assert result["support_status"] == "unsupported"
    assert result["evidence_snippets"] == []

    async def approve_candidate(_llm, _prompt):
        return SimpleNamespace(content='{"verdict": "supported"}')

    monkeypatch.setattr(generator_service, "get_llm", lambda _task: object())
    monkeypatch.setattr(generator_service, "limited_ainvoke", approve_candidate)
    checked = asyncio.run(nli_check_claims([result]))[0]

    assert checked["support_status"] == "supported"
    assert checked["evidence_snippets"] == [_paper().abstract]
    assert "_candidate_passage" not in checked
