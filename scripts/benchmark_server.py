"""Uvicorn fixture cho benchmark: LLM stub hoặc wrapper đo usage thật.

Không nằm trong production import path của ``src.main``. Chỉ chạy khi gọi
``uvicorn scripts.benchmark_server:app``. Mặc định stub local, tuyệt đối không
đọc/gửi API key; ``BENCHMARK_LLM_MODE=live`` mới cho phép gọi provider thật.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from pathlib import Path

import tiktoken
from langchain_core.messages import AIMessage

from src.config import get_settings
from src.main import app
from src.services import generator_service, rag_service, screening

_MODE = os.getenv("BENCHMARK_LLM_MODE", "stub")
if _MODE not in ("stub", "live"):
    raise ValueError("BENCHMARK_LLM_MODE phải là stub hoặc live")
if _MODE == "live" and os.getenv("BENCHMARK_ALLOW_LIVE_LLM") != "I_ACCEPT_EXTERNAL_LLM_COST":
    raise RuntimeError("Live LLM benchmark cần cờ chấp nhận chi phí rõ ràng")

_USAGE_PATH = Path(os.environ["BENCHMARK_USAGE_PATH"])
_LOCK = threading.Lock()
_ENCODING = tiktoken.get_encoding("cl100k_base")


def _stub_json(prompt: str) -> str:
    if prompt.startswith("You are a research-paper screening assistant"):
        abstract = prompt.split("- Abstract: ", 1)[1].split("\n\nReturn EXACTLY", 1)[0]
        return json.dumps(
            {
                "ai_classification": "Relevant",
                "reason": "The supplied abstract directly addresses retrieval-augmented generation and hallucination.",
                "evidence": {
                    "source_type": "abstract",
                    "source_reference": "abstract",
                    "snippet": abstract[:240],
                },
            }
        )
    if prompt.startswith("Answer the question using ONLY"):
        chunk_ids = re.findall(r"(?m)^\[([A-Za-z0-9_.]+)\] ", prompt)
        if not chunk_ids:
            raise RuntimeError("Benchmark RAG prompt không có chunk")
        chunk_id = chunk_ids[0]
        return json.dumps(
            {
                "answer_status": "sufficient_evidence",
                "answer": f"The retrieved abstract discusses hallucination mitigation in retrieval-augmented generation [{chunk_id}].",
                "used_chunk_ids": [chunk_id],
            }
        )
    if prompt.startswith("Write a SHORT Literature Review Synthesis"):
        return json.dumps(
            {
                "title": "Literature Review Synthesis",
                "draft_markdown": (
                    "The supplied paper addresses hallucination in retrieval-augmented generation [P1]. "
                    "This fixture measures backend orchestration only; it is not a model-quality result."
                ),
                "claims": [
                    {
                        "claim_text": "The supplied paper addresses hallucination in retrieval-augmented generation [P1].",
                        "claim_type": "factual",
                        "citation_titles": ["P1"],
                        "evidence_snippets": [],
                    }
                ],
            }
        )
    raise RuntimeError("Benchmark stub nhận prompt ngoài phạm vi đo")


class MeasuredLLM:
    """Giữ nguyên seam ``ainvoke``; ghi model + usage cho từng call."""

    def __init__(self, task_type: str, delegate=None):
        self.task_type = task_type
        self.delegate = delegate

    async def ainvoke(self, prompt: str):
        started = time.perf_counter()
        if _MODE == "stub":
            content = _stub_json(prompt)
            usage = {
                "input_tokens": len(_ENCODING.encode(prompt)),
                "output_tokens": len(_ENCODING.encode(content)),
            }
            usage["total_tokens"] = usage["input_tokens"] + usage["output_tokens"]
            response = AIMessage(content=content, usage_metadata=usage)
        else:
            response = await self.delegate.ainvoke(prompt)
            content = response.content
            usage = response.usage_metadata or {}
        settings = get_settings()
        model = settings.model_classify if self.task_type == "classify" else settings.model_generate
        event = {
            "timestamp": time.time(),
            "elapsed_seconds": time.perf_counter() - started,
            "task_type": self.task_type,
            "model": model,
            "mode": _MODE,
            "input_tokens": int(usage.get("input_tokens", 0)),
            "output_tokens": int(usage.get("output_tokens", 0)),
            "total_tokens": int(usage.get("total_tokens", 0)),
            "token_count_method": "tiktoken cl100k_base local stub" if _MODE == "stub" else "provider response usage_metadata",
            "billed_usd_observed": None,
        }
        with _LOCK, _USAGE_PATH.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(event) + "\n")
        return response


def _measured_llm(task_type: str):
    if _MODE == "live":
        from src.services.llm import get_llm

        return MeasuredLLM(task_type, get_llm(task_type))
    return MeasuredLLM(task_type)


# Patch ở fixture process, không thay production LLM router hay nghiệp vụ.
screening.get_llm = _measured_llm
rag_service.get_llm = _measured_llm
generator_service.get_llm = _measured_llm

__all__ = ["app"]
