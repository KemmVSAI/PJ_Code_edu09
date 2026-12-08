# Worklog — Team P-107 (LitReview Agent)

> Ghi lại công việc theo ngày. Chi tiết commit truy được trên GitHub
> (github.com/AI20K-Build-Phase-Cohort-5/P-107) — bảng dưới tóm tắt theo
> mốc làm việc, tên thành viên theo bảng phân công trong README.

## 2026-11-17 → 2026-11-23 (Sprint 1 — MVP + Gate 1)

| Member | Task | Output |
|--------|------|--------|
| Việt (KemmVSAI) | Dựng pipeline W1–W5 backend: search/rank/screen/summary/RAG/generate/export; cascade LLM router; fail-loudly | Backend chạy end-to-end, 17+ PR |
| Long Nhật (LongNhat2kruoi) | Frontend React nối backend thật; multi-turn agent; i18n VI/EN; dark mode | UI hoàn chỉnh 4 trang + banner mock |
| Cường (Ptuancuong) | Guardrails 2 lớp; eval scripts (F1/summary/citation/RAG/E2E) | docs/guardrails.md + eval pipeline |
| Dương (leduong04) | Review & Export: Approval Snapshot + hash + DOCX export | Approval + export history |

## 2026-11-21 (Fix round từ real test)

| Member | Task | Output |
|--------|------|--------|
| Việt | BUG-01 finalize fallback JSON; BUG-02 RAG classify tier (12.4→7.6s); claim citation fallback | d2e01a8, c4083f1 |
| Long Nhật | BUG-A/B/F từ UI test: Add-to-session thật, trắng trang, nút AI screening | 7725a4c |
| Cường | Evidence snippet verification (fuzzy match abstract thật) | 7b003b7 |

## 2026-11-22 (Gate 2 evidence)

| Member | Task | Output |
|--------|------|--------|
| Cường | 5 manual TC (MT-01…05) + raw logs + eval re-score | eval-evidence-report.md |
| Long Nhật | 15/15 screenshots + video demo 3 phút | Drive + screenshots/ |
| Việt | docs/gate-2.md + README real-mode guide + bảng phân công | Gate 2 nộp |

## 2026-11-23 (CI + sổ tay)

| Member | Task | Output |
|--------|------|--------|
| Việt | CI self-hosted theo BTC (fix billing); PR #20/#21 → main | 66dab11 |
| Long Nhật | Sync i18n + dark mode + tokens (PR #22) | e1fd848 |

## 2026-11-24 (Gate 2 complete)

| Member | Task | Output |
|--------|------|--------|
| Cường | checklist rà tài liệu .md (PR #23) | 2c83f6f |
| Long Nhật | Auth thật: register/login/logout/me, scrypt + token hash (PR #24) | e039234 |

## 2026-11-25 → 2026-11-26 (Gate 3 — venue quality + ownership)

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | venue_quality.py (CORE+SJR, longest-match, lru_cache); badge UI; session ownership 22 endpoints; migration user_id | PR #25/#26: 74c4ad8, 1e8af4a |
| Việt | Fix review bot: 401-bypass (legacy sentinel), lru_cache venue; ruff I001; badge redundant | 0b06b74, 936446e (PR #27) |
| — | PR #25/#26/#27 merged; phoenix-mentor review xác nhận no security concern | main = 590f252 |

## 2026-11-27 (Tối ưu checklist + tài liệu)

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | 6 docs đánh giá: value_quantification, feedback_to_changes, pitch_and_qa (outline 10 slide + 14 Q&A), tradeoffs_and_operations (8 tradeoff + 7 metric), test_report (12 tính năng + negative test), ui_ux_report, handover | docs/*.md |
| — | Checklist điền 84 mục: Đã có 68 / Đang làm 7 / Chưa 9 | checklist.xlsx |
| — | JOURNAL.md + WORKLOG.md điền thật (deliverable #8/#9) | file này |

## 2026-11-28 → 2026-11-29 (Audit chi tiết 3 vòng + fixes)

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | Audit 3 vòng FE/BE: session leak (chat/view/decisions/rag), chat persistence (chat_message + GET /chat/history), approval per-field persist (approvals_json + PATCH), summary corpus check (PRD flow), export ownership, register race 409, guardrails gaps (fake data EN, suicide over-block), i18n 2 key VI, Dashboard stale, RecentProjects session param, RAG race | 19 files, pytest 216→222/222 (sau security) |
| — | Smoke test BE 12 endpoint CI-style (key giả — không đốt quota) | FAILS: 0 | |


## 2026-12-01 → 2026-12-02 (UX consolidation + Observability — mentor requirements)

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | Sửa 2 bug user report: remove paper không persist (DELETE endpoint + cascade), ranking 500 partial weights (merge DEFAULT) | routes.py + ranking_service.py, test mới |
| Việt | Bỏ form New Session → vào thẳng workspace + prefill; anti-spam (reuse session trống + rate limit bucket session) | Index.tsx + rate_limit.py |
| Việt | AI-assisted Academic Search: preprocess câu tự nhiên VN→keywords EN (tách năm + strip câu lệnh + LLM rewrite + cache); hiển thị "AI đã hiểu" + 3 chip biến thể | query_preprocess.py + AcademicSearch.tsx |
| Việt | Gộp tab: Evidence RAG + Assistant → Hỏi đáp 1-chat (agent tự routing); Summary + Matrix → So sánh & Tóm tắt (2 cột, auto status bar); "⚡ Đề xuất AI" screen-on-demand trên search card | QaView/CompareView mới |
| Việt | Key rotation: OPENROUTER_API_KEYS CSV + _KeyRotator (429/402 cooldown đến 00:00 UTC) + agent nodes rotate (gap audit) | llm.py + config.py, 14 test |
| Việt | Observability stack: Prometheus /metrics + 4 custom LLM metrics; Grafana + Jaeger docker-compose; LangSmith env-only; global 500 handler + trace_id | observability.py + compose + configs |
| Việt | Load test locust (shared login/session): 20 users × 30s = 207 req, 0 lỗi 5xx, p50 5ms — 429 là rate limit bảo vệ đúng | scripts/load_test.py |
| Việt | Screening parallel asyncio.gather (20-70s → ~3x nhanh); Perf fix metrics label heuristic; rate limit GET exempt (chuyển tab không 429) | routes.py + llm.py + rate_limit.py |
| Việt | Audit toàn hệ thống 3 vòng: auth guard 38/38, i18n 0 missing, secrets sạch, docs sync (222→269 test) | docs/test_report.md + gate-3 + README |

## 2026-12-03 (Gemini provider + UX gói 4 + audit FE/BE)

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | Provider gemini: GEMINI_API_KEYS CSV + smart defaults (":free" → flash-lite vì 3.5-flash 503 capacity) + extra_body chỉ openrouter | llm.py + config.py |
| Việt | Gói 4 UX: BibTeX/RIS export + perspective questions + role notes (FB) | bibtex_service.py + ReviewExport.tsx |
| Việt | Fix ⚡ Đề xuất AI đọc nhãn từ response (stale closure) — hết lỗi "AI lacks evidence" oan | AcademicSearch.tsx |
| Việt | Rewrite cache → LRU OrderedDict (review PR #50) | query_preprocess.py |

## 2026-12-04 (Streaming + NLI + Gate 3 chốt + F1 đạt target)

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | Streaming Trợ lý SSE stage-progress + NLI check evidence↔claim (FB-10) + /chat/stream rate limit | routes.py + generator_service.py, 283 test |
| Việt | Gate 3 chốt 6/6: URL production smoke test pass + Pilot 15 FB đối chiếu | gate-3.md + product_feedback.md |
| Việt | F1 kế hoạch nâng: annotate tool 2-annotator + few-shot prompt + sample 30 + live run 54 paper adjudicated (0.756) | annotate_labels.py + screening.py |
| Việt | Prompt v2 boundary-calibrated + corpus sạch 53 paper → **Macro-F1 0.805 ≥ 0.80 PASS**; eval --resume tiết kiệm quota | screening.py + eval_screening_f1.py, e1e7d94 |
| Việt | Docs sync toàn bộ: gate-2/3, README (283 test, URL production, gemini provider), pitch_and_qa, test_report, value_quantification, handover, JOURNAL, PROJECT_CONTEXT | 10 files |

### 2026-12-07 — LangSmith production đã bật

| Member | Task | Output |
|--------|------|--------|
| Việt | Thêm 3 biến LANGCHAIN_* vào Railway Variables → trace production tự đẩy về project ai20k-agent trên smith.langchain.com (deliverable #4 phủ cả local lẫn production) | Railway Variables (ops) |
| Việt | Grafana Cloud production: scrape config HTTPS (/metrics Railway) + hướng dẫn 3 bước (stack → hosted Prometheus scrape → import dashboard) | observability/prometheus-cloud.yml + docs/grafana-cloud-production.md |

### 2026-12-06 (bổ sung) — Vá 2 gap bằng chứng G3

| Member | Task | Output |
|--------|------|--------|
| Việt | Feedback form chuẩn hóa + bảng đối chiếu 5 người ↔ 15 FB (truy vết vai → FB) | eval/results/pilot/feedback-forms.md |
| Việt | Chạy lại load test có raw CSV + HTML: 20u × 30s = 211 req, 0 lỗi 5xx, 81×429 (rate limit bảo vệ đúng), p50 34ms / p95 1000ms / 7.3 rps | eval/results/loadtest/ |

### 2026-12-06 — Bằng chứng LangSmith trace + fix retry transient

| Member | Task | Output |
|--------|------|--------|
| Việt | Cấp LANGCHAIN_API_KEY thật + chạy luồng thật (screen + chat) → 10 traces trên smith.langchain.com (project ai20k-agent): LangGraph agent node tree + ChatOpenAI prompt/response/tokens; screenshot nộp bài | eval/results/langsmith/screenshots/ |
| Việt | Fix ⚡ AI suggestion lỗi transient: classify_paper retry theo loại lỗi — schema giữ 2 attempts (PRD AC-03), transient 429/402/403/503/timeout → 3 attempts backoff tăng dần (không bắt user bấm tay) | screening.py, 334 test |

### 2026-12-05 (bổ sung) — Observability chạy thật trên Docker

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | Grafana dashboard JSON "System & AI Agent Monitoring" (10 panels: LLM calls/errors/latency P50-P95, rate-limit, HTTP rate + P95 + 5xx) + provisioning nạp tự động | observability/grafana-dashboards/ + compose |
| Việt | Chạy stack thật: Prometheus target up (scrape 15s) + Grafana :3001 + Jaeger :16686 + backend container; traffic demo (search + screen 2 paper + 3 câu chat) → panel có số thật (HTTP P95 0.395s, llm_calls classify/agent) | docker compose up |
| Việt | Fix Dockerfile (uvicorn permission — pip --user → /usr/local), .dockerignore (context 328MB→20MB), SQLite WAL conflict host↔container (DATABASE_URL riêng app-docker.db cho container) | Dockerfile + .dockerignore + compose |

## 2026-12-05 (Agent workflow tools + audit hệ thống + merge lesylongnhat)

| Member | Task | Output |
|--------|------|--------|
| Việt (với Claude Code) | Vòng audit hệ thống (chuyển tab khi đang chạy, spam, bảo mật, edge case) — 10+ bug sửa: Bug 1 preview rỗng, SSE mất tool_trace, format braces, test pollution, authz /invalidate-approvals, i18n single-brace | generator_service.py + routes.py + use-review-tools.ts + FE |
| Việt | Agent chatbot đủ chức năng: +5 workflow tools (get_session_status, list_corpus, list_screening_pending, run_screening, generate_synthesis) + action_hint deep-link + HITL giữ nguyên | tools/workflow.py + TOOL_REGISTRY, 334 test |
| Việt | Merge nhánh lesylongnhat: claim verification contiguous verbatim + evidence-match fallback, claim editor, search mới-first + term suggestions, Vite proxy — giải 2 conflict (api.ts, generator_service.py) | generator_service.py + api.ts + ReviewExport.tsx |
| lesylongnhat | Claim management endpoints (PATCH /draft/claims + verify), query preprocess recency/date-sort, claim editor UI, auth error i18n | routes.py + query_preprocess.py + AcademicSearch.tsx |
| Việt | Docs sync: 334 test toàn docs + 43 endpoint + 10 tools + feedback_to_changes mục 5 + JOURNAL | 12 files docs |
