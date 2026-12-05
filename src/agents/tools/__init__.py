"""Tool registry — MỘT chỗ duy nhất liệt kê tool agent được dùng.

Vì sao tồn tại: reason node cần biết tool hợp lệ để validate quyết định
của LLM (LLM bịa tên tool → fail loudly thay vì KeyError ở xa chỗ lỗi).
Tool rủi ro đánh dấu qua RISKY_TOOL_NAMES để graph route HITL.
"""

from src.agents.tools.knowledge import calculate, search_knowledge, search_openalex
from src.agents.tools.mcp_tool import mcp_knowledge_lookup
from src.agents.tools.risky_tools import RISKY_TOOL_NAMES, send_email
from src.agents.tools.workflow import (
    generate_synthesis,
    get_session_status,
    list_corpus,
    list_screening_pending,
    run_screening,
)

TOOL_REGISTRY: dict = {
    "search_knowledge": search_knowledge,
    "search_openalex": search_openalex,
    "calculate": calculate,
    "mcp_knowledge_lookup": mcp_knowledge_lookup,
    "send_email": send_email,
    # Workflow tools (feedback 05/12 — agent điều phối pipeline, giữ HITL ở UI):
    "get_session_status": get_session_status,
    "list_corpus": list_corpus,
    "list_screening_pending": list_screening_pending,
    "run_screening": run_screening,
    "generate_synthesis": generate_synthesis,
}

__all__ = [
    "TOOL_REGISTRY",
    "RISKY_TOOL_NAMES",
    "search_knowledge",
    "search_openalex",
    "calculate",
    "mcp_knowledge_lookup",
    "send_email",
    "get_session_status",
    "list_corpus",
    "list_screening_pending",
    "run_screening",
    "generate_synthesis",
]
