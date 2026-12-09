"""Query preprocessing — biến câu tự nhiên của user thành keywords OpenAlex.

Vì sao tồn tại (feedback 02/12 — "kết quả chưa tốt"): user nhập câu tự nhiên
tiếng Việt ("Tìm giúp tôi 10 bài báo nghiên cứu về các kỹ thuật giảm
hallucination trong RAG từ năm 2022 đến 2026.") — OpenAlex fulltext search
khớp từ lẻ trong abstract → trả paper ngẫu nhiên nói chung về AI/LLM, không
đúng chủ đề. Thử nghiệm: câu VN dài → 1 kết quả không liên quan; keywords
"hallucination mitigation retrieval augmented generation" → 5/5 paper đúng.

3 lớp, rẻ → đắt:
1. extract_year_filters: "từ năm 2022 đến 2026" → (2022, 2026) cho year filter
   (BE SearchRequest nhận year_from/year_to — không gửi năm trong query text)
2. strip_command_phrases: bỏ câu lệnh tiếng Việt/Anh ("tìm giúp tôi", "nghiên
   cứu về", số lượng "10 bài báo"...) — giảm nhiễu fulltext
3. rewrite_query_llm: query còn chứa tiếng Việt (không phải keywords EN) →
   model classify dịch sang keywords EN (1 LLM call, fail → dùng heuristic)

Không bao giờ trả chuỗi rỗng — fallback cuối là query gốc đã strip.
"""

from __future__ import annotations

import json
import re
from collections import OrderedDict
from datetime import UTC, datetime
from difflib import SequenceMatcher

from src.services.llm import get_llm, limited_ainvoke

# ---------------------------------------------------------------------------
# 1. Year filter extraction — "từ năm 2022 đến 2026" / "from 2022 to 2026"
# ---------------------------------------------------------------------------

_YEAR_RANGE_RE = re.compile(
    r"(?:từ|from|between)?\s*(?:năm\s*)?(\d{4})\s*(?:đến|tới|to|and|-|–)\s*(?:năm\s*)?(\d{4})",
    re.I,
)
_YEAR_SINGLE_RE = re.compile(r"(?:từ|sau|after|since)\s*(?:năm\s*)?(\d{4})", re.I)
_YEAR_CONTEXT_RE = re.compile(r"\b(?:in|during|năm)\s+(\d{4})\b", re.I)

MIN_YEAR = 1900
_RECENCY_PATTERNS = re.compile(
    r"\b(newest|latest|recent|most recent|last \d+ years?)\b|"
    r"(mới nhất|gần đây|mới đây|trong những năm gần đây)",
    re.I,
)
_RECENCY_STRIP = re.compile(
    r"\b(newest|latest|recent|most recent|last \d+ years?)\b|"
    r"(mới nhất|gần đây|mới đây|trong những năm gần đây)",
    re.I,
)
_RESEARCH_TERMS = (
    "3D Gaussian Splatting",
    "Gaussian Splatting",
    "retrieval augmented generation",
    "hallucination",
    "large language models",
    "LoRA",
    "diffusion models",
    "federated learning",
    "computer vision",
    "medical imaging",
    "transformer",
)


def wants_recent_publications(query: str) -> bool:
    return bool(_RECENCY_PATTERNS.search(query))


def remove_recency_words(query: str) -> str:
    cleaned = _RECENCY_STRIP.sub(" ", query)
    return re.sub(r"\s{2,}", " ", cleaned).strip(" ,.!?—–") or query


def suggest_research_terms(query: str) -> list[str]:
    """Suggest curated academic terms; never rewrite the user's submitted query."""
    normalized = re.sub(r"\s+", " ", query.lower()).strip()
    suggestions = []
    for term in _RESEARCH_TERMS:
        candidate = re.sub(r"\s+", " ", term.lower())
        if candidate in normalized:
            continue
        best = max(
            (SequenceMatcher(None, token, part).ratio() for token in normalized.split() for part in candidate.split()),
            default=0,
        )
        if best >= 0.78:
            suggestions.append(term)
    return suggestions[:3]


def extract_year_filters(query: str) -> tuple[int | None, int | None, str]:
    """Năm trong text → (year_from, year_to, query_sau_khi_bỏ_năm).

    Chỉ nhận năm hợp lý (1900..năm sau) để không bắt nhầm
    số khác (vd "10 bài báo" không match vì cần 4 chữ số trong khoảng năm).
    """
    now_plus = datetime.now(UTC).year + 1
    cleaned = query
    year_from: int | None = None
    year_to: int | None = None

    m = _YEAR_RANGE_RE.search(query)
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        if MIN_YEAR <= a <= now_plus and MIN_YEAR <= b <= now_plus and a <= b:
            year_from, year_to = a, b
            cleaned = query[: m.start()] + " " + query[m.end() :]

    if year_from is None:
        m = _YEAR_SINGLE_RE.search(query)
        if m:
            a = int(m.group(1))
            if MIN_YEAR <= a <= now_plus:
                year_from = a
                cleaned = query[: m.start()] + " " + query[m.end() :]

    if year_from is None:
        m = _YEAR_CONTEXT_RE.search(query)
        if m:
            year = int(m.group(1))
            if MIN_YEAR <= year <= now_plus:
                year_from = year_to = year
                cleaned = query[: m.start()] + " " + query[m.end() :]

    return year_from, year_to, re.sub(r"\s{2,}", " ", cleaned).strip(" ,.")


# ---------------------------------------------------------------------------
# 2. Command phrase stripping — bỏ câu lệnh/số lượng khỏi query
# ---------------------------------------------------------------------------

_COMMAND_PATTERNS = [
    # tiếng Việt
    r"tìm\s*(giúp|hộ|giùm)?\s*(tôi|cho\s+tôi|em)?",
    r"(hãy|xin|vui lòng)",
    r"(liệt\s*kê|cho\s+xem|hiển\s*thị)\s*(các|những|danh\s*sách)?",
    # paper word — dài nhất trước trong alternation ("papers" trước "paper",
    # bug audit 02/12: "paper" match trước "papers" → để lại rác "s on LoRA")
    r"(bài\s*báo\s*khoa\s*học|bài\s*báo|papers?|articles?|nghiên\s*cứu)\b\s*",
    r"(về\s*(chủ\s*đề|vấn\s*đề))",
    r"(các|những|một\s*số|khoảng\s*\d+)\s*(công\s*trình)",
    r"\d+\s*(bài\s*báo|bài|papers?|articles?|công\s*trình)\b\s*",
    r"(liên\s*quan|nói|viết)\s*(đến|về|quan)",
    r"(từ\s*năm|trong\s*khoảng)",
    # tiếng Anh
    r"^(please\s+)?(find|search|show|list|give)\s*(me\s+)?",
    r"\b(papers?|articles?|publications?)\b\s*(about|on|regarding)\b",
]

_COMMAND_RE = re.compile("|".join(_COMMAND_PATTERNS), re.I)


def strip_command_phrases(query: str) -> str:
    """Bỏ câu lệnh/số lượng — giữ phần chủ đề. Không xả chuỗi rỗng."""
    cleaned = query
    for _ in range(2):  # 2 lượt: pattern chồng nhau ("tìm giúp tôi các bài báo về")
        cleaned = _COMMAND_RE.sub(" ", cleaned)
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" ,.?!—–")
    return cleaned or query.strip()


# ---------------------------------------------------------------------------
# 3. LLM rewrite — query tiếng Việt → keywords EN
# ---------------------------------------------------------------------------

_VI_CHARS_RE = re.compile(r"[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộùúủũụừứửữựỳýỷỹỵ]", re.I)

_REWRITE_PROMPT = """Convert the user's research request into 3 groups of concise English
search keywords for the OpenAlex academic database. Keep domain terms (RAG, LLM, LoRA...).
No verbs, no full sentences, no year numbers.
- "primary": closest to the user's request (3-8 keywords).
- "broader": widen the scope (drop the most specific term, add a sibling concept).
- "adjacent": a different angle on the same research problem.
Return EXACTLY one JSON: {{"primary": "...", "broader": "...", "adjacent": "..."}}

User request: {query}

JSON:"""

# Cache rewrite theo query chuẩn hóa (bound 256) — search lại cùng câu không
# đốt LLM quota. In-process (MVP single-worker — nhất quán với rate_limit.py).
_REWRITE_CACHE: OrderedDict[str, dict[str, str]] = OrderedDict()


async def rewrite_query_llm(query: str) -> str | None:
    """Dịch câu request → keywords EN (nhóm "primary"). Returns None khi LLM fail.

    Vừa gọi được rewrite_query_variations để lấy cả 3 nhóm — dùng hàm đó khi
    cần variations; hàm này giữ cho tương thích + cache chung.
    """
    result = await rewrite_query_variations(query)
    return result["primary"] if result else None


async def rewrite_query_variations(query: str) -> dict[str, str] | None:
    """Dịch câu request → 3 nhóm keywords EN (primary/broader/adjacent).

    Cache theo query chuẩn hóa — search lại cùng câu không đốt quota (free-tier
    ~50 req/ngày; search là thao tác lặp lại nhiều nhất).
    """
    cache_key = re.sub(r"\s+", " ", query.strip().lower())
    if not cache_key:
        return None
    cached = _REWRITE_CACHE.get(cache_key)
    if cached is not None:
        return cached  # có thể là None-âm cache? Không — chỉ cache kết quả thành công
    try:
        llm = get_llm("classify")
        resp = await limited_ainvoke(llm, _REWRITE_PROMPT.format(query=query[:500]))
        text = (resp.content if hasattr(resp, "content") else str(resp)).strip()
        if text.startswith("```"):
            text = text.split("```")[1].removeprefix("json").strip()
        data = json.loads(text)
        if not isinstance(data, dict):
            return None

        def _clean(value: object) -> str:
            cleaned = str(value)
            cleaned = re.sub(r"^(keywords?|từ khóa)\s*[:\-]\s*", "", cleaned, flags=re.I)
            cleaned = re.sub(r"^\s*\d+[.)]\s*", "", cleaned, flags=re.M).replace("\n", " ")
            cleaned = re.sub(r"[^\w\s\-]", " ", cleaned)
            return re.sub(r"\s{2,}", " ", cleaned).strip()

        primary = _clean(data.get("primary", ""))
        broader = _clean(data.get("broader", ""))
        adjacent = _clean(data.get("adjacent", ""))
        # Chống bịa: primary phải có ít nhất 2 từ và không quá dài
        if not (2 <= len(primary.split()) <= 12):
            return None
        result = {"primary": primary}
        for name, value in (("broader", broader), ("adjacent", adjacent)):
            if value and 1 <= len(value.split()) <= 12:
                result[name] = value
        # LRU bound 256 (review PR #50): đầy → xóa entry cũ nhất (FIFO)
        if len(_REWRITE_CACHE) >= 256:
            _REWRITE_CACHE.popitem(last=False)
        _REWRITE_CACHE[cache_key] = result
        return result
    except Exception:  # noqa: BLE001 — LLM fail → caller dùng heuristic kết quả
        return None


# ---------------------------------------------------------------------------
# Pipeline chính
# ---------------------------------------------------------------------------


async def prepare_search(
    query: str,
) -> tuple[str, int | None, int | None, bool, dict[str, str]]:
    """Câu user → (keywords, year_from, year_to, rewritten_by_llm, variations).

    Pipeline: tách năm → strip câu lệnh → nếu còn tiếng Việt → LLM rewrite
    thành 3 nhóm keywords (primary/broader/adjacent — fail → giữ heuristic,
    variations rỗng). Không bao giờ trả chuỗi rỗng.
    """
    year_from, year_to, cleaned = extract_year_filters(query)
    keywords = strip_command_phrases(cleaned)

    if _VI_CHARS_RE.search(keywords):
        variations = await rewrite_query_variations(keywords)
        if variations:
            return variations["primary"], year_from, year_to, True, variations

    return keywords, year_from, year_to, False, {}
