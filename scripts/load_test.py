"""Load test — Locust (mentor requirement 02/12: ready cho production).

Mô phỏng user thật: login → list sessions → search → add paper → rank.
KHÔNG gọi LLM endpoints (screen/chat/summary) mặc định — đốt quota free-tier;
bật qua env LOAD_TEST_LLM=1 khi muốn test full.

Usage:
    locust -f scripts/load_test.py --host http://localhost:8000 --headless \
        -u 10 -r 2 -t 1m
    # -u users, -r spawn rate, -t duration
"""

from __future__ import annotations

import os
import random
import threading

from locust import HttpUser, between, task

EMAIL = os.getenv("LOAD_TEST_EMAIL", "ranktest@example.com")
PASSWORD = os.getenv("LOAD_TEST_PASSWORD", "testpass123")
DO_LLM = os.getenv("LOAD_TEST_LLM", "0") == "1"

SEARCH_QUERIES = [
    "hallucination mitigation in RAG",
    "retrieval augmented generation survey",
    "LLM factuality grounding",
    "machine learning healthcare",
]


_shared_session_id: str | None = None


def cls_session_id():
    return _shared_session_id


def set_shared_session(sid: str):
    global _shared_session_id
    _shared_session_id = sid


class LitReviewUser(HttpUser):
    """Mô phỏng 1 researcher — pacing giữa các hành động giống người thật."""

    wait_time = between(1, 3)

    # Shared token class-level — login 1 lần, các user tái dùng (auth bucket
    # 10/phút: 20 user login riêng là 429 ĐÚNG thiết kế anti-brute-force, load
    # test không nên nhầm với lỗi hệ thống).
    _shared_headers: dict | None = None
    _shared_lock = threading.Lock()

    def on_start(self) -> None:
        type(self)._ensure_login(self.client)
        self.headers = dict(type(self)._shared_headers or {})

    @classmethod
    def _ensure_login(cls, client) -> None:
        if cls._shared_headers is not None:
            return
        with cls._shared_lock:
            if cls._shared_headers is not None:
                return
            resp = client.post(
                "/api/v1/auth/login",
                json={"email": EMAIL, "password": PASSWORD},
            )
            if resp.status_code == 200:
                token = resp.json()["token"]
                cls._shared_headers = {"Authorization": f"Bearer {token}"}
            else:
                resp.failure(f"login failed: {resp.status_code}")

    @task(3)
    def list_sessions(self) -> None:
        """Đọc nhẹ — Dashboard refetch."""
        self.client.get("/api/v1/sessions?limit=20", headers=self.headers)

    @task(3)
    def search_openalex(self) -> None:
        """AI-assisted search — query tự nhiên (LLM rewrite nếu VN). Session
        dùng chung class-level: 20 user mỗi đứa tạo session là burst vượt
        bucket session 10/phút (đúng anti-spam) — load test không nên nhầm."""
        query = random.choice(SEARCH_QUERIES)
        if cls_session_id() is None:
            with type(self)._shared_lock:
                if cls_session_id() is None:
                    resp = self.client.post(
                        "/api/v1/sessions",
                        json={"message": "load test shared session"},
                        headers=self.headers,
                    )
                    if resp.status_code == 201:
                        set_shared_session(resp.json()["session_id"])
                    return
        self.client.post(
            "/api/v1/search",
            json={"session_id": cls_session_id(), "query": query, "max_results": 5},
            headers=self.headers,
        )

    @task(2)
    def rank_working_set(self) -> None:
        if not cls_session_id():
            return
        self.client.post(
            "/api/v1/rank",
            json={"session_id": cls_session_id()},
            headers=self.headers,
        )

    @task(1)
    def working_set(self) -> None:
        if not cls_session_id():
            return
        self.client.get(
            f"/api/v1/sessions/{cls_session_id()}/papers", headers=self.headers
        )

    @task(1)
    def chat_history(self) -> None:
        if not cls_session_id():
            return
        self.client.get(
            f"/api/v1/chat/history?session_id={cls_session_id()}",
            headers=self.headers,
        )

    @task(1)
    def llm_screening(self) -> None:
        """Screening = LLM call đắt — chỉ bật khi LOAD_TEST_LLM=1."""
        if not (DO_LLM and cls_session_id()):
            return
        self.client.post(
            "/api/v1/screen", json={"session_id": cls_session_id()}, headers=self.headers
        )
