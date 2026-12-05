"""Gap-note negative claim tests — user report 05/12 (FB-16).

Claim phủ định tuyệt đối ("no paper covers X") không thể verify bằng evidence
verbatim → có citation → gap_note + partially_supported (không chặn export);
không citation → giữ unsupported (FR-APR-09); NLI bỏ qua gap_note.
"""

from __future__ import annotations

import asyncio

from src.services.generator_service import _apply_gap_note_to_negative_claims, nli_check_claims


def _claim(text, pids=("W1",), status="supported", ctype="factual"):
    return {
        "claim_text": text,
        "claim_type": ctype,
        "paper_ids": list(pids),
        "evidence_snippets": ["The study reports the model achieves 0.85 AUROC."],
        "support_status": status,
    }


def test_negative_with_citation_becomes_gap_note():
    claims = [_claim("The reviewed literature does not mention model interpretability.")]
    out = _apply_gap_note_to_negative_claims(claims)
    assert out[0]["claim_type"] == "gap_note"
    assert out[0]["support_status"] == "partially_supported"
    assert "nli_note" in out[0]


def test_negative_without_citation_stays_unsupported():
    # FR-APR-09: không có nguồn thì không vào nội dung duyệt — gap-note không cứu
    claims = [_claim("No paper covers explainability.", pids=(), status="unsupported")]
    out = _apply_gap_note_to_negative_claims(claims)
    assert out[0]["support_status"] == "unsupported"
    assert out[0]["claim_type"] != "gap_note"


def test_vietnamese_negative_claim_detected():
    claims = [_claim("Các tài liệu đều không đề cập đến khả năng giải thích mô hình.")]
    out = _apply_gap_note_to_negative_claims(claims)
    assert out[0]["claim_type"] == "gap_note"


def test_positive_claim_untouched():
    claims = [_claim("RAG reduces hallucination by retrieving context.")]
    out = _apply_gap_note_to_negative_claims(claims)
    assert out[0]["claim_type"] == "factual"
    assert out[0]["support_status"] == "supported"
    assert "nli_note" not in out[0]


def test_positive_with_negation_word_not_false_positive():
    # "does not use external knowledge" là mô tả phương pháp (claim dương về thuộc tính),
    # không phải claim phủ định phạm vi corpus
    claims = [_claim("The proposed method does not use external knowledge at inference.")]
    out = _apply_gap_note_to_negative_claims(claims)
    assert out[0]["claim_type"] == "factual"


def test_gap_note_idempotent():
    claims = [_claim("The reviewed literature does not mention interpretability.")]
    first = _apply_gap_note_to_negative_claims(claims)
    second = _apply_gap_note_to_negative_claims(first)
    assert second[0]["claim_type"] == "gap_note"
    assert second[0]["support_status"] == "partially_supported"


class _FakeJudge:
    """Fake judge trả verdict cố định (verdict capture bằng closure — self
    của FakeLLM không có thuộc tính verdict)."""

    def __init__(self, verdict):
        self.verdict = verdict

    def __call__(self, monkeypatch):
        verdict = self.verdict

        class FakeLLM:
            async def ainvoke(self, prompt):
                class R:
                    # Dùng concat để tránh .format va chạm với brace của JSON
                    content = '{"verdict": "' + verdict + '", "reason": "t"}'

                return R()

        import src.services.generator_service as gs

        monkeypatch.setattr(gs, "get_llm", lambda _t: FakeLLM())

        async def fake_limited(llm, prompt):
            return await llm.ainvoke(prompt)

        monkeypatch.setattr(gs, "limited_ainvoke", fake_limited)


def test_nli_skips_gap_note(monkeypatch):
    # gap_note KHÔNG được NLI chấm lại — grade giữ nguyên kể cả khi judge trả contradicted
    _FakeJudge("contradicted")(monkeypatch)
    claims = [
        {
            "claim_text": "The reviewed literature does not mention interpretability.",
            "claim_type": "gap_note",
            "paper_ids": ["W1"],
            "evidence_snippets": ["quote verbatim"],
            "support_status": "partially_supported",
            "nli_note": "Research gap — ...",
        },
        _claim("Normal claim supported by evidence."),  # control: vẫn được chấm
    ]
    out = asyncio.run(nli_check_claims(claims))
    assert out[0]["support_status"] == "partially_supported"  # gap_note không đổi
    assert out[0]["nli_note"].startswith("Research gap")
    assert out[1]["support_status"] == "unsupported"  # control bị contradicted
