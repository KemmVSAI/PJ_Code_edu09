"""Session store — SQLite persistence cho Research Session và Working Set.

Vì sao tồn tại: PRD v1.1 mục 11.2 (Session) yêu cầu session restore sau
restart và paper trùng ID/DOI chỉ một entry trong session. Đây là điểm
duy nhất chạm database cho W1; các entity sau (screening, summary, draft)
sẽ thêm bảng ở đây thay vì file riêng.

Schema tối thiểu theo PRD:
- Research Session: session_id, research_question, corpus_version, created_at
- Paper: paper_id (OpenAlex ID), session_id, title, authors, year, venue,
  doi, abstract, source_type (metadata_only/abstract)

Ràng buộc session isolation: mọi thao tác query theo (session_id, paper_id),
không dùng paper_id đơn lẻ. Dedupe theo OpenAlex ID hoặc DOI chuẩn hóa.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import UTC, datetime
from pathlib import Path

from src.config import get_settings
from src.models.schemas import PaperOut

_SCHEMA = """
CREATE TABLE IF NOT EXISTS research_session (
    session_id TEXT PRIMARY KEY,
    research_question TEXT NOT NULL,
    corpus_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS paper (
    paper_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    title TEXT NOT NULL,
    authors_json TEXT NOT NULL DEFAULT '[]',
    year INTEGER,
    venue TEXT NOT NULL DEFAULT '',
    doi TEXT NOT NULL DEFAULT '',
    abstract TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL CHECK (source_type IN ('metadata_only', 'abstract')),
    license TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    PRIMARY KEY (paper_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_paper_session_doi ON paper (session_id, doi);

CREATE TABLE IF NOT EXISTS paper_summary (
    summary_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    summary_status TEXT NOT NULL CHECK (summary_status IN
        ('pending', 'processing', 'completed', 'failed', 'timeout')),
    fields_json TEXT NOT NULL DEFAULT '{}',
    source_type TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'en',
    user_edited INTEGER NOT NULL DEFAULT 0,
    truncated INTEGER NOT NULL DEFAULT 0,
    generated_at TEXT NOT NULL,
    FOREIGN KEY (session_id, paper_id) REFERENCES paper (session_id, paper_id),
    UNIQUE (session_id, paper_id)
);

CREATE TABLE IF NOT EXISTS review_draft (
    draft_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    content TEXT NOT NULL,
    matrix_json TEXT NOT NULL DEFAULT '[]',
    claims_json TEXT NOT NULL DEFAULT '[]',
    unsupported_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Pending Review' CHECK (status IN
        ('Draft', 'Pending Review', 'Approved', 'Stale')),
    corpus_version INTEGER NOT NULL,
    content_hash TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approval_snapshot (
    approval_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    draft_id INTEGER NOT NULL,
    approved_version INTEGER NOT NULL DEFAULT 1,
    approved_content_snapshot TEXT NOT NULL,
    approved_content_hash TEXT NOT NULL,
    approved_corpus_version INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Invalidated')),
    approved_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS export_record (
    export_id INTEGER PRIMARY KEY AUTOINCREMENT,
    approval_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    export_file_hash TEXT NOT NULL,
    exported_at TEXT NOT NULL,
    FOREIGN KEY (approval_id) REFERENCES approval_snapshot (approval_id)
);

CREATE TABLE IF NOT EXISTS rag_exchange (
    exchange_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    answer_status TEXT NOT NULL CHECK (answer_status IN
        ('sufficient_evidence', 'insufficient_evidence', 'no_matching_evidence', 'failed')),
    citations_json TEXT NOT NULL DEFAULT '[]',
    corpus_version INTEGER NOT NULL,
    created_at TEXT NOT NULL
);

-- Chat log (fix audit 29/11): FE messages là state local — navigate đi rồi
-- quay lại = mất trắng. Lưu theo lượt để GET /chat/history khôi phục.
CREATE TABLE IF NOT EXISTS chat_message (
    message_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'complete',
    refusal_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_message_session ON chat_message (session_id, message_id);

CREATE TABLE IF NOT EXISTS screening_result (
    screening_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    classification_status TEXT NOT NULL CHECK (classification_status IN
        ('pending', 'processing', 'completed', 'failed', 'timeout')),
    classification_error TEXT NOT NULL DEFAULT '',
    ai_classification TEXT CHECK (ai_classification IN
        ('Relevant', 'Partially Relevant', 'Not Relevant', 'Insufficient Evidence')),
    reason TEXT NOT NULL DEFAULT '',
    evidence_json TEXT NOT NULL DEFAULT '{}',
    review_status TEXT NOT NULL DEFAULT 'Pending Review' CHECK (review_status IN
        ('Pending Review', 'Accepted', 'Rejected', 'Overridden')),
    final_classification TEXT,
    override_note TEXT NOT NULL DEFAULT '',
    classified_at TEXT,
    reviewed_at TEXT,
    FOREIGN KEY (session_id, paper_id) REFERENCES paper (session_id, paper_id),
    UNIQUE (session_id, paper_id)
);
CREATE TABLE IF NOT EXISTS gap_investigation (
    gap_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    hypothesis TEXT NOT NULL,
    eligibility_criteria TEXT NOT NULL DEFAULT '',
    rationale TEXT NOT NULL DEFAULT '',
    source_paper_ids_json TEXT NOT NULL DEFAULT '[]',
    corpus_version INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'unreviewed',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gap_search_run (
    run_id INTEGER PRIMARY KEY AUTOINCREMENT,
    gap_id INTEGER NOT NULL,
    source TEXT NOT NULL,
    query TEXT NOT NULL,
    year_from INTEGER,
    year_to INTEGER,
    max_results INTEGER NOT NULL,
    total_results INTEGER NOT NULL DEFAULT 0,
    results_json TEXT NOT NULL DEFAULT '[]',
    error TEXT NOT NULL DEFAULT '',
    searched_at TEXT NOT NULL,
    FOREIGN KEY (gap_id) REFERENCES gap_investigation (gap_id)
);
CREATE TABLE IF NOT EXISTS gap_paper_review (
    gap_id INTEGER NOT NULL,
    paper_id TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('addresses', 'does_not_address', 'unclear')),
    note TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT NOT NULL,
    PRIMARY KEY (gap_id, paper_id),
    FOREIGN KEY (gap_id) REFERENCES gap_investigation (gap_id)
);
"""

_LOCAL = threading.local()


def _db_file() -> Path:
    """Trích file SQLite từ DATABASE_URL.

    PRD W1 dùng SQLite; nếu URL là postgres (template .env mặc định) thì
    fallback về ./data/app.db thay vì crash với OSError trên Windows —
    session store là tầng SQLite duy nhất của MVP, postgres chỉ xem xét
    sau MVP (PRD mục 8).
    """
    url = get_settings().database_url
    if url.startswith("sqlite:///"):
        return Path(url.removeprefix("sqlite:///./").removeprefix("sqlite:///"))
    return Path("./data/app.db")


def _conn() -> sqlite3.Connection:
    """Connection per-thread (uvicorn async worker) — SQLite ghi tuần tự an toàn.

    Phoenix-mentor review (PR #6): async context nhiều task dùng chung thread
    có thể gây 'database is locked' khi ghi đồng thời. Mitigation:
    - busy_timeout 30s: writer chờ writer thay vì lỗi ngay.
    - journal_mode=WAL: đọc không chặn ghi, phù hợp FastAPI threadpool.
    """
    if getattr(_LOCAL, "conn", None) is None:
        db_path = _db_file()
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        _LOCAL.conn = sqlite3.connect(db_path, timeout=30.0)
        _LOCAL.conn.row_factory = sqlite3.Row
        _LOCAL.conn.execute("PRAGMA busy_timeout = 30000")
        _LOCAL.conn.execute("PRAGMA journal_mode = WAL")
        _LOCAL.conn.executescript(_SCHEMA)
        _migrate_paper_columns(_LOCAL.conn)
        _LOCAL.conn.commit()
    return _LOCAL.conn


def _migrate_paper_columns(conn: sqlite3.Connection) -> None:
    """Thêm cột cited_by_count/relevance_score cho DB cũ (migration nhẹ).

    CREATE TABLE IF NOT EXISTS không thêm cột cho bảng đã tồn tại — DB của
    session cũ thiếu 2 trường metadata OpenAlex mới. ALTER chỉ chạy khi thiếu.
    """
    existing = {r["name"] for r in conn.execute("PRAGMA table_info(paper)").fetchall()}
    if "cited_by_count" not in existing:
        conn.execute("ALTER TABLE paper ADD COLUMN cited_by_count INTEGER NOT NULL DEFAULT 0")
    if "relevance_score" not in existing:
        conn.execute("ALTER TABLE paper ADD COLUMN relevance_score REAL NOT NULL DEFAULT 0")
    if "open_access" not in existing:
        conn.execute(
            "ALTER TABLE paper ADD COLUMN open_access TEXT NOT NULL DEFAULT 'unknown' "
            "CHECK (open_access IN ('open', 'closed', 'unknown'))"
        )
    if "venue_quality" not in existing:
        conn.execute(
            "ALTER TABLE paper ADD COLUMN venue_quality TEXT NOT NULL DEFAULT 'unknown' "
            "CHECK (venue_quality IN ('A*', 'A', 'B', 'C', 'Q1', 'Q2', 'Q3', 'unranked', 'unknown'))"
        )
    # Nguồn toàn văn (yêu cầu PDF 29/11): pass-through từ OpenAlex
    if "best_pdf_url" not in existing:
        conn.execute("ALTER TABLE paper ADD COLUMN best_pdf_url TEXT NOT NULL DEFAULT ''")
    if "landing_page_url" not in existing:
        conn.execute("ALTER TABLE paper ADD COLUMN landing_page_url TEXT NOT NULL DEFAULT ''")
    # License open-access (liêm chính học thuật — feedback 01/12)
    if "license" not in existing:
        conn.execute("ALTER TABLE paper ADD COLUMN license TEXT NOT NULL DEFAULT ''")
    # Session legacy không tự động được gán cho user đăng nhập; quyền truy cập
    # được kiểm soát tại route/store bằng user_id hoặc sentinel tường minh.
    rs_existing = {r["name"] for r in conn.execute("PRAGMA table_info(research_session)").fetchall()}
    if "user_id" not in rs_existing:
        conn.execute("ALTER TABLE research_session ADD COLUMN user_id TEXT NOT NULL DEFAULT ''")
    gap_existing = {r["name"] for r in conn.execute("PRAGMA table_info(gap_investigation)").fetchall()}
    if "eligibility_criteria" not in gap_existing:
        conn.execute("ALTER TABLE gap_investigation ADD COLUMN eligibility_criteria TEXT NOT NULL DEFAULT ''")
    if "rationale" not in gap_existing:
        conn.execute("ALTER TABLE gap_investigation ADD COLUMN rationale TEXT NOT NULL DEFAULT ''")
    if "source_paper_ids_json" not in gap_existing:
        conn.execute("ALTER TABLE gap_investigation ADD COLUMN source_paper_ids_json TEXT NOT NULL DEFAULT '[]'")
    # Field approvals (fix #4 audit 28/11): user tick "Approve" từng trường
    # summary phải persist — reload mất tick khiến người dùng tưởng đã duyệt.
    # Kiểm tra cột trên đúng bảng paper_summary (existing là cột paper — nhầm
    # bảng sẽ duplicate column ở lần _conn thứ 2).
    ps_existing = {r["name"] for r in conn.execute("PRAGMA table_info(paper_summary)").fetchall()}
    if "approvals_json" not in ps_existing:
        conn.execute("ALTER TABLE paper_summary ADD COLUMN approvals_json TEXT NOT NULL DEFAULT '{}'")
    if "language" not in ps_existing:
        conn.execute("ALTER TABLE paper_summary ADD COLUMN language TEXT NOT NULL DEFAULT 'en'")


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _normalize_doi(doi: str) -> str:
    """Chuẩn hóa DOI: lowercase, bỏ prefix https://doi.org/ — FR-SRCH-04."""
    doi = doi.strip().lower()
    for prefix in ("https://doi.org/", "http://doi.org/", "doi.org/"):
        if doi.startswith(prefix):
            doi = doi[len(prefix) :]
    return doi


def create_gap_investigation(
    session_id: str,
    hypothesis: str,
    corpus_version: int,
    eligibility_criteria: str,
    rationale: str = "",
    source_paper_ids: list[str] | None = None,
) -> int:
    conn = _conn()
    now = _now()
    cursor = conn.execute(
        "INSERT INTO gap_investigation (session_id, hypothesis, corpus_version, eligibility_criteria, "
        "rationale, source_paper_ids_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            session_id,
            hypothesis,
            corpus_version,
            eligibility_criteria,
            rationale,
            json.dumps(source_paper_ids or []),
            now,
            now,
        ),
    )
    conn.commit()
    return int(cursor.lastrowid)


def save_gap_search_run(
    gap_id: int,
    query: str,
    year_from: int | None,
    year_to: int | None,
    max_results: int,
    total_results: int,
    results: list[dict],
    error: str = "",
) -> None:
    conn = _conn()
    conn.execute(
        "INSERT INTO gap_search_run (gap_id, source, query, year_from, year_to, max_results, "
        "total_results, results_json, error, searched_at) VALUES (?, 'OpenAlex', ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            gap_id,
            query,
            year_from,
            year_to,
            max_results,
            total_results,
            json.dumps(results, ensure_ascii=False),
            error,
            _now(),
        ),
    )
    conn.commit()


def get_gap_investigation(session_id: str, gap_id: int) -> dict | None:
    conn = _conn()
    row = conn.execute(
        "SELECT * FROM gap_investigation WHERE session_id = ? AND gap_id = ?",
        (session_id, gap_id),
    ).fetchone()
    if row is None:
        return None
    runs = conn.execute("SELECT * FROM gap_search_run WHERE gap_id = ? ORDER BY run_id", (gap_id,)).fetchall()
    reviews = conn.execute("SELECT * FROM gap_paper_review WHERE gap_id = ?", (gap_id,)).fetchall()
    review_map = {
        r["paper_id"]: {"decision": r["decision"], "note": r["note"], "reviewed_at": r["reviewed_at"]} for r in reviews
    }
    seen: set[str] = set()
    papers = []
    for run in runs:
        for paper in json.loads(run["results_json"]):
            if paper["paper_id"] not in seen:
                seen.add(paper["paper_id"])
                papers.append({**paper, "review": review_map.get(paper["paper_id"])})
    search_runs = [
        {
            **{
                key: run[key]
                for key in (
                    "run_id",
                    "source",
                    "query",
                    "year_from",
                    "year_to",
                    "max_results",
                    "total_results",
                    "error",
                    "searched_at",
                )
            },
            "result_ids": [paper["paper_id"] for paper in json.loads(run["results_json"])],
        }
        for run in runs
    ]
    current = get_session(session_id)
    stale = current is None or row["corpus_version"] != current["corpus_version"]
    decisions = [p["review"]["decision"] for p in papers if p["review"]]
    if stale:
        assessment = "stale_corpus"
    elif any(run["error"] for run in runs):
        assessment = "search_incomplete"
    elif "addresses" in decisions:
        assessment = "counterexample_found"
    elif len(decisions) < len(papers) or "unclear" in decisions:
        assessment = "review_needed"
    else:
        assessment = "no_counterexample_in_searched_results"
    return {
        "gap_id": gap_id,
        "session_id": session_id,
        "hypothesis": row["hypothesis"],
        "eligibility_criteria": row["eligibility_criteria"],
        "rationale": row["rationale"],
        "source_paper_ids": json.loads(row["source_paper_ids_json"]),
        "corpus_version": row["corpus_version"],
        "stale": stale,
        "assessment": assessment,
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "search_runs": search_runs,
        "papers": papers,
        "scope_note": "Chỉ OpenAlex và các kết quả đã tải; metadata/abstract không chứng minh toàn lĩnh vực chưa có nghiên cứu.",
    }


def list_gap_investigations(session_id: str) -> list[dict]:
    rows = (
        _conn()
        .execute("SELECT gap_id FROM gap_investigation WHERE session_id = ? ORDER BY gap_id DESC", (session_id,))
        .fetchall()
    )
    return [get_gap_investigation(session_id, int(row["gap_id"])) for row in rows]


def review_gap_paper(session_id: str, gap_id: int, paper_id: str, decision: str, note: str) -> dict | None:
    gap = get_gap_investigation(session_id, gap_id)
    if gap is None or paper_id not in {p["paper_id"] for p in gap["papers"]}:
        return None
    if gap["stale"]:
        raise ValueError("Corpus đã thay đổi; hãy chạy cuộc kiểm tra mới.")
    if gap["status"] != "unreviewed":
        raise ValueError("Cuộc kiểm tra đã chốt; hãy tạo cuộc kiểm tra mới để sửa kết luận.")
    if decision != "unclear" and not note.strip():
        raise ValueError("Cần ghi lý do phân loại bài báo.")
    conn = _conn()
    conn.execute(
        "INSERT INTO gap_paper_review (gap_id, paper_id, decision, note, reviewed_at) VALUES (?, ?, ?, ?, ?) "
        "ON CONFLICT (gap_id, paper_id) DO UPDATE SET decision=excluded.decision, "
        "note=excluded.note, reviewed_at=excluded.reviewed_at",
        (gap_id, paper_id, decision, note, _now()),
    )
    conn.execute(
        "UPDATE gap_investigation SET status = 'unreviewed', updated_at = ? WHERE gap_id = ?", (_now(), gap_id)
    )
    conn.commit()
    return get_gap_investigation(session_id, gap_id)


def finalize_gap_investigation(session_id: str, gap_id: int, status: str) -> dict | None:
    gap = get_gap_investigation(session_id, gap_id)
    if gap is None:
        return None
    if gap["stale"] or gap["assessment"] in ("search_incomplete", "review_needed"):
        raise ValueError("Chưa thể duyệt: corpus đã đổi, tìm kiếm lỗi hoặc còn bài chưa được phân loại.")
    if status == "bounded_gap" and gap["assessment"] != "no_counterexample_in_searched_results":
        raise ValueError("Đã tìm thấy bài phản chứng; không thể duyệt là gap trong phạm vi tìm kiếm.")
    if status == "refuted" and gap["assessment"] != "counterexample_found":
        raise ValueError("Cần đánh dấu ít nhất một bài là đã nghiên cứu hướng này.")
    conn = _conn()
    conn.execute("UPDATE gap_investigation SET status = ?, updated_at = ? WHERE gap_id = ?", (status, _now(), gap_id))
    conn.commit()
    return get_gap_investigation(session_id, gap_id)


def create_session(research_question: str, session_id: str, user_id: str = "") -> dict:
    """Tạo session. user_id rỗng = legacy/anon (chỉ chấp nhận khi chưa có user
    đăng nhập — route luôn truyền user khi có token)."""
    conn = _conn()
    now = _now()
    conn.execute(
        "INSERT INTO research_session (session_id, research_question, corpus_version, created_at, updated_at, user_id) "
        "VALUES (?, ?, 1, ?, ?, ?)",
        (session_id, research_question, now, now, user_id),
    )
    conn.commit()
    return {
        "session_id": session_id,
        "research_question": research_question,
        "corpus_version": 1,
        "created_at": now,
        "updated_at": now,
        "papers_count": 0,
        "corpus_count": 0,
        "draft_status": None,
        "user_id": user_id,
    }


def update_session_question(session_id: str, research_question: str) -> dict | None:
    """Cập nhật research_question của session (sync search query → session topic).

    Feedback 01/12: bỏ form New Session → question khởi tạo là placeholder;
    query người dùng nhập trong tab Search phải chảy ngược lại session, không
    thì Dashboard/Assistant/gợi ý vẫn hiện placeholder mãi (drift FE↔BE).

    Returns: session dict sau cập nhật; None nếu session không tồn tại.
    """
    conn = _conn()
    row = conn.execute("SELECT 1 FROM research_session WHERE session_id = ?", (session_id,)).fetchone()
    if row is None:
        return None
    conn.execute(
        "UPDATE research_session SET research_question = ?, updated_at = ? WHERE session_id = ?",
        (research_question.strip(), _now(), session_id),
    )
    conn.commit()
    return get_session(session_id)


def get_session(session_id: str, user_id: str | None = None) -> dict | None:
    """Session dict, hoặc None nếu không tồn tại.

    user_id = "__legacy_only__" → chỉ session legacy user_id='' (eval/script).
    User ID khác None → ownership check chính xác, kể cả session legacy: session
    của user khác trả None (route chuyển 404 — không tiết lộ dữ liệu người khác).
    None chỉ dành cho caller nội bộ cần tra cứu không scope theo user.
    """
    row = (
        _conn()
        .execute(
            "SELECT session_id, research_question, corpus_version, created_at, updated_at, user_id FROM research_session WHERE session_id = ?",
            (session_id,),
        )
        .fetchone()
    )
    if row is None:
        return None
    if user_id == "__legacy_only__" and row["user_id"] != "":
        return None
    if user_id is not None and user_id != "__legacy_only__" and row["user_id"] != user_id:
        return None
    sid = row["session_id"]
    papers = _conn().execute("SELECT COUNT(*) FROM paper WHERE session_id = ?", (sid,)).fetchone()[0]
    in_corpus = (
        _conn()
        .execute(
            "SELECT COUNT(*) FROM screening_result WHERE session_id = ? "
            "AND review_status IN ('Accepted', 'Overridden') "
            "AND final_classification IN ('Relevant', 'Partially Relevant')",
            (sid,),
        )
        .fetchone()[0]
    )
    has_draft = (
        _conn()
        .execute(
            "SELECT status FROM review_draft WHERE session_id = ? ORDER BY draft_id DESC LIMIT 1",
            (sid,),
        )
        .fetchone()
    )
    return {
        "session_id": sid,
        "research_question": row["research_question"],
        "corpus_version": row["corpus_version"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "papers_count": papers,
        "corpus_count": in_corpus,
        "draft_status": has_draft["status"] if has_draft else None,
        "user_id": row["user_id"],
    }


def delete_session(session_id: str, user_id: str) -> bool:
    """Delete an owned session and all persisted research data atomically."""
    conn = _conn()
    with conn:
        owned = conn.execute(
            "SELECT 1 FROM research_session WHERE session_id = ? AND user_id = ?",
            (session_id, user_id),
        ).fetchone()
        if owned is None:
            return False
        conn.execute(
            "DELETE FROM export_record WHERE approval_id IN "
            "(SELECT approval_id FROM approval_snapshot WHERE session_id = ?)",
            (session_id,),
        )
        conn.execute(
            "DELETE FROM gap_paper_review WHERE gap_id IN (SELECT gap_id FROM gap_investigation WHERE session_id = ?)",
            (session_id,),
        )
        conn.execute(
            "DELETE FROM gap_search_run WHERE gap_id IN (SELECT gap_id FROM gap_investigation WHERE session_id = ?)",
            (session_id,),
        )
        for table in (
            "gap_investigation",
            "approval_snapshot",
            "review_draft",
            "rag_exchange",
            "chat_message",
            "paper_summary",
            "screening_result",
            "paper",
            "research_session",
        ):
            conn.execute(f"DELETE FROM {table} WHERE session_id = ?", (session_id,))
    return True


def list_sessions(limit: int = 20, user_id: str | None = None) -> list[dict]:
    """Danh sách session + số liệu tiến độ cho Dashboard.

    - user_id = None → TẤT CẢ (chỉ gọi từ code nội bộ/test trực tiếp store).
    - user_id = "__legacy_only__" (sentinel từ route no-token) → CHỈ session
      legacy user_id='' — không lộ session của user thật (review PR #25).
    - user_id khác → CHỈ session của user đó; legacy không tự động được chia sẻ.

    Phoenix-mentor review (PR #7): tránh N+1 query — 3 câu GROUP BY tổng
    hợp thay vì 3×N query con trong vòng lặp (N = số session hiển thị).
    """
    if user_id == "__legacy_only__":
        where = "WHERE user_id = ''"
        params: list = []
    elif user_id is not None:
        where = "WHERE user_id = ?"
        params = [user_id]
    else:
        where = ""
        params = []
    params_limit = [*params, limit]
    rows = (
        _conn()
        .execute(
            f"SELECT session_id, research_question, corpus_version, created_at, updated_at, user_id "
            f"FROM research_session {where} ORDER BY updated_at DESC LIMIT ?",
            params_limit,
        )
        .fetchall()
    )
    sids = [r["session_id"] for r in rows]
    if not sids:
        return []

    # 1 query đếm paper theo session
    placeholders = ",".join("?" for _ in sids)
    papers_by = {
        r["session_id"]: r["n"]
        for r in _conn()
        .execute(
            f"SELECT session_id, COUNT(*) AS n FROM paper WHERE session_id IN ({placeholders}) GROUP BY session_id",
            sids,
        )
        .fetchall()
    }
    # 1 query đếm corpus membership theo session
    corpus_by = {
        r["session_id"]: r["n"]
        for r in _conn()
        .execute(
            f"SELECT session_id, COUNT(*) AS n FROM screening_result "
            f"WHERE session_id IN ({placeholders}) "
            f"AND review_status IN ('Accepted', 'Overridden') "
            f"AND final_classification IN ('Relevant', 'Partially Relevant') "
            f"GROUP BY session_id",
            sids,
        )
        .fetchall()
    }
    # 1 query draft status mới nhất theo session (max draft_id)
    draft_by = {
        r["session_id"]: r["status"]
        for r in _conn()
        .execute(
            f"SELECT session_id, status FROM review_draft "
            f"WHERE draft_id IN (SELECT MAX(draft_id) FROM review_draft "
            f"WHERE session_id IN ({placeholders}) GROUP BY session_id)",
            sids,
        )
        .fetchall()
    }

    sessions = []
    for r in rows:
        sid = r["session_id"]
        sessions.append(
            {
                "session_id": sid,
                "research_question": r["research_question"],
                "corpus_version": r["corpus_version"],
                "created_at": r["created_at"],
                "updated_at": r["updated_at"],
                "papers_count": papers_by.get(sid, 0),
                "corpus_count": corpus_by.get(sid, 0),
                "draft_status": draft_by.get(sid),
                "user_id": r["user_id"],
            }
        )
    return sessions


def _row_to_paper(row: sqlite3.Row) -> PaperOut:
    keys = row.keys()
    return PaperOut(
        paper_id=row["paper_id"],
        session_id=row["session_id"],
        title=row["title"],
        authors=json.loads(row["authors_json"]),
        year=row["year"],
        venue=row["venue"],
        doi=row["doi"],
        abstract=row["abstract"],
        source_type=row["source_type"],
        cited_by_count=row["cited_by_count"] if "cited_by_count" in keys else 0,
        relevance_score=row["relevance_score"] if "relevance_score" in keys else 0.0,
        open_access=row["open_access"] if "open_access" in keys else "unknown",
        venue_quality=row["venue_quality"] if "venue_quality" in keys else "unknown",
        best_pdf_url=row["best_pdf_url"] if "best_pdf_url" in keys else "",
        landing_page_url=row["landing_page_url"] if "landing_page_url" in keys else "",
        license=row["license"] if "license" in keys else "",
    )


def upsert_papers(session_id: str, papers: list[PaperOut]) -> tuple[list[PaperOut], list[str]]:
    """Thêm paper vào Working Set; trả (added, skipped_duplicates).

    Dedupe theo paper_id (OpenAlex ID) hoặc DOI đã chuẩn hóa trong cùng
    session — FR-SRCH-04. Không ghi đè paper đã có (FR-SES-05 tinh thần).
    """
    conn = _conn()
    existing_ids = {
        r["paper_id"] for r in conn.execute("SELECT paper_id FROM paper WHERE session_id = ?", (session_id,)).fetchall()
    }
    existing_dois = {
        r["doi"]
        for r in conn.execute("SELECT doi FROM paper WHERE session_id = ? AND doi != ''", (session_id,)).fetchall()
    }

    added: list[PaperOut] = []
    skipped: list[str] = []
    now = _now()
    for paper in papers:
        if paper.paper_id in existing_ids or (paper.doi and _normalize_doi(paper.doi) in existing_dois):
            skipped.append(paper.paper_id)
            continue
        conn.execute(
            "INSERT INTO paper (paper_id, session_id, title, authors_json, year, venue, doi, abstract, source_type, cited_by_count, relevance_score, open_access, venue_quality, best_pdf_url, landing_page_url, license, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                paper.paper_id,
                session_id,
                paper.title,
                json.dumps(paper.authors, ensure_ascii=False),
                paper.year,
                paper.venue,
                _normalize_doi(paper.doi),
                paper.abstract,
                paper.source_type,
                paper.cited_by_count,
                paper.relevance_score,
                paper.open_access,
                paper.venue_quality,
                paper.best_pdf_url,
                paper.landing_page_url,
                paper.license,
                now,
            ),
        )
        existing_ids.add(paper.paper_id)
        if paper.doi:
            existing_dois.add(_normalize_doi(paper.doi))
        added.append(paper)
    conn.commit()
    return added, skipped


def get_working_set(session_id: str) -> list[PaperOut]:
    rows = (
        _conn()
        .execute(
            "SELECT * FROM paper WHERE session_id = ? ORDER BY created_at DESC, paper_id",
            (session_id,),
        )
        .fetchall()
    )
    return [_row_to_paper(r) for r in rows]


def remove_paper(session_id: str, paper_id: str) -> bool:
    """Remove a paper and its derived data from one session's working set."""
    conn = _conn()
    if get_paper(session_id, paper_id) is None:
        return False
    was_in_corpus = paper_id in _corpus_ids(session_id)
    conn.execute("DELETE FROM screening_result WHERE session_id = ? AND paper_id = ?", (session_id, paper_id))
    conn.execute("DELETE FROM paper_summary WHERE session_id = ? AND paper_id = ?", (session_id, paper_id))
    conn.execute("DELETE FROM paper WHERE session_id = ? AND paper_id = ?", (session_id, paper_id))
    if was_in_corpus:
        conn.execute(
            "UPDATE research_session SET corpus_version = corpus_version + 1, updated_at = ? WHERE session_id = ?",
            (_now(), session_id),
        )
        conn.execute(
            "UPDATE review_draft SET status = 'Stale', updated_at = ? WHERE session_id = ? AND status != 'Stale'",
            (_now(), session_id),
        )
    conn.commit()
    if was_in_corpus:
        invalidate_stale_approvals(session_id, get_session(session_id)["corpus_version"])
    return True


def get_paper(session_id: str, paper_id: str) -> PaperOut | None:
    """Truy vấn theo cặp (session_id, paper_id) — session isolation (PRD mục Session)."""
    row = (
        _conn()
        .execute(
            "SELECT * FROM paper WHERE session_id = ? AND paper_id = ?",
            (session_id, paper_id),
        )
        .fetchone()
    )
    return _row_to_paper(row) if row else None


# ---------------------------------------------------------------------------
# Screening (W2) — classification (AI) + review (user) + Confirmed Corpus.
# ---------------------------------------------------------------------------

_CORPUS_LABELS = ("Relevant", "Partially Relevant")


def save_screening_result(
    session_id: str,
    paper_id: str,
    classification_status: str,
    classification_error: str = "",
    ai_classification: str | None = None,
    reason: str = "",
    evidence: dict | None = None,
) -> None:
    """Lưu kết quả phân loại AI — classification_status tách khỏi review_status."""
    _conn().execute(
        "INSERT INTO screening_result (session_id, paper_id, classification_status, "
        "classification_error, ai_classification, reason, evidence_json, classified_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?) "
        "ON CONFLICT (session_id, paper_id) DO UPDATE SET "
        "classification_status = excluded.classification_status, "
        "classification_error = excluded.classification_error, "
        "ai_classification = excluded.ai_classification, "
        "reason = excluded.reason, evidence_json = excluded.evidence_json, "
        "classified_at = excluded.classified_at",
        (
            session_id,
            paper_id,
            classification_status,
            classification_error,
            ai_classification,
            reason,
            __import__("json").dumps(evidence or {}, ensure_ascii=False),
            _now(),
        ),
    )
    _conn().commit()


def get_screening(session_id: str, paper_id: str) -> dict | None:
    row = (
        _conn()
        .execute(
            "SELECT * FROM screening_result WHERE session_id = ? AND paper_id = ?",
            (session_id, paper_id),
        )
        .fetchone()
    )
    return _screening_row(row) if row else None


def list_screening(session_id: str) -> list[dict]:
    rows = (
        _conn()
        .execute(
            "SELECT * FROM screening_result WHERE session_id = ? ORDER BY screening_id",
            (session_id,),
        )
        .fetchall()
    )
    return [_screening_row(r) for r in rows]


def _screening_row(row) -> dict:
    return {
        "paper_id": row["paper_id"],
        "classification_status": row["classification_status"],
        "classification_error": row["classification_error"],
        "ai_classification": row["ai_classification"],
        "reason": row["reason"],
        "evidence": json.loads(row["evidence_json"] or "{}"),
        "review_status": row["review_status"],
        "final_classification": row["final_classification"],
        "override_note": row["override_note"],
    }


def _membership(session_id: str, paper_id: str) -> bool:
    """FR-SCRN-07: corpus membership = Accepted/Overridden + final ∈ Relevant/Partially."""
    row = (
        _conn()
        .execute(
            "SELECT review_status, final_classification FROM screening_result WHERE session_id = ? AND paper_id = ?",
            (session_id, paper_id),
        )
        .fetchone()
    )
    if row is None:
        return False
    return row["review_status"] in ("Accepted", "Overridden") and row["final_classification"] in _CORPUS_LABELS


def _corpus_ids(session_id: str) -> set[str]:
    rows = _conn().execute("SELECT paper_id FROM screening_result WHERE session_id = ?", (session_id,)).fetchall()
    return {r["paper_id"] for r in rows if _membership(session_id, r["paper_id"])}


def apply_review_decision(
    session_id: str,
    paper_id: str,
    review_status: str,
    final_classification: str | None,
    override_note: str = "",
) -> int:
    """Áp quyết định Accept/Reject/Override của người dùng (FR-SCRN-04).

    ai_classification KHÔNG bị ghi đè. corpus_version chỉ tăng khi membership
    thực sự thay đổi (FR-SES-07). Trả về corpus_version sau khi áp.
    """
    before = _corpus_ids(session_id)
    _conn().execute(
        "UPDATE screening_result SET review_status = ?, final_classification = ?, "
        "override_note = ?, reviewed_at = ? WHERE session_id = ? AND paper_id = ?",
        (review_status, final_classification, override_note, _now(), session_id, paper_id),
    )
    _conn().commit()
    after = _corpus_ids(session_id)
    if before != after:
        _conn().execute(
            "UPDATE research_session SET corpus_version = corpus_version + 1, updated_at = ? WHERE session_id = ?",
            (_now(), session_id),
        )
        _conn().commit()
        # FR-APR-08: membership đổi → corpus_version mới → snapshot Active cũ
        # stale ngay tại thời điểm này (không chờ admin endpoint).
        invalidate_stale_approvals(session_id, get_session(session_id)["corpus_version"])
    return get_session(session_id)["corpus_version"]


def get_corpus(session_id: str) -> list[PaperOut]:
    """Confirmed Corpus hiện hành — danh sách paper (FR-SCRN-07)."""
    ids = _corpus_ids(session_id)
    if not ids:
        return []
    placeholders = ",".join("?" for _ in ids)
    rows = (
        _conn()
        .execute(
            f"SELECT * FROM paper WHERE session_id = ? AND paper_id IN ({placeholders})",
            (session_id, *ids),
        )
        .fetchall()
    )
    return [_row_to_paper(r) for r in rows]


# ---------------------------------------------------------------------------
# Paper Summary (W3) — 5 trường + provenance từng trường.
# ---------------------------------------------------------------------------


def save_summary(session_id: str, paper_id: str, summary: dict) -> None:
    """Lưu summary — mỗi trường có value/not_mentioned/provenance độc lập.

    LLM sinh lại summary không xóa cờ user_edited của trường người dùng đã
    sửa — giá trị của trường đó cũng không bị ghi đè âm thầm (FR-SES-05).
    """
    conn = _conn()
    existing = get_summary(session_id, paper_id)
    if existing and existing["user_edited"]:
        # giữ nguyên bản người dùng đã sửa; chỉ cập nhật trạng thái thực thi
        conn.execute(
            "UPDATE paper_summary SET summary_status = ?, generated_at = ? WHERE session_id = ? AND paper_id = ?",
            (summary["summary_status"], _now(), session_id, paper_id),
        )
        conn.commit()
        return
    conn.execute(
        "INSERT INTO paper_summary (session_id, paper_id, summary_status, "
        "fields_json, source_type, language, user_edited, truncated, generated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?) "
        "ON CONFLICT (session_id, paper_id) DO UPDATE SET "
        "summary_status = excluded.summary_status, fields_json = excluded.fields_json, "
        "source_type = excluded.source_type, language = excluded.language, truncated = excluded.truncated, "
        "generated_at = excluded.generated_at",
        (
            session_id,
            paper_id,
            summary["summary_status"],
            json.dumps(summary.get("fields", {}), ensure_ascii=False),
            summary.get("source_type", ""),
            summary.get("language", "en"),
            summary.get("truncated", False),
            _now(),
        ),
    )
    conn.commit()


def get_summary(session_id: str, paper_id: str) -> dict | None:
    row = (
        _conn()
        .execute(
            "SELECT * FROM paper_summary WHERE session_id = ? AND paper_id = ?",
            (session_id, paper_id),
        )
        .fetchone()
    )
    return _summary_row(row) if row else None


def list_summaries(session_id: str) -> list[dict]:
    rows = (
        _conn()
        .execute(
            "SELECT * FROM paper_summary WHERE session_id = ? ORDER BY generated_at",
            (session_id,),
        )
        .fetchall()
    )
    return [_summary_row(r) for r in rows]


def _summary_row(row) -> dict:
    keys = row.keys()
    return {
        "paper_id": row["paper_id"],
        "summary_status": row["summary_status"],
        "fields": json.loads(row["fields_json"] or "{}"),
        "source_type": row["source_type"],
        "language": row["language"] if "language" in keys else "en",
        "user_edited": bool(row["user_edited"]),
        "truncated": bool(row["truncated"]),
        # Field approvals (fix #4 audit 28/11) — cột do migration thêm; row cũ
        # không có cột thì trả {} (giữ tương thích DB dựng trước migration).
        "approvals": (json.loads(row["approvals_json"] or "{}") if "approvals_json" in keys else {}),
    }


def update_summary_approval(session_id: str, paper_id: str, field_name: str, approved: bool) -> dict | None:
    """Persist tick Approve của user cho 1 trường summary (fix #4 audit 28/11).

    Reload không được làm mất tick — người dùng cần thấy trường nào đã duyệt.
    """
    summary = get_summary(session_id, paper_id)
    if summary is None or field_name not in summary["fields"]:
        return None
    conn = _conn()
    approvals = summary.get("approvals", {})
    if approved:
        approvals[field_name] = True
    else:
        approvals.pop(field_name, None)
    conn.execute(
        "UPDATE paper_summary SET approvals_json = ? WHERE session_id = ? AND paper_id = ?",
        (json.dumps(approvals, ensure_ascii=False), session_id, paper_id),
    )
    conn.commit()
    summary["approvals"] = approvals
    return summary


def update_summary_field(session_id: str, paper_id: str, field_name: str, value: str) -> dict | None:
    """Sửa một trường — đánh dấu user_edited, giữ provenance gốc (FR-SUMM-05)."""
    summary = get_summary(session_id, paper_id)
    if summary is None or field_name not in summary["fields"]:
        return None
    conn = _conn()
    summary["fields"][field_name]["value"] = value
    summary["fields"][field_name]["user_edited"] = True
    summary["user_edited"] = True
    conn.execute(
        "UPDATE paper_summary SET fields_json = ?, user_edited = 1 WHERE session_id = ? AND paper_id = ?",
        (json.dumps(summary["fields"], ensure_ascii=False), session_id, paper_id),
    )
    conn.commit()
    return summary


# ---------------------------------------------------------------------------
# RAG Exchange (W4) — lịch sử giữ nguyên tại thời điểm hỏi (FR-RAG-12).
# ---------------------------------------------------------------------------


def save_rag_exchange(session_id: str, question: str, result: dict) -> dict:
    conn = _conn()
    now = _now()
    cur = conn.execute(
        "INSERT INTO rag_exchange (session_id, question, answer, answer_status, "
        "citations_json, corpus_version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            session_id,
            question,
            result["answer"],
            result["answer_status"],
            json.dumps(result.get("citations", []), ensure_ascii=False),
            result["corpus_version"],
            now,
        ),
    )
    conn.commit()
    return {
        "exchange_id": cur.lastrowid,
        "session_id": session_id,
        "question": question,
        "answer": result["answer"],
        "answer_status": result["answer_status"],
        "citations": result.get("citations", []),
        "corpus_version": result["corpus_version"],
        "created_at": now,
    }


def list_rag_exchanges(session_id: str) -> list[dict]:
    rows = (
        _conn()
        .execute(
            "SELECT * FROM rag_exchange WHERE session_id = ? ORDER BY exchange_id DESC LIMIT 50",
            (session_id,),
        )
        .fetchall()
    )
    return [
        {
            "exchange_id": r["exchange_id"],
            "question": r["question"],
            "answer": r["answer"],
            "answer_status": r["answer_status"],
            "citations": json.loads(r["citations_json"] or "[]"),
            "corpus_version": r["corpus_version"],
            "created_at": r["created_at"],
        }
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Chat log (Agent chat) — persistence cho restore sau navigate/F5.
# ---------------------------------------------------------------------------


def save_chat_message(
    session_id: str, role: str, content: str, status: str = "complete", refusal_reason: str = ""
) -> dict:
    """Lưu 1 lượt chat (user hoặc assistant) — FAIL LOUDLY nếu role sai."""
    if role not in ("user", "assistant"):
        raise ValueError(f"chat_message role không hợp lệ: {role!r}")
    conn = _conn()
    now = _now()
    cur = conn.execute(
        "INSERT INTO chat_message (session_id, role, content, status, refusal_reason, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (session_id, role, content, status, refusal_reason, now),
    )
    conn.commit()
    return {
        "message_id": cur.lastrowid,
        "session_id": session_id,
        "role": role,
        "content": content,
        "status": status,
        "refusal_reason": refusal_reason,
        "created_at": now,
    }


def list_chat_messages(session_id: str, limit: int = 100) -> list[dict]:
    """Chat log theo thứ tự thời gian (message_id ASC) — FE khôi phục hội thoại."""
    rows = (
        _conn()
        .execute(
            "SELECT * FROM chat_message WHERE session_id = ? ORDER BY message_id DESC LIMIT ?",
            (session_id, limit),
        )
        .fetchall()
    )
    return [
        {
            "message_id": r["message_id"],
            "session_id": r["session_id"],
            "role": r["role"],
            "content": r["content"],
            "status": r["status"],
            "refusal_reason": r["refusal_reason"],
            "created_at": r["created_at"],
        }
        for r in reversed(rows)
    ]


# ---------------------------------------------------------------------------
# Review Draft (W4) — Synthesis + Matrix + claims; approval ở trang Review.
# ---------------------------------------------------------------------------


def save_draft(session_id: str, draft: dict) -> dict:
    conn = _conn()
    now = _now()
    import hashlib

    content_hash = hashlib.sha256(draft["content"].encode()).hexdigest()
    conn.execute(
        "INSERT INTO review_draft (session_id, content, matrix_json, claims_json, "
        "unsupported_count, status, corpus_version, content_hash, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, 'Pending Review', ?, ?, ?, ?)",
        (
            session_id,
            draft["content"],
            json.dumps(draft.get("matrix", []), ensure_ascii=False),
            json.dumps(draft.get("claims", []), ensure_ascii=False),
            draft.get("unsupported_count", 0),
            draft["corpus_version"],
            content_hash,
            now,
            now,
        ),
    )
    conn.commit()
    return get_latest_draft(session_id)


def get_latest_draft(session_id: str) -> dict | None:
    row = (
        _conn()
        .execute(
            "SELECT * FROM review_draft WHERE session_id = ? ORDER BY draft_id DESC LIMIT 1",
            (session_id,),
        )
        .fetchone()
    )
    return _draft_row(row) if row else None


def _draft_row(row) -> dict:
    return {
        "draft_id": row["draft_id"],
        "session_id": row["session_id"],
        "content": row["content"],
        "matrix": json.loads(row["matrix_json"] or "[]"),
        "claims": json.loads(row["claims_json"] or "[]"),
        "unsupported_count": row["unsupported_count"],
        "status": row["status"],
        "corpus_version": row["corpus_version"],
        "content_hash": row["content_hash"],
        "created_at": row["created_at"],
    }


def set_draft_status(session_id: str, draft_id: int, status: str) -> dict | None:
    _conn().execute(
        "UPDATE review_draft SET status = ?, updated_at = ? WHERE session_id = ? AND draft_id = ?",
        (status, _now(), session_id, draft_id),
    )
    _conn().commit()
    return get_latest_draft(session_id)


# ---------------------------------------------------------------------------
# Approval Snapshot & Export Record (W5 — PRD v1.1 mục 11.2 Approval/Export).
# ---------------------------------------------------------------------------


def create_approval_snapshot(session_id: str, draft_id: int) -> dict | None:
    """Tạo Approval Snapshot bất biến khi người dùng duyệt (FR-APR-02).

    - approved_content_snapshot: nội dung canonical bất biến (content + matrix
      + claims của draft tại thời điểm duyệt).
    - approved_content_hash: hash canonical content.
    - approved_corpus_version: corpus version HIỆN HÀNH của session tại thời
      điểm duyệt (FR-APR-02) — không phải corpus version lúc tạo draft.
    Snapshot Active duy nhất cho một draft; approve lại → snapshot cũ invalidated.
    """
    draft = get_draft_by_id(session_id, draft_id)
    if draft is None:
        return None
    if draft["unsupported_count"] > 0:
        return {"error": "unsupported_claims", "unsupported_count": draft["unsupported_count"]}
    # FR-APR-02: chỉ approve draft hợp lệ — draft generation failed (content rỗng)
    # không có gì để phê duyệt; hash của chuỗi rỗng là vô nghĩa.
    if not (draft["content"] or "").strip():
        return {"error": "empty_draft"}
    if not draft["claims"]:
        return {"error": "empty_claims"}

    conn = _conn()
    now = _now()
    # FR-APR-03/07: approve lại cùng draft → snapshot cũ invalidated
    conn.execute(
        "UPDATE approval_snapshot SET status = 'Invalidated' "
        "WHERE session_id = ? AND draft_id = ? AND status = 'Active'",
        (session_id, draft_id),
    )
    import hashlib

    content_hash = hashlib.sha256(draft["content"].encode()).hexdigest()
    snapshot = {
        "content": draft["content"],
        "comparison_matrix": draft["matrix"],
        "claims": draft["claims"],
    }
    # FR-APR-02: approved_corpus_version = corpus version HIỆN HÀNH của session
    current_corpus_version = get_session(session_id)["corpus_version"]
    conn.execute(
        "INSERT INTO approval_snapshot (session_id, draft_id, approved_version, "
        "approved_content_snapshot, approved_content_hash, approved_corpus_version, "
        "status, approved_at) VALUES (?, ?, 1, ?, ?, ?, 'Active', ?)",
        (
            session_id,
            draft_id,
            json.dumps(snapshot, ensure_ascii=False),
            content_hash,
            current_corpus_version,
            now,
        ),
    )
    conn.execute(
        "UPDATE review_draft SET status = 'Approved', updated_at = ? WHERE session_id = ? AND draft_id = ?",
        (now, session_id, draft_id),
    )
    conn.commit()
    return get_active_approval(session_id, draft_id)


def get_active_approval(session_id: str, draft_id: int) -> dict | None:
    row = (
        _conn()
        .execute(
            "SELECT * FROM approval_snapshot WHERE session_id = ? AND draft_id = ? "
            "AND status = 'Active' ORDER BY approval_id DESC LIMIT 1",
            (session_id, draft_id),
        )
        .fetchone()
    )
    return _approval_row(row) if row else None


def get_draft_by_id(session_id: str, draft_id: int) -> dict | None:
    row = (
        _conn()
        .execute(
            "SELECT * FROM review_draft WHERE session_id = ? AND draft_id = ?",
            (session_id, draft_id),
        )
        .fetchone()
    )
    return _draft_row(row) if row else None


def _approval_row(row) -> dict:
    return {
        "approval_id": row["approval_id"],
        "session_id": row["session_id"],
        "draft_id": row["draft_id"],
        "approved_version": row["approved_version"],
        "approved_content_snapshot": json.loads(row["approved_content_snapshot"] or "{}"),
        "approved_content_hash": row["approved_content_hash"],
        "approved_corpus_version": row["approved_corpus_version"],
        "status": row["status"],
        "approved_at": row["approved_at"],
    }


def invalidate_stale_approvals(session_id: str, current_corpus_version: int) -> int:
    """FR-APR-08: snapshot Active nhưng approved_corpus_version khác corpus hiện
    hành → invalidate. Trả số snapshot bị invalidate."""
    conn = _conn()
    cur = conn.execute(
        "UPDATE approval_snapshot SET status = 'Invalidated' "
        "WHERE session_id = ? AND status = 'Active' AND approved_corpus_version != ?",
        (session_id, current_corpus_version),
    )
    conn.commit()
    return cur.rowcount


def save_export_record(approval_id: int, file_name: str, export_file_hash: str) -> dict:
    """FR-APR-05: mỗi file DOCX một Export Record riêng, không ghi đè."""
    conn = _conn()
    now = _now()
    cur = conn.execute(
        "INSERT INTO export_record (approval_id, file_name, export_file_hash, exported_at) VALUES (?, ?, ?, ?)",
        (approval_id, file_name, export_file_hash, now),
    )
    conn.commit()
    return {
        "export_id": cur.lastrowid,
        "approval_id": approval_id,
        "file_name": file_name,
        "export_file_hash": export_file_hash,
        "exported_at": now,
    }


def list_export_records(approval_id: int, session_id: str | None = None) -> list[dict]:
    """Export records của 1 approval. session_id khác None → verify approval
    thuộc đúng session (gap #1 audit vi mô 29/11: approval_id đoán được —
    leak file_name + hash của user khác nếu chỉ check session ở route)."""
    if session_id is not None:
        owned = (
            _conn()
            .execute(
                "SELECT 1 FROM approval_snapshot WHERE approval_id = ? AND session_id = ?",
                (approval_id, session_id),
            )
            .fetchone()
        )
        if owned is None:
            return []
    rows = (
        _conn()
        .execute(
            "SELECT * FROM export_record WHERE approval_id = ? ORDER BY export_id DESC",
            (approval_id,),
        )
        .fetchall()
    )
    return [
        {
            "export_id": r["export_id"],
            "approval_id": r["approval_id"],
            "file_name": r["file_name"],
            "export_file_hash": r["export_file_hash"],
            "exported_at": r["exported_at"],
        }
        for r in rows
    ]


def update_draft_content(session_id: str, draft_id: int, content: str) -> dict | None:
    """Sửa nội dung draft (FR-APR-03/07): content mới + hash mới + về Pending Review.

    Điểm DUY NHẤT được phép sửa content — bảo đảm content_hash luôn khớp content.
    """
    import hashlib

    conn = _conn()
    now = _now()
    content_hash = hashlib.sha256(content.encode()).hexdigest()
    conn.execute(
        "UPDATE review_draft SET content = ?, content_hash = ?, status = 'Pending Review', "
        "updated_at = ? WHERE session_id = ? AND draft_id = ?",
        (content, content_hash, now, session_id, draft_id),
    )
    conn.commit()
    return get_draft_by_id(session_id, draft_id)


def update_draft_claims(session_id: str, draft_id: int, claims: list[dict]) -> dict | None:
    """Cập nhật claims sau khi người dùng sửa/loại bỏ claim (FR-GEN-06).

    Điểm DUY NHẤT sửa claims — unsupported_count tính lại từ claims mới,
    tránh trạng thái cũ đè lên kết quả filter.
    """
    unsup = sum(1 for c in claims if c.get("support_status") == "unsupported")
    conn = _conn()
    conn.execute(
        "UPDATE review_draft SET claims_json = ?, unsupported_count = ?, status = 'Pending Review', updated_at = ? "
        "WHERE session_id = ? AND draft_id = ?",
        (json.dumps(claims, ensure_ascii=False), unsup, _now(), session_id, draft_id),
    )
    _conn().execute(
        "UPDATE approval_snapshot SET status = 'Invalidated' WHERE session_id = ? AND draft_id = ? AND status = 'Active'",
        (session_id, draft_id),
    )
    conn.commit()
    return get_draft_by_id(session_id, draft_id)
