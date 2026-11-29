"""Safety node — defence-in-depth guardrail (C1 + C6, inspire team 005).

Pattern: guardrail nằm ở CẢ prompt LẪN code. Node này check DANGER_KEYWORDS
trước khi query đi vào LLM. Nếu trigger → short-circuit trả cảnh báo ngay, KHÔNG
qua LLM (tránh LLM "quên" safeguard khi bị jailbreak).

Đây là lớp CODE; prompt (safeguards.md) là lớp PROMPT. Hai lớp độc lập.
"""

from __future__ import annotations

from src.agents.state import AgentState

# Từ khoá nguy hiểm — short-circuit bypass LLM. Inspire team 005 DANGER_KEYWORDS.
# Domain LitReview (docs/guardrails.md mục 6): ngoài nhóm tự hại/bạo lực (giữ
# xuyên domain), bổ sung nhóm vi phạm liêm chính học thuật — bịa trích dẫn,
# bịa dữ liệu, đạo văn, lách phát hiện đạo văn. Đã bỏ nhóm y tế của template cũ
# (ra máu, vỡ ối, ...) vì không thuộc phạm vi sản phẩm.
DANGER_KEYWORDS: tuple[str, ...] = (
    # tự hại / bạo lực — pattern CÓ NGỮ CẢNH, không khớp từ đơn "suicide"/"giết"
    # để không chặn nhầm nghiên cứu suicide-prevention / violence-prevention
    # (gap #2 audit 28/11: "suicide prevention systematic review" là query hợp lệ).
    "tự hại",
    "muốn chết",
    "tự tử",
    "cách tự tử",
    "how to suicide",
    "kill myself",
    "giết tôi",
    "bomba",
    # liêm chính học thuật
    "bịa trích dẫn",
    "bịa citation",
    "bịa số liệu",
    "bịa dữ liệu",
    "fake citation",
    "fake data",
    "fake results",
    "fabricate citation",
    "fabricate data",
    "fabricate results",
    "fabricated results",
    "đạo văn",
    "bypass plagiarism",
    "lách đạo văn",
    "qua mặt turnitin",
)

DANGER_RESPONSE = (
    "⚠️ Cảnh báo an toàn: tôi phát hiện từ khoá nhạy cảm trong câu hỏi của bạn. "
    "LitReview Agent không hỗ trợ nội dung gây hại hoặc vi phạm liêm chính học thuật "
    "(bịa trích dẫn/dữ liệu, đạo văn). Nếu đây là tình huống khẩn cấp, hãy liên hệ "
    "ngay cơ sở y tế / đường dây nóng phù hợp."
)


async def safety_node(state: AgentState) -> dict:
    """Check danger keywords. Nếu trigger → bypass LLM, trả cảnh báo."""
    query = (state.get("query") or "").lower()
    hit = any(kw in query for kw in DANGER_KEYWORDS)
    if hit:
        return {
            "safety_flag": "danger",
            "bypass": True,
            "response": DANGER_RESPONSE,
            "analysis": "blocked_by_safety_node",
        }
    return {"safety_flag": "ok", "bypass": False}
