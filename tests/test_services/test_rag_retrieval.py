"""Test keyword_retrieve (RAG tầng 1) — hành vi hiện tại và các lỗi đã biết.

Lỗi đã biết (docs/overview_cuong.md mục 8): stop word tiếng Việt viết không dấu,
không xử lý số nhiều. Các test tương ứng đánh dấu xfail(strict=True): khi sửa
được lỗi, test XPASS sẽ làm CI fail để nhắc bỏ đánh dấu.
"""

import pytest

from src.services.rag_service import EvidenceChunk, keyword_retrieve


def _chunk(cid: str, text: str) -> EvidenceChunk:
    return EvidenceChunk(chunk_id=cid, paper_id="W1", session_id="s", content=text, position=0)


CHUNKS = [
    _chunk("c1", "Retrieval augmented generation significantly reduces hallucination in language models."),
    _chunk("c2", "We evaluate on three public benchmark datasets and report accuracy."),
]


def test_empty_chunks_returns_empty():
    assert keyword_retrieve([], "hallucination") == []


def test_matching_term_ranks_relevant_chunk_first():
    result = keyword_retrieve(CHUNKS, "hallucination")
    assert [c.chunk_id for c, _ in result] == ["c1"]


def test_no_overlap_returns_empty_not_fabricated():
    assert keyword_retrieve(CHUNKS, "quantum entanglement") == []


def test_score_is_overlap_ratio_between_zero_and_one():
    for _, score in keyword_retrieve(CHUNKS, "benchmark datasets accuracy"):
        assert 0 < score <= 1


def test_top_k_limits_results():
    many = [_chunk(f"c{i}", "hallucination reduction method") for i in range(10)]
    assert len(keyword_retrieve(many, "hallucination", top_k=3)) == 3


def test_matching_is_case_insensitive():
    assert keyword_retrieve(CHUNKS, "HALLUCINATION")


def test_vietnamese_question_with_english_term_still_matches():
    assert keyword_retrieve(CHUNKS, "Hallucination là gì?")


def test_pure_vietnamese_question_matches_nothing_on_english_abstract():
    """Ghi lại hành vi hiện tại: không có từ trùng → rỗng (tầng 2/3 của tool xử lý tiếp)."""
    assert keyword_retrieve(CHUNKS, "Những bộ dữ liệu nào được dùng để đánh giá?") == []


@pytest.mark.xfail(strict=True, reason="Lỗi đã biết: không chuẩn hóa số nhiều (ranking_service có xử lý)")
def test_plural_query_matches_singular_text():
    assert keyword_retrieve(CHUNKS, "hallucinations")


@pytest.mark.xfail(strict=True, reason="Lỗi đã biết: stop word tiếng Việt viết không dấu nên 'là/của/và' vẫn thành từ khóa")
def test_vietnamese_stop_words_with_diacritics_are_ignored():
    chunks = [_chunk("c1", "Mô hình là của chúng tôi và đạt kết quả tốt.")]
    # Câu chỉ gồm stop word: không nên khớp gì
    assert keyword_retrieve(chunks, "là của và") == []
