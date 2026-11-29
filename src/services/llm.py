"""Cascade LLM router — model rẻ cho việc rẻ, model mạnh cho việc mạnh.

Vì sao tồn tại: template cũ dùng MỘT model cho mọi việc — đội nào cũng
đốt gpt-4o để classify query (bài học cost-management + good practice
router 2 tầng). `get_llm(task_type)` là điểm duy nhất quyết định model:

- "classify": model rẻ (gpt-4o-mini) — reason node, routing, guardrail mềm
- "generate": model mạnh (gpt-4o) — sinh câu trả lời cuối
- "judge":    model KHÁC generator — tránh self-preference bias khi tự
              chấm điểm (bài học team 002 DevCoach: judge phải tách khỏi
              generator, nếu không eval sẽ tự khen chính nó)

Đổi model = đổi 1 dòng .env, không sửa code.
"""

import asyncio
from typing import Literal

from langchain_openai import ChatOpenAI

from src.config import get_settings

TaskType = Literal["classify", "generate", "judge"]

_TASK_TO_SETTING = {
    "classify": "model_classify",
    "generate": "model_generate",
    "judge": "model_judge",
}


def get_llm(task_type: TaskType = "generate") -> ChatOpenAI:
    """Trả về LLM phù hợp với loại task (cascade router).

    Args:
        task_type: "classify" | "generate" | "judge".

    Raises:
        ValueError: nếu cấu hình để judge trùng model generate — đánh mất
            tính khách quan của eval (fail loudly, không fallback im lặng).
    """
    settings = get_settings()

    if task_type == "judge" and settings.model_judge == settings.model_generate:
        raise ValueError(
            "MODEL_JUDGE phải khác MODEL_GENERATE — judge trùng generator "
            "gây self-preference bias (xem team 002 RCA về eval tự khen). "
            "Sửa MODEL_JUDGE trong .env."
        )

    model_name = getattr(settings, _TASK_TO_SETTING[task_type])
    # Judge cần temperature thấp để chấm điểm ổn định, không sáng tạo.
    temperature = 0.0 if task_type in ("classify", "judge") else settings.llm_temperature

    if settings.llm_provider == "openrouter":
        api_key = settings.openrouter_api_key
        base_url = settings.openrouter_base_url
    else:
        api_key = settings.openai_api_key
        base_url = None

    if not api_key:
        raise ValueError(
            f"Thiếu API key cho LLM_PROVIDER={settings.llm_provider}. Cấu hình key trong .env trước khi gọi LLM."
        )

    # max_tokens theo task. Model free reasoning (flint, nemotron) đốt phần lớn
    # token cho trường `reasoning` TRƯỚC khi xuất content — max_tokens quá nhỏ
    # → finish_reason=length với content rỗng (lỗi 21/11/2025: screening/
    # summary failed 100% chỉ vì max_tokens 600/2000 < reasoning budget).
    # Mức an toàn cho model reasoning: classify/judge 3000, generate 12000.
    # Cấu hình được qua .env (OPENAI_MAX_TOKENS_CLASSIFY / OPENAI_MAX_TOKENS_GENERATE)
    # — model non-reasoning (particle, gemma) chỉ cần ~600/2000, tiết kiệm quota.
    if task_type in ("classify", "judge"):
        task_max_tokens = settings.llm_max_tokens_classify
    else:
        task_max_tokens = settings.llm_max_tokens_generate

    return ChatOpenAI(
        model=model_name,
        api_key=api_key,
        base_url=base_url,
        temperature=temperature,
        max_tokens=task_max_tokens,
        # PRD 13.1: SDK mặc định read timeout 600s; giới hạn rõ ràng từng request.
        request_timeout=settings.llm_request_timeout_seconds,
        max_retries=settings.llm_max_retries,
        # OpenRouter fallback chain: khi model chính bị upstream rate-limit
        # ("temporarily rate-limited upstream"), OpenRouter tự thử model kế
        # tiếp trong danh sách — hết cảnh 429 dăm ba paper trong batch eval.
        # Chỉ có tác dụng qua OpenRouter (provider OpenAI bỏ qua trường này).
        # ⚠️ Cost (review PR #11): fallback chạy SILENT — giữ danh sách này
        # toàn model :free, hoặc review chi phí trước khi thêm model trả phí.
        extra_body={"models": settings.llm_fallback_models},
    )


def structured_llm(task_type: str, schema: type):
    """LLM với structured output qua function_calling — OpenRouter-safe.

    method mặc định của langchain (json_schema strict) bị OpenRouter 400
    ("Provider returned error") với một số model; function_calling chạy ổn
    trên cùng model. Đây là đường duy nhất để reason/finalize chạy thật.
    """
    return get_llm(task_type).with_structured_output(schema, method="function_calling")


# Concurrency limit (Security & Anti-spam): tối đa N LLM calls chạy đồng thời
# toàn app — batch screening tuần tự sẵn, limit này chặn nhiều user cùng lúc
# làm sập upstream/quota. N=3: đủ pilot 5 user (mỗi người 1 call tại 1 thời điểm).
_LLM_SEMAPHORE = asyncio.Semaphore(3)


async def limited_ainvoke(llm, prompt: str):
    """ainvoke có giới hạn concurrency — services NÊN dùng hàm này thay
    llm.ainvoke trực tiếp. Timeout đã set trên client (request_timeout)."""
    async with _LLM_SEMAPHORE:
        return await llm.ainvoke(prompt)
