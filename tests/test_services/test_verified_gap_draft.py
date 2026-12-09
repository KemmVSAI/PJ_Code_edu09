"""Only reviewed, bounded gap findings enter generated drafts."""

import asyncio
import json

from src.models.schemas import PaperOut
from src.services import generator_service


def _generate(monkeypatch, markdown, gaps):
    class FakeResponse:
        content = json.dumps({"title": "Review", "draft_markdown": markdown, "claims": []})

    async def fake_invoke(_llm, _prompt):
        return FakeResponse()

    monkeypatch.setattr(generator_service, "get_llm", lambda _purpose: object())
    monkeypatch.setattr(generator_service, "limited_ainvoke", fake_invoke)
    paper = PaperOut(paper_id="W1", title="Study", abstract="A study.", source_type="abstract")
    return asyncio.run(generator_service.generate_draft("Question", [paper], {}, "en", gaps))


def test_unverified_gap_statement_rejected(monkeypatch):
    result = _generate(monkeypatch, "Research gap: no paper addresses X.", [])
    assert result["generation_status"] == "failed"
    assert "unverified research-gap" in result["generation_error"]


def test_finalized_bounded_gap_appended_with_scope(monkeypatch):
    result = _generate(
        monkeypatch,
        "The paper reports a method [P1].",
        [
            {"gap_id": 9, "hypothesis": "Possible gap in Vietnamese schools"},
        ],
    )
    assert result["generation_status"] == "completed"
    assert "Gap #9" in result["draft_markdown"]
    assert "does not establish absence across the field" in result["draft_markdown"]
