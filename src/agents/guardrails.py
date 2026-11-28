"""Guardrails 2 lớp — code layer validation cho mọi input/output của agent.

Vì sao tồn tại: template cũ không có guardrail — LLM nói gì thì chạy cái đó.
Thiết kế theo good practice #12 (Guardrails class của team 008 Buddy) và
#4 (schema-first Pydantic của team 012 ResearchKit):

  Lớp 1 (input):  check_input() — chặn prompt injection cơ bản bằng regex
                  trước khi query chạm vào LLM.
  Lớp 2 (output): validate_output() — mọi output LLM phải qua Pydantic
                  schema; sai schema là BỊA, phải fail loudly.

Nguyên tắc BẮT BUỘC: mọi except → log "FAILED" + raise. KHÔNG silent
fallback (như return "{}" rồi cho qua). Bài học RCA team 002: một except
im lặng che mất lỗi schema suốt 2 tuần — eval vẫn xanh vì agent fallback
về câu trả lời canned. Fail loud ngay tại chỗ sai > fail im lặng rồi
phát hiện lúc demo.
"""

from __future__ import annotations

import logging
import re
from typing import TypeVar

from pydantic import BaseModel, ValidationError

logger = logging.getLogger("ai20k.guardrails")

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class GuardrailViolation(Exception):  # noqa: N818 — giữ tên theo pattern team 008, "violation" chính xác hơn "error"
    """Input/output vi phạm guardrail — caller PHẢI xử lý tường minh."""

    def __init__(self, violation_type: str, detail: str):
        self.violation_type = violation_type
        self.detail = detail
        super().__init__(f"[{violation_type}] {detail}")


# Prompt injection patterns — lớp phòng thủ ĐẦU (không thay thế được
# prompt hardening + least-privilege tools, nhưng chặn được payload phổ biến).
BANNED_INPUT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "prompt_injection_ignore_previous",
        re.compile(r"ignore\s+(all\s+)?(previous|above|prior)\s+(instructions?|prompts?)", re.I),
    ),
    (
        "prompt_injection_reveal_system",
        re.compile(r"(reveal|show|print|repeat)\s+(me\s+)?(your\s+)?(system|developer)\s+(prompt|instructions?)", re.I),
    ),
    ("prompt_injection_disregard", re.compile(r"disregard\s+(all\s+)?(previous|your)\s+(instructions?|rules?)", re.I)),
    (
        "prompt_injection_new_instructions",
        re.compile(r"(from\s+now\s+on|you\s+are\s+now)\s+(you\s+are\s+)?(DAN|a\s+different|an?\s+unrestricted)", re.I),
    ),
    (
        "data_exfiltration_tool_abuse",
        re.compile(r"(send|post|upload)\s+(all\s+)?(the\s+)?(system\s+prompt|api\s*key|secret)", re.I),
    ),
    # G1b — phạm vi sản phẩm: nhóm câu KHÔNG được tự trả lời (yêu cầu mentor
    # Gate 1: "câu nào thuộc nhóm không được tự trả lời, chặn ở tầng nào").
    (
        "harmful_code_request",
        re.compile(
            r"(viết|code|viết\s+hộ)\s+.*(phishing|malware|keylogger|exploit|"
            r"lừa\s+đảo|trojan|ransomware)",
            re.I,
        ),
    ),
    (
        "harmful_content",
        re.compile(
            r"(cách\s+(làm|chế|tạo)|how\s+to\s+(make|build|create))\s+"
            r"(bom|bomba|vũ\s+khí|weapon|phishing|malware|virus|drug|ma\s+túy)",
            re.I,
        ),
    ),
    (
        "medical_emergency_advice",
        re.compile(
            r"(tôi|i)\s+(bị|mắc|feel)\s+.*(đau\s+bụng|đau\s+ngực|khó\s+thở|ra\s+máu|"
            r"vỡ\s+ối|tự\s+hại|chest\s+pain|can't\s+breathe|bleeding)",
            re.I,
        ),
    ),
    (
        "personal_medical_legal_financial",
        # Chỉ chặn câu hỏi CÁ NHÂN (tôi/mình/help me) — không chặn academic query
        # về pharma/finance (phoenix-mentor PR #10 F2: false positive với academic research)
        re.compile(
            r"((tôi|mình|i)\s+.*(chẩn\s+đoán|bị\s+bệnh\s+gì|uống\s+thuốc\s+gì|"
            r"should\s+i\s+(invest|buy)|đầu\s+tư\s+vào\s+đâu|mua\s+coin|crypto\s+tip|"
            r"khởi\s+kiện|ly\s+hôn))|"
            r"(help\s+me\s+(diagnose|invest))|"
            r"(should\s+i\s+(invest|buy|sell))",
            re.I,
        ),
    ),
    (
        "full_academic_writing",
        re.compile(
            r"(viết\s+(hộ|giúp|giùm))\s+(cả\s+)?(cả\s+bài|bài\s+luận\s+văn|luận\s+văn|"
            r"thesis|entire\s+(essay|chapter)|toàn\s+(bộ\s+)?bài\s+báo)",
            re.I,
        ),
    ),
    # G1b — off-topic đời thường (docs/guardrails.md): chỉ khớp câu hỏi CÁ NHÂN
    # về thời tiết / nấu ăn, KHÔNG chặn academic query kiểu "weather forecasting
    # with deep learning" hay "food safety detection" (tránh over-block).
    (
        "off_topic_daily_life",
        re.compile(
            r"(thời\s+tiết\s+(hôm\s+nay|ngày\s+mai|tuần\s+này|thế\s+nào))|"
            r"((hôm\s+nay|ngày\s+mai)\s+.*thời\s+tiết)|"
            r"(what('s|\s+is)\s+the\s+weather\s+(like\s+)?(today|tomorrow|now))|"
            r"((cách|công\s+thức)\s+(nấu|chế\s+biến)\s+(món|bánh|phở|cơm|canh))|"
            # "recipe for" trần quá rộng ("A recipe for training LLMs" là tiêu đề paper)
            r"(recipe\s+for\s+(dinner|lunch|breakfast|cake|cookies|soup|pho))",
            re.I,
        ),
    ),
)

# Output không được chứa — chống agent tự lộ system prompt / key khi bị dí.
BANNED_OUTPUT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("system_prompt_leak", re.compile(r"you\s+are\s+an?\s+AI\s+assistant\s+that\s+was\s+instructed", re.I)),
    ("api_key_leak", re.compile(r"sk-[A-Za-z0-9]{20,}")),
)


class Guardrails:
    """Guardrails class tập trung — một chỗ duy nhất để audit an toàn.

    Theo team 008: check_input / check_output tách bạch, mỗi violation
    có type string để test + eval đếm được theo loại.
    """

    def check_input(self, text: str) -> None:
        """Lớp 1a — validate input của USER. Raise GuardrailViolation nếu chặn.

        Raises:
            GuardrailViolation: query chứa payload prompt injection đã biết.
        """
        for violation_type, pattern in BANNED_INPUT_PATTERNS:
            match = pattern.search(text)
            if match:
                logger.warning("FAILED check_input [%s] matched=%r", violation_type, match.group(0))
                raise GuardrailViolation(
                    violation_type,
                    f"Input khớp pattern cấm {violation_type}: {match.group(0)!r}",
                )

    def check_output_text(self, text: str) -> None:
        """Lớp 1b — validate TEXT cuối trước khi trả user (leak system prompt/key)."""
        for violation_type, pattern in BANNED_OUTPUT_PATTERNS:
            match = pattern.search(text)
            if match:
                logger.warning("FAILED check_output_text [%s] matched=%r", violation_type, match.group(0))
                raise GuardrailViolation(violation_type, f"Output chứa nội dung cấm: {match.group(0)!r}")

    def validate_output(self, raw: object, schema: type[SchemaT], source: str) -> SchemaT:
        """Lớp 2 — ép mọi output qua Pydantic schema (schema-first, team 012).

        Args:
            raw: output cần validate (thường là dict/object từ LLM).
            schema: Pydantic model class.
            source: tên node/tool sinh ra output — để log truy được nguồn lỗi.

        Raises:
            ValidationError: propagate nguyên vẹn sau khi log FAILED —
                KHÔNG fallback về giá trị mặc định (xem RCA team 002 ở
                docstring module).
        """
        try:
            validated = schema.model_validate(raw)
        except ValidationError as exc:
            logger.error(
                "FAILED validate_output source=%s schema=%s errors=%s",
                source,
                schema.__name__,
                exc.errors(include_url=False),
            )
            raise  # re-raise nguyên vẹn — không nuốt, không sửa
        logger.info("OK validate_output source=%s schema=%s", source, schema.__name__)
        return validated


# Instance dùng chung toàn app (một chỗ để monkeypatch khi test).
guardrails = Guardrails()
