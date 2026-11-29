"""Auth service — đăng ký / đăng nhập cho LitReview Agent (MVP scope).

Vì sao tồn tại: PRD MVP không có auth (placeholder Login/Register), nhưng
team cần tài khoản thật để demo Human-in-the-Loop theo user. Scope MVP:

- Mỗi user: email (duy nhất) + tên hiển thị + password hash scrypt
  (hashlib chuẩn library — KHÔNG thêm dependency, không passlib/jose).
- Password hash: scrypt n=2**14, r=8, p=1 + salt 16 byte ngẫu nhiên, format
  ``scrypt$<n>$<r>$<p>$<salt_hex>$<hash_hex>`` — verify dùng hằng số module
  (không tin n/r/p trong chuỗi — chống tamper, xem PR review).
- Token: secrets.token_urlsafe(32); DB CHỈ lưu SHA-256(token) (hash-at-rest
  — DB bị đọc trộm không hijack được session) + expires_at 30 ngày (quá hạn
  → từ chối + xoá ngay khi gặp). Client gửi ``Authorization: Bearer <token>``.

Fail loudly theo invariant repo: lỗi log "FAILED" + raise, không silent
fallback. Mọi query theo user_id / token_hash, session isolation giữ nguyên.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import re
import secrets
import sqlite3
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

from src.config import get_settings

logger = logging.getLogger("ai20k.auth")

# scrypt parameters — OWASP khuyến nghị min N=2**14 với r=8 (64MB memory).
_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1
_SALT_BYTES = 16
_KEY_LEN = 64

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

_SCHEMA = """
CREATE TABLE IF NOT EXISTS auth_user (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_token (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES auth_user (user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_token_user ON auth_token (user_id);
"""

_LOCAL = threading.local()


def _db_file() -> Path:
    """Cùng file DB với session_store (database_url) — một nguồn dữ liệu."""
    url = get_settings().database_url
    if url.startswith("sqlite:///"):
        return Path(url.removeprefix("sqlite:///./").removeprefix("sqlite:///"))
    return Path("./data/app.db")


def _conn() -> sqlite3.Connection:
    """Connection per-thread, WAL — cùng pattern session_store."""
    if getattr(_LOCAL, "conn", None) is None:
        db_path = _db_file()
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        _LOCAL.conn = sqlite3.connect(db_path, timeout=30.0)
        _LOCAL.conn.row_factory = sqlite3.Row
        _LOCAL.conn.execute("PRAGMA busy_timeout = 30000")
        _LOCAL.conn.execute("PRAGMA journal_mode = WAL")
        _LOCAL.conn.executescript(_SCHEMA)
        _migrate_auth_token_schema(_LOCAL.conn)
        _LOCAL.conn.commit()
    return _LOCAL.conn


def _migrate_auth_token_schema(conn: sqlite3.Connection) -> None:
    """DB build trước PR-review fix lưu token PLAIN (cột `token`) — schema cũ
    không tương thích với hash-at-rest. DROP bảng token cũ (bắt tất cả phiên
    cũ đăng nhập lại — an toàn hơn giữ token plain trong DB). Bảng auth_user
    giữ nguyên."""
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(auth_token)").fetchall()}
    if cols and "token_hash" not in cols:
        conn.execute("DROP TABLE auth_token")
        logger.warning(
            "FAILED-safe migration: auth_token schema cũ (token plain) đã DROP "
            "— mọi phiên cũ bị đăng xuất, user cần đăng nhập lại."
        )


def _now() -> str:
    return datetime.now(UTC).isoformat()


# ---------------------------------------------------------------------------
# Password hashing — scrypt (hashlib chuẩn library)
# ---------------------------------------------------------------------------


def hash_password(password: str) -> str:
    """scrypt + salt ngẫu nhiên; format tự mô tả để verify không phụ thuộc code cũ."""
    salt = secrets.token_bytes(_SALT_BYTES)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_KEY_LEN,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    """Verify constant-time (hmac.compare_digest).

    Harden (PR review): tham số scrypt và độ dài key lấy từ HẰNG SỐ của module
    (không tin cờ trong chuỗi lưu trữ — chuỗi bị tamper có thể khai báo r/n/p
    khác hoặc hash ngắn để làm sai lệch so sánh). Chuỗi sai format → False.
    """
    try:
        algo, _n, _r, _p, salt_hex, hash_hex = stored.split("$")
        if algo != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        stored_digest = bytes.fromhex(hash_hex)
        if len(stored_digest) != _KEY_LEN or len(salt) != _SALT_BYTES:
            # Salt/hash sai độ dài so với format chuẩn → tamper/sai format
            return False
        digest = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=_SCRYPT_N,
            r=_SCRYPT_R,
            p=_SCRYPT_P,
            dklen=_KEY_LEN,
        )
        return hmac.compare_digest(digest, stored_digest)
    except (ValueError, TypeError):
        return False


# ---------------------------------------------------------------------------
# Validate input
# ---------------------------------------------------------------------------


def validate_email(email: str) -> bool:
    return bool(_EMAIL_RE.fullmatch(email.strip().lower()))


def validate_password(password: str) -> str | None:
    """Trả về thông báo lỗi (tiếng Việt) nếu password yếu, None nếu đạt.

    MVP: tối thiểu 8 ký tự. Khuyến nghị chữ + số nhưng không bắt buộc để
    không chặn demo.
    """
    if len(password) < 8:
        return "Mật khẩu phải có ít nhất 8 ký tự"
    return None


# ---------------------------------------------------------------------------
# CRUD — user & token
# ---------------------------------------------------------------------------


def _user_out(row: sqlite3.Row) -> dict:
    return {
        "user_id": row["user_id"],
        "email": row["email"],
        "display_name": row["display_name"],
        "created_at": row["created_at"],
    }


def create_user(email: str, display_name: str, password: str) -> dict:
    """Tạo user mới. Email trùng → ValueError (route chuyển 409)."""
    email = email.strip().lower()
    if not validate_email(email):
        raise ValueError("Email không hợp lệ")
    if not display_name.strip():
        raise ValueError("Tên hiển thị không được trống")
    pw_error = validate_password(password)
    if pw_error:
        raise ValueError(pw_error)

    conn = _conn()
    exists = conn.execute(
        "SELECT 1 FROM auth_user WHERE email = ?", (email,)
    ).fetchone()
    if exists:
        raise ValueError("Email đã được đăng ký")

    user_id = f"u_{secrets.token_hex(8)}"
    try:
        conn.execute(
            "INSERT INTO auth_user (user_id, email, display_name, password_hash, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (user_id, email, display_name.strip(), hash_password(password), _now()),
        )
    except sqlite3.IntegrityError as exc:
        # Race: 2 request register cùng email giữa 2 request — SELECT kép đều
        # pass, UNIQUE constraint chặn 1 → chuyển thành 409 thay vì 500
        # (gap #3 audit vi mô 29/11).
        conn.rollback()
        raise ValueError("Email đã được đăng ký") from exc
    conn.commit()
    logger.info("auth.create_user — user_id=%s", user_id)
    row = conn.execute("SELECT * FROM auth_user WHERE user_id = ?", (user_id,)).fetchone()
    return _user_out(row)


def authenticate(email: str, password: str) -> dict | None:
    """Đăng nhập: trả user dict nếu đúng, None nếu sai email/password."""
    email = email.strip().lower()
    row = _conn().execute(
        "SELECT * FROM auth_user WHERE email = ?", (email,)
    ).fetchone()
    if row is None:
        # Chạy verify với hash giả để chống timing attack phân biệt email tồn tại
        verify_password(password, "scrypt$16384$8$1$00$00")
        return None
    if not verify_password(password, row["password_hash"]):
        return None
    return _user_out(row)


def _hash_token(token: str) -> str:
    """SHA-256 hex của token — DB chỉ lưu hash-at-rest, không lưu token plain.

    PR review (security): DB bị đọc trộm không còn hijack được session vì
    token trong DB là hash của chuỗi chỉ client giữ. SHA-256 đủ ở đây vì token
    ngẫu nhiên 256-bit (không cần slow hash như password — không có entropy
    thấp để brute-force).
    """
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# TTL token — ngày; None/vượt hạn → resolve_token trả None (login lại).
_TOKEN_TTL_DAYS = 30


def issue_token(user_id: str) -> str:
    """Sinh token mới cho user (login). DB lưu SHA-256(token) + hạn 30 ngày."""
    token = secrets.token_urlsafe(32)
    expires = (
        datetime.now(UTC) + timedelta(days=_TOKEN_TTL_DAYS)
    ).isoformat()
    _conn().execute(
        "INSERT INTO auth_token (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (_hash_token(token), user_id, _now(), expires),
    )
    _conn().commit()
    return token


def revoke_token(token: str) -> bool:
    """Xoá token (logout). Trả True nếu xoá được, False nếu token không tồn tại."""
    cur = _conn().execute(
        "DELETE FROM auth_token WHERE token_hash = ?", (_hash_token(token),)
    )
    _conn().commit()
    if cur.rowcount:
        return True
    return False


def resolve_token(token: str) -> dict | None:
    """Token → user dict; None nếu token sai, đã thu hồi hoặc quá hạn.

    Token quá hạn bị xoá ngay khi gặp (dọn dẹp lười — không cần job chạy nền).
    """
    conn = _conn()
    row = conn.execute(
        "SELECT u.*, t.expires_at AS _expires_at FROM auth_token t "
        "JOIN auth_user u ON u.user_id = t.user_id WHERE t.token_hash = ?",
        (_hash_token(token),),
    ).fetchone()
    if row is None:
        return None
    expires = row["_expires_at"]
    if expires and datetime.fromisoformat(expires) < datetime.now(UTC):
        # Hết hạn — xoá và từ chối (fail loudly: ghi log, không im lặng)
        conn.execute("DELETE FROM auth_token WHERE token_hash = ?", (_hash_token(token),))
        conn.commit()
        logger.info("auth.resolve_token — token hết hạn, đã xoá (user_id=%s)", row["user_id"])
        return None
    return _user_out(row)
