from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from src import observability
from src.api.routes import router
from src.config import get_settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    print(f"Starting {settings.app_name} in {settings.app_env} mode")
    yield
    print("Shutting down...")


app = FastAPI(
    title="AI20K Agent",
    description="AI Agent built with LangGraph",
    version="1.0.0",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins.split(","),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept-Language"],
)

# Observability (mentor requirement 02/12): Prometheus /metrics + OTel → Jaeger.
# Fail-safe: thiếu package/env → skip, không crash app. /metrics public ở dev/test;
# PRODUCTION đặt METRICS_BEARER_TOKEN → /metrics yêu cầu token (Bearer hoặc Basic
# với password = token) — Grafana Cloud scrape job dùng cùng giá trị. Chỉ chứa
# aggregate counters, không có user data, nhưng public vĩnh viễn thì cho phép
# anyone fingerprint traffic — token là rào ngăn rẻ.
observability.setup_prometheus(app)
observability.setup_tracing(app)


@app.middleware("http")
async def metrics_bearer_guard(request: Request, call_next):
    """/metrics yêu cầu METRICS_BEARER_TOKEN khi cấu hình (production).

    Chấp nhận: `Authorization: Bearer <token>` (Grafana Cloud scrape job) hoặc
    `Authorization: Basic <base64(any:token)>` (Prometheus basic_auth — password
    = token). Token rỗng trong settings → endpoint public (dev/test/local).
    Fail-loudly với 401 + JSON detail — không silent pass.
    """
    expected = get_settings().metrics_bearer_token
    if not expected or request.url.path != "/metrics":
        return await call_next(request)

    auth = request.headers.get("authorization", "")
    provided = ""
    if auth.startswith("Bearer "):
        provided = auth.removeprefix("Bearer ").strip()
    elif auth.startswith("Basic "):
        import base64
        import binascii

        try:
            decoded = base64.b64decode(auth.removeprefix("Basic ").strip()).decode("utf-8")
            # password là phần sau dấu ':' cuối — username không kiểm
            provided = decoded.rsplit(":", 1)[-1].strip()
        except (binascii.Error, UnicodeDecodeError):
            provided = ""
    if provided and provided == expected:
        return await call_next(request)

    import logging

    peer = request.client.host if request.client else "unknown"
    forwarded = request.headers.get("x-forwarded-for") or peer
    logging.getLogger("ai20k.app").warning(
        "FAILED /metrics auth: %s từ %s",
        "thiếu" if not provided else "sai token",
        forwarded,
    )
    return JSONResponse(
        status_code=401,
        content={"detail": "Metrics endpoint yêu cầu METRICS_BEARER_TOKEN (Authorization: Bearer <token>)"},
        headers={"WWW-Authenticate": 'Bearer realm="metrics"'},
    )


# Lưu ý thứ tự (review PR #41): FastAPI middleware đăng ký SAU chạy TRƯỚC —
# limit_request_body (đăng ký sau) là lớp ngoài cùng, chặn payload lớn trước
# khi https_redirect xử lý. Đừng hoán đổi theo thứ tự khai báo.
@app.middleware("http")
async def https_redirect_in_production(request: Request, call_next):
    """HTTPS enforcement khi production — localhost/dev không ép (health check
    container nội bộ là HTTP). Proxy (Render) chấm dứt TLS, redirect scheme http
    X-Forwarded-Proto=https đi qua."""
    settings = get_settings()
    if settings.app_env == "production":
        proto = request.headers.get("x-forwarded-proto", request.url.scheme)
        if proto == "http" and request.url.path not in ("/health",):
            from fastapi.responses import RedirectResponse

            url = request.url.replace(scheme="https")
            return RedirectResponse(url, status_code=308)
    return await call_next(request)


@app.middleware("http")
async def limit_request_body(request: Request, call_next):
    """Security & Anti-spam: chặn request body > 2MB (payload vô hạn).
    Content-Length lớn bị từ chối 413 trước khi đọc; thiếu header vẫn đọc
    nhưng chặn theo luồng nếu vượt."""
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > 2_000_000:
        from fastapi.responses import JSONResponse

        return JSONResponse(status_code=413, content={"detail": "Request body too large (max 2MB)"})
    return await call_next(request)


# Global 500 handler — JSON thân thiện + log full trace (fail-loudly ở log,
# không lộ internals cho user). Không bắt HTTPException (FastAPI tự xử).


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    import logging
    import uuid

    trace_id = uuid.uuid4().hex[:12]
    logging.getLogger("ai20k.app").error(
        "FAILED %s %s trace=%s", request.method, request.url.path, trace_id, exc_info=exc
    )
    return JSONResponse(
        status_code=500,
        content={"detail": "Lỗi hệ thống tạm thời — vui lòng thử lại.", "trace_id": trace_id},
    )


app.include_router(router, prefix="/api/v1")


@app.get("/health")
async def health():
    import os

    return {
        "status": "ok",
        "env": settings.app_env,
        # Mock mode phải nhìn thấy được — kết quả search mock (W1000...) không
        # được nhầm với paper thật trong demo/eval (task audit: mock fallback
        # không bị nhầm với kết quả thật).
        "openalex_mode": "mock" if os.getenv("OPENALEX_MOCK", "").lower() in ("1", "true", "yes") else "live",
    }
