"""Observability stack — Prometheus metrics + OpenTelemetry/Jaeger tracing.

Mentor requirement (02/12): LangSmith, Grafana + Jaeger + Prometheus,
System & AI agent monitoring — bắt buộc cho tiêu chí Reliability.

Thành phần:
1. Prometheus: prometheus-fastapi-instrumentator tự expose /metrics (request
   rate, latency histogram, status codes) + custom metrics LLM (calls, errors,
   latency theo task type) — đọc bởi Grafana/Prometheus server.
2. OpenTelemetry: FastAPI auto-instrumentation + OTLP exporter → Jaeger
   (all-in-one trong docker-compose). Bật qua env OTEL_ENABLED=true — off
   mặc định để dev/test không gửi span đi đâu.
3. Custom LLM metrics định nghĩa ở đây, increment từ src/services/llm.py.

Tất cả đều degrade an toàn: thiếu package/env → skip, không crash app
(observability không được phép làm sập sản phẩm).
"""

from __future__ import annotations

import logging

from src.config import get_settings

logger = logging.getLogger("ai20k.observability")

# ---------------------------------------------------------------------------
# Prometheus
# ---------------------------------------------------------------------------

_instrumentator = None  # module-level để lifespan kiểm tra
LLM_CALLS = None
LLM_ERRORS = None
LLM_LATENCY = None
RATE_LIMIT_HITS = None


def _prometheus_available() -> bool:
    try:
        import prometheus_client  # noqa: F401
        from prometheus_fastapi_instrumentator import Instrumentator  # noqa: F401

        return True
    except ImportError:
        return False


def setup_prometheus(app) -> None:
    """Auto /metrics endpoint + custom LLM metrics. Idempotent, fail-safe."""
    global _instrumentator, LLM_CALLS, LLM_ERRORS, LLM_LATENCY, RATE_LIMIT_HITS
    if not _prometheus_available():
        logger.warning("prometheus-client chưa cài — /metrics bị bỏ qua")
        return
    try:
        from prometheus_client import Counter, Histogram
        from prometheus_fastapi_instrumentator import Instrumentator

        LLM_CALLS = Counter(
            "llm_calls_total", "LLM calls", ["task_type", "status"]
        )
        LLM_ERRORS = Counter(
            "llm_errors_total", "LLM errors", ["task_type", "error_kind"]
        )
        LLM_LATENCY = Histogram(
            "llm_latency_seconds",
            "LLM call latency",
            ["task_type"],
            buckets=(0.5, 1, 2, 5, 10, 20, 30, 60),
        )
        RATE_LIMIT_HITS = Counter(
            "rate_limit_hits_total", "429 hits", ["bucket"]
        )

        _instrumentator = (
            Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)
        )
        logger.info("Prometheus /metrics enabled")
    except Exception as exc:  # noqa: BLE001 — observability không được crash app
        logger.warning("Prometheus setup failed: %s", exc)


def record_llm_call(task_type: str, status: str, latency_s: float) -> None:
    """Increment từ src/services/llm.py sau mỗi call (thành công hay lỗi)."""
    if LLM_CALLS is None:
        return
    try:
        LLM_CALLS.labels(task_type=task_type, status=status).inc()
        LLM_LATENCY.labels(task_type=task_type).observe(latency_s)
    except Exception:  # noqa: BLE001 — metrics không được crash business
        pass


def record_llm_error(task_type: str, error_kind: str) -> None:
    if LLM_ERRORS is None:
        return
    try:
        LLM_ERRORS.labels(task_type=task_type, error_kind=error_kind).inc()
    except Exception:  # noqa: BLE001
        pass


def record_rate_limit_hit(bucket: str) -> None:
    if RATE_LIMIT_HITS is None:
        return
    try:
        RATE_LIMIT_HITS.labels(bucket=bucket).inc()
    except Exception:  # noqa: BLE001
        pass


# ---------------------------------------------------------------------------
# OpenTelemetry / Jaeger
# ---------------------------------------------------------------------------


def setup_tracing(app) -> None:
    """FastAPI tracing → OTLP (Jaeger). Bật qua OTEL_ENABLED=true + OTEL_EXPORTER_OTLP_ENDPOINT.

    Chỉ instrument FastAPI (HTTP spans); LLM chain spans thuộc LangSmith/Phoenix.
    """
    settings = get_settings()
    if settings.app_env in ("test",) or not settings.otel_enabled:
        return
    try:
        from opentelemetry import trace
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import (
            OTLPSpanExporter,
        )
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor

        provider = TracerProvider(resource=Resource.create({"service.name": "litreview-agent"}))
        provider.add_span_processor(
            BatchSpanProcessor(OTLPSpanExporter())  # endpoint từ OTEL_EXPORTER_OTLP_ENDPOINT
        )
        trace.set_tracer_provider(provider)
        FastAPIInstrumentor.instrument_app(app)
        logger.info("OpenTelemetry tracing enabled → %s", settings.otel_exporter_otlp_endpoint)
    except Exception as exc:  # noqa: BLE001 — degrade an toàn
        logger.warning("OpenTelemetry setup failed: %s", exc)
