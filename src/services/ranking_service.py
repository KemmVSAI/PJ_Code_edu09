"""Paper Ranking Engine — Relevance Score 0–100 theo 4 tiêu chí có trọng số.

Tách biệt bắt buộc với AI Screening (PRD mục 15 + review task):
- Ranking: tính ĐIỂM và SẮP XẾP paper theo Research Question — deterministic,
  KHÔNG dùng LLM, KHÔNG tự động Accept/Reject (quyết định thuộc Human Review).
- Screening: LLM phân loại 4 nhãn + reason + evidence (src/services/screening.py).

Công thức: Score = 0.45×Semantic + 0.25×Keyword + 0.20×Methodology + 0.10×Recency

Constraint stack (PRD 14.1 "không vector DB riêng", venv không có numpy/sklearn,
OpenRouter không có embedding endpoint): Semantic dùng TF-IDF cosine tự implement
pure-Python trên corpus của chính batch search (IDF fit trên batch — bình thường
hoá similarity về 0–100); Keyword dùng BM25Okapi tự implement.

Xử lý dữ liệu thiếu (không bịa điểm):
- Không abstract → vẫn dùng tiêu đề nhưng không cộng bù phần trọng số methodology.
- Không year → recency unavailable.
- Không đủ dữ kiện cho cả điểm tổng hợp → score=None + data_complete=False.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

# ---------------------------------------------------------------------------
# Ngôn ngữ xử lý: stop words EN + VN (abstract OpenAlex đa số EN, RQ có thể VN)
# ---------------------------------------------------------------------------

_STOP_WORDS = frozenset(
    """a an the and or of to in on for with is are was were be been being this that
    these those it its as by at from which not their there here we our they he she
    his her them us you your i me my what how why when where who whom which whose
    can could may might will would should shall must do does did done have has had
    about into over under between within without during through after before above
    below up down out off again further then once all any both each few more most
    other some such no nor only own same so than too very s t just don now
    của và là các được một trong cho với có không những này đó khi nhưng theo
    nhằm việc giữa về từ trên dưới cách mỗi bởi nên nếu thì đã đang sẽ""".split()
)

_TOKEN_RE = re.compile(r"[a-zA-ZÀ-ỹ]{2,}")

# Cờ phương pháp nghiên cứu — "Methodology Relevance": paper nêu phương pháp
# tương thích với yêu cầu phương pháp trong RQ thì ghi nhận; RQ không yêu cầu
# phương pháp cụ thể thì KHÔNG phạt (cả hai đều 100 trên thành phần này).
# NOTE khác cách đo có chủ đích (mentor PR #12): methodology match PHRASE trên
# raw abstract (sig in text.lower()) — vì "systematic review" là cụm từ, tách
# token làm mất ý nghĩa; semantic/keyword dùng bag-of-words TF-IDF/BM25. Hai
# thang đo khác bản chất nhưng cùng phục vụ một thành phần điểm, không so sánh
# trực tiếp với nhau.
_METHOD_SIGNALS = [
    "survey",
    "systematic review",
    "literature review",
    "meta-analysis",
    "benchmark",
    "evaluation framework",
    "empirical study",
    "case study",
    "experiment",
    "dataset",
    "ablation",
    "baseline comparison",
    "framework",
    "propose",
    "we propose",
    "architecture",
    "algorithm",
    "model",
    "khảo sát",
    "đánh giá",
    "thực nghiệm",
    "đề xuất",
    "khung",
    "phương pháp",
]

# Pattern yêu cầu phương pháp trong RQ — nếu match thì methodology mới được chấm
_METHOD_ASK_RE = re.compile(
    r"methodolog|method|approach|framework|technique|algorithm|protocol|"
    r"experimental design|study design|"
    r"phương pháp|phap|cách tiếp cận|khung|thuật toán",
    re.I,
)

_RECENCY_HALF_LIFE_YEARS = 5.0  # default theo task; có thể tune


def _tokens(text: str) -> list[str]:
    """Tokenize + lower + bỏ stop words. Không stemming phức tạp — chỉ plural-s
    nhẹ để 'hallucinations' khớp 'hallucination' (nhất quán với eval checker)."""
    out: list[str] = []
    for tok in _TOKEN_RE.findall(text.lower()):
        if tok in _STOP_WORDS or len(tok) < 2:
            continue
        out.append(tok)
        if tok.endswith("s") and len(tok) > 4:
            out.append(tok[:-1])
    return out


# ---------------------------------------------------------------------------
# Semantic — TF-IDF cosine tự implement (pure Python, IDF fit trên batch)
# ---------------------------------------------------------------------------


class TfidfIndex:
    """TF-IDF vector space trên tập documents của 1 batch search.

    Semantic similarity: cosine(query, paper) ∈ [0, 1] — TF-IDF bắt từ quan
    trọng hơn từ xuất hiện nhiều nơi (đơn giản hơn embedding nhưng đo được
    mức tương đồng chủ đề, không phải đếm từ thô). Chuẩn hoá về 0–100.
    """

    def __init__(self, documents: list[str]):
        self._doc_tokens = [_tokens(d) for d in documents]
        n = len(documents)
        df: dict[str, int] = {}
        for toks in self._doc_tokens:
            for term in set(toks):
                df[term] = df.get(term, 0) + 1
        # IDF smooth: log((1+n)/(1+df)) + 1 — từ có mặt khắp nơi → IDF thấp
        self._idf: dict[str, float] = {term: math.log((1 + n) / (1 + count)) + 1.0 for term, count in df.items()}
        self._vectors = [self._vectorize(toks) for toks in self._doc_tokens]

    def _vectorize(self, toks: list[str]) -> dict[str, float]:
        tf: dict[str, int] = {}
        for t in toks:
            tf[t] = tf.get(t, 0) + 1
        # toks rỗng → tf rỗng → comprehension duyệt 0 phần tử, KHÔNG chia 0
        # (mentor PR #12 nghi ZeroDivisionError — đã verify: 2 case stop-words-only
        # và non-alpha đều trả 0.0 an toàn vì tf luôn rỗng khi toks rỗng).
        return {t: (count / len(toks)) * self._idf.get(t, 1.0) for t, count in tf.items()} if toks else {}

    @staticmethod
    def _cosine(a: dict[str, float], b: dict[str, float]) -> float:
        if not a or not b:
            return 0.0
        dot = sum(v * b.get(t, 0.0) for t, v in a.items())
        na = math.sqrt(sum(v * v for v in a.values()))
        nb = math.sqrt(sum(v * v for v in b.values()))
        return dot / (na * nb) if na and nb else 0.0

    def similarity(self, query: str, doc_index: int) -> float:
        """Cosine ∈ [0, 1] giữa query và document thứ doc_index."""
        return self._cosine(self._vectorize(_tokens(query)), self._vectors[doc_index])


def semantic_score(query: str, paper_text: str, index: TfidfIndex, doc_index: int) -> float | None:
    """0–100; None khi paper không có text (metadata-only) — không bịa điểm."""
    if not paper_text.strip():
        return None
    # Cosine TF-IDF hiếm khi vượt 0.6 với văn bản dài khác độ dài query —
    # chuẩn hoá nhẹ (cosine / 0.6, chặn 1.0) để phân bố điểm hữu ích trên
    # thang 0–100 mà vẫn giữ thứ tự tuyệt đối (monotonic, không đổi rank).
    raw = index.similarity(query, doc_index)
    return min(100.0, round(raw / 0.6 * 100.0, 1))


# ---------------------------------------------------------------------------
# Keyword — BM25Okapi tự implement
# ---------------------------------------------------------------------------


class BM25:
    """Okapi BM25 (k1=1.5, b=0.75) — xếp hạng theo mức trùng thuật ngữ có ý nghĩa."""

    def __init__(self, documents: list[str], k1: float = 1.5, b: float = 0.75):
        self._k1, self._b = k1, b
        self._doc_tokens = [_tokens(d) for d in documents]
        self._doc_len = [len(t) for t in self._doc_tokens]
        self._avgdl = (sum(self._doc_len) / len(self._doc_len)) if self._doc_len else 0.0
        n = len(documents)
        df: dict[str, int] = {}
        for toks in self._doc_tokens:
            for term in set(toks):
                df[term] = df.get(term, 0) + 1
        self._idf = {term: math.log((n - count + 0.5) / (count + 0.5) + 1.0) for term, count in df.items()}
        self._tf: list[dict[str, int]] = []
        for toks in self._doc_tokens:
            tf: dict[str, int] = {}
            for t in toks:
                tf[t] = tf.get(t, 0) + 1
            self._tf.append(tf)

    def score(self, query: str, doc_index: int) -> float:
        q_tokens = _tokens(query)
        tf = self._tf[doc_index]
        dl = self._doc_len[doc_index]
        if not tf or not q_tokens or not dl:
            return 0.0
        s = 0.0
        for t in q_tokens:
            freq = tf.get(t)
            if not freq:
                continue
            idf = self._idf.get(t, 0.0)
            s += idf * (freq * (self._k1 + 1)) / (freq + self._k1 * (1 - self._b + self._b * dl / (self._avgdl or 1.0)))
        return s


def keyword_scores(query: str, documents: list[str]) -> list[float | None]:
    """BM25 của query với từng document → chuẩn hoá min-max về 0–100.

    Trả None cho document rỗng (metadata-only). Batch chỉ 1 doc có text → 100
    (nó khớp query nhiều nhất trong những gì có mặt).
    """
    bm = BM25(documents)
    raw = [bm.score(query, i) for i in range(len(documents))]
    valid = [s for s, d in zip(raw, documents) if d.strip()]
    if not valid:
        return [None] * len(documents)
    lo, hi = min(valid), max(valid)
    out: list[float | None] = []
    for s, d in zip(raw, documents):
        if not d.strip():
            out.append(None)
        elif hi - lo < 1e-9:
            out.append(100.0 if s > 0 else 0.0)
        else:
            out.append(round((s - lo) / (hi - lo) * 100.0, 1))
    return out


# ---------------------------------------------------------------------------
# Methodology — tín hiệu phương pháp, không phạt khi RQ không yêu cầu
# ---------------------------------------------------------------------------


def methodology_score(rq: str, abstract: str) -> float | None:
    """0–100 hoặc None (abstract rỗng → không đủ dữ kiện xác định).

    RQ không đòi phương pháp cụ thể → mọi paper có abstract đều 100
    (không phạt vì khác phương pháp — đúng yêu cầu task 1.2C).
    RQ đòi phương pháp → đếm tín hiệu phương pháp trong abstract.
    """
    if not abstract.strip():
        return None
    if not _METHOD_ASK_RE.search(rq):
        return 100.0
    text = abstract.lower()
    hits = sum(1 for sig in _METHOD_SIGNALS if sig in text)
    # 3+ tín hiệu → 100; tuyến tính xuống 0 khi không có tín hiệu nào
    return min(100.0, round(hits / 3 * 100.0, 1))


# ---------------------------------------------------------------------------
# Recency — exponential decay theo half-life
# ---------------------------------------------------------------------------


def recency_score(
    year: int | None, current_year: int = 2026, half_life: float = _RECENCY_HALF_LIFE_YEARS
) -> float | None:
    """0–100 exponential decay: 100×(0.5)^((current_year − year)/half_life).

    Giải thích được + kiểm thử được: năm hiện tại → 100; cách 5 năm → 50;
    cách 10 năm → 25. Paper cũ không bị coi là kém chất lượng — đây chỉ là
    10% trọng số, và paper mới hơn cùng chủ đề hữu ích hơn cho literature review.
    """
    if year is None or year <= 0:
        return None  # không có năm → không bịa điểm
    age = max(0, current_year - year)
    return round(100.0 * (0.5 ** (age / half_life)), 1)


# ---------------------------------------------------------------------------
# Kết hợp — trọng số + chuẩn hoá khi thiếu dữ kiện
# ---------------------------------------------------------------------------

DEFAULT_WEIGHTS = {
    "semantic": 0.45,
    "keyword": 0.25,
    "methodology": 0.20,
    "recency": 0.10,
}


@dataclass
class RankedPaper:
    """Kết quả ranking 1 paper — đầy đủ breakdown cho UI."""

    paper_id: str
    total_score: float | None
    components: dict[str, float | None]
    component_weights_applied: dict[str, float]
    explanation: str
    data_complete: bool
    missing: list[str] = field(default_factory=list)


def rank_papers(
    research_question: str,
    papers: list[dict],
    *,
    weights: dict[str, float] | None = None,
    current_year: int = 2026,
) -> list[RankedPaper]:
    """Rank một batch paper theo RQ. Trả list sắp xếp giảm dần theo total_score.

    papers: list dict có title/abstract/year (PaperOut.model_dump() hoặc dict).
    weights: tuỳ chọn — khóa thiếu dùng trọng số mặc định, sau đó chuẩn hoá tổng = 1.0.
    Trọng số của tiêu chí không khả dụng được REDISTRIBUTE về các tiêu chí còn lại; nếu không còn
    tiêu chí nào tính được → total_score=None + data_complete=False.
    """
    w = {**DEFAULT_WEIGHTS, **(weights or {})}
    # Phòng thủ: trọng số âm không có nghĩa vật lý (điểm âm → tổng vượt thang)
    # — raise thay vì im lặng cho kết quả vô lý (fail-loudly invariant).
    if any(v < 0 for v in w.values()):
        raise ValueError("Trọng số không được âm")
    # Chuẩn hoá trọng số người dùng về tổng 1.0 (UI ép tổng 100% nhưng phòng thủ)
    w_total = sum(w.values())
    if w_total <= 0:
        raise ValueError("Tổng trọng số phải > 0")
    w = {k: v / w_total for k, v in w.items()}

    # text cho semantic/keyword: title + abstract (title mang tín hiệu chủ đề mạnh)
    documents = [(p.get("title", "") + " " + (p.get("abstract") or "")).strip() for p in papers]
    tfidf = TfidfIndex(documents)
    kw_scores = keyword_scores(research_question, documents)

    ranked: list[RankedPaper] = []
    for i, p in enumerate(papers):
        abstract = p.get("abstract") or ""
        sem = semantic_score(research_question, documents[i], tfidf, i)
        kw = kw_scores[i]
        met = methodology_score(research_question, abstract)
        rec = recency_score(p.get("year"), current_year=current_year)

        comps = {"semantic": sem, "keyword": kw, "methodology": met, "recency": rec}
        missing = [k for k, v in comps.items() if v is None]

        # Redistribute trọng số của tiêu chí unavailable về các tiêu chí còn lại
        available = [k for k, v in comps.items() if v is not None]
        if available:
            avail_w = sum(w[k] for k in available)
            if avail_w > 0:
                applied = {k: (w[k] / avail_w if k in available else 0.0) for k in w}
            else:  # phòng thủ: trọng số dồn hết vào tiêu chí unavailable
                applied = {k: (1.0 / len(available) if k in available else 0.0) for k in w}
            total = round(sum(comps[k] * applied[k] for k in available), 1)
            # Title-only matches carry less evidence. Keep the normalized component
            # weights for explanation, but do not award the missing methods share.
            if not abstract.strip():
                total = round(total * (1 - w["methodology"]), 1)
            data_complete = not missing
        else:
            applied = {k: 0.0 for k in w}
            total = None
            data_complete = False

        parts = []
        for k in ("semantic", "keyword", "methodology", "recency"):
            v = comps[k]
            parts.append(f"{k}={v:g} (w={applied[k]:.2f})" if v is not None else f"{k}=unavailable")
        if not abstract.strip() and total is not None:
            parts.append(f"metadata_only x{1 - w['methodology']:.2f}")
        explanation = "; ".join(parts)

        ranked.append(
            RankedPaper(
                paper_id=p.get("paper_id", ""),
                total_score=total,
                components=comps,
                component_weights_applied=applied,
                explanation=explanation,
                data_complete=data_complete,
                missing=missing,
            )
        )

    # Sắp xếp giảm dần; paper không đủ dữ kiện (None) xuống cuối.
    # Tie-break: paper_id tăng dần (alphabetical) — cùng 1 tập paper luôn cho
    # cùng thứ tự bất kể thứ tự input (kiểm thử được, không phụ thuộc input).
    ranked.sort(
        key=lambda r: (
            r.total_score is None,
            -(r.total_score or 0.0),
            r.paper_id,
        )
    )
    # Chặn phòng thủ: tổng trọng số có applied âm (không thể sau check âm ở trên,
    # nhưng giữ invariant 0–100 cho mọi output)
    for r in ranked:
        if r.total_score is not None:
            r.total_score = round(min(100.0, max(0.0, r.total_score)), 1)
    return ranked
