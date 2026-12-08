from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # App
    app_name: str = "AI20K Agent"
    app_env: Literal["development", "production", "test"] = "development"
    app_port: int = Field(default=8000, ge=1, le=65535)
    app_host: str = "0.0.0.0"
    # Token bảo vệ /metrics trên production (Grafana Cloud scrape). Rỗng =
    # /metrics public (dev/test). Railway: đặt METRICS_BEARER_TOKEN + scrape
    # job dùng Bearer cùng giá trị (Basic auth password cũng chấp nhận).
    metrics_bearer_token: str = ""
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    # CORS — FE dev chạy ở 8080 (vite frontendvip), 5173 (vite legacy), 3000
    # (Next.js cũ). Production set CORS_ORIGINS trong .env explicitly.
    cors_origins: str = "http://localhost:3000,http://localhost:5173,http://localhost:8080"

    # LLM — cascade router: mỗi task type một model (bài học cost-management:
    # không đốt model mạnh cho việc classify). Judge PHẢI khác model generator
    # để tránh self-preference bias (bài học team 002 — eval judge riêng).
    llm_provider: Literal["openai", "openrouter", "gemini"] = "openai"
    openai_api_key: str = ""
    openrouter_api_key: str = ""
    # Key rotation (feedback 02/12: hết free request key này → chuyển key khác).
    # Danh sách key cách nhau bằng dấu phẩy trong .env:
    #   OPENROUTER_API_KEYS="sk-or-v1-aaa...,sk-or-v1-bbb...,sk-or-v1-ccc..."
    # Key đơn (OPENROUTER_API_KEY) vẫn hoạt động — tương thích ngược, become
    # phần tử duy nhất của danh sách. Key bị 429 cooldown → xoay vòng key khác.
    # Lưu ý: field là str (KHÔNG list) — pydantic-settings 2.6 parse list từ
    # env bằng json.loads, CSV string của user gây SettingsError khi khởi động.
    openrouter_api_keys: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    # Gemini provider (feedback 03/12): Google AI Studio — endpoint chuẩn
    # OpenAI-compatible, ChatOpenAI chạy được không cần package riêng.
    # GEMINI_API_KEYS: CSV tương tự OPENROUTER_API_KEYS (rotation dùng chung
    # _KeyRotator). Model names: gemini-2.0-flash, gemini-2.5-flash...
    gemini_api_keys: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"

    # Observability (mentor requirement 02/12 — Reliability)
    otel_enabled: bool = False  # OpenTelemetry → Jaeger; bật qua OTEL_ENABLED=true
    otel_exporter_otlp_endpoint: str = "http://localhost:4318/v1/traces"

    @property
    def openrouter_api_keys_list(self) -> list[str]:
        """Keys đã split từ CSV — dùng qua llm.py (_KeyRotator._resolve_keys)."""
        raw = self.openrouter_api_keys.strip().strip('"').strip("'")
        return [k.strip() for k in raw.split(",") if k.strip()]

    @property
    def gemini_api_keys_list(self) -> list[str]:
        """Gemini keys split từ CSV — cùng rotator với openrouter."""
        raw = self.gemini_api_keys.strip().strip('"').strip("'")
        return [k.strip() for k in raw.split(",") if k.strip()]

    model_name: str = "gpt-4o"  # legacy alias cho model_generate
    model_classify: str = "gpt-4o-mini"  # cheap: classify / route / quyết định tool
    model_generate: str = "gpt-4o"  # strong: sinh câu trả lời cuối
    model_judge: str = "gpt-4o-mini"  # judge: khác model_generate mặc định
    llm_temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    # max_tokens cho mỗi lần gọi LLM — OpenRouter free-tier credit giới hạn
    # tổng tokens khả dụng; yêu cầu 16384 mặc định của ChatOpenAI sẽ bị từ chối
    # (402 "requires more credits, or fewer max_tokens").
    # Tách theo task: model REASONING (flint/nemotron) đốt token vào trường
    # `reasoning` trước khi xuất content — max_tokens nhỏ → content rỗng
    # (finish_reason=length). Model non-reasoning (particle/gemma) chỉ cần mức thấp.
    llm_max_tokens: int = Field(default=4096, ge=64, le=32768)  # legacy alias
    llm_max_tokens_classify: int = Field(default=3000, ge=256, le=32768)
    llm_max_tokens_generate: int = Field(default=12000, ge=1024, le=32768)
    # Giới hạn mỗi request LLM theo PRD 13.1: SDK mặc định chờ read tới 600s.
    # Hai lớp retry (SDK 2 lần + service tối đa 1 lần) vẫn có số request hữu hạn.
    llm_request_timeout_seconds: float = Field(default=60.0, ge=1.0, le=120.0)
    llm_max_retries: int = Field(default=2, ge=0, le=2)
    screening_retry_backoff_seconds: float = Field(default=2.0, ge=0.0, le=20.0)
    # OpenRouter fallback chain — model dự phòng khi model chính bị upstream
    # rate-limit. JSON list trong .env: LLM_FALLBACK_MODELS='["a:free","b:free"]'
    llm_fallback_models: list[str] = Field(
        default_factory=lambda: [
            "google/gemma-4-31b-it:free",
            "inclusionai/ling-3.2-flash:free",
            "baidu/ernie-5.5-flash-preview:free",
        ]
    )

    # Agent loop — escape hatch chống loop vô hạn (bài học team 011:
    # luôn phải có một đường tới END dù LLM cứ đòi gọi tool mãi)
    agent_max_iterations: int = Field(default=8, ge=1, le=50)

    # Database
    database_url: str = "sqlite:///./data/app.db"

    # Vector Store
    chroma_persist_dir: str = "./data/chroma"


@lru_cache
def get_settings() -> Settings:
    return Settings()
