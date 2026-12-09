"""Test auth service + /auth routes — scrypt hash, token, register/login/logout/me.

DB auth dùng database_url; file này set DATABASE_URL tạm TRƯỚC khi import
src.* (get_settings lru_cache). Email test unique mỗi lần chạy (_run_id) —
chống DB persist giữa các lần chạy.
"""

from __future__ import annotations

import hashlib
import os
import tempfile
import uuid

import pytest

# DB tạm cho riêng file test này — set TRƯỚC khi import src.* (get_settings lru_cache).
_run_id = uuid.uuid4().hex[:8]
_tmpdir = tempfile.mkdtemp(prefix="auth-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmpdir}/auth-test.db"
os.environ.setdefault("OPENALEX_MOCK", "1")

from httpx import ASGITransport, AsyncClient  # noqa: E402

from src.main import app  # noqa: E402
from src.services import auth_service  # noqa: E402


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


# ---------------------------------------------------------------------------
# Password hashing
# ---------------------------------------------------------------------------


class TestPasswordHashing:
    def test_hash_and_verify_roundtrip(self):
        h = auth_service.hash_password("S3cret-pass")
        assert h.startswith("scrypt$")
        assert auth_service.verify_password("S3cret-pass", h) is True

    def test_wrong_password_fails(self):
        h = auth_service.hash_password("S3cret-pass")
        assert auth_service.verify_password("wrong-pass", h) is False

    def test_hash_unique_per_call(self):
        # Salt ngẫu nhiên — 2 lần hash cùng password ra 2 hash khác nhau
        assert auth_service.hash_password("same") != auth_service.hash_password("same")

    def test_malformed_hash_returns_false_not_crash(self):
        assert auth_service.verify_password("x", "garbage") is False
        assert auth_service.verify_password("x", "") is False

    def test_password_min_length_enforced(self):
        with pytest.raises(ValueError, match="8 ký tự"):
            auth_service.create_user("a@b.co", "A", "short")


# ---------------------------------------------------------------------------
# User CRUD
# ---------------------------------------------------------------------------


class TestUserService:
    def test_create_and_authenticate(self):
        user = auth_service.create_user(f"u1-{_run_id}@test.io", "User One", "password123")
        assert user["email"] == f"u1-{_run_id}@test.io"
        assert user["display_name"] == "User One"
        assert "password_hash" not in user  # không leak hash ra ngoài

        ok = auth_service.authenticate(f"u1-{_run_id}@test.io", "password123")
        assert ok is not None and ok["user_id"] == user["user_id"]

        assert auth_service.authenticate(f"u1-{_run_id}@test.io", "WRONG") is None
        assert auth_service.authenticate("ghost@test.io", "whatever") is None

    def test_duplicate_email_rejected(self):
        auth_service.create_user(f"dup-{_run_id}@test.io", "D", "password123")
        with pytest.raises(ValueError, match="đã được đăng ký"):
            auth_service.create_user(f"dup-{_run_id}@test.io", "D2", "password456")

    def test_email_normalized_lowercase(self):
        auth_service.create_user(f"MiXeD-{_run_id}@Test.IO", "M", "password123")
        assert auth_service.authenticate(f"mixed-{_run_id}@test.io", "password123") is not None

    def test_invalid_email_rejected(self):
        with pytest.raises(ValueError, match="Email"):
            auth_service.create_user("not-an-email", "N", "password123")


# ---------------------------------------------------------------------------
# Token lifecycle
# ---------------------------------------------------------------------------


class TestTokenLifecycle:
    def test_issue_resolve_revoke(self):
        user = auth_service.create_user(f"tok-{_run_id}@test.io", "T", "password123")
        token = auth_service.issue_token(user["user_id"])
        resolved = auth_service.resolve_token(token)
        assert resolved is not None and resolved["user_id"] == user["user_id"]

        assert auth_service.revoke_token(token) is True
        assert auth_service.resolve_token(token) is None
        # Revoke lần 2 — token đã mất
        assert auth_service.revoke_token(token) is False

    def test_resolve_invalid_token(self):
        assert auth_service.resolve_token("not-a-real-token") is None


# ---------------------------------------------------------------------------
# Routes /auth/* qua HTTP
# ---------------------------------------------------------------------------


class TestAuthRoutes:
    async def test_register_login_me_logout_flow(self, client: AsyncClient):
        # Register
        r = await client.post(
            "/api/v1/auth/register",
            json={"email": f"flow-{_run_id}@test.io", "display_name": "Flow", "password": "password123"},
        )
        assert r.status_code == 201, r.text
        body = r.json()
        assert body["user"]["email"] == f"flow-{_run_id}@test.io"
        assert body["token"]

        # Me với token
        token = body["token"]
        r = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        assert r.json()["user"]["display_name"] == "Flow"

        # Logout thu hồi token
        r = await client.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        assert r.json()["ok"] is True

        # Me sau logout → 401
        r = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 401

    async def test_login_wrong_password_401(self, client: AsyncClient):
        await client.post(
            "/api/v1/auth/register",
            json={"email": f"wrongpw-{_run_id}@test.io", "display_name": "W", "password": "password123"},
        )
        r = await client.post(
            "/api/v1/auth/login", json={"email": f"wrongpw-{_run_id}@test.io", "password": "nope-nope"}
        )
        assert r.status_code == 401

    async def test_register_duplicate_email_409(self, client: AsyncClient):
        payload = {"email": f"dup2-{_run_id}@test.io", "display_name": "D", "password": "password123"}
        r1 = await client.post("/api/v1/auth/register", json=payload)
        assert r1.status_code == 201
        r2 = await client.post("/api/v1/auth/register", json=payload)
        assert r2.status_code == 409

    async def test_register_weak_password_400(self, client: AsyncClient):
        r = await client.post(
            "/api/v1/auth/register",
            json={"email": f"weak-{_run_id}@test.io", "display_name": "W", "password": "short"},
        )
        assert r.status_code == 422  # Pydantic min_length chặn trước service

    async def test_me_without_token_401(self, client: AsyncClient):
        r = await client.get("/api/v1/auth/me")
        assert r.status_code == 401


# ---------------------------------------------------------------------------
# PR-review fixes: token hash-at-rest, expiry, password verify hardening
# ---------------------------------------------------------------------------


class TestTokenHashAtRest:
    def test_db_stores_hash_not_plain_token(self):
        """DB chỉ lưu SHA-256(token) — token plain không bao giờ xuất hiện."""
        user = auth_service.create_user(f"hash-{_run_id}@test.io", "H", "password123")
        token = auth_service.issue_token(user["user_id"])

        row = (
            auth_service._conn()
            .execute("SELECT token_hash FROM auth_token WHERE user_id = ?", (user["user_id"],))
            .fetchone()
        )
        assert row is not None
        # token_hash = sha256(token), KHÔNG phải token plain
        expected_hash = hashlib.sha256(token.encode()).hexdigest()
        assert row["token_hash"] == expected_hash
        assert row["token_hash"] != token

    def test_plain_token_not_found_in_db(self):
        """Quét toàn bộ bảng token — không cell nào chứa token plain."""
        user = auth_service.create_user(f"plain-{_run_id}@test.io", "P", "password123")
        token = auth_service.issue_token(user["user_id"])
        rows = auth_service._conn().execute("SELECT token_hash FROM auth_token").fetchall()
        assert all(r["token_hash"] != token for r in rows)


class TestTokenExpiry:
    def test_expired_token_rejected_and_deleted(self):
        """Token quá hạn → resolve trả None + bị xoá khỏi DB."""
        user = auth_service.create_user(f"exp-{_run_id}@test.io", "E", "password123")
        token = auth_service.issue_token(user["user_id"])
        # Lùi expires_at về quá khứ — mô phỏng token hết hạn
        auth_service._conn().execute(
            "UPDATE auth_token SET expires_at = ? WHERE token_hash = ?",
            ("2000-01-01T00:00:00+00:00", hashlib.sha256(token.encode()).hexdigest()),
        )
        auth_service._conn().commit()
        assert auth_service.resolve_token(token) is None
        remaining = (
            auth_service._conn()
            .execute(
                "SELECT 1 FROM auth_token WHERE token_hash = ?",
                (hashlib.sha256(token.encode()).hexdigest(),),
            )
            .fetchone()
        )
        assert remaining is None  # đã bị xoá


class TestPasswordVerifyHardening:
    def test_tampered_hash_rejected(self):
        """Hash bị tamper → False, không crash, không dùng tham số từ chuỗi."""
        h = auth_service.hash_password("S3cret-pass")
        # Tham số n trong chuỗi bị đổi — verify BỎ QUA n (dùng hằng số module):
        # đây là hành vi harden đúng — chuỗi lưu trữ không đáng tin.
        tampered = h.replace("scrypt$16384", "scrypt$2048", 1)
        assert auth_service.verify_password("S3cret-pass", tampered) is True  # n bị ignore
        # Hash ngắn hơn 64 byte — trước đây dklen lấy từ hash → verify lạ
        short = h.rsplit("$", 1)[0] + "$abcd"
        assert auth_service.verify_password("S3cret-pass", short) is False
        # Salt sai độ dài (16 byte chuẩn)
        parts = h.split("$")
        parts[4] = "00"
        assert auth_service.verify_password("S3cret-pass", "$".join(parts)) is False
