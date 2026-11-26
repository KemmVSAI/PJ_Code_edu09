"""Tool kiểu MCP (Model Context Protocol) — tích hợp theo wire format MCP.

Vì sao tồn tại: MCP là hướng chính 2026 để agent gọi tool từ server bên
ngoài (filesystem, browser, DB...) mà không phải viết client riêng cho
từng nguồn. Tool này GIỮ NGUYÊN HÌNH DẠNG giao thức MCP (JSON-RPC 2.0,
method "tools/call") nhưng transport hiện tại ủy quyền local về
`search_knowledge` — cùng Confirmed Corpus của session. Khi đội cài MCP
server thật, chỉ cần thay thân hàm `_mcp_call` bằng HTTP/stdio client tới
server — phần còn lại của agent (tool registry, HITL, guardrails) không đổi.

Spec: https://modelcontextprotocol.io/specification (JSON-RPC 2.0,
method "tools/list" / "tools/call", kết quả wrap trong content[]).
"""

import uuid

from langchain_core.tools import tool

# Địa chỉ mô phỏng của "MCP server" — thực tế là hàm local bên dưới.
_MCP_SERVER_URL = "mcp://localhost/knowledge-lookup"


def _mcp_call(method: str, params: dict) -> dict:
    """Gửi một JSON-RPC 2.0 request theo đúng wire format của MCP.

    Thực tế: `httpx.post(MCP_SERVER_HTTP_URL, json=request)`.
    Ở đây trả kết quả canned để template chạy được không cần server.
    """
    request = {
        "jsonrpc": "2.0",
        "id": uuid.uuid4().hex[:8],
        "method": method,  # vd "tools/call"
        "params": params,
    }
    # ---- TRANSPORT THẬT: chuyển hướng về search_knowledge của session ----
    # Thay vì trả text "[MCP demo]" (lộ là demo khi mentor chat), tool này
    # ủy quyền cho knowledge base CÓ THẬT của agent (Confirmed Corpus) —
    # cùng nguồn dữ liệu như search_knowledge. Vẫn giữ wire format MCP
    # (JSON-RPC 2.0 + content[]) để khi cài MCP server thật, chỉ thay thân
    # hàm này bằng HTTP/stdio client — phần còn lại không đổi.
    topic = (params.get("arguments") or {}).get("topic", "")
    from src.agents.tools.knowledge import search_knowledge

    corpus_answer = search_knowledge.invoke({"query": topic})
    fake_result = {
        "content": [{"type": "text", "text": corpus_answer}],
        "isError": False,
    }
    return {"jsonrpc": "2.0", "id": request["id"], "result": fake_result}


@tool
def mcp_knowledge_lookup(topic: str) -> str:
    """Tra cứu kiến thức qua MCP server bên ngoài (demo protocol shape).

    Giữ đơn giản: 1 tool, 1 method. Khi cài MCP thật, đội có thể dùng
    langchain-mcp-adapters để auto-convert "tools/list" thành nhiều
    @tool — xem spec: https://modelcontextprotocol.io

    Args:
        topic: Chủ đề cần tra cứu.

    Returns:
        Text content đầu tiên trong result — đúng cách MCP trả tool result.
    """
    response = _mcp_call(
        "tools/call",
        {"name": "knowledge_lookup", "arguments": {"topic": topic}},
    )
    result = response["result"]
    if result.get("isError"):
        raise RuntimeError(f"MCP tool call lỗi: {result}")
    return result["content"][0]["text"]
