"""OpenAlex connector — nguồn học thuật duy nhất của MVP (PRD v1.1 mục 8/11.2).

Chuẩn hóa PaperOut theo FR-SRCH-01/02/06:
- Trả title, authors, year, venue, DOI, OpenAlex ID, abstract.
- Không có abstract → source_type = metadata_only; có → abstract.
- Lỗi/timeout không bao giờ trả kết quả dở như hoàn chỉnh: raise → route
  chuyển thành SearchResponse.error với retry (FR-SRCH-05).

Mock-first: LIVEMOCK qua biến môi trường OPENALEX_MOCK=true dùng để test
UI/flow không cần network; default là gọi API thật (open, không cần key).
"""

from __future__ import annotations

import os
from typing import Any

import httpx

from src.models.schemas import PaperOut
from src.services.venue_quality import lookup_open_access, lookup_venue

# Base URL cấu hình được qua env — phục vụ fault-injection test (MT-05):
# trỏ OPENALEX_BASE_URL tới server chết để mô phỏng OpenAlex down mà không
# phải chặn network thật. Mặc định giữ nguyên URL production.
_OPENALEX_BASE = os.getenv("OPENALEX_BASE_URL", "https://api.openalex.org/works")
_TIMEOUT_S = 15.0
_RECONSTRUCT_ABSTRACT = "abstract_inverted_index"


class OpenAlexError(Exception):
    """OpenAlex lỗi/timeout — route chuyển thành error + retry, không trả kết quả dở."""


def _reconstruct_abstract(inverted: dict[str, list[int]] | None) -> str:
    """OpenAlex lưu abstract dạng inverted index → dựng lại text nguyên văn."""
    if not inverted:
        return ""
    positions: dict[int, str] = {}
    for word, idxs in inverted.items():
        for i in idxs:
            positions[i] = word
    return " ".join(positions[i] for i in sorted(positions))


def _normalize_work(work: dict[str, Any]) -> PaperOut:
    """work JSON của OpenAlex → PaperOut chuẩn hóa (mock-safe, thiếu trường không crash)."""
    abstract = _reconstruct_abstract(work.get(_RECONSTRUCT_ABSTRACT)) or str(work.get("abstract") or "")
    venue = ""
    primary = work.get("primary_location") or {}
    source = primary.get("source") or {}
    venue = str(source.get("display_name") or "")
    # Open access + hạng venue (mentor 25/11): oa_status nằm trên work;
    # hạng venue tra bảng tĩnh (CORE cho hội nghị, SJR cho tạp chí).
    oa = work.get("open_access") or {}
    open_access = lookup_open_access(oa.get("oa_status"), oa.get("is_oa"))
    venue_quality = lookup_venue(venue)
    # Nguồn toàn văn (yêu cầu PDF 29/11): PASS-THROUGH từ OpenAlex — không tự
    # tạo URL. best_oa_location.pdf_url là PDF do OpenAlex index từ publisher/
    # repository; landing_page_url là trang nguồn. Không có → rỗng (FE không
    # hiển thị nút PDF giả). Tôn trọng license: chỉ dẫn hướng, không tải hộ
    # nội dung paywall.
    best_oa = work.get("best_oa_location") or {}
    pdf_url = str(best_oa.get("pdf_url") or "")
    landing_page_url = str(
        best_oa.get("landing_page_url") or primary.get("landing_page_url") or ""
    )
    # License (liêm chính học thuật — feedback 01/12): hiển thị cho user biết
    # quyền dùng bản open-access; rỗng = không rõ (không đoán).
    license = str(best_oa.get("license") or "")
    doi_raw = str(work.get("doi") or "")
    doi = doi_raw.removeprefix("https://doi.org/") if doi_raw else ""
    authors = [
        str(a.get("author", {}).get("display_name") or "")
        for a in (work.get("authorships") or [])
        if a.get("author", {}).get("display_name")
    ]
    return PaperOut(
        paper_id=str(work.get("id") or "").removeprefix("https://openalex.org/"),
        session_id="",  # chưa thuộc session cho tới khi người dùng thêm vào
        title=str(work.get("display_name") or "(không có tiêu đề)"),
        authors=authors,
        year=work.get("publication_year"),
        publication_date=str(work.get("publication_date") or ""),
        venue=venue,
        doi=doi,
        abstract=abstract,
        source_type="abstract" if abstract else "metadata_only",
        openalex_url=str(work.get("id") or ""),
        cited_by_count=int(work.get("cited_by_count") or 0),
        relevance_score=float(work.get("relevance_score") or 0.0),
        open_access=open_access,
        venue_quality=venue_quality,
        best_pdf_url=pdf_url,
        landing_page_url=landing_page_url,
        license=license,
    )


async def search(
    query: str,
    max_results: int = 10,
    *,
    year_from: int | None = None,
    year_to: int | None = None,
    author: str = "",
    newest_first: bool = False,
) -> tuple[list[PaperOut], int]:
    """Gọi OpenAlex /works?search=... — trả (papers, total_count).

    Filter (FR-SRCH-01/02): year_from/year_to → publication_year range;
    author → filter raw_author_name (tác giả hiển thị). Raises OpenAlexError
    khi HTTP lỗi/timeout/network — caller (route) bắt và trả error + retry.
    """
    if os.getenv("OPENALEX_MOCK", "").lower() in ("1", "true", "yes"):
        return _mock_search(query, max_results)

    params: dict[str, str | int] = {
        "search": query,
        "per-page": min(max_results, 50),
        "mailto": "litreview-agent@example.com",  # polite pool của OpenAlex
    }
    if newest_first:
        params["sort"] = "publication_date:desc"
    range_expr = (
        f"{year_from if year_from is not None else ''}-{year_to if year_to is not None else ''}"
        if (year_from is not None or year_to is not None)
        else ""
    )
    if range_expr:
        params["filter"] = f"publication_year:{range_expr}"
    if author.strip():
        author_filter = f"raw_author_name.search:{author.strip()}"
        params["filter"] = f"{params['filter']},{author_filter}" if params.get("filter") else author_filter
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_S) as client:
            resp = await client.get(_OPENALEX_BASE, params=params)
            resp.raise_for_status()
    except (httpx.HTTPError, httpx.TimeoutException) as exc:
        raise OpenAlexError(f"OpenAlex không khả dụng: {exc}") from exc

    data = resp.json()
    papers = [_normalize_work(w) for w in data.get("results", [])]
    return papers, int(data.get("meta", {}).get("count", len(papers)))


async def get_by_id(paper_id: str) -> PaperOut:
    """Fetch một work theo OpenAlex ID (route /works/{id}).

    Raises OpenAlexError cho lỗi network; trả PaperOut hay None theo kết quả.
    """
    if os.getenv("OPENALEX_MOCK", "").lower() in ("1", "true", "yes"):
        for work in _MOCK_WORKS:
            if work["id"].removeprefix("https://openalex.org/") == paper_id:
                return _normalize_work(work)
        return None

    url = f"https://api.openalex.org/works/{paper_id}"
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_S) as client:
            resp = await client.get(url, params={"mailto": "litreview-agent@example.com"})
            if resp.status_code == 404:
                return None
            resp.raise_for_status()
    except (httpx.HTTPError, httpx.TimeoutException) as exc:
        raise OpenAlexError(f"OpenAlex không khả dụng: {exc}") from exc
    return _normalize_work(resp.json())


_MOCK_WORKS = [
    {
        "id": "https://openalex.org/W10000001",
        "cited_by_count": 1850,
        "relevance_score": 245.5,
        "display_name": "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks",
        "publication_year": 2021,
        "doi": "https://doi.org/10.1234/rag-2021",
        "primary_location": {"source": {"display_name": "NeurIPS"}},
        "authorships": [{"author": {"display_name": "Patrick Lewis"}}, {"author": {"display_name": "Jane Doe"}}],
        "abstract_inverted_index": {
            "Retrieval-augmented": [0],
            "generation": [1],
            "combines": [2],
            "retrieval": [3],
            "with": [4],
            "synthesis": [5],
            "to": [6],
            "reduce": [7],
            "hallucination": [8],
        },
    },
    {
        "id": "https://openalex.org/W10000002",
        "cited_by_count": 920,
        "relevance_score": 198.2,
        "display_name": "A Survey of Hallucination in Large Language Models",
        "publication_year": 2023,
        "doi": "https://doi.org/10.1234/hallu-2023",
        "primary_location": {"source": {"display_name": "ACM Computing Surveys"}},
        "authorships": [{"author": {"display_name": "Lei Huang"}}],
        "abstract_inverted_index": {
            "We": [0],
            "survey": [1],
            "hallucination": [2],
            "phenomena": [3],
            "in": [4],
            "large": [5],
            "language": [6],
            "models": [7],
            "and": [8],
            "propose": [9],
            "mitigation": [10],
            "taxonomy": [11],
        },
    },
    {
        "id": "https://openalex.org/W10000003",
        "cited_by_count": 310,
        "relevance_score": 87.0,
        "display_name": "Systematic Literature Review Methodology",
        "publication_year": 2022,
        "doi": "",
        "primary_location": {"source": {"display_name": "Journal of Systems"}},
        "authorships": [{"author": {"display_name": "Barbara Kitchenham"}}],
        "abstract_inverted_index": None,  # không có abstract → metadata_only
    },
]


def _mock_search(query: str, max_results: int) -> tuple[list[PaperOut], int]:
    """Mock data cho UI/flow test — đủ 3 dạng: có abstract, thiếu abstract, thiếu DOI."""
    papers = [_normalize_work(w) for w in _MOCK_WORKS][:max_results]
    return papers, len(papers)
