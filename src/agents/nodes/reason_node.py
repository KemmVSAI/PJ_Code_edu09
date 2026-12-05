"""Node `reason` — LLM quyết định vòng này gọi tool hay đã trả lời được.

Vì sao tồn tại: template cũ có analyze_node chỉ format chuỗi — tools
KHÔNG BAO GIỜ được gọi (đúng lỗi e1-current-docs). Node này là bước
reasoning thực của vòng ReAct: đầu ra là AgentDecision đã qua guardrail
schema-first; tên tool bịa sẽ bị chặn tại đây, không phải ở runtime xa.

Fallback JSON thuần (cùng pattern finalize_node — BUG-01): model free đôi khi
trả arguments=None cho function_calling → structured output None → raise.
Đường 2 yêu cầu JSON thuần + parse tay, fail loudly nếu cả 2 đều lỗi.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable

from src.agents.guardrails import guardrails
from src.agents.state import AgentState
from src.agents.tools import TOOL_REGISTRY
from src.models.schemas import AgentDecision
from src.services.llm import get_llm, invoke_with_key_rotation, structured_llm

logger = logging.getLogger("ai20k.reason")

ReasonFn = Callable[[AgentState], Awaitable[AgentDecision]]

_REASON_PROMPT = """<role>You are the reasoning step of a ReAct-style AI agent.</role>
<context>
User query: {query}
Previous query (for pronoun resolution): {prev_query}
Tool results so far (latest last):
{tool_trace}
Iteration {iteration}/{max_iterations}.
Available tools: {tool_names}
</context>
<instructions>
Decide exactly one:
1. action="tool" — need more facts: pick 1 tool + args.
2. action="final" — enough data: provide final_answer.
Set enough_data=true when you have enough to answer.
IMPORTANT: if the tool trace is empty (no search performed in this turn) and the query asks
about a topic or its attributes, you MUST pick action="tool" with tool_name="search_knowledge"
first — never answer from zero data.
Tool choice: search_knowledge answers from the session corpus (papers already collected);
search_openalex finds NEW papers on OpenAlex — use it when the user asks to find/discover/
search FOR papers ("tìm giúp tôi các bài về...", "find papers on..."), converting the
request to concise English keywords in tool_args.query.
WORKFLOW TOOLS (session progress + pipeline coordination):
- get_session_status: report progress (working set, screening, corpus, draft) — use for
  "còn mấy bài chưa duyệt?", "session đang ở đâu?", "tiến độ thế nào rồi?".
- list_corpus: list included papers in the Confirmed Corpus.
- list_screening_pending: list papers awaiting the user's Accept/Reject/Override with
  their AI labels.
- run_screening: run AI screening through the real pipeline — ONLY on explicit request
  ("screen giúp tôi"); tool_args = {{"paper_ids": "W123,W456"}} (comma-separated string)
  or {{"paper_ids": "all"}}; omitting paper_ids also screens all unscreened papers.
- generate_synthesis: generate the draft through the real pipeline — ONLY on explicit
  request AND after corpus + summaries exist ("sinh bản nháp", "generate draft").
- NEVER accept/reject/override a review decision, approve a draft, or export — those
  decisions belong to the USER in the UI (FR-SCRN-04, FR-APR-*). When the user asks the
  agent to do those, point them to the right tab instead.
- After run_screening/generate_synthesis succeeds, tell the user which tab to open
  (Screening tab / Review & Export tab).
ROUTING BY QUESTION TYPE (AI tự chọn cách xử lý — user không chọn workflow):
- Specific-fact questions (numbers, dataset, methodology, findings, what a paper says)
  → call search_knowledge with the concrete entity/topic; quote evidence VERBATIM
  in the final answer with [cite:chunk_id] citations copied from the tool output.
- Synthesis questions (compare papers, group methods, trends, research gaps)
  → call search_knowledge for each aspect needed (multiple calls across
  iterations), then SYNTHESIZE in the final answer — every claim must carry
  [cite:chunk_id] of the chunk(s) it rests on.
- Research-gap requests: state the corpus scope and its known time/source limits;
  compare reported methods, findings, and limitations across cited papers. Separate
  evidence-backed gaps from AI-proposed hypotheses and research questions. Never
  claim a topic is globally unexplored from a session corpus; say when evidence is
  insufficient and suggest widening the search instead.
- Mixed questions → combine: retrieve evidence first, then synthesize with citations.
- If search_knowledge returns NO_DIRECT_MATCH / NO_MATCHING / CORPUS_EMPTY (or the
  trace lacks evidence for part of the answer): SAY SO explicitly in the final
  answer — state the limitation, never fabricate facts or citations.
Do NOT invent tool names outside the list. Do NOT invent facts absent from the tool trace.
Multi-turn: the user's PREVIOUS query is in context as "Previous query". When the current
query contains pronouns ("it", "its", "that paper"), REWRITE the search query using the
concrete topic from the previous query (e.g. prev="What is CRAG about?" + "Tell me its
main contributions" -> search "Corrective Retrieval Augmented Generation main contributions").
When tool results come from a DIFFERENT paper than the one asked about, say so explicitly
in the final answer instead of pretending they answer the question.
</instructions>
<output_format>Match the AgentDecision schema.</output_format>
<verification>Re-check: is tool_name in the list? is final_answer fabricated?</verification>"""

_RAW_JSON_SUFFIX = """

Trả về DUY NHẤT một JSON object (không markdown, không giải thích) đúng schema:
{{
  "thought": "<suy luận ngắn>",
  "action": "tool" | "final",
  "tool_name": "<tên tool hoặc null>",
  "tool_args": {{...}},
  "final_answer": "<câu trả lời hoặc null>",
  "enough_data": true | false
}}"""


async def llm_reason(state: AgentState) -> AgentDecision:
    """Default reason_fn — dùng model rẻ (classify tier) vì việc này là routing.

    Đường 1: structured output; trả None/lỗi → đường 2: JSON thuần + parse tay.
    """
    prompt = _build_prompt(state)
    try:
        llm = structured_llm("classify", AgentDecision)
        result = await invoke_with_key_rotation(llm, prompt)
        if result is not None:
            return result
        logger.warning("reason: structured output trả None — fallback JSON thuần")
    except Exception as exc:  # noqa: BLE001 — structured path lỗi → thử đường 2
        logger.warning("reason: structured output lỗi (%s) — fallback JSON thuần", str(exc)[:80])

    raw_llm = get_llm("classify")
    resp = await invoke_with_key_rotation(raw_llm, prompt + _RAW_JSON_SUFFIX)
    content = resp.content if hasattr(resp, "content") else str(resp)
    text = content.strip()
    if text.startswith("```"):
        text = text.split("```")[1].removeprefix("json").strip()
    return AgentDecision.model_validate_json(text)


def _build_prompt(state: AgentState) -> str:
    trace = "\n".join(f"- {t['tool']}({t['args']}) -> {t['output']}" for t in state.get("tool_trace", []))
    return _REASON_PROMPT.format(
        query=state.get("query", ""),
        prev_query=state.get("prev_query", "") or "(none — first turn)",
        tool_trace=trace or "(none yet)",
        iteration=state.get("iteration_count", 0),
        max_iterations=state.get("max_iterations", 8),
        tool_names=", ".join(TOOL_REGISTRY),
    )


def make_reason_node(reason_fn: ReasonFn | None = None):
    """Factory — cho test inject reason_fn giả định (không gọi API thật)."""
    fn = reason_fn or llm_reason

    async def reason_node(state: AgentState) -> dict:
        raw_decision = await fn(state)
        # Lớp guardrail 2: output của reason BẮT BUỘC qua schema — sai là
        # raise tại đây (fail loudly), không sửa khéo cho qua.
        decision = guardrails.validate_output(raw_decision, AgentDecision, source="reason")
        if decision.action == "tool" and decision.tool_name not in TOOL_REGISTRY:
            logger.error("FAILED reason — tool bịa %r ngoài registry", decision.tool_name)
            raise ValueError(
                f"AgentDecision chọn tool không tồn tại: {decision.tool_name!r}. Tool hợp lệ: {sorted(TOOL_REGISTRY)}"
            )
        logger.info(
            "reason iter=%d action=%s tool=%s", state.get("iteration_count", 0), decision.action, decision.tool_name
        )
        return {"last_decision": decision.model_dump(), "stage": "reason"}

    return reason_node
