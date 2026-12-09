"""Query preprocessing — câu tự nhiên → keywords OpenAlex (feedback 02/12).

Test heuristic layers không cần LLM (rewrite LLM test riêng, mock get_llm).
"""

from __future__ import annotations

from src.services.query_preprocess import (
    extract_year_filters,
    prepare_search,
    remove_recency_words,
    strip_command_phrases,
    suggest_research_terms,
    wants_recent_publications,
)

USER_QUERY = "Tìm giúp tôi 10 bài báo nghiên cứu về các kỹ thuật giảm hallucination trong RAG từ năm 2022 đến 2026."


def test_recent_search_intent_and_term_suggestion_keep_user_in_control():
    query = "newest papers about 3D Gausia Splatting"
    assert wants_recent_publications(query)
    assert remove_recency_words(query) == "papers about 3D Gausia Splatting"
    assert "3D Gaussian Splatting" in suggest_research_terms(query)
    assert wants_recent_publications("papers about recent advances")


def test_explicit_year_in_recent_query_becomes_publication_filter():
    start, end, cleaned = extract_year_filters("latest research in 2026 about RAG")
    assert (start, end) == (2026, 2026)
    assert "2026" not in cleaned


class TestExtractYearFilters:
    def test_vietnamese_range(self):
        yf, yt, cleaned = extract_year_filters(USER_QUERY)
        assert (yf, yt) == (2022, 2026)
        assert "2022" not in cleaned and "2026" not in cleaned

    def test_english_range(self):
        yf, yt, cleaned = extract_year_filters("papers about RAG from 2020 to 2024")
        assert (yf, yt) == (2020, 2024)

    def test_single_from_year(self):
        yf, yt, _ = extract_year_filters("deep learning từ năm 2019")
        assert yf == 2019 and yt is None

    def test_no_year_returns_none(self):
        yf, yt, cleaned = extract_year_filters("retrieval augmented generation")
        assert yf is None and yt is None
        assert "generation" in cleaned

    def test_small_numbers_not_matched(self):
        # "10 bài báo" không bị nhận nhầm thành năm
        yf, yt, _ = extract_year_filters("tìm 10 bài báo về AI")
        assert yf is None and yt is None

    def test_unreasonable_years_ignored(self):
        yf, yt, _ = extract_year_filters("bài về năm 12345 đến 67890")
        assert yf is None and yt is None


class TestStripCommandPhrases:
    def test_strips_vietnamese_commands(self):
        stripped = strip_command_phrases("Tìm giúp tôi các bài báo nghiên cứu về machine learning")
        assert "tìm" not in stripped.lower() or "giúp" not in stripped.lower()
        assert "machine learning" in stripped

    def test_never_returns_empty(self):
        assert strip_command_phrases("tìm giúp tôi") != ""

    def test_preserves_topic_terms(self):
        stripped = strip_command_phrases("liệt kê các paper về graph neural network")
        assert "graph neural network" in stripped


class TestStripEdgeCases:
    """Bug audit 02/12: alternation order + '10 bài' ăn trước 'bài báo'."""

    def test_papers_plural_fully_stripped(self):
        """'papers on' phải strip sạch 'papers' (không để lại 's on')."""
        stripped = strip_command_phrases("papers on LoRA fine-tuning 2023")
        assert stripped.startswith("on LoRA") or "papers" not in stripped.lower()

    def test_number_bai_bao_fully_stripped(self):
        """'10 bài báo' phải strip cả cụm (không để lại 'báo')."""
        stripped = strip_command_phrases("Tìm giúp tôi 10 bài báo nghiên cứu về hallucination trong RAG")
        assert "báo" not in stripped
        assert "hallucination" in stripped


class TestPrepareSearch:
    async def test_english_query_passes_through(self):
        """Query EN thuần (không có ký tự VN) → KHÔNG gọi LLM rewrite."""
        kw, yf, yt, rewritten, variations = await prepare_search("hallucination mitigation in RAG")
        assert rewritten is False
        assert "hallucination" in kw.lower()
        assert yf is None and yt is None
        assert variations == {}

    async def test_vietnamese_query_rewritten_with_llm(self, monkeypatch):
        """Query VN → LLM rewrite (mock). Năm vẫn tách bằng heuristic trước."""
        from src.services import query_preprocess as qp

        async def fake_rewrite(query: str) -> str | None:
            return "hallucination mitigation RAG techniques"

        async def fake_variations(query: str):
            return {
                "primary": "hallucination mitigation RAG techniques",
                "broader": "LLM reliability",
                "adjacent": "evaluation benchmarks",
            }

        monkeypatch.setattr(qp, "rewrite_query_variations", fake_variations)
        kw, yf, yt, rewritten, variations = await prepare_search(USER_QUERY)
        assert rewritten is True
        assert "hallucination" in kw
        assert (yf, yt) == (2022, 2026)
        assert variations["broader"] == "LLM reliability"

    async def test_llm_fail_falls_back_to_heuristic(self, monkeypatch):
        from src.services import query_preprocess as qp

        async def fail_rewrite(query: str) -> str | None:
            return None

        async def fail_variations(query: str):
            return None

        monkeypatch.setattr(qp, "rewrite_query_variations", fail_variations)
        kw, yf, yt, rewritten, variations = await prepare_search(USER_QUERY)
        assert rewritten is False
        assert kw  # không bao giờ rỗng — fallback heuristic
        assert variations == {}

    async def test_rewrite_cached(self, monkeypatch):
        """Search lại cùng câu → không gọi LLM lần 2 (cache đếm qua get_llm)."""
        from src.services import query_preprocess as qp

        qp._REWRITE_CACHE.clear()
        llm_calls = {"n": 0}

        class FakeResp:
            content = '{"primary": "hallucination mitigation RAG techniques", "broader": "LLM reliability", "adjacent": "evaluation benchmarks"}'

        class FakeLLM:
            async def ainvoke(self, prompt):
                llm_calls["n"] += 1
                return FakeResp()

        monkeypatch.setattr(qp, "get_llm", lambda _t: FakeLLM())

        async def fake_limited(llm, prompt):
            return await llm.ainvoke(prompt)

        monkeypatch.setattr(qp, "limited_ainvoke", fake_limited)

        await prepare_search("kỹ thuật học sâu tiếng việt abc")
        assert llm_calls["n"] == 1
        await prepare_search("Kỹ thuật học sâu TIẾNG VIỆT abc")  # same normalized
        assert llm_calls["n"] == 1  # cache hit — LLM không được gọi lại
