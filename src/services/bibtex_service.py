"""BibTeX / RIS export — bibliography từ Confirmed Corpus (feedback 02/12:
academic user cần nạp papers vào Zotero/Mendeley; Perplexity không có).

- BibTeX: chuẩn @article{key, ...} — key từ OpenAlex ID (ổn định, unique).
- RIS: chuẩn TY - JOUR / ER — nạp được vào hầu hết reference managers.
- Escape: các ký tự đặc biệt BibTeX ({, }, &) bọc trong ngoặc kép an toàn.
- Không gọi LLM, deterministic — cùng corpus cho cùng output.
"""

from __future__ import annotations

import re

from src.services.session_store import PaperOut


def _bibtex_key(paper: PaperOut, index: int) -> str:
    """Key ổn định — paper_id (OpenAlex ID unique, không phụ thuộc thứ tự
    author format tiếng Việt: "Nguyen A" → parts[-1] = 'A' sai surname)."""
    base = paper.paper_id or f"ref{index}"
    return re.sub(r"[^A-Za-z0-9]", "", base) or f"ref{index}"


def _bibtex_escape(text: str) -> str:
    """Escape các ký tự phá vỡ entry BibTeX (ngoặc nhọn, ampersand)."""
    return text.replace("\\", "").replace("{", "(").replace("}", ")").replace("&", "\\&")


def build_bibtex(papers: list[PaperOut]) -> str:
    """Corpus papers → chuỗi BibTeX hoàn chỉnh, sắp theo key (ổn định)."""
    entries: list[tuple[str, str]] = []
    for i, paper in enumerate(papers, start=1):
        key = _bibtex_key(paper, i)
        # & trong LaTeX/BibTeX cần escape (dấu đặc biệt bảng alignment)
        fields = [
            ("title", "{" + paper.title.replace("&", r"\&") + "}"),
            ("author", " and ".join("{" + a.replace("&", r"\&") + "}" for a in paper.authors) or "{Unknown}"),
            ("year", str(paper.year or "")),
            ("journal", "{" + paper.venue.replace("&", r"\&") + "}" if paper.venue else ""),
            ("doi", f"{{{_bibtex_escape(paper.doi)}}}" if paper.doi else ""),
            (
                "url",
                f"{{https://doi.org/{_bibtex_escape(paper.doi)}}}"
                if paper.doi
                else ("{" + _bibtex_escape(paper.openalex_url) + "}" if paper.openalex_url else ""),
            ),
        ]
        body = ",\n  ".join(f"{name} = {value}" for name, value in fields if value)
        entries.append((key, f"@article{{{key},\n  {body}\n}}"))
    entries.sort(key=lambda e: e[0])
    parts = [entry for _key, entry in entries]
    return "\n\n".join(parts) + "\n"


def build_ris(papers: list[PaperOut]) -> str:
    """Corpus papers → chuỗi RIS (TY - JOUR ... ER)."""
    lines: list[str] = []
    for paper in papers:
        lines.append("TY  - JOUR")
        lines.append(f"TI  - {paper.title}")
        for author in paper.authors:
            lines.append(f"AU  - {author}")
        if paper.year:
            lines.append(f"PY  - {paper.year}")
        if paper.venue:
            lines.append(f"JO  - {paper.venue}")
        if paper.doi:
            lines.append(f"DO  - {paper.doi}")
        lines.append(f"UR  - {paper.openalex_url}")
        lines.append("ER  - ")
        lines.append("")
    return "\n".join(lines)
