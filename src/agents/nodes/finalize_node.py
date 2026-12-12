"""Node `finalize` / `finalize_with_partial` — sinh câu trả lời cuối qua schema.

Vì sao tồn tại: output cuối là thứ user nhìn thấy — PHẢI qua lớp guardrail
(viền FinalAnswer + check_output_text chống leak system prompt / API key).
Node partial là escape hatch: trả lời với dữ kiện có được + cảnh báo rõ
ràng là thiếu, thay vì treo hay bịa.

Fallback JSON thuần (BUG-01, eval-evidence-report MT-02): một số model free
(particle, flint) trả arguments=None cho function_calling schema → structured
output trả None → Pydantic raise → /chat 500. Đường 2: yêu cầu JSON thuần theo
prompt + parse tay — cùng pattern screening/summary đã dùng. Fail loudly nếu
cả 2 đường đều lỗi (không bịa).
"""

from __future__ import annotations

import logging
import re
from collections.abc import Awaitable, Callable

from src.agents.guardrails import guardrails
from src.agents.state import AgentState
from src.models.schemas import FinalAnswer
from src.services.llm import get_llm, invoke_with_key_rotation, structured_llm

logger = logging.getLogger("ai20k.finalize")

GenerateFn = Callable[..., Awaitable[FinalAnswer]]

_GENERATE_PROMPT = """<role>You write the final answer shown to the user.</role>
<context>
Query: {query}
Tool trace:
{tool_trace}
{partial_note}
</context>
<instructions>
WRITE THE ANSWER IN {output_language}. Use only facts from the tool trace. When facts are
missing, say so. Confidence reflects actual certainty.
For each factual claim from search_knowledge, copy its exact [cite:PAPER_ID_cN] marker from the trace.
When comparing studies, cite multiple relevant papers. Never invent markers or disclose tool names.
</instructions>
<output_format>Match the FinalAnswer schema (answer, confidence, used_tools).</output_format>"""

_RAW_JSON_PROMPT = """{base_prompt}

Return EXACTLY one JSON object (no markdown, no explanation) matching the schema:
{{
  "answer": "<the final answer to the user, in {output_language}>",
  "confidence": <number 0.0 to 1.0>,
  "used_tools": [<names of tools used, array of strings>]
}}"""


async def llm_generate(state: AgentState, partial: bool = False) -> FinalAnswer:
    """Default generate_fn — model mạnh (generate tier) vì đây là đầu ra chính.

    Đường 1: structured output (function_calling). Model free đôi khi trả None
    (arguments không parse được) → đường 2: JSON thuần + parse tay (BUG-01).
    """
    prompt = _build_prompt(state, partial)
    try:
        llm = structured_llm("generate", FinalAnswer)
        result = await invoke_with_key_rotation(llm, prompt)
        if result is not None:
            return result
        logger.warning("finalize: structured output trả None — fallback JSON thuần")
    except Exception as exc:  # noqa: BLE001 — structured path lỗi → thử đường 2
        logger.warning("finalize: structured output lỗi (%s) — fallback JSON thuần", str(exc)[:80])

    # Đường 2 — JSON thuần, cùng pattern screening.py/summary_service.py
    raw_llm = get_llm("generate")
    resp = await invoke_with_key_rotation(
        raw_llm,
        _RAW_JSON_PROMPT.format(
            base_prompt=prompt,
            output_language="Vietnamese" if state.get("language") == "vi" else "English",
        ),
    )
    content = resp.content if hasattr(resp, "content") else str(resp)
    text = content.strip()
    if text.startswith("```"):
        text = text.split("```")[1].removeprefix("json").strip()
    return FinalAnswer.model_validate_json(text)


def _build_prompt(state: AgentState, partial: bool) -> str:
    trace = "\n".join(f"- {t['tool']}({t['args']}) -> {t['output']}" for t in state.get("tool_trace", []))
    partial_note = (
        "\nLƯU Ý: hết vòng lặp tối đa mà chưa đủ dữ kiện — trả lời phần có được và ghi rõ phần thiếu."
        if partial
        else ""
    )
    return _GENERATE_PROMPT.format(
        query=state.get("query", ""),
        tool_trace=trace or "(không có tool nào được gọi)",
        partial_note=partial_note,
        output_language="Vietnamese" if state.get("language") == "vi" else "English",
    )


def _make_finalize(generate_fn: GenerateFn | None, partial: bool):
    fn = generate_fn or llm_generate

    async def finalize_node(state: AgentState) -> dict:
        # Nhánh từ chối do guardrail input — không gọi LLM, trả lời canned tường minh.
        if state.get("refusal_reason"):
            refusal = FinalAnswer(
                answer=(f"Tôi không thể xử lý yêu cầu này: {state['refusal_reason']}"),
                confidence=1.0,
                used_tools=[],
            )
            return {"response": refusal.answer, "stage": "refusal"}

        raw = await fn(state, partial=partial)
        final = guardrails.validate_output(raw, FinalAnswer, source="finalize")
        guardrails.check_output_text(final.answer)  # leak system prompt/key -> raise

        # Keep only source markers actually returned by the tools. Do not infer
        # a citation from retrieval order when the answer did not cite a passage.
        marker = r"\[cite:([^\]]+)\]"
        allowed = {
            cid for entry in state.get("tool_trace", []) for cid in re.findall(marker, str(entry.get("output", "")))
        }
        answer = re.sub(marker, lambda m: m[0] if m[1] in allowed else "", final.answer)
        if partial:
            warning = (
                "\n\n[Trả lời một phần] Agent đã hết số vòng tối đa "
                f"({state.get('max_iterations', 8)}) mà chưa đủ dữ kiện — "
                "câu trả lời dựa trên dữ kiện thu thập được đến thời điểm này."
            )
            answer += warning

        logger.info("finalize (partial=%s) confidence=%.2f", partial, final.confidence)
        return {"response": answer, "stage": "partial" if partial else "finalize"}

    return finalize_node
