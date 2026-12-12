"""Reliability test suite — session isolation, duplicate, stale approval,
LLM failure modes (timeout/402/429/invalid JSON), secrets & logging audit.

Mở rộng tests/ có sẵn — chạy trực tiếp bằng pytest:
    pytest tests/test_reliability.py -v

Các test không phụ thuộc LLM thật (mock/fake theo setup có sẵn) nên chạy nhanh.
"""

from __future__ import annotations

import threading
import uuid
from pathlib import Path

import pytest

from src.models.schemas import PaperOut
from src.services import session_store
from src.services.session_store import (
    apply_review_decision,
    create_approval_snapshot,
    create_session,
    get_active_approval,
    get_corpus,
    get_session,
    get_working_set,
    save_draft,
    upsert_papers,
)


def _mk_session() -> str:
    return create_session("RQ test", uuid.uuid4().hex)["session_id"]


def _mk_paper(pid: str, doi: str = "", abstract: str = "RAG hallucination") -> PaperOut:
    return PaperOut(
        paper_id=pid,
        title=f"Title {pid}",
        authors=["A"],
        year=2024,
        venue="V",
        doi=doi,
        abstract=abstract,
        source_type="abstract",
        openalex_url=f"https://openalex.org/{pid}",
    )


def _accept(session_id: str, pid: str, label: str = "Relevant") -> None:
    """Screen (required bởi FR-SCRN-04) rồi accept — đúng flow nghiệp vụ."""
    session_store.save_screening_result(
        session_id,
        pid,
        "completed",
        "",
        label,
        "r",
        {"source_type": "abstract", "source_reference": "x", "snippet": "y"},
    )
    session_store.apply_review_decision(session_id, pid, "Accepted", label, "")


@pytest.fixture()
def fresh_db(tmp_path, monkeypatch):
    """DB cách ly cho mỗi test — không đụng data/app.db thật.

    Patch _db_file (trả Path từ DATABASE_URL) trỏ sang tmp_path; connection
    per-thread cache phải reset để thread mới mở DB mới. Main thread khởi tạo
    schema TRƯỚC để các thread con chỉ INSERT (tránh executescript đồng thời
    gây 'database is locked' trên Windows).
    """
    db_path = tmp_path / "test.db"
    monkeypatch.setattr(session_store, "_db_file", lambda: db_path)
    session_store._LOCAL = threading.local()  # reset per-thread connections
    _conn = session_store._conn()  # khởi tạo schema trong thread chính
    _conn.execute("SELECT 1")  # touch
    yield str(db_path)
    # teardown: đóng conn của thread chính
    conn = getattr(session_store._LOCAL, "conn", None)
    if conn is not None:
        conn.close()
        session_store._LOCAL = threading.local()


# ---------------------------------------------------------------------------
# Session isolation
# ---------------------------------------------------------------------------


class TestSessionIsolation:
    def test_papers_isolated_between_sessions(self, fresh_db):
        s1 = _mk_session()
        s2 = _mk_session()
        upsert_papers(s1, [_mk_paper("W1")])
        assert len(get_working_set(s1)) == 1
        assert get_working_set(s2) == []

    def test_corpus_isolated(self, fresh_db):
        s1 = _mk_session()
        s2 = _mk_session()
        upsert_papers(s1, [_mk_paper("W1")])
        _accept(s1, "W1")
        assert len(get_corpus(s1)) == 1
        assert get_corpus(s2) == []

    def test_approval_isolated(self, fresh_db):
        s1 = _mk_session()
        s2 = _mk_session()
        upsert_papers(s1, [_mk_paper("W1")])
        _accept(s1, "W1")
        saved = save_draft(
            s1,
            {
                "content": "Draft for A",
                "matrix": [],
                "claims": [{"claim_text": "Draft for A", "paper_ids": ["W1"], "support_status": "supported"}],
                "unsupported_count": 0,
                "corpus_version": get_session(s1)["corpus_version"],
            },
        )
        snap = create_approval_snapshot(s1, saved["draft_id"])
        assert snap.get("approval_id") is not None
        assert get_active_approval(s2, saved["draft_id"]) is None
        assert get_active_approval(s1, saved["draft_id"])["approval_id"] == snap["approval_id"]

    def test_same_paper_id_two_sessions_isolated(self, fresh_db):
        """Cùng paper_id trong 2 session — sửa screening session này không ảnh hưởng session kia."""
        s1 = _mk_session()
        s2 = _mk_session()
        for sid in (s1, s2):
            upsert_papers(sid, [_mk_paper("W1")])
        session_store.save_screening_result(
            s1,
            "W1",
            "completed",
            "",
            "Relevant",
            "r",
            {"source_type": "abstract", "source_reference": "x", "snippet": "y"},
        )
        assert session_store.get_screening(s1, "W1")["ai_classification"] == "Relevant"
        assert session_store.get_screening(s2, "W1") is None

    def test_concurrent_sessions_no_cross_write(self, fresh_db):
        """2 thread tạo session + ghi paper đồng thời — dữ liệu không lẫn."""
        results = {}

        def worker(name: str, pid: str) -> None:
            sid = create_session(f"RQ {name}", uuid.uuid4().hex)["session_id"]
            upsert_papers(sid, [_mk_paper(pid)])
            results[name] = sid

        t1 = threading.Thread(target=worker, args=("X", "WX1"))
        t2 = threading.Thread(target=worker, args=("Y", "WY1"))
        t1.start()
        t2.start()
        t1.join()
        t2.join()

        assert {p.paper_id for p in get_working_set(results["X"])} == {"WX1"}
        assert {p.paper_id for p in get_working_set(results["Y"])} == {"WY1"}


# ---------------------------------------------------------------------------
# Duplicate paper (FR-SRCH-04)
# ---------------------------------------------------------------------------


class TestDuplicatePapers:
    def test_add_same_paper_twice_no_dup(self, fresh_db):
        s = _mk_session()
        added1, skipped1 = upsert_papers(s, [_mk_paper("W1", doi="10.1/w1")])
        added2, skipped2 = upsert_papers(s, [_mk_paper("W1", doi="10.1/w1")])
        assert len(added1) == 1
        assert added2 == []
        assert skipped2 == ["W1"]
        assert len(get_working_set(s)) == 1

    def test_same_doi_different_id_is_dup(self, fresh_db):
        """DOI trùng (khác OpenAlex ID) vẫn bị dedupe — FR-SRCH-04."""
        s = _mk_session()
        upsert_papers(s, [_mk_paper("W1", doi="10.1/same")])
        added, skipped = upsert_papers(s, [_mk_paper("W2", doi="10.1/SAME")])  # doi case-insensitive
        assert added == []
        assert skipped == ["W2"]

    def test_same_paper_two_sessions_allowed(self, fresh_db):
        s1 = _mk_session()
        s2 = _mk_session()
        for sid in (s1, s2):
            upsert_papers(sid, [_mk_paper("W1")])
        assert len(get_working_set(s1)) == 1
        assert len(get_working_set(s2)) == 1


# ---------------------------------------------------------------------------
# Stale approval + corpus versioning (FR-APR-04, FR-APR-08)
# ---------------------------------------------------------------------------


class TestStaleApproval:
    def _setup_approved(self) -> tuple[str, int, dict]:
        s = _mk_session()
        upsert_papers(s, [_mk_paper("W1")])
        _accept(s, "W1")
        v1 = get_session(s)["corpus_version"]
        saved = save_draft(
            s,
            {
                "content": "content v1",
                "matrix": [],
                "claims": [{"claim_text": "content v1", "paper_ids": ["W1"], "support_status": "supported"}],
                "unsupported_count": 0,
                "corpus_version": v1,
            },
        )
        snap = create_approval_snapshot(s, saved["draft_id"])
        return s, v1, snap

    def test_corpus_change_invalidates_approval(self, fresh_db):
        s, v1, snap = self._setup_approved()
        assert snap["approved_corpus_version"] == v1
        assert snap["status"] == "Active"
        upsert_papers(s, [_mk_paper("W2")])
        _accept(s, "W2")
        v2 = get_session(s)["corpus_version"]
        assert v2 > v1
        assert get_active_approval(s, snap["draft_id"]) is None

    def test_rejection_also_invalidates(self, fresh_db):
        s, v1, snap = self._setup_approved()
        session_store.apply_review_decision(s, "W1", "Rejected", None, "")
        v2 = get_session(s)["corpus_version"]
        assert v2 > v1
        assert get_active_approval(s, snap["draft_id"]) is None

    def test_review_accept_same_label_no_version_bump(self, fresh_db):
        """FR-SES-07: membership KHÔNG đổi → corpus_version giữ nguyên."""
        s, v1, _ = self._setup_approved()
        # accept lại W1 (đã in corpus, nhãn giống) → version không đổi
        _accept(s, "W1")
        assert get_session(s)["corpus_version"] == v1


# ---------------------------------------------------------------------------
# Empty/failed draft approval guard (fix phiên này)
# ---------------------------------------------------------------------------


class TestEmptyDraftGuard:
    def test_empty_content_draft_cannot_be_approved(self, fresh_db):
        s = _mk_session()
        upsert_papers(s, [_mk_paper("W1")])
        _accept(s, "W1")
        saved = save_draft(
            s,
            {
                "content": "",
                "matrix": [],
                "claims": [],
                "unsupported_count": 0,
                "corpus_version": 1,
            },
        )
        result = create_approval_snapshot(s, saved["draft_id"])
        assert result == {"error": "empty_draft"}

    def test_whitespace_content_draft_cannot_be_approved(self, fresh_db):
        s = _mk_session()
        upsert_papers(s, [_mk_paper("W1")])
        apply_review_decision(s, "W1", "Accepted", "Relevant", "")
        saved = save_draft(
            s,
            {
                "content": "   \n  ",
                "matrix": [],
                "claims": [],
                "unsupported_count": 0,
                "corpus_version": 1,
            },
        )
        result = create_approval_snapshot(s, saved["draft_id"])
        assert result == {"error": "empty_draft"}

    def test_unsupported_claims_block_approval(self, fresh_db):
        s = _mk_session()
        upsert_papers(s, [_mk_paper("W1")])
        _accept(s, "W1")
        saved = save_draft(
            s,
            {
                "content": "has content",
                "matrix": [],
                "claims": [],
                "unsupported_count": 2,
                "corpus_version": 1,
            },
        )
        result = create_approval_snapshot(s, saved["draft_id"])
        assert result["error"] == "unsupported_claims"
        assert result["unsupported_count"] == 2


# ---------------------------------------------------------------------------
# LLM failure modes — screening không gán nhãn giả (FR-SCRN-08)
# ---------------------------------------------------------------------------


class TestScreeningFailureModes:
    @pytest.mark.asyncio
    async def test_llm_error_gives_failed_not_label(self, monkeypatch):
        from src.services import screening

        class ExplodingLLM:
            async def ainvoke(self, _prompt):
                raise RuntimeError("Error code: 500 - provider exploded")

        monkeypatch.setattr(screening, "get_llm", lambda _t: ExplodingLLM())
        result = await screening.classify_paper(_mk_paper("W1"), "RQ")
        assert result["classification_status"] == "failed"
        assert result.get("ai_classification") is None

    @pytest.mark.asyncio
    async def test_invalid_json_gives_failed_not_label(self, monkeypatch):
        from src.services import screening

        class JunkLLM:
            async def ainvoke(self, _prompt):
                class R:
                    content = "this is not json at all {{"

                return R()

        monkeypatch.setattr(screening, "get_llm", lambda _t: JunkLLM())
        result = await screening.classify_paper(_mk_paper("W1"), "RQ")
        assert result["classification_status"] == "failed"

    @pytest.mark.asyncio
    async def test_timeout_classified_as_timeout(self, monkeypatch):
        from src.services import screening

        class SlowLLM:
            async def ainvoke(self, _prompt):
                raise TimeoutError("Request timed out after 30s")

        monkeypatch.setattr(screening, "get_llm", lambda _t: SlowLLM())
        result = await screening.classify_paper(_mk_paper("W1"), "RQ")
        assert result["classification_status"] == "timeout"

    @pytest.mark.asyncio
    async def test_429_is_technical_failure(self, monkeypatch):
        from src.services import screening

        class RateLimitedLLM:
            async def ainvoke(self, _prompt):
                raise RuntimeError("Error code: 429 - Rate limit exceeded: free-models-per-day")

        monkeypatch.setattr(screening, "get_llm", lambda _t: RateLimitedLLM())
        result = await screening.classify_paper(_mk_paper("W1"), "RQ")
        assert result["classification_status"] == "failed"
        assert "429" in result["classification_error"]

    @pytest.mark.asyncio
    async def test_402_is_technical_failure(self, monkeypatch):
        from src.services import screening

        class NoCreditsLLM:
            async def ainvoke(self, _prompt):
                raise RuntimeError("Error code: 402 - Insufficient credits")

        monkeypatch.setattr(screening, "get_llm", lambda _t: NoCreditsLLM())
        result = await screening.classify_paper(_mk_paper("W1"), "RQ")
        assert result["classification_status"] == "failed"
        assert "402" in result["classification_error"]


# ---------------------------------------------------------------------------
# Secrets & logging audit
# ---------------------------------------------------------------------------


class TestSecretsAudit:
    def test_env_not_committed_paths(self):
        gitignore = Path(".gitignore")
        if not gitignore.exists():
            pytest.skip("no .gitignore in this checkout")
        content = gitignore.read_text(encoding="utf-8")
        assert ".env" in content, ".env phải có trong .gitignore"

    def test_no_api_key_in_source(self):
        import re

        pattern = re.compile(r"sk-or-v1-[A-Za-z0-9]{20,}|sk-ant-[A-Za-z0-9]{20,}")
        violations = []
        for py in Path("src").rglob("*.py"):
            if pattern.search(py.read_text(encoding="utf-8", errors="ignore")):
                violations.append(str(py))
        assert violations == [], f"API key rò rỉ trong: {violations}"

    def test_no_api_key_in_frontend(self):
        import re

        pattern = re.compile(r"sk-or-v1-[A-Za-z0-9]{20,}")
        violations = []
        for ext in ("ts", "tsx", "js", "jsx"):
            for f in Path("frontendvip/client").rglob(f"*.{ext}"):
                if pattern.search(f.read_text(encoding="utf-8", errors="ignore")):
                    violations.append(str(f))
        for f in list(Path("frontend").rglob("*.ts")) + list(Path("frontend").rglob("*.tsx")):
            if pattern.search(f.read_text(encoding="utf-8", errors="ignore")):
                violations.append(str(f))
        assert violations == []

    def test_key_from_env_not_logged(self):
        import inspect

        from src.services import llm as llm_mod

        src = inspect.getsource(llm_mod)
        # api_key chỉ xuất hiện ở chỗ gán từ settings, không nằm trong logger call
        for line in src.splitlines():
            if "api_key" in line and ("print(" in line or "logger." in line):
                pytest.fail(f"api_key xuất hiện trong log/print: {line.strip()}")

    def test_config_reads_env_not_literal(self):
        import inspect

        from src.services import llm as llm_mod

        src = inspect.getsource(llm_mod)
        assert "sk-or" not in src, "llm.py không được chứa key literal"


# ---------------------------------------------------------------------------
# AI Log hook
# ---------------------------------------------------------------------------


class TestAILog:
    def test_ai_log_archive_exists(self):
        log_dir = Path(".ai-log/archive")
        if not log_dir.exists():
            pytest.skip("no .ai-log in this checkout")
        files = list(log_dir.glob("*.jsonl"))
        assert files, "AI Log archive trống — hook không ghi?"
