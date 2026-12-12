"""BibTeX/RIS export tests — bibliography từ Confirmed Corpus (feedback 02/12)."""

from __future__ import annotations

from src.services.bibtex_service import build_bibtex, build_ris
from src.services.session_store import PaperOut


def _paper(pid="W1", title="RAG study", authors=None, year=2024, venue="NeurIPS", doi="10.1/x"):
    return PaperOut(
        paper_id=pid,
        title=title,
        authors=authors or ["Nguyen A"],
        year=year,
        venue=venue,
        doi=doi,
        abstract="",
        source_type="abstract",
        openalex_url=f"https://openalex.org/{pid}",
    )


class TestBuildBibtex:
    def test_single_entry_complete(self):
        out = build_bibtex([_paper()])
        assert out.startswith("@article{W1,")
        assert "title = {RAG study}" in out
        assert "author = {Nguyen A}" in out
        assert "year = 2024" in out
        assert "journal = {NeurIPS}" in out
        assert "doi = {10.1/x}" in out

    def test_special_chars_escaped(self):
        out = build_bibtex([_paper(title='RAG & hallucination: a "study"')])
        assert r"\&" in out  # & → \& (LaTeX escape)
        assert out.count("{") >= 2  # title bọc ngoặc

    def test_multiple_entries_sorted(self):
        out = build_bibtex(
            [_paper(pid="W2", authors=["Zoe B"], year=2023), _paper(pid="W1", authors=["Adam C"], year=2024)]
        )
        keys = [line.split("{")[1].split(",")[0] for line in out.splitlines() if line.startswith("@article")]
        assert keys == sorted(keys)  # W1, W2 — theo paper_id

    def test_no_authors_fallback_unknown(self):
        """authors rỗng → field author = {Unknown} (không bỏ field, không bịa tên)."""
        p = _paper(authors=[])
        p.authors = []
        out = build_bibtex([p])
        assert "author = {Unknown}" in out

    def test_no_year_field_omitted(self):
        """year None → field year bị bỏ (không ghi 'year = ' rỗng)."""
        p = _paper(year=None)
        p.year = None
        out = build_bibtex([p])
        assert "year" not in out

    def test_empty_corpus(self):
        assert build_bibtex([]) == "\n"


class TestBuildRis:
    def test_single_record(self):
        out = build_ris([_paper()])
        assert "TY  - JOUR" in out
        assert "TI  - RAG study" in out
        assert "AU  - Nguyen A" in out
        assert "ER  - " in out

    def test_multiple_authors(self):
        out = build_ris([_paper(authors=["A", "B"])])
        assert out.count("AU  - ") == 2
