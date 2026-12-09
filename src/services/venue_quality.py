"""Venue quality lookup — hạng của tạp chí/hội nghị theo bảng tĩnh.

Nhu cầu mentor (25/11): hiển thị cho người dùng:
- Open access vs Close access (paywall) — lấy trực tiếp từ OpenAlex `oa_status`.
- Ranking venue: A*, A (theo CORE — hội nghị CS) và Q1, Q2 (theo SJR — tạp chí).

Vì sao bảng tĩnh: OpenAlex KHÔNG cung cấp hạng CORE/SJR của source; API trả phí
của Scimago/CORE không miễn phí và không có SDK ổn định. Với MVP, bảng tĩnh
chứa các venue phổ biến trong lĩnh vực NLP/AI/SE là đủ dùng cho demo + eval;
venue không có trong bảng → "unranked" (không bịa hạng — cùng tinh thần
fail-loudly/không suy diễn của repo). Bảng mở rộng được: chỉ cần thêm dòng.

Cách dùng: lookup_venue(venue_name) → hạng hoặc "unranked".
"""

from __future__ import annotations

from functools import lru_cache

# --- CORE ranking (core.ac.uk/conference-ranker) — HỘI NGHIỆP CS phổ biến ---
# A* = flagship (top ~5%), A = excellent. Chỉ hội nghị — tạp chí dùng SJR.
_CORE_CONFERENCE: dict[str, str] = {
    # AI / ML
    "neurips": "A*",
    "nips": "A*",
    "neural information processing systems": "A*",
    "icml": "A*",
    "international conference on machine learning": "A*",
    "iclr": "A*",
    "international conference on learning representations": "A*",
    "ijcai": "A*",
    "international joint conference on artificial intelligence": "A*",
    "aaai": "A*",
    "aaai conference on artificial intelligence": "A*",
    "aamas": "B",
    "kr": "A*",
    "principles of knowledge representation and reasoning": "A*",
    "cvpr": "A*",
    "iccv": "A*",
    "eccv": "A*",
    "acl": "A*",
    "annual meeting of the association for computational linguistics": "A*",
    "association for computational linguistics": "A*",
    "naacl": "A*",
    "north american chapter of the association for computational linguistics": "A*",
    "conference of the north american chapter of the association for computational linguistics": "A*",
    "emnlp": "A*",
    "empirical methods in natural language processing": "A*",
    "coling": "B",
    "eanlp": "C",
    # Data / IR / Web
    "sigir": "A*",
    "annual international acm sigir conference": "A*",
    "sigir conference on research and development in information retrieval": "A*",
    "www": "A*",
    "the web conference": "A*",
    "kdd": "A*",
    "icde": "A*",
    "vldb": "A*",
    "sigmod": "A*",
    "cikm": "B",
    "ecir": "B",
    # SE / Systems
    "icse": "A*",
    "fse": "A*",
    "ase": "A*",
    "issta": "A*",
    "osdi": "A*",
    "sosp": "A*",
    "usenix": "A*",
    "s&p": "A*",
    "ccs": "A*",
    "ndss": "A*",
    "sp": "A*",
    # HCI / Multimedia
    "chi": "A*",
    "cscw": "A*",
    "uist": "A*",
    "mm": "A*",
    "acm multimedia": "A*",
    # Second tier thường gặp
    "ijcnlp": "B",
    "paclic": "C",
    "rocling": "C",
    "iconip": "C",
    "pricai": "C",
    "pacrim": "C",
}

# --- SJR quartile (scimagojr.com) — TẠP CHÍ AI/NLP/SE phổ biến ---
# Q1 = top 25% theo SJR của category năm gần nhất; Q2 = 25-50%.
_SJR_JOURNAL: dict[str, str] = {
    # Q1 — flagship journals
    "journal of machine learning research": "Q1",
    "jmlr": "Q1",
    "ieee transactions on pattern analysis and machine intelligence": "Q1",
    "tpami": "Q1",
    "artificial intelligence": "Q1",
    "journal of artificial intelligence research": "Q1",
    "jair": "Q1",
    "acm computing surveys": "Q1",
    "computing surveys": "Q1",
    "ieee transactions on neural networks and learning systems": "Q1",
    "neurocomputing": "Q1",
    "pattern recognition": "Q1",
    "ieee transactions on knowledge and data engineering": "Q1",
    "tkde": "Q1",
    "information fusion": "Q1",
    "expert systems with applications": "Q1",
    "knowledge-based systems": "Q1",
    "ieee transactions on image processing": "Q1",
    "nature machine intelligence": "Q1",
    "international journal of computer vision": "Q1",
    "ijcv": "Q1",
    "ieee transactions on software engineering": "Q1",
    "tse": "Q1",
    "acm transactions on software engineering and methodology": "Q1",
    "tosem": "Q1",
    "empirical software engineering": "Q1",
    "emse": "Q1",
    "journal of systems and software": "Q1",
    "jss": "Q1",
    "information and software technology": "Q1",
    "journal of network and computer applications": "Q1",
    # Q2 — solid journals
    "applied intelligence": "Q2",
    "neural processing letters": "Q2",
    "journal of intelligent information systems": "Q2",
    "natural language engineering": "Q2",
    "computational linguistics": "Q2",  # SJR Q2 một số năm, Q1 năm khác — dùng Q2 an toàn
    "ai communications": "Q2",
    "international journal of software engineering and knowledge engineering": "Q2",
    "software: practice and experience": "Q2",
    "journal of computer science and technology": "Q2",
    "ieee access": "Q2",
    "peerj computer science": "Q2",
    "journal of big data": "Q2",
    "machine learning": "Q1",  # Springer ML — Q1
    "ieee transactions on evolutionary computation": "Q1",  # IEEE TEVC — Q1
    "transactions of the association for computational linguistics": "Q1",  # TACL — Q1
}

# ArXiv / preprint / repository — không phải venue peer-reviewed
_PREPRINT_HINTS = ("arxiv", "preprint", "ssrn", "zenodo", "doi.org")


def _canonical(name: str) -> str:
    """Chuẩn hóa tên venue: lowercase, bỏ dấu câu thừa, collapse space."""
    import re

    cleaned = re.sub(r"[^\w\s]", " ", name.lower())
    return " ".join(cleaned.split())


@lru_cache(maxsize=2048)
def lookup_venue(venue: str) -> str:
    """Tra hạng của venue — trả A*/A/B/C (CORE) | Q1/Q2 (SJR) | 'unranked'.

    Venue rỗng → 'unknown' (chưa biết, khác 'unranked' = có tên nhưng không
    trong bảng). Không suy diễn hạng từ impact factor hay citation.
    Kết quả memoize (lru_cache) — search 50 paper chỉ tính venue mới 1 lần,
    các lần lặp lại là dict hit O(1) (review PR #25: performance).
    """
    if not venue or not venue.strip():
        return "unknown"
    key = _canonical(venue)
    if not key:
        return "unknown"
    if any(h in key for h in _PREPRINT_HINTS):
        return "unranked"
    # Khớp chính xác trước, sau đó khớp chứa (tên venue OpenAlex hay có
    # hậu tố publisher, vd "NeurIPS 2023" / "Proceedings of the ...").
    if key in _CORE_CONFERENCE:
        return _CORE_CONFERENCE[key]
    if key in _SJR_JOURNAL:
        return _SJR_JOURNAL[key]
    # Khớp chứa: chọn entry DÀI NHẤT khớp (tránh "computational linguistics"
    # tạp chí nuốt chuỗi hội nghị "association for computational linguistics"
    # — hội nghị dài hơn phải thắng). Chạy qua CẢ hai bảng, Core ưu tiên khi
    # cùng độ dài (hội nghị có tên đặc trưng hơn).
    best_rank = ""
    best_len = 0
    for table in (_CORE_CONFERENCE, _SJR_JOURNAL):
        for known, rank in table.items():
            if len(known) >= 5 and known in key and len(known) > best_len:
                best_rank = rank
                best_len = len(known)
    return best_rank if best_rank else "unranked"


def lookup_open_access(oa_status: str | None, oa_is_oa: bool | None = None) -> str:
    """oa_status của OpenAlex → 'open' | 'closed' | 'unknown'.

    OpenAlex oa_status: gold | green | hybrid | bronze = open access;
    closed = paywall. Thiếu trường → 'unknown' (không đoán).
    """
    if oa_status is None and oa_is_oa is None:
        return "unknown"
    if oa_is_oa is True:
        return "open"
    if oa_status and str(oa_status).lower() in ("gold", "green", "hybrid", "bronze"):
        return "open"
    if oa_status == "closed":
        return "closed"
    return "unknown"
