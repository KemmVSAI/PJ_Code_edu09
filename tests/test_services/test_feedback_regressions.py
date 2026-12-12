import io
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from docx import Document
from pydantic import ValidationError

from src.models.schemas import PaperOut, SearchRequest
from src.services import docx_service, openalex, rag_service, ranking_service, summary_service


def test_year_bounds():
    args = {"session_id": "s", "query": "chest x-ray"}
    with pytest.raises(ValidationError):
        SearchRequest(**args, year_from=2025, year_to=2020)
    assert SearchRequest(**args, year_from=2025, year_to=2025)
    assert SearchRequest(**args, year_to=2020)


@pytest.mark.asyncio
async def test_openalex_backoff_cache_and_redaction(monkeypatch):
    monkeypatch.delenv("OPENALEX_MOCK", raising=False)
    monkeypatch.setattr(openalex, "_search_cache", openalex.OrderedDict())
    monkeypatch.setattr(openalex, "_work_cache", openalex.OrderedDict())
    sleep = AsyncMock()
    monkeypatch.setattr(openalex.asyncio, "sleep", sleep)
    requests = []

    def response(request):
        requests.append(request)
        if len(requests) == 2:
            return httpx.Response(200, json={"results": [{"id": "https://openalex.org/W15", "display_name": "RAG"}]})
        return httpx.Response(429, text="private@example.com")

    client = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client(transport=httpx.MockTransport(response)))
    papers, total = await openalex.search("RAG", year_from=2020)
    assert total == 1
    papers[0].title = "modified"
    assert (await openalex.search("RAG", year_from=2020))[0][0].title == "RAG"
    assert (await openalex.get_by_id("W15")).title == "RAG"
    assert len(requests) == 2
    with pytest.raises(openalex.OpenAlexError) as exc:
        await openalex.search("RAG", year_from=2021)
    assert len(requests) == 5
    assert [call.args[0] for call in sleep.await_args_list] == [1, 1, 2]
    assert "@" not in str(exc.value) and "https" not in str(exc.value)


def test_retrieval_covers_distinct_studies_in_vietnamese():
    chunks = [
        rag_service.EvidenceChunk(f"W{i}_c{j}", f"W{i}", "s", "We enrolled 90 patients.", j)
        for i in range(7)
        for j in range(3)
    ]
    hits = rag_service.keyword_retrieve(chunks, "Cỡ mẫu của các nghiên cứu?", top_k=7)
    assert len({chunk.paper_id for chunk, _ in hits}) == 7


def test_no_automatic_methodology_bonus_without_abstract():
    papers = [{"paper_id": "W1", "title": "safety", "year": 2026, "abstract": ""}]
    result = ranking_service.rank_papers("safety", papers)[0]
    assert result.total_score <= 100 * (1 - ranking_service.DEFAULT_WEIGHTS["methodology"])
    assert "metadata_only" in result.explanation


@pytest.mark.asyncio
async def test_provenance_only_accepts_original_words(monkeypatch):
    quote = "The experiment involved 25 participants."
    paper = PaperOut(paper_id="W1", title="Study", source_type="abstract", abstract=quote)
    fields = {
        name: {
            "value": "Có 25 người.",
            "not_mentioned": False,
            "provenance": "abstract",
            "source_quote": quote if name == "results" else "A fabricated translation.",
        }
        for name in ("research_objective", "methodology", "dataset", "results", "limitations")
    }
    monkeypatch.setattr(summary_service, "get_llm", lambda *_: None)
    monkeypatch.setattr(
        summary_service, "limited_ainvoke", AsyncMock(return_value=SimpleNamespace(content=json.dumps(fields)))
    )
    result = await summary_service.summarize_paper(paper, "vi")
    assert result["fields"]["Results"]["source_quote"] == quote
    assert not result["fields"]["Dataset"]["source_quote"]


@pytest.mark.parametrize(("style", "marker"), [("apa", "(2025)"), ("ieee", "[1] A"), ("bibtex", "@article{")])
def test_docx_reference_formats(style, marker):
    paper = PaperOut(paper_id="W1", title="Example", authors=["A"], year=2025, source_type="abstract")
    output = docx_service.build_docx(
        "Question", {"content": "Approved text"}, {"W1": paper.model_dump()}, reference_format=style
    )
    paragraphs = [p.text for p in Document(io.BytesIO(output)).paragraphs]
    assert "Approved text" in paragraphs
    assert marker in paragraphs[-1]


def test_compare_studies_uses_multiple_abstracts_even_when_only_one_says_studies():
    chunks = [
        rag_service.EvidenceChunk(f"W{i}_c1", f"W{i}", "s", text, 0)
        for i, text in enumerate(["Prior studies.", "Data from surveys.", "A controlled trial."])
    ]
    assert len(rag_service.keyword_retrieve(chunks, "compare studies")) == 3


def test_invalid_reference_cannot_be_rescued_by_a_matching_quote():
    from src.services.generator_service import GeneratedClaim, _resolve_claim_citations

    quote = "The experiment involved 25 participants."
    paper = PaperOut(paper_id="W1", title="Study", source_type="abstract", abstract=quote)
    claim = GeneratedClaim(claim_text="25 participants [P99]", claim_type="factual", evidence_snippets=[quote])
    result = _resolve_claim_citations([claim], [paper], {})[0]
    assert result["support_status"] == "unsupported"
    assert not result.get("_candidate_passage")


@pytest.mark.asyncio
async def test_compare_draft_retries_single_source_with_original_abstracts(monkeypatch):
    from src.services import generator_service

    papers = [
        PaperOut(
            paper_id=f"W{i}", title=f"Study {i}", abstract=f"We recruited {i} participants.", source_type="abstract"
        )
        for i in (1, 2)
    ]

    def response(count):
        claims = [
            {
                "claim_text": f"Study [P{i}] included {i} participants.",
                "claim_type": "factual",
                "citation_titles": [p.title],
                "evidence_snippets": [p.abstract],
            }
            for i, p in enumerate(papers[:count], 1)
        ]
        return SimpleNamespace(content=json.dumps({"draft_markdown": "Study results.", "claims": claims}))

    invoke = AsyncMock(side_effect=[response(1), response(2)])
    monkeypatch.setattr(generator_service, "get_llm", lambda *_: None)
    monkeypatch.setattr(generator_service, "limited_ainvoke", invoke)
    monkeypatch.setattr(generator_service, "nli_check_claims", AsyncMock(side_effect=lambda claims: claims))
    result = await generator_service.generate_draft("compare studies", papers, {})
    assert invoke.await_count == 2
    assert all(p.abstract in invoke.await_args_list[0].args[1] for p in papers)
    assert [c["paper_ids"] for c in result["claims"]] == [["W1"], ["W2"]]
