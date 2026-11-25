"""Auth service — đăng ký / đăng nhập cho LitReview Agent (MVP scope).

Vì sao tồn tại: PRD MVP không có auth (placeholder Login/Register), nhưng
team cần tài khoản thật để demo Human-in-the-Loop theo user. Scope MVP:

- Mỗi user: email (duy nhất) + tên hiển thị + password hash scrypt
  (hashlib chuẩn library — KHÔNG thêm dependency, không passlib/jose).
- Password hash: scrypt n=2**14, r=8, p=1 + salt 16 byte ngẫu nhiên, format
  ``scrypt$<n>$<r>$<p>$<salt_hex>$<hash_hex>`` — tự kiểm chứng khi verify.
- Token: secrets.token_urlsafe(32) lưu plain trong DB (đủ MVP, single server,
  SQLite); client gửi ``Authorization: Bearer <token>``.

Fail loudly theo invariant repo: lỗi log "FAILED" + raise, không silent
fallback. Mọi query theo user_id / token, session isolation giữ nguyên.

Token KHÔNG có expiry trong MVP (đơn giản, demo nội bộ) — ghi rõ ở đây để
mở rộng sau: thêm cột expires_at + kiểm tra khi verify_token.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import re
import secrets
import sqlite3
import threading
from datetime import UTC, datetime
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
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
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
        _LOCAL.conn.commit()
    return _LOCAL.conn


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
    """Verify constant-time (hmac.compare_digest). Hash sai format → False (không crash)."""
    try:
        algo, n, r, p, salt_hex, hash_hex = stored.split("$")
        if algo != "scrypt":
            return False
        digest = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(bytes.fromhex(hash_hex)),
        )
        return hmac.compare_digest(digest, bytes.fromhex(hash_hex))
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
    conn.execute(
        "INSERT INTO auth_user (user_id, email, display_name, password_hash, created_at) "
        "VALUES (?, ?, ?, ?, ?)",
        (user_id, email, display_name.strip(), hash_password(password), _now()),
    )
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


def issue_token(user_id: str) -> str:
    """Sinh token mới cho user (login)."""
    token = secrets.token_urlsafe(32)
    _conn().execute(
        "INSERT INTO auth_token (token, user_id, created_at) VALUES (?, ?, ?)",
        (token, user_id, _now()),
    )
    _conn().commit()
    return token


def revoke_token(token: str) -> bool:
    """Xoá token (logout). Trả True nếu xoá được, False nếu token không tồn tại."""
    cur = _conn().execute("DELETE FROM auth_token WHERE token = ?", (token,))
    _conn().commit()
    if cur.rowcount:
        return True
    return False


def resolve_token(token: str) -> dict | None:
    """Token → user dict, hoặc None nếu token không hợp lệ."""
    row = _conn().execute(
        "SELECT u.* FROM auth_token t JOIN auth_user u ON u.user_id = t.user_id "
        "WHERE t.token = ?",
        (token,),
    ).fetchone()
    if row is None:
        return None
    return _user_out(row)
