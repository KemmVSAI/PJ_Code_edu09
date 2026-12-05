# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Quick Rehydrate (≤ 60s)

- **Đây là**: LitReview Agent (đội P-107, AI20K Build Phase) — web app hỗ trợ literature
  review: search OpenAlex → screening AI + human review → summary → RAG → draft →
  approval → export DOCX. PRD: `docs/prd.md` — mã FR-XXX (FR-SCRN-04, FR-GEN-03…) được
  trích dẫn trong code comment là ràng buộc nghiệp vụ, không bỏ tùy tiện.
- **Backend**: FastAPI + LangGraph 1.x + LangChain 1.x + Pydantic v2, SQLite (CI chạy
  Python 3.11, venv local 3.13).
- **Frontend**: `frontendvip/` — React 18 + Vite + TypeScript + TailwindCSS 4, pnpm
  (thư mục `frontend/` Next.js đã bị xóa — đừng tạo lại). `frontendvip/AGENTS.md`
  còn mô tả template cũ (Tailwind 3); package.json/code hiện tại là source of truth.
- **Env**: copy `.env.example` → `.env`. Key LLM (`LLM_PROVIDER` = openai /
  openrouter / **gemini**; key CSV `OPENROUTER_API_KEYS` / `GEMINI_API_KEYS` xoay
  vòng khi 429/402) cần cho screening/summary/RAG/generate; OpenAlex free không
  cần key (`OPENALEX_MOCK=true` để test UI không cần network); `make eval` chạy
  offline stub không cần key. Với dev local đặt `DATABASE_URL=sqlite:///./data/app.db`:
  mẫu PostgreSQL trong `.env.example` không được dùng — store hiện tại luôn
  fallback về SQLite file này. `AI_LOG_API_KEY` (riêng từng thành viên, từ
  dashboard Phoenix) — pre-push hook đẩy log `.ai-log/` lên server chấm điểm.

## Commands

```bash
# Backend (từ root repo)
make run            # uvicorn src.main:app --reload → http://localhost:8000/docs
make test           # pytest tests/ -v
pytest tests/test_reliability.py -v               # một file
pytest tests/test_reliability.py::TestSessionIsolation::test_papers_isolated_between_sessions -v  # một test
make lint           # ruff check src/ tests/  (line-length 120, target py311)
make format         # ruff format src/ tests/
make typecheck      # mypy src/
make eval           # eval/run_eval.py — offline stub, không cần API key
make eval-strict    # eval với --strict (fail khi dưới threshold)

# Frontend (trong frontendvip/)
pnpm install && pnpm dev    # dev server → http://localhost:8080
pnpm test                   # vitest --run
pnpm typecheck              # tsc
pnpm build                  # build client + server (vite.config.server.ts → Express)
pnpm start                  # serve production build, PORT (mặc định 3000)

# Eval / E2E — cần backend đang chạy trên :8000
python scripts/run_e2e_scenarios.py    # 8 kịch bản PRD 15.3, có nhánh tiêu cực
python scripts/eval_screening_f1.py    # Macro-F1 screening trên corpus eval
python scripts/eval_output_metrics.py  # Summary/Citation/RAG metrics (≈10 LLM calls)
python scripts/check_api_match.py      # đối chiếu route FE ↔ BE

# Kiểm tra chế độ nguồn dữ liệu (demo phải là "live"):
curl http://localhost:8000/health    # → openalex_mode = live | mock
```

CI (`.github/workflows/ci.yml`, self-hosted runner): ruff + pytest với `APP_ENV=test`
và key giả — **test không được phụ thuộc LLM thật** (mock LLM qua injectable fn,
không mock graph).

**Demo phải real-mode** (README mục 8): `/health` → `openalex_mode = "live"`;
paper thật có ID dạng `W44xxxxx`, mock là `W1000…` + banner vàng trên UI. Quota
OpenRouter free-tier ~50 req/ngày (reset 00:00 UTC) — một luồng demo full tốn
~8–10 calls; gặp 429 → `classification_status = failed` là ĐÚNG thiết kế (không
bịa nhãn), không "fix" bằng cách fallback im lặng.

## Kiến trúc — hai đường LLM song song, đừng lẫn

1. **Agent graph** (`src/agents/graph.py`, endpoint `/api/v1/chat`): ReAct harness —
   entry → guardrail → reason → act (tool thường → assess; tool trong
   `RISKY_TOOL_NAMES` → human_review `interrupt()` → resume qua `POST /chat/resume`
   với `Command(resume=...)`) → assess → finalize / finalize_with_partial (escape hatch
   khi hết `agent_max_iterations`, default 8). 10 tools trong `TOOL_REGISTRY`
   (`src/agents/tools/`) gồm 5 workflow tools (feedback 05/12: get_session_status,
   list_corpus, list_screening_pending, run_screening, generate_synthesis) — chỉ screen
   paper chưa quyết định, fail → không lưu draft; FE nhận `action_hint` (extract từ
   tool_trace) hiển thị nút deep-link sang tab Screening/So sánh. Conditional edges THẬT (`route_after_*`
   đọc state); checkpointer MemorySaver — invoke bắt buộc `thread_id`. `build_graph()`
   nhận `reason_fn`/`generate_fn` injectable để test không cần API key.
2. **Research pipeline** (W1–W5, các endpoint còn lại của `src/api/routes.py`): services
   gọi `get_llm()` trực tiếp, KHÔNG đi qua graph — `openalex` → `ranking_service` (0–100,
   không LLM) → `screening` → `summary_service` → `rag_service` / `generator_service` →
   `docx_service`.
   Research persistence tập trung tại `src/services/session_store.py` (SQLite WAL):
   mọi query paper theo `(session_id, paper_id)` (session isolation), dedupe theo
   OpenAlex ID / DOI chuẩn hóa. Auth dùng connection SQLite riêng trên cùng file DB
   tại `src/services/auth_service.py` — giữ bảng user/token ở đây, entity research
   ở session_store, không tạo thêm lớp DB rải rác. RAG hiện chia abstract theo câu
   và keyword retrieval deterministic; KHÔNG dùng Chroma/vector DB (config Chroma
   chỉ là placeholder). Backend mount router tại prefix `/api/v1` (`src/main.py`);
   `/health` ở root (ngoài prefix) và trả `openalex_mode`.

Data flow: Session (research_question) → Working Set → Screening AI + user
Accept/Reject/Override → **Confirmed Corpus** (input duy nhất của Summary/RAG/Generator)
→ Draft → Approval Snapshot (bất biến) → DOCX Export. `corpus_version` tăng khi
membership corpus đổi → snapshot stale bị invalidate, export chặn nếu hash hay
corpus_version không khớp.

Auth/session boundary: tạo và list session bắt buộc Bearer token (401 nếu thiếu);
user chỉ list/get được session có đúng `user_id` của mình, truy cập session user khác
trả 404. Session legacy `user_id=''` không được chia sẻ với user đã đăng nhập; các
endpoint research còn giữ no-token legacy để script eval tương thích — đọc
`_session_or_404` trong routes.py, đừng giả định mọi route đã bắt buộc auth hay xóa
nhánh legacy tùy tiện.

## Frontend (`frontendvip/`)

- Cấu trúc: `client/pages/` route components, `client/components/` (ui/ + dashboard/ +
  research/ + layout/), `client/lib/` — React Router SPA, routes khai báo trong
  `client/App.tsx`, layout trong `components/layout/` (AppLayout / AuthLayout).
- Route ↔ API: `/` (Dashboard, Index.tsx — New session vào thẳng workspace) ·
  `/research-chat` (ResearchChat.tsx — Academic search → Smart screening →
  So sánh & Tóm tắt (Summary + Matrix gộp) → Hỏi đáp (1 chat)) · `/review-export`
  (ReviewExport.tsx — Draft Editor tích hợp: Edit content → Save + Approve +
  Export DOCX/BibTeX/RIS; `/draft-editor` redirect tương thích).
- Auth thật: `/login`, `/register`, bearer token qua `client/lib/auth.tsx` +
  `src/services/auth_service.py`; các trang app nằm sau `RequireAuth`. Token opaque
  hết hạn sau 30 ngày, DB chỉ lưu SHA-256; `/forgot-password` vẫn là placeholder.
- State data qua TanStack Query; `client/lib/use-api.ts` là hook gọi API,
  `paper-adapter.ts` chuẩn hóa shape paper BE → FE. Express ở `frontendvip/server/`
  chỉ chứa route demo/ping và phục vụ SPA production — research API là FastAPI,
  không thêm business logic vào Express.

## Invariants (để không drift)

- **CODE WINS**: source of truth kỹ thuật là code trong `src/`; file `.md` (kể cả file
  này) chỉ là tóm tắt — khi mâu thuẫn, code thắng.
- **Fail loudly**: mọi except → log "FAILED" + raise. CẤM silent fallback (return rỗng
  rồi cho qua) — xem docstring `src/agents/guardrails.py` (RCA team 002).
- **Ranking ≠ Screening**: ranking (`ranking_service`, `/rank`) chỉ tính điểm + sắp xếp —
  deterministic, không LLM, không Accept/Reject; screening (LLM 4 nhãn + evidence) mới là
  phân loại; quyết định cuối thuộc Human Review. Điểm ranking không hiển thị như độ tin cậy.
- **Lỗi kỹ thuật ≠ nhãn nghiệp vụ**: screening/summary lỗi kỹ thuật →
  `classification_status`/`summary_status` = failed/timeout, KHÔNG gán nhãn nghiệp vụ
  giả; tách classification_status (thực thi) khỏi review_status (nghiệp vụ).
- **Cascade LLM router**: `src/services/llm.py get_llm(task_type)` — "classify" model
  rẻ, "generate" model mạnh, "judge" PHẢI khác generate (raise nếu trùng — chống
  self-preference). Structured output bắt buộc `method="function_calling"` (json_schema
  strict bị OpenRouter 400). max_tokens theo task — free-tier quota thấp. Key
  rotation CSV (`_KeyRotator`, cooldown đến 00:00 UTC khi 429/402); extra_body
  fallback chain chỉ khi provider=openrouter (Gemini 400 với trường "models").
- **Không suy diễn**: thiếu dữ kiện → "Not available" / "Insufficient Evidence" / abstain
  tường minh; snippet evidence phải chép nguyên văn; claim không resolve về paper có
  citation không được vào nội dung duyệt (approval chặn unsupported, FR-APR-09).
- **Đừng thêm node graph mà không cập nhật `src/agents/state.py`**. Các node
  safety/retrieve/synthesize/validate trong `nodes/` là pattern pipeline tuyến tính
  (tham khảo + test), KHÔNG được wire vào graph.py.
- **Prompts**: prompt của agent nằm ở `prompts/*.md` (external file, `{{placeholder}}`,
  loader `src/agents/prompts.py`). Prompt gắn riêng từng service (screening/RAG/
  generator) hiện là Python string trong service đó — giữ nguyên pattern hiện tại.
- **API contract FE↔BE**: mọi call từ frontend đi qua `frontendvip/client/lib/api.ts`
  (điểm duy nhất gọi backend, base `VITE_API_URL`). Đổi route BE → chạy
  `python scripts/check_api_match.py` và sửa `api.ts` cùng lúc.
- **Mock ≠ live**: dữ liệu mock (`openalex.py` qua `OPENALEX_MOCK`, stub eval)
  chỉ để dev/test — không bao giờ để rò vào kết quả demo/eval thật; mọi đường
  mock đều phải nhìn thấy được (banner UI, `openalex_mode` trong `/health`).
- **Logging hooks**: `.claude/` `.cursor/` `.codex/` `.gemini/` `.github/` auto-log prompt
  vào `.ai-log/`. KHÔNG disable, KHÔNG bypass `--no-verify`.

## Quy ước

- Commit message và comment code bằng tiếng Việt (giữ phong cách hiện tại), theo
  Conventional Commits (`feat:`, `fix:`, `docs:`…). Thay đổi `docs/guide/**` cần
  review của book-maintainers theo `.github/CODEOWNERS`.
- Guardrail defence-in-depth: chặn ở cả prompt (`prompts/safeguards.md`) LẪN code
  (`guardrails.check_input` cho graph, `DANGER_KEYWORDS` trong `nodes/safety_node.py`
  cho pattern pipeline); danh mục chặn theo domain app, cập nhật khi đổi domain.
- Pytest `asyncio_mode = auto` (pytest.ini) — test async không cần mark từng cái.
- Python 3.11 target (ruff py311, CI 3.11) — không dùng syntax chỉ có ở 3.12+
  (venv local là 3.13, chạy được nhưng CI sẽ chết).
