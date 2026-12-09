"""Paper Ranking Engine tests — công thức, trọng số, missing-data, không điểm giả.

Chạy: pytest tests/test_services/test_ranking.py -v (không cần API key — deterministic).
"""

from __future__ import annotations

import pytest

from src.services.ranking_service import (
    BM25,
    DEFAULT_WEIGHTS,
    TfidfIndex,
    methodology_score,
    rank_papers,
    recency_score,
)

RQ = "techniques for mitigating hallucination in retrieval-augmented generation"

PAPER_ON_TOPIC = {
    "paper_id": "W1",
    "title": "Adaptive RAG for hallucination mitigation",
    "abstract": (
        "We propose an adaptive retrieval-augmented generation framework that "
        "mitigates hallucination in LLMs through retrieval consistency. Experiments "
        "on RAGTruth benchmark show 18% hallucination reduction."
    ),
    "year": 2025,
}
PAPER_OFF_TOPIC = {
    "paper_id": "W2",
    "title": "Deep learning for protein folding",
    "abstract": "We study protein structure prediction using transformer models.",
    "year": 2016,
}
PAPER_META_ONLY = {
    "paper_id": "W3",
    "title": "Some metadata-only paper",
    "abstract": "",
    "year": 2020,
}


class TestRecency:
    def test_current_year_is_100(self):
        assert recency_score(2026) == 100.0

    def test_half_life_5_years(self):
        assert recency_score(2021) == 50.0
        assert recency_score(2016) == 25.0

    def test_older_is_lower_but_positive(self):
        assert 0 < recency_score(2000) < 25.0

    def test_no_year_returns_none_not_zero(self):
        assert recency_score(None) is None

    def test_future_year_clamped_to_100(self):
        assert recency_score(2030) == 100.0


class TestSemantic:
    def test_on_topic_beats_off_topic(self):
        docs = [
            PAPER_ON_TOPIC["title"] + " " + PAPER_ON_TOPIC["abstract"],
            PAPER_OFF_TOPIC["title"] + " " + PAPER_OFF_TOPIC["abstract"],
        ]
        idx = TfidfIndex(docs)
        s_on = idx.similarity(RQ, 0)
        s_off = idx.similarity(RQ, 1)
        assert s_on > s_off

    def test_empty_doc_returns_zero_similarity_not_crash(self):
        idx = TfidfIndex([PAPER_ON_TOPIC["title"] + " " + PAPER_ON_TOPIC["abstract"], ""])
        assert idx.similarity(RQ, 1) == 0.0

    def test_monotonic(self):
        """Chuẩn hoá cosine/0.6 phải giữ nguyên thứ tự tuyệt đối."""
        docs = [
            "RAG hallucination mitigation retrieval augmented generation techniques",
            "RAG hallucination evaluation benchmarks",
            "Unrelated protein folding study",
        ]
        idx = TfidfIndex(docs)
        sims = [idx.similarity(RQ, i) for i in range(3)]
        assert sims[0] > sims[1] > sims[2]


class TestKeyword:
    def test_bm25_ranks_term_matches(self):
        docs = [
            PAPER_ON_TOPIC["title"] + " " + PAPER_ON_TOPIC["abstract"],
            PAPER_OFF_TOPIC["title"] + " " + PAPER_OFF_TOPIC["abstract"],
        ]
        bm = BM25(docs)
        assert bm.score(RQ, 0) > bm.score(RQ, 1)

    def test_empty_doc_zero(self):
        bm = BM25(["some text", ""])
        assert bm.score(RQ, 1) == 0.0


class TestMethodology:
    def test_rq_without_method_requirement_scores_100(self):
        """RQ không đòi phương pháp (chỉ nêu chủ đề) → không phạt paper."""
        rq_topic_only = "papers about protein folding in membrane biology"
        assert methodology_score(rq_topic_only, "any abstract text here") == 100.0

    def test_rq_with_techniques_requirement_counts_signals(self):
        """RQ hỏi 'techniques for X' → đòi paper nêu technique → chấm tín hiệu."""
        rq = RQ  # "techniques for mitigating hallucination..."
        high = methodology_score(rq, "We propose a framework with experiments on benchmarks and ablation.")
        low = methodology_score(rq, "A philosophical position paper without experiments.")
        assert high > low

    def test_no_abstract_returns_none(self):
        assert methodology_score(RQ, "") is None


class TestRankPapers:
    def test_sorted_descending(self):
        ranked = rank_papers(RQ, [PAPER_OFF_TOPIC, PAPER_ON_TOPIC, PAPER_META_ONLY])
        scores = [r.total_score for r in ranked]
        assert scores == sorted([s for s in scores if s is not None], reverse=True) + [s for s in scores if s is None]

    def test_on_topic_outranks_off_topic(self):
        ranked = rank_papers(RQ, [PAPER_OFF_TOPIC, PAPER_ON_TOPIC])
        assert ranked[0].paper_id == "W1"

    def test_meta_only_no_fabricated_semantic(self):
        """Metadata-only: methodology=None (không abstract); recency vẫn tính được
        từ year=2020; semantic/keyword tính từ title (title là text thật).
        Không thành phần nào bịa."""
        ranked = rank_papers(RQ, [PAPER_META_ONLY])
        r = ranked[0]
        assert r.data_complete is False
        assert "methodology" in r.missing
        assert r.components["methodology"] is None
        # recency có year → tính được, KHÔNG bị coi là missing
        assert "recency" not in r.missing
        assert r.components["recency"] is not None

    def test_no_text_at_all_total_none(self):
        """Paper không title không abstract → total=None, không điểm giả."""
        ranked = rank_papers(RQ, [{"paper_id": "W9", "title": "", "abstract": "", "year": None}])
        assert ranked[0].total_score is None
        assert ranked[0].data_complete is False

    def test_weights_normalized(self):
        """Tổng trọng số ≠ 1 → chuẩn hoá, kết quả như tỉ lệ tương ứng."""
        ranked = rank_papers(
            RQ,
            [PAPER_ON_TOPIC],
            weights={"semantic": 45, "keyword": 25, "methodology": 20, "recency": 10},
        )
        r = ranked[0]
        assert abs(sum(r.component_weights_applied.values()) - 1.0) < 1e-6

    def test_weight_redistribution_on_missing(self):
        """Thiếu recency → trọng số của recency dồn về các tiêu chí còn lại."""
        no_year = {**PAPER_ON_TOPIC, "year": None}
        ranked = rank_papers(RQ, [no_year])
        r = ranked[0]
        applied = r.component_weights_applied
        assert applied["recency"] == 0.0
        assert abs(sum(applied.values()) - 1.0) < 1e-6
        assert applied["semantic"] > DEFAULT_WEIGHTS["semantic"]  # được cộng thêm

    def test_custom_weights_change_order(self):
        """Đổi trọng số phải có thể đổi thứ tự (task 1.5)."""
        a = {
            "paper_id": "A",
            "title": "RAG hallucination mitigation 2026 breakthrough",
            "abstract": "Novel mitigation framework.",
            "year": 2026,
        }
        b = {
            "paper_id": "B",
            "title": "Comprehensive 2015 RAG hallucination survey with many techniques and experiments",
            "abstract": "A survey of mitigation techniques with extensive experiments and benchmarks on datasets.",
            "year": 2015,
        }
        by_recency = rank_papers(
            RQ, [a, b], weights={"semantic": 0.1, "keyword": 0.1, "methodology": 0.1, "recency": 0.7}
        )
        by_semantic = rank_papers(
            RQ, [a, b], weights={"semantic": 0.7, "keyword": 0.1, "methodology": 0.1, "recency": 0.1}
        )
        # paper B cũ nhưng nhiều tín hiệu → recency-heavy: A lên đầu; semantic-heavy: B hơn
        assert by_recency[0].paper_id == "A"
        assert by_semantic[0].paper_id == "B"

    def test_zero_total_weight_raises(self):
        with pytest.raises(ValueError):
            rank_papers(RQ, [PAPER_ON_TOPIC], weights={"semantic": 0, "keyword": 0, "methodology": 0, "recency": 0})

    def test_explanation_mentions_unavailable(self):
        ranked = rank_papers(RQ, [PAPER_META_ONLY])
        assert "unavailable" in ranked[0].explanation

    def test_same_paper_different_rq_different_ranking(self):
        """RQ khác nhau cho kết quả phù hợp khác nhau (task: RQ khác → ranking khác)."""
        ranked_rag = rank_papers("RAG hallucination mitigation", [PAPER_ON_TOPIC, PAPER_OFF_TOPIC])
        ranked_protein = rank_papers("protein structure prediction methods", [PAPER_ON_TOPIC, PAPER_OFF_TOPIC])
        assert ranked_rag[0].paper_id == "W1"
        assert ranked_protein[0].paper_id == "W2"


class TestEdgeCases:
    """Edge cases vòng kiểm thử 2: tie, empty, weight âm, tie-break ổn định."""

    def test_bm25_all_same_scores(self):
        """Query không khớp gì → mọi paper 0 (min-max hi-lo bằng 0 → 0.0)."""
        from src.services.ranking_service import keyword_scores

        ks = keyword_scores("quantum blockchain entropy", ["paper alpha about cats", "paper beta about dogs"])
        assert ks == [0.0, 0.0]

    def test_bm25_identical_texts(self):
        from src.services.ranking_service import keyword_scores

        ks = keyword_scores("anything", ["identical text", "identical text"])
        assert ks == [0.0, 0.0]

    def test_tfidf_empty_batch(self):
        from src.services.ranking_service import TfidfIndex

        idx = TfidfIndex([])
        assert idx._vectors == []

    def test_tfidf_empty_text(self):
        from src.services.ranking_service import TfidfIndex

        idx = TfidfIndex(["", ""])
        assert idx.similarity("query", 0) == 0.0

    def test_tfidf_stopwords_only_vocabulary(self):
        """Docs chỉ toàn stop-words → vector rỗng → similarity 0, không crash."""
        from src.services.ranking_service import TfidfIndex

        idx = TfidfIndex(["the a an of to", "and or but"])
        assert idx.similarity("anything", 0) == 0.0

    def test_negative_weight_raises(self):
        with pytest.raises(ValueError, match="không được âm"):
            rank_papers(
                RQ, [PAPER_ON_TOPIC], weights={"semantic": -0.5, "keyword": 0.5, "methodology": 0.5, "recency": 0.5}
            )

    def test_tie_break_stable_regardless_of_input_order(self):
        """2 paper cùng điểm → thứ tự theo paper_id, bất kể thứ tự input."""
        p1 = {
            "paper_id": "T1",
            "title": "RAG hallucination mitigation",
            "abstract": "mitigation framework",
            "year": 2025,
        }
        p2 = {
            "paper_id": "T2",
            "title": "RAG hallucination mitigation",
            "abstract": "mitigation framework",
            "year": 2025,
        }
        r1 = rank_papers(RQ, [p1, p2])
        r2 = rank_papers(RQ, [p2, p1])
        assert [x.paper_id for x in r1] == [x.paper_id for x in r2] == ["T1", "T2"]

    def test_score_clamped_to_0_100(self):
        """Mọi total_score phải nằm trong [0, 100]."""
        ranked = rank_papers(RQ, [PAPER_ON_TOPIC, PAPER_OFF_TOPIC, PAPER_META_ONLY])
        for r in ranked:
            if r.total_score is not None:
                assert 0.0 <= r.total_score <= 100.0

    def test_ranking_recomputed_on_input_change(self):
        """Đổi RQ hoặc paper → kết quả khác; ranking là pure function (không cache)."""
        p1 = {
            "paper_id": "A",
            "title": "RAG hallucination mitigation framework",
            "abstract": "mitigation experiments",
            "year": 2025,
        }
        rq_a = rank_papers("RAG hallucination", [p1])
        rq_b = rank_papers("protein folding", [p1])
        assert rq_a[0].total_score != rq_b[0].total_score
