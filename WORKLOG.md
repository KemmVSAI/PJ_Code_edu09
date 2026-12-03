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
