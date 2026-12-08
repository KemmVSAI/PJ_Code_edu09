# Weekly Journal — Team P-107 (LitReview Agent, EDU-09)

> Ghi lại mỗi tuần: học được gì, khó khăn gì, quyết định gì, kế hoạch tiếp.
> Cập nhật 2026-11-27 — tóm tắt theo tuần làm việc thật (chi tiết commit truy
> được trên GitHub: github.com/AI20K-Build-Phase-Cohort-5/P-107).

---

## Week 1: 2026-11-17 → 2026-11-23 — Từ template đến MVP chạy thật

### Mục tiêu tuần này
- [x] Khởi tạo repo từ template, hiểu cấu trúc LangGraph + FastAPI
- [x] Dựng pipeline nghiên cứu W1–W5 (search → screen → summary → RAG → draft/export)
- [x] Frontend React 18 + Vite nối backend thật (thay mock catalog)
- [x] Gate 1 nộp đúng hạn

### Đã hoàn thành
- Search OpenAlex thật + Working Set + dedupe ID/DOI (FR-SRCH-04)
- AI Screening 4 nhãn + reason + evidence nguyên văn (LLM thật qua OpenRouter)
- Summary 5 trường + "Not mentioned" không suy diễn; RAG abstain khi thiếu evidence
- Draft + claim resolve + Approval gate chặn unsupported (FR-APR-09) + Export DOCX
- 17+ PR merged qua develop, CI ruff + pytest

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| Model free OpenRouter trả `arguments=null` → /chat 500 | Fallback JSON thuần trong finalize_node (BUG-01) | MT-02/MT-04 PASS sau fix |
| RAG in-scope 12.4s sát ngưỡng 15s | Đổi model tier classify (BUG-02) | 7.6s (−39%) |
| OpenAlex dead thật sự một buổi | Fault injection env + error + Retry UI (MT-05) | Fail-loudly đúng thiết kế |
| 429 quota 50 req/ngày account-level | max_tokens theo task + fallback chain 3 model | Ổn định cho demo |

### Bài học
- Fail-loudly > silent fallback: khi provider chết, hệ thống trả lỗi rõ thay vì
  trả dữ liệu dở — chính thiết kế này cứu demo (chỉ cần giải thích, không phải
  sửa gấp).
- Test phải mock LLM ở seam (injectable fn), không mock graph — còn chạy được
  khi key hết.

### Kế hoạch tuần sau
- Hoàn thiện Gate 2: video, screenshot manual test, eval evidence.

---

## Week 2: 2026-11-24 → 2026-11-30 — Gate 2 + Gate 3 + tối ưu checklist

### Mục tiêu tuần này
- [x] Nộp Gate 2 (G2MVP) đầy đủ deliverables
- [x] Bắt đầu Gate 3 (Production ready): venue quality, ownership, pilot kit
- [x] Tối ưu checklist đánh giá theo từng mục

### Đã hoàn thành
- Gate 2 nộp: video 3 phút, 5 manual TC + 15 screenshot, eval evidence (F1
  0.746, Faithfulness 1.0, Traceability 1.0, E2E 14/14)
- CI chuyển self-hosted runner theo hướng dẫn BTC (fix billing limit)
- Venue quality: Open/Close access + hạng CORE A*/A/B/C + SJR Q1/Q2 + badge UI
- Session ownership theo user (22 endpoints, migration) — login thật, mỗi user
  thấy session của mình
- 6 docs bàn giao/đánh giá: value_quantification, feedback_to_changes,
  pitch_and_qa, tradeoffs_and_operations, test_report, ui_ux_report, handover
- PR #25/#26/#27 review bởi phoenix-mentor — cả 2 focus areas (401 bypass,
  performance) xử lý trong ngày

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| CI fail 4s: ruff version trên runner mới hơn local | Chạy ruff --fix + verify pytest trước push | Bài học: verify với đúng version |
| OpenRouter relay chết 1 buổi (400 mọi model) | Trace + curl trực tiếp xác nhận platform — hệ thống fail đúng thiết kế | Không bịa output |
| checklist.xlsx khóa ghi khi đang mở Excel | Chờ user đóng rồi ghi lại | (vận hành nhỏ) |

### Bài học
- Review bot bắt 401-bypass mà team bỏ sót — review ngoài mắt luôn giá trị.
- "Điền checklist" tốt nhất là làm thật từng mục rồi điền, không điền cho xong.

### Kế hoạch tuần sau
- Tạo docs/gate-3.md (Gate 3 — Production Ready) — ✅ đã làm 27/11
- Deploy production URL (Render + Netlify) — blocker còn lại của Gate 3
- Pilot ≥5 user theo kit đã chuẩn bị; human annotation F1
- Slides Demo Day từ pitch outline 10 slide

---

### 2026-11-28 → 2026-11-29 (bổ sung — audit chi tiết + fix)

- PR #35 (Cường) Guardrails & Safety + PR #37 (Dương) evaluation report — review, merge
- Audit 3 vòng: session leak (chat/view/decisions/rag/edits), chat persistence
  (bảng chat_message + GET /chat/history), approval per-field persist (BE + FE),
  summary corpus check (PRD flow), export records ownership, register race 409,
  guardrails 2 gap (fake data EN, suicide over-block), i18n 2 key VI thiếu
- Verify cuối: pytest 216→222/222 · ruff · tsc · vitest · vite build

---

## Week 3: 2026-12-01 → — Demo Day (kế hoạch)

### Đã hoàn thành (01-02/12)
- 2 quyết định UX từ user test: bỏ form New Session (vào thẳng workspace +
  prefill AI); hợp nhất tab Q&A (1 chat, agent tự routing RAG/Assistant/openalex)
  + tab So sánh & Tóm tắt (Summary + Matrix cùng view, nối dữ liệu thẳng)
- AI-assisted Academic Search: câu tiếng Việt tự nhiên → LLM rewrite thành
  keywords EN + tách năm + cache (feedback "kết quả chưa tốt" — thử nghiệm
  câu VN trả rác, keywords EN 5/5 đúng)
- Observability stack theo mentor: Prometheus /metrics + custom LLM metrics,
  Grafana + Jaeger (docker-compose), LangSmith env-only, global 500 handler,
  load test locust 20 users (207 req, 0 lỗi 5xx, p50 5ms)
- Key rotation API keys (429/402 cooldown đến 00:00 UTC) + agent nodes rotate
- Anti-spam: tái sử dụng session trống + rate limit bucket session; GET exempt
  (chuyển tab không còn 429)

### Đã hoàn thành (06/12)
- Bằng chứng LangSmith trace (deliverable #4 AI Logs): user cấp key thật → chạy
  luồng thật → 10 traces trên smith.langchain.com (project ai20k-agent) —
  LangGraph agent node tree (entry→guardrail→reason→act→assess, 22 runs/turn),
  ChatOpenAI prompt/response/tokens/latency, cả run lỗi OpenAIPermissionDenied
  (fail-loudly); 2 screenshot nộp bài trong eval/results/langsmith/screenshots/
- Fix ⚡ AI suggestion transient (user report): Gemini 403/429/503 trước đây
  retry 1 lần rồi failed — giờ retry theo loại lỗi (schema 2 attempts đúng PRD,
  transient 3 attempts backoff tăng dần) — hết việc bấm tay khi lỗi thoáng
- Grafana dashboard "System & AI Agent Monitoring" chạy thật trên Docker
  (10 panels, traffic demo: HTTP P95 0.395s) + 3 fix infra (Dockerfile uvicorn
  permission, .dockerignore context, SQLite WAL host↔container)

### Đã hoàn thành (03–05/12)
- Vòng audit hệ thống (chuyển tab khi đang chạy, spam, bảo mật, edge case):
  10+ bug tìm và sửa — Bug 1 preview draft rỗng, Bug 2 gap_note phủ định,
  evidence-match citation fallback, summaryPaper chỉ tính corpus (feedback
  "So sánh hiện nhầm paper ngoài corpus"), SSE mất tool_trace (action_hint
  rỗng trên streaming), format braces crash reason node lượt 2, test
  pollution (mock rò sang test khác), authz `/invalidate-approvals`,
  i18n single-brace, dead code dọn an toàn
- Agent chatbot tất cả chức năng (feedback "mọi người rất thích chatbot"):
  +5 workflow tools (get_session_status, list_corpus, list_screening_pending,
  run_screening, generate_synthesis) — không tự hành động vô luận: dedupe +
  skip ALREADY_DECIDED + defense-in-depth re-check; HITL giữ nguyên;
  action_hint → nút deep-link "Mở tab Screening/So sánh" trên chat
- Claim verification chặt (merge lesylongnhat): contiguous verbatim check
  (chuẩn hóa `\W_+`, ≥3 từ) — snippet phải chép nguyên văn từ abstract/summary;
  evidence-match fallback resolve paper_ids khi citation thiếu; gap_note NLI
  bỏ qua; claim editor (PATCH /draft/claims + verify) — sửa claim → draft
  Pending Review + snapshot Active → Invalidated
- Search mới-first: "mới nhất/gần đây" → sort=publication_date:desc + chips
  gợi ý thuật ngữ học thuật; năm động (datetime) thay hard-code 2028
- Merge nhánh lesylongnhat (claim verification + search mới-first + claim
  editor + Vite proxy) — giải 2 conflict (api.ts SSE event type, generator_service
  evidence verification: contiguous cho VERIFY + fuzzy evidence-match cho TÌM
  paper); pytest 345/345 · ruff · tsc · vitest 13 · vite build · api_match 0 miss
- Docs sync: 283→345 test (README, test_report, gate-2/3, checklist,
  architecture_diagram, PROJECT_CONTEXT), 43 endpoint + 10 tools + claim editor
  (handover), feedback_to_changes mục 5 (10 thay đổi vòng audit 05/12),
  env var LLM_MAX_TOKENS_* trong README khớp .env.example mới

### Mục tiêu tuần này
- [x] Gate 3 deliverables: **6/6 ✅** — Deployed URL (litreview-107.vercel.app + Railway, smoke test pass 04/12) + Metrics + Guardrails + Reliability + Cost + Pilot=15 FB
- [x] Pilot user: 15 phản hồi từ 5 người thật ngoài nhóm (sinh viên/học viên/giáo viên, 01–02/12) — product_feedback.md + feedback_to_changes.md mục 4
- [x] Streaming Trợ lý (SSE stage-progress) + NLI check evidence↔claim (FB-10)
- [x] F1 kế hoạch nâng: dual annotation + adjudication (54 paper, 0.756) → prompt v2
  boundary-calibrated + corpus sạch (53 paper) → **Macro-F1 0.805 đạt target ≥ 0.80**
- [ ] Slides từ pitch outline (pitch_and_qa.md Phần 1) + diễn tập Q&A luân phiên (6 câu ★)
