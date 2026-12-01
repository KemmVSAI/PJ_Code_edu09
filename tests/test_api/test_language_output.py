"""Language preference and source translation contracts."""

from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from src.agents.prompts import build_system_prompt
from src.main import app
from src.models.schemas import PaperOut
from src.services import rag_service, screening, session_store, summary_service


def test_vietnamese_prompts_keep_source_evidence_verbatim():
    assert "Write the answer in Vietnamese" in build_system_prompt("vi")
    assert "WRITE THE ANSWER IN VIETNAMESE" in build_system_prompt("vi")
    assert "WRITE EACH FIELD VALUE IN Vietnamese" in summary_service._SUMMARY_PROMPT.format(
        title="T", authors="A", year="2026", venue="V", source_type="abstract",
        abstract="Original English abstract", not_mentioned="Không được đề cập",
        output_language="Vietnamese",
    )
    assert "short rationale in Vietnamese" in screening._SCREENING_PROMPT.format(
        research_question="Q", title="T", authors="A", year="2026", venue="V",
        source_type="abstract", abstract="Original English abstract", output_language="Vietnamese",
    )
    assert "IN {output_language}" in rag_service._RAG_PROMPT


def test_translate_endpoint_preserves_order_and_checks_length(monkeypatch):
    sid = session_store.create_session("Language test", uuid4().hex, "")["session_id"]
    monkeypatch.setattr("src.services.llm.get_llm", lambda task: object())

    async def fake_invoke(_llm, prompt):
        assert "Original English abstract" in prompt
        return SimpleNamespace(content='["Tiêu đề", "Tóm tắt tiếng Việt"]')

    monkeypatch.setattr("src.services.llm.limited_ainvoke", fake_invoke)
    client = TestClient(app)
    response = client.post(
        "/api/v1/translate",
        json={"session_id": sid, "texts": ["Original title", "Original English abstract"]},
    )
    assert response.status_code == 200
    assert response.json() == {"texts": ["Tiêu đề", "Tóm tắt tiếng Việt"]}

    too_long = client.post(
        "/api/v1/translate",
        json={"session_id": sid, "texts": ["x" * 12001]},
    )
    assert too_long.status_code == 422


def test_language_header_allowed_by_cors():
    response = TestClient(app).options(
        "/api/v1/summary",
        headers={
            "Origin": "http://localhost:8080",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "accept-language,authorization,content-type",
        },
    )
    assert response.status_code == 200
    assert "accept-language" in response.headers["access-control-allow-headers"].lower()


def test_vietnamese_summary_language_survives_reload():
    sid = session_store.create_session("Language test", uuid4().hex, "")["session_id"]
    paper = PaperOut(
        paper_id="translation-metadata", title="Original title", authors=["A"], year=2026,
        venue="V", doi="", source_type="metadata_only", abstract="", openalex_url="",
    )
    session_store.upsert_papers(sid, [paper])
    session_store.save_summary(sid, paper.paper_id, summary_service.metadata_only_summary(paper, "vi"))
    restored = session_store.get_summary(sid, paper.paper_id)
    assert restored is not None
    assert restored["language"] == "vi"
    assert restored["fields"]["Methodology"]["value"] == "Không được đề cập trong nguồn hiện có"
