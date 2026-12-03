"""Rate limiter — Security & Anti-spam (yêu cầu hoàn thiện trước pilot).

In-memory sliding window per (client_key, bucket) — KHÔNG thêm dependency
(slowapi cần redis cho multi-worker; MVP single-process, user pacing là
mục tiêu chính: chống spam/đốt quota LLM, không chống DDoS — lớp đó là
việc reverse proxy khi deploy).

- client_key: user_id nếu có Bearer token hợp lệ, fallback IP (đằng sau
  proxy sẽ là IP proxy — ghi nhận, chấp nhận MVP).
- Bucket: auth (nghiêm — anti brute-force), search, screen, rag, draft,
  chat (mỗi nhóm ngưỡng riêng theo tần suất tự nhiên).
- 429 trả kèm Retry-After — client hiển thị đúng thông điệp.
- Dọn dẹp lười: window cũ bị loại khi bucket được chạm (không cần job nền).
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import HTTPException, Request, status

# (max_requests, window_seconds) theo nhóm endpoint — giá trị khởi điểm
# khớp pacing người dùng thật (1 review ~35-40 LLM calls trải dài), chặn
# spam: hàng chục request/giây.
BUCKET_LIMITS: dict[str, tuple[int, float]] = {
    "auth": (10, 60.0),  # login/register: 10 phút/phút đủ người thật, chặn brute-force
    "session": (10, 60.0),  # tạo/sửa session: reuse ở FE chặn spam; lưới dưới chống kẻ xấu
    "search": (30, 60.0),  # search không tốn LLM nhưng chặn scrape
    "screen": (6, 60.0),  # screen = LLM calls đắt (10 paper/batch)
    "rag": (12, 60.0),
    "summary": (10, 60.0),
    "draft": (10, 60.0),  # generate + approve + export + patch content
    "chat": (12, 60.0),  # agent multi-turn
}


def bucket_for(path: str, method: str = "GET") -> str | None:
    """(path, method) → bucket name; None = không rate limit (health, static).

    method phân biệt ĐỌC vs GHI: GET/HEAD là thao tác đọc — không đếm bucket
    "session" (feedback 02/12: Dashboard↔ResearchChat chuyển tab liên tục mỗi
    lần refetch GET /sessions + GET /sessions/{id} → vượt 10/phút → 429 oan).
    Các bucket khác (auth/search/screen/...) giữ nguyên hành vi: mọi method
    đều đếm vì bản chất endpoint là tác vụ tốn tài nguyên."""
    if path.startswith("/api/v1/auth/"):
        return "auth"
    if path.startswith("/api/v1/sessions") and (
        path == "/api/v1/sessions"
        or (path.count("/") == 4 and path != "/api/v1/sessions/papers")
    ):
        # CHỈ GHI mới đếm: POST /sessions (tạo — anti-spam session rác),
        # PATCH /sessions/{id} (đổi question). DELETE: dọn dẹp KHÔNG nên bị phạt.
        # GET/HEAD (list, detail — chuyển tab refetch liên tục) → None.
        if method.upper() in ("GET", "HEAD", "OPTIONS", "DELETE"):
            return None
        return "session"
    if path.endswith("/search") or path in ("/api/v1/search", "/api/v1/rank", "/api/v1/sessions/papers"):
        # /rank + /sessions/papers: không LLM nhưng spam add paper → working
        # set rác + mỗi paper sau này = 1 LLM screening call — giới hạn như
        # search (cùng nhịp user: add sau khi search).
        return "search"
    if path == "/api/v1/translate":
        # Translate GỌI LLM THẬT (route /translate → get_llm("generate")) —
        # audit spam 01/12: trước đây KHÔNG rate limit → đốt quota free-tier.
        # Nhịp như summary (LLM tiện ích theo thao tác đọc).
        return "summary"
    if path.endswith("/screen") or path.endswith("/screen/review"):
        return "screen"
    if path.endswith("/rag"):
        return "rag"
    if path.endswith("/summary"):
        return "summary"
    if path in ("/api/v1/generate", "/api/v1/draft/approve", "/api/v1/export") or (
        path.endswith("/draft/content") or path.endswith("/draft/status")
    ):
        return "draft"
    if path in ("/api/v1/chat", "/api/v1/chat/resume", "/api/v1/chat/stream"):
        # /chat/stream (SSE, LLM thật) cùng bucket — tránh bypass qua endpoint mới
        return "chat"
    if path == "/api/v1/chat/history":
        # GET history là ĐỌC — reloadSessionData gọi mỗi lần vào ResearchChat
        # (feedback 02/12: chuyển tab nhanh → 429 oan với bucket chat 12/phút).
        # POST /chat + /chat/resume (LLM thật) mới cần limit.
        return None if method.upper() in ("GET", "HEAD", "OPTIONS") else "chat"
    return None


class SlidingWindowLimiter:
    """Sliding window log — thread-safe (FastAPI threadpool chạy sync/async lẫn)."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, bucket: str) -> tuple[bool, float]:
        """Returns (allowed, retry_after_seconds). Ghi nhận hit nếu allowed."""
        max_requests, window = BUCKET_LIMITS[bucket]
        now = time.monotonic()
        with self._lock:
            hits = self._hits[f"{bucket}:{key}"]
            cutoff = now - window
            while hits and hits[0] < cutoff:
                hits.popleft()
            if len(hits) >= max_requests:
                retry_after = window - (now - hits[0])
                return False, max(retry_after, 1.0)
            hits.append(now)
            return True, 0.0

    def reset_user(self, key_prefix: str) -> None:
        """Xoá bucket của 1 user (dùng khi logout/admin reset — optional)."""
        with self._lock:
            for k in [k for k in self._hits if k.endswith(f":{key_prefix}") or key_prefix in k]:
                del self._hits[k]


limiter = SlidingWindowLimiter()


def client_key_from(request: Request, user_id: str | None) -> str:
    """Ưu tiên user_id (đã auth) — fallback client IP. Proxy header chỉ tin
    khi cấu hình rõ (TRUST_PROXY env) — tránh spoof X-Forwarded-For."""
    if user_id:
        return f"u:{user_id}"
    client = request.client.host if request.client else "unknown"
    return f"ip:{client}"


def enforce_rate_limit(request: Request, user_id: str | None) -> None:
    """Gọi đầu mỗi endpoint được limit — raise 429 khi vượt.

    Idempotent per-request (request.state flag): _current_user có thể được
    gọi nhiều lần trong 1 request (trực tiếp + qua _session_or_404) — chỉ
    đếm 1 lần, không thì bucket đếm sai.
    APP_ENV=test → bỏ qua (pytest suite đăng ký >10 user — rate limit là
    hành vi production, không phải contract test).
    """
    from src.config import get_settings

    if get_settings().app_env == "test":
        return
    bucket = bucket_for(request.url.path, request.method)
    if bucket is None:
        return
    if getattr(request.state, "rate_limited", False):
        return
    request.state.rate_limited = True
    allowed, retry_after = limiter.check(client_key_from(request, user_id), bucket)
    if not allowed:
        # Observability (mentor 02/12): Prometheus counter — 429 hits theo bucket
        try:
            from src import observability

            observability.record_rate_limit_hit(bucket)
        except Exception:  # noqa: BLE001 — metrics không được crash request
            pass
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests — please wait before trying again (rate limit)",
            headers={"Retry-After": str(int(retry_after) + 1)},
        )


def rate_limit_dep_factory(user_id_getter: Callable[[Request], str | None]) -> Callable:
    """Dependency factory — KHÔNG dùng (giữ hàm enforce gọi trực tiếp cho
    nhất quán với _session_or_404 pattern hiện tại). Để chỗ mở rộng sau."""
    raise NotImplementedError
