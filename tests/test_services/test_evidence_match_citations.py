"""Evidence-match citation fallback (audit live 05/12 — draft 1237).

Model free thi thoảng bỏ citation_titles lẫn chỉ-dẫn nhúng trong claim_text, nhưng
evidence_snippets là trích dẫn thật từ summary/abstract của paper trong corpus →
fallback resolve về paper đó (không bịa nguồn — snippet có thật trong dữ liệu).
"""

from src.services.generator_service import GeneratedClaim, _resolve_claim_citations
from src.services.session_store import PaperOut


def _paper(pid, title, abstract=""):
    return PaperOut(
        paper_id=pid,
        title=title,
        authors=[],
        year=2024,
        venue="Test Venue",
        source_type="abstract",
        abstract=abstract,
        doi="",
    )


def test_summary_identifies_candidate_but_cannot_verify_without_abstract():
    # Claim không có citation_titles, text không nhắc title, nhưng evidence là
    # trích dẫn thật từ summary của paper → phải resolve được
    papers = [
        _paper("W1", "An Interpretable Machine Learning Model for Sepsis"),
        _paper("W2", "Some Other Paper About unrelated topics"),
    ]
    summaries = {
        "W1": {
            "fields": {
                "Results": {"value": "The model achieved 0.85 AUROC on the test cohort.", "not_mentioned": False}
            }
        },
    }
    claims = [
        GeneratedClaim(
            claim_text="The model achieved strong performance.",
            claim_type="factual",
            citation_titles=[],
            evidence_snippets=["The model achieved 0.85 AUROC on the test cohort."],
        )
    ]
    out = _resolve_claim_citations(claims, papers, summaries)
    assert out[0]["paper_ids"] == ["W1"]
    assert out[0]["support_status"] == "unsupported"
    assert not out[0]["evidence_snippets"]

    papers[0].abstract = summaries["W1"]["fields"]["Results"]["value"]
    verified = _resolve_claim_citations(claims, papers, summaries)
    assert verified[0]["support_status"] == "supported"


def test_evidence_match_abstract_fallback():
    # Evidence từ abstract (khi paper chưa có summary)
    papers = [_paper("W1", "A Study Title Goes Here", abstract="Patients were followed for 48 hours after admission.")]
    claims = [
        GeneratedClaim(
            claim_text="Patients were monitored closely.",
            claim_type="factual",
            citation_titles=[],
            evidence_snippets=["Patients were followed for 48 hours after admission."],
        )
    ]
    out = _resolve_claim_citations(claims, papers, {})
    assert out[0]["paper_ids"] == ["W1"]


def test_evidence_match_no_false_positive():
    # Evidence không khớp bất kỳ paper nào → KHÔNG resolve (giữ unsupported — FR-GEN-03)
    papers = [_paper("W1", "A Study Title Goes Here", abstract="Completely different content here.")]
    claims = [
        GeneratedClaim(
            claim_text="Some claim.",
            claim_type="factual",
            citation_titles=[],
            evidence_snippets=["Evidence from nowhere: quantum blockchain synergy metrics."],
        )
    ]
    out = _resolve_claim_citations(claims, papers, {})
    assert out[0]["paper_ids"] == []
    assert out[0]["support_status"] == "unsupported"


def test_evidence_match_skipped_when_citation_present():
    # Có citation hợp lệ rồi → fallback không chạy (giữ nguyên nguồn được chỉ định)
    papers = [_paper("W1", "A Study Title Goes Here"), _paper("W2", "Another Study Title Here")]
    summaries = {
        "W2": {"fields": {"Results": {"value": "Alpha beta gamma delta evidence text.", "not_mentioned": False}}}
    }
    claims = [
        GeneratedClaim(
            claim_text="Alpha beta gamma result.",
            claim_type="factual",
            citation_titles=["Another Study Title Here"],
            evidence_snippets=["Alpha beta gamma delta evidence text."],
        )
    ]
    out = _resolve_claim_citations(claims, papers, summaries)
    assert out[0]["paper_ids"] == ["W2"]
