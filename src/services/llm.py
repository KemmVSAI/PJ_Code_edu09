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
import threading
import time
from typing import Literal

from langchain_openai import ChatOpenAI

from src.config import get_settings

TaskType = Literal["classify", "generate", "judge"]

_TASK_TO_SETTING = {
    "classify": "model_classify",
    "generate": "model_generate",
    "judge": "model_judge",
}


class _KeyRotator:
    """Vòng quay API key — hết free request key này → chuyển key khác.

    Feedback 02/12: OpenRouter free-tier ~50 req/ngày/key (reset 00:00 UTC).
    User có nhiều tài khoản → danh sách key, mỗi key cạn thì đánh dấu cooldown
    (đến reset) và chuyển key kế tiếp.

    - "Hết free" nhận diện qua lỗi 429 (rate-limit) hoặc 402 (credit cạn):
      client LLM raise exception có dạng "Error code: 429/402" — `note_quota_error`
      đọc chuỗi, không phụ thuộc class SDK.
    - Cooldown đến mốc reset (00:00 UTC kế tiếp) — không đốt thêm request thử
      key đã cạn trong giờ hiện tại.
    - Hết TOÀN BỘ key khả dụng → raise tường minh (fail loudly) — caller
      (screening/summary/RAG) đã biến lỗi thành failed/timeout đúng thiết kế,
      không gán nhãn nghiệp vụ giả.
    - Không dùng được với provider openai (chỉ 1 key) — vô hại vì danh sách rỗng.
    """

    # Cooldown đến mốc reset free-tier kế tiếp (00:00 UTC) + grace 60s.
    _RESET_UTC_HOURS = 0
    _RESET_GRACE_S = 60.0

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._index = 0  # round-robin: key kế tiếp cho call KHÔNG lỗi
        self._cooldown: dict[str, float] = {}  # key → timestamp hết cooldown

    def _resolve_keys(self) -> list[str]:
        settings = get_settings()
        if settings.llm_provider == "gemini":
            keys = settings.gemini_api_keys_list
        else:
            keys = settings.openrouter_api_keys_list  # property split CSV (config.py)
            if not keys and settings.openrouter_api_key.strip():
                keys = [settings.openrouter_api_key.strip()]  # tương thích ngược
        return keys

    def _reset_at(self, now: float) -> float:
        """Mốc 00:00 UTC kế tiếp + grace."""
        import calendar

        struct = time.gmtime(now)
        next_reset = calendar.timegm((struct.tm_year, struct.tm_mon, struct.tm_mday, 0, 0, 0)) + 86400
        return next_reset + self._RESET_GRACE_S

    def pick(self) -> str:
        """Key kế tiếp khả dụng. Raise ValueError khi hết tất cả (đang cooldown)."""
        keys = self._resolve_keys()
        if not keys:
            return ""  # caller (get_llm) xử lý "thiếu key" như cũ
        now = time.time()
        with self._lock:
            n = len(keys)
            for offset in range(n):
                key = keys[(self._index + offset) % n]
                until = self._cooldown.get(key, 0.0)
                if until <= now:
                    self._index = (self._index + offset + 1) % n  # next call → key sau
                    return key
            # Tất cả đang cooldown → key cooldown sớm hết nhất vẫn trả (client
            # sẽ 429 lại nếu chưa thật sự reset — fail loudly đúng lúc).
            soonest = min(self._cooldown.get(k, 0.0) for k in keys)
            if soonest <= now:
                return keys[0]
            self._index = 0
            return keys[self._index]

    def note_quota_error(self, key: str, error_text: str) -> bool:
        """Đánh dấu key cooldown nếu error là 429 (rate-limit) / 402 (credit).
        Returns True nếu đã ghi nhận (caller dùng để quyết định retry key khác)."""
        if not key:
            return False
        text = error_text.lower()
        is_quota = ("error code: 429" in text or "error code: 402" in text
                    or "rate-limited" in text or "rate limit" in text)
        if not is_quota:
            return False
        until = self._reset_at(time.time())
        with self._lock:
            self._cooldown[key] = max(self._cooldown.get(key, 0.0), until)
        return True

    def report(self) -> dict:
        """Trạng thái keys cho diagnostics (KHÔNG trả key — chỉ metadata)."""
        keys = self._resolve_keys()
        now = time.time()
        with self._lock:
            cooling = sum(1 for k in keys if self._cooldown.get(k, 0.0) > now)
        return {"total": len(keys), "cooling_down": cooling}


_rotator = _KeyRotator()


def get_api_key_for_call() -> str:
    """Key cho 1 lần gọi LLM — round-robin giữa các key khả dụng."""
    return _rotator.pick()


def note_llm_quota_error(api_key: str, error_text: str) -> bool:
    """Ghi nhận key cạn quota (429/402) — caller gọi trong except khi đã có
    api_key của call vừa lỗi. Returns True nếu lỗi thuộc loại quota."""
    return _rotator.note_quota_error(api_key, error_text)


def llm_keys_status() -> dict:
    """Số key + số đang cooldown — cho /health hoặc diagnostics (không lộ key)."""
    return _rotator.report()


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
    # Provider gemini (feedback 03/12): model openrouter (particle/flint) không
    # tồn tại trên Gemini API → fallback defaults gemini khi model name có dấu
    # hiệu openrouter (chứa ":free" — quy ước đặt tên OpenRouter).
    if settings.llm_provider == "gemini" and ":free" in model_name:
        # Flash-lite cho cả 2 task: gemini-3.5-flash đang 503 capacity (03/12,
        # model mới release). User override bằng MODEL_GENERATE khi cần mạnh hơn.
        model_name = "gemini-3.5-flash-lite"
    # Judge cần temperature thấp để chấm điểm ổn định, không sáng tạo.
    temperature = 0.0 if task_type in ("classify", "judge") else settings.llm_temperature

    if settings.llm_provider == "openrouter":
        # Key rotation (feedback 02/12): pick() chọn key khả dụng tiếp theo
        # (round-robin, bỏ key đang cooldown 429/402). Danh sách rỗng → dùng
        # key đơn legacy (openrouter_api_key) — tương thích ngược.
        api_key = get_api_key_for_call()
        base_url = settings.openrouter_base_url
    elif settings.llm_provider == "gemini":
        # Gemini (feedback 03/12): Google AI Studio qua endpoint chuẩn
        # OpenAI-compatible — ChatOpenAI chạy được, không cần package riêng.
        # Rotation dùng chung _KeyRotator (GEMINI_API_KEYS CSV).
        api_key = get_api_key_for_call()
        base_url = settings.gemini_base_url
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

    extra_body = (
        {"models": settings.llm_fallback_models}
        if settings.llm_provider == "openrouter"
        else None
    )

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
        # Chỉ gửi qua OpenRouter; OpenAI không nhận tham số `models` này.
        # ⚠️ Cost (review PR #11): fallback chạy SILENT — giữ danh sách này
        # toàn model :free, hoặc review chi phí trước khi thêm model trả phí.
        # Provider khác (gemini/openai) KHÔNG gửi — 400 (Gemini không nhận
        # trường "models", bug 03/12).
        extra_body=extra_body,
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

# Số lần đổi key tối đa trong 1 call khi gặp 429/402 — N key = N-1 lần đổi
# (lần cuối vẫn lỗi → raise cho caller xử lý theo thiết kế failed/timeout).
_MAX_KEY_ROTATIONS = 4


async def limited_ainvoke(llm, prompt: str):
    """ainvoke có giới hạn concurrency + tự đổi key khi key hiện tại hết quota.

    Key cạn (429 rate-limit / 402 credit) → ghi nhận cooldown → tạo client với
    key kế tiếp → thử lại ngay (không tốn backoff — lỗi quota là tức thời).
    Hết toàn bộ key khả dụng → lỗi cuối raise tường minh cho caller.

    ⚠️ Lưu ý: llm client phải được tạo từ get_llm() (chứa key do rotator chọn).
    """
    import time as _time

    from src import observability

    # task_type cho metrics: so model_name với settings — heuristic "chứa
    # chữ classify" SAI (model_classify = "particle-ai/particle-1:free" không
    # chứa chữ gì nhận biết). Bug audit observability 02/12.
    _m = str(getattr(llm, "model_name", ""))
    _s = get_settings()
    task = ("classify" if _m == _s.model_classify
            else "generate" if _m == _s.model_generate
            else "judge" if _m == _s.model_judge
            else _m or "unknown")
    start = _time.monotonic()
    last_error: Exception | None = None
    # Extra_body models của client là instance-bound — cần client mới khi đổi
    # key. Lấy settings dựng lại qua get_llm không được (không biết task_type);
    # thay vì đó: mutate thuộc tính api_key của client hiện có — ChatOpenAI
    # đọc root_client lúc gọi, nên gán lại root_client_openai_api_key đủ dùng.
    for attempt in range(_MAX_KEY_ROTATIONS):
        async with _LLM_SEMAPHORE:
            try:
                result = await llm.ainvoke(prompt)
                observability.record_llm_call(task, "ok", _time.monotonic() - start)
                return result
            except Exception as exc:  # noqa: BLE001 — phân loại ngay bên dưới
                last_error = exc
                text = str(exc)
                # Lấy key VỪA dùng: ChatOpenAI giữ trên openai_api_key
                used_key = getattr(llm, "openai_api_key", "") or ""
                rotated = note_llm_quota_error(used_key, text)
                if not rotated:
                    observability.record_llm_error(task, _error_kind(text))
                    observability.record_llm_call(task, "error", _time.monotonic() - start)
                    raise  # lỗi khác (schema/network/timeout) — caller xử lý
                # Quota error → đổi key trên client và thử lại
                new_key = get_api_key_for_call()
                if new_key and new_key != used_key:
                    _rekey_llm_client(llm, new_key)
                    continue  # thử ngay với key mới
                observability.record_llm_error(task, "quota_exhausted")
                observability.record_llm_call(task, "error", _time.monotonic() - start)
                raise  # không có key khác khả dụng — raise cho caller
    observability.record_llm_call(task, "error", _time.monotonic() - start)
    raise last_error  # type: ignore[misc]


def _error_kind(text: str) -> str:
    """Phân loại lỗi cho metrics label — bounded set để card không nổ."""
    t = text.lower()
    if "error code: 429" in t or "rate" in t:
        return "rate_limit"
    if "error code: 402" in t or "credit" in t:
        return "credit"
    if "timeout" in t or "timed out" in t:
        return "timeout"
    if "error code: 400" in t or "validation" in t or "schema" in t:
        return "bad_request"
    return "other"


async def invoke_with_key_rotation(llm, prompt: str):
    """ainvoke có đổi key khi hết quota — KHÔNG semaphore (agent đã tuần tự
    theo node). Dùng cho agent nodes (reason/finalize) gọi LLM trực tiếp —
    audit 02/12: trước đây agent không rotate → chat failed khi key cạn dù
    còn key khác.limited_ainvoke giữ semaphore cho services song song."""
    import time as _time

    from src import observability

    task = "agent"
    start = _time.monotonic()
    for attempt in range(_MAX_KEY_ROTATIONS):
        try:
            result = await llm.ainvoke(prompt)
            observability.record_llm_call(task, "ok", _time.monotonic() - start)
            return result
        except Exception as exc:  # noqa: BLE001
            text = str(exc)
            used_key = getattr(llm, "openai_api_key", "") or ""
            if not note_llm_quota_error(used_key, text):
                observability.record_llm_error(task, _error_kind(text))
                observability.record_llm_call(task, "error", _time.monotonic() - start)
                raise
            new_key = get_api_key_for_call()
            if new_key and new_key != used_key:
                _rekey_llm_client(llm, new_key)
                continue
            observability.record_llm_error(task, "quota_exhausted")
            observability.record_llm_call(task, "error", _time.monotonic() - start)
            raise
    observability.record_llm_call(task, "error", _time.monotonic() - start)
    raise RuntimeError("All LLM API keys exhausted (429/402 cooldown)")


def _rekey_llm_client(llm, new_key: str) -> None:
    """Gán key mới cho ChatOpenAI instance đang có — không phải dựng lại client.

    ChatOpenAI (langchain-openai) lưu key trên `openai_api_key`; openai SDK
    client (root_client) đọc key khi request — cần invalidate client cache:
    gán None để lazy re-create với key mới."""
    llm.openai_api_key = new_key
    for attr in ("root_client", "root_async_client"):
        if hasattr(llm, attr):
            try:
                setattr(llm, attr, None)
            except Exception:  # noqa: BLE001 — pydantic frozen? fallback dưới
                pass
    # Fallback: nếu client pydantic frozen — dùng private attribute trực tiếp
    if getattr(llm, "root_client", None) is not None or getattr(
        llm, "root_async_client", None
    ) is not None:
        object.__setattr__(llm, "root_client", None)
        object.__setattr__(llm, "root_async_client", None)
