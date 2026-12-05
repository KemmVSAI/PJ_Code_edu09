# PROJECT_CONTEXT.md (C5)

> Inspire team 001 (Memio) — Quick Rehydrate + Current Invariants.
> Đây là file agent đọc ĐẦU TIÊN khi resume session. Giữ < 60 giây để đọc.
> **Cập nhật 29/11** — khớp trạng thái hiện tại (chi tiết đầy đủ: `CLAUDE.md` + `docs/handover.md`).

## 0. Quick Rehydrate (≤ 60s)

- **Project**: LitReview Agent — hỗ trợ literature review có citation/evidence
  (search OpenAlex → AI screening + human review → summary → RAG → draft →
  approval → export DOCX).
- **Stack**: Python 3.11 target (venv 3.13) / FastAPI ≥0.141 / LangGraph 1.x /
  LangChain ≥1.4 / SQLite WAL / **frontendvip/** (React 18 + Vite + TS, pnpm).
- **Dev**: `uvicorn src.main:app --port 8000` (backend), `cd frontendvip && pnpm dev`
  → :8080 (frontend).
- **Test**: `pytest tests/ -q` (334 test, mock LLM — không cần API key).
  **Eval**: `make eval` (offline stub).
- **Env**: copy `.env.example` → `.env`, điền `OPENROUTER_API_KEYS` hoặc
  `GEMINI_API_KEYS` (CSV được phép — xoay vòng khi 429/402; `LLM_PROVIDER=gemini`
  đang dùng) + `AI_LOG_API_KEY` riêng từng người. Free-tier 50 req/ngày.

## 0.1 Current Invariants (để không drift — đầy đủ trong CLAUDE.md)

- **Source of truth kỹ thuật**: code trong `src/`. File `.md` chỉ tóm tắt — khi mâu thuẫn,
  **CODE WINS**.
- **Agent flow**: `src/agents/graph.py` — ReAct: entry → guardrail → reason → act
  (HITL cho tool rủi ro) → assess → finalize. Node safety/retrieve/synthesize/validate
  trong `nodes/` là pattern tham khảo, KHÔNG wire vào graph.
- **Research pipeline** (W1–W5) KHÔNG đi qua graph — services gọi `get_llm()` trực tiếp.
- **Prompts**: `prompts/*.md` (external, `{{placeholder}}`); service prompt là Python
  string trong service đó (pattern hiện tại).
- **Safety**: `guardrails.py` (input/output regex + Pydantic) + `safety_node.DANGER_KEYWORDS`
  domain LitReview (liêm chính học thuật).

## 0.2 Known Ambiguities / Mismatches (inspire team 011)

- PRD dự kiến Python 3.11 nhưng môi trường hiện tại là Python 3.13; CI vẫn là source of truth.
- `src/main.py` title còn "AI20K Agent" (tên app đăng ký) — tên sản phẩm thương mại là
  LitReview Agent; đổi title cùng PR backend nếu muốn.
- Frontend `frontend/` (Next.js cũ) ĐÃ XÓA — chỉ còn `frontendvip/`.

## 1. Quyết định kỹ thuật (link ADR)

Xem [docs/tradeoffs_and_operations.md](docs/tradeoffs_and_operations.md) — 8 tradeoff
có căn cứ số đo (model routing, SQLite, scrypt, ranking deterministic…).
