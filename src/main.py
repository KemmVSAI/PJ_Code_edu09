from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
    allow_methods=["*"],
    allow_headers=["*"],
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
