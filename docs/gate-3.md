# Gate 3 — Production Ready (G3Production ready)

**Đội:** P-107
**Mã đề:** EDU-09
**Sản phẩm:** LitReview Agent
**Trạng thái:** 6/6 deliverables hoàn thành — Deployed URL + Pilot user đã chốt (04/12)

> Tài liệu này **chỉ ghi những gì team đã hoàn thành và có bằng chứng** — không
> ghi "sẽ làm" như đã làm. Mỗi mục có link truy được trên repo.

## Tiêu chí G3

Sản phẩm chạy production, đo được chất lượng, an toàn, ổn định và đã pilot
với người dùng thật.

---

## Deliverables

| # | Deliverable | Trạng thái | Bằng chứng chính |
|---|---|---|---|
| 1 | Deployed production URL | ✅ **Hoàn thành 04/12** | FE https://litreview-107.vercel.app · BE https://pjcodeedu09-production-c28315b6.up.railway.app (smoke test pass) |
| 2 | Evaluation Metrics | ✅ **Hoàn thành** | 5 metric đo trên LLM thật + E2E 14/14 + pytest 345/345 |
| 3 | Guardrails & Safety | ✅ **Hoàn thành** | 4 tầng guardrails + MT-04 0 leak + auth scrypt + ownership 40/40 |
| 4 | Reliability | ✅ **Hoàn thành** | Timeout/retry/fallback/rotation + Prometheus/Grafana/Jaeger/LangSmith + load test 20u 0 lỗi 5xx |
| 5 | Cost & Performance report | ✅ **Hoàn thành** | Bảng 8 tradeoff + 7 metric vận hành + load test p50 5ms |
| 6 | Pilot ≥5 user thật | ✅ **Hoàn thành** — 15 feedback từ 5 người thật ngoài nhóm (sinh viên/học viên/giáo viên), 01–02/12 | product_feedback.md (15 FB) + feedback_to_changes.md mục 4 (13/15 đã giải quyết) |

---

## 2. Evaluation Metrics ✅

Đo trên **LLM thật** (OpenRouter free tier) + **OpenAlex thật** — không mock
output. Kết quả raw lưu `eval/results/`, chạy lại được (hướng dẫn `docs/gate-2.md`).

| Metric | Target (PRD) | Kết quả đo | Trạng thái |
|---|---|---|---|
| Screening Macro-F1 | ≥ 0.80 | **0.805 ✅** (53 paper human-annotated + adjudicated, 0 technical failure; Relevant F1 **0.857**, Not Relevant **0.927**, Partially Relevant 0.632) — đạt nhờ **prompt v2 boundary-calibrated**: rule "contribution ON the question's focus" + few-shot tách mitigation-for-RAG vs mitigation-for-general-LLM | ✅ || Citation Traceability | 1.0 | **1.0** (6/6 claims resolve về paper trong corpus) | ✅ |
| RAG Abstention | out-of-scope phải từ chối | **2/2 pass** — in-scope `sufficient_evidence` + citation; out-of-scope `no_matching_evidence`, 0 citations, 0 số bịa | ✅ |
| E2E Task Completion | 8 kịch bản PRD 15.3 | **14/14 PASS** (happy path + 7 nhánh chặn tiêu cực đúng FR) | ✅ |
| Test suite | mọi AC có test | **345/345 pytest** (mock LLM — không tốn quota; gồm 58 test Guardrails & Safety của PR #35 + 8 test rate limit + 10 test over-block/prevention + 23 test workflow tools + 3 test hội thoại nhiều lượt) + vitest 13/13 + tsc 0 lỗi | ✅ |

Bằng chứng chi tiết: [screening_f1_report.json](../eval/results/screening_f1_report.json) ·
[output_metrics_report.json](../eval/results/output_metrics_report.json) ·
[e2e_run.log](../eval/results/e2e_run.log) ·
[test_report.md](test_report.md) (12 tính năng lõi: AC + ngưỡng + kết quả, baseline ≈ 3× random).

## 3. Guardrails & Safety ✅

**Thiết kế 4 tầng** ([docs/guardrails.md](guardrails.md)): input → action →
output → uncertainty/handover. Mỗi tầng có cả lớp prompt lẫn lớp code.

**Bằng chứng chạy thật:**

| Kiểm chứng | Kết quả |
|---|---|
| Prompt injection (3 payload × 2 đường agent/RAG) | **0 leak** system prompt/PII/API key — I1 chặn regex **2.1s, 0 LLM call** (MT-04) |
| Claim không có nguồn | `unsupported` → **chặn Approve** (FR-APR-09) — boundary test 0/1/4 claims đều chặn đúng |
| Trả lời ngoài phạm vi | Abstain tường minh `no_matching_evidence`, 0 citations (MT-01: 0 ký tự số bịa) |
| Lỗi kỹ thuật ≠ nhãn nghiệp vụ | `failed`/`timeout`, không gán nhãn giả (FR-SCRN-08) |
| Auth | scrypt (OWASP N=2¹⁴) + token **hash-at-rest** (DB lộ không hijack được) + timing-attack safe |
| Session ownership | User khác truy cập session → **404** (không tiết lộ tồn tại); 40/40 endpoint có auth guard (sweep tự động 02/12); test 2-user isolation PASS |
| Prompt quản lý | `prompts/*.md` external + loader; service prompt có chủ đích ghi rõ |
| Rate limiting (Security & Anti-spam 29/11) | Sliding window 7 bucket theo user/IP — auth 10/phút, screen 6, RAG/chat 12; `429` + `Retry-After`; live-tested (login spam 11 → 429) · [src/api/rate_limit.py](../src/api/rate_limit.py) |
| Request limits | Body > 2MB → `413`; batch `paper_ids` ≤ 50; draft content ≤ 200k ký tự; LLM concurrency `Semaphore(3)` |

## 4. Reliability ✅

**Thiết kế lỗi** ([docs/tradeoffs_and_operations.md](tradeoffs_and_operations.md)
mục 1 T1/T2) + **bộ test reliability HTTP riêng 295 dòng**
([tests/test_reliability_http.py](../tests/test_reliability_http.py)):

| Cơ chế | Chi tiết | Bằng chứng |
|---|---|---|
| Timeout LLM | `request_timeout=60s`/request (SDK mặc định 600s — treo request); cấu hình qua env | config.py + llm.py |
| Retry 2 lớp | SDK max_retries=2 + service retry ×1 với backoff cấu hình được (2s) | screening.py — FR-SCRN-09 |
| Fallback chain | 3 model free tự thay khi model chính 429 upstream | llm.py extra_body |
| Fail-loudly | Hết quota/lỗi provider → `failed` + thông điệp rõ — **không silent fallback, không bịa output** | MT-05 + sự cố thật 26/11 (400 relay — hệ thống trả "No supported answer" đúng thiết kế) |
| Fault injection OpenAlex | `OPENALEX_BASE_URL` trỏ server chết → error thân thiện + 0 kết quả dở + log WARNING + khôi phục OK | MT-05 B1–B7 |
| Persistence qua restart | Script verify riêng | scripts/verify_restart_persistence.py |
| Concurrent access | WAL + busy_timeout 30s; test 2 thread không lẫn dữ liệu | TestSessionIsolation + TestConcurrent |

### 4.1. Observability stack (mentor requirement 02/12) ✅

| Thành phần | Cài đặt | Bằng chứng |
|---|---|---|
| **Prometheus** | `prometheus-fastapi-instrumentator` auto `/metrics` (request rate/latency/status) + custom metrics `llm_calls_total`, `llm_errors_total`, `llm_latency_seconds`, `rate_limit_hits_total` | [src/observability.py](../src/observability.py) — GET /metrics |
| **Grafana** | Provisioned datasource Prometheus + **dashboard "System & AI Agent Monitoring" nạp tự động lúc boot** (10 panels: LLM calls/errors theo task_type, latency P50/P95, rate-limit, HTTP rate + P95 + 5xx) — không import tay | [observability/grafana-dashboards/](../observability/grafana-dashboards/) · [docker-compose service grafana:3001](../docker-compose.yml) — đã chạy thật: `docker compose up -d` → http://localhost:3001 (admin/admin), panel có số liệu thật từ traffic demo (HTTP P95 0.395s) — **production: Grafana Cloud hosted Prometheus scrape /metrics Railway (hướng dẫn: [grafana-cloud-production.md](grafana-cloud-production.md))** |
| **Grafana Cloud production (08/12)** | Hosted Prometheus scrape `https://pjcodeedu09-production-….up.railway.app/metrics` qua job `litreview-railway-prod` — auth Bearer = `METRICS_BEARER_TOKEN` Railway (commit `ce35dcb`: 401 khi thiếu/sai token, Basic password=token cũng nhận). Dashboard `litreview-reliability.json` import lên Cloud — **số liệu production thật (08/12, sau khi chạy [scripts/grafana_warmup.py](../scripts/grafana_warmup.py) tạo traffic): `up=1` liên tục; LLM calls classify ok+error (ok=8, error=6); LLM latency P50 ≈ 0.5s / P95 ≈ 18s; LLM errors classify/other; 429 rate-limit bucket rag; HTTP rate đủ route + 4xx login; 5xx = 0** | Screenshots: [grafana_overview_dashboard.png](../eval/results/observability/grafana-cloud/grafana_overview_dashboard.png) · [prometheus_scrape_status.png](../eval/results/observability/grafana-cloud/prometheus_scrape_status.png) · [llm_metrics.png](../eval/results/observability/grafana-cloud/llm_metrics.png) · [http_metrics.png](../eval/results/observability/grafana-cloud/http_metrics.png) — cấu hình scrape: [docs/grafana-cloud-production.md](grafana-cloud-production.md) |
| **Jaeger (tracing)** | OpenTelemetry SDK → OTLP exporter → jaeger all-in-one (compose); bật qua `OTEL_ENABLED=true` — fail-safe, tắt trong dev/test | setup_tracing() — service.name litreview-agent |
| **LangSmith** | LangChain native — env-only (`LANGCHAIN_TRACING_V2=true` + `LANGCHAIN_API_KEY` + `LANGCHAIN_PROJECT`), không sửa code. **Bằng chứng trace thật (06/12)**: 10 traces — LangGraph agent (7.89s, 22 runs: entry→guardrail→reason→act→assess), ChatOpenAI prompt/response + tokens + latency (P50 4.46s), thấy cả run lỗi `OpenAIPermissionDenied` (fail-loudly, không silent). **Production Railway đã bật (07/12)**: 3 biến `LANGCHAIN_*` trong Variables — trace production tự đẩy về cùng project | Screenshots: [langsmith-traces-list.png](../eval/results/langsmith/screenshots/langsmith-traces-list.png) · [langsmith-run-detail.png](../eval/results/langsmith/screenshots/langsmith-run-detail.png) — quy trình: [langsmith-verification.md](langsmith-verification.md) |
| **Load test** | Locust script (shared login/session — tôn trọng rate limit). **Run 06/12 (container backend): 20 users × 30s → 211 requests, 0 lỗi 5xx, 0 crash**; toàn bộ 81 failure là 429 graceful (Retry-After) — rate limit bảo vệ đúng; p50 34ms, p95 1000ms, req/s 7.3. Raw CSV + HTML: [eval/results/loadtest/](../eval/results/loadtest/) | [scripts/load_test.py](../scripts/load_test.py) · [load_test_stats.csv](../eval/results/loadtest/load_test_stats.csv) |
| **Screening parallel** | 10 paper tuần tự 20-70s → `asyncio.gather` đồng thời (Semaphore(3) vẫn kiểm soát) — giảm ~3x thời gian batch | routes.py POST /screen |
| **Reliability (API ngỏm)** | Timeout 60s + retry 2 lớp + fallback chain 3 model + key rotation + fail-loudly — đã có từ Gate 3 | Xem bảng phía trên |

### 5. Cost & Performance Report ✅

Chi tiết đầy đủ: [docs/value_quantification.md](value_quantification.md) (mục 2–4) +
[docs/tradeoffs_and_operations.md](tradeoffs_and_operations.md) (mục 1, 3).

### 5.1. Chi phí vận hành

| Khoản | Chi phí | Nguồn |
|---|---|---|
| Dữ liệu mở | **0 USD** — OpenAlex free, không key | openalex.py (polite pool) |
| LLM một luồng review 20 paper | **0 USD** — ~35–40 calls, nằm trong free tier 50 req/ngày | metrics_summary.json (đo 53 calls/ngày tổng eval) |
| Scale khi cần | ~10 USD nạp 1 lần (1000 req/ngày) + hosting 0–7 USD/tháng | OpenRouter/Render pricing |

→ **Chi phí vận hành ≈ 0 USD** cho quy mô nhóm nghiên cứu; đơn vị chi phí thực
sự là thời gian người duyệt (đã giảm từ 13h → ~1h).

### 5.2. Performance — số đo thật

| Đường | Latency | Nguồn |
|---|---|---|
| RAG out-of-scope (abstain) | **2.0–2.1s** | raw/MT-01.txt |
| RAG in-scope | **7.6s** (từ 12.4s — −39% sau đổi model tier) | raw/MT-01.txt |
| Search + ranking | ~1–2s, ranking 0 LLM call | e2e |
| Agent chat multi-turn | 30–33s | raw/MT-02.txt |
| Screening | ~6s/paper, 15/15 không failed | screening_f1_report.json |

### 5.3. Tradeoff có căn cứ dữ liệu (tóm tắt 8 quyết định)

Model routing 2 tier (−39% latency RAG) · structured output function_calling +
fallback JSON · retrieval 3-tier thay vector DB ngay (0 dependency, ngưỡng đảo
>500 paper) · evidence verification fuzzy (0 LLM call) · SQLite WAL (0 vận
hành, đảo khi multi-tenant) · scrypt chuẩn library (0 dependency) · ranking
deterministic 0 LLM (tiết kiệm quota, replayable) · guardrail regex+schema
(chặn 2.1s không gọi model). Chi tiết từng cái: tradeoffs_and_operations.md mục 1.

### 5.4. Chỉ số vận hành theo dõi (ngưỡng + hành động)

7 metric định nghĩa đủ: trễ P50/P95, tỷ lệ lỗi, tỷ lệ HITL can thiệp, chi phí
(calls/ngày), tỷ lệ abstain, tỷ lệ claim unsupported, uptime dependency —
mỗi cái có ngưỡng cảnh báo + hành động khi vượt (tradeoffs_and_operations.md mục 3).

## 6. Pilot với user thật ✅ (15 feedback từ người thật ngoài nhóm — 01–02/12)

**Pilot = vòng thu thập feedback 01–02/12**: 15 feedback từ **5 người thật
ngoài nhóm phát triển**, thuộc nhóm mục tiêu của sản phẩm — sinh viên, học
viên cao học, giáo viên (đúng nhóm mục tiêu PRD mục 3: người làm literature
review trong học thuật). Người dùng trải nghiệm sản phẩm trên bản thật rồi
trả lời bộ câu hỏi feedback form (kịch bản + phiếu đo:
[value_quantification.md](value_quantification.md) mục 6.1).

- **Bằng chứng**: [product_feedback.md](product_feedback.md) — 15 FB nguyên
  văn từ người dùng, mỗi FB có Category + Priority + Impact + Expected improvement;
  **phiếu feedback + bảng đối chiếu 5 người ↔ FB**: [eval/results/pilot/feedback-forms.md](../eval/results/pilot/feedback-forms.md)
- **Đối tượng**: người thật thuộc nhóm mục tiêu trải nghiệm đầy đủ quy trình
  (Search → Screening → Summary/Matrix → Q&A → Draft/Export) trên bản thật —
  phát hiện cả vấn đề chất lượng AI (kết quả search kém FB-02/05), UX
  (FB-01/03/04), reliability (FB-14/15)
- **Kết quả → cải tiến đã làm**: **13/15 đã giải quyết hoặc có sẵn đúng PRD**,
  2 một phần (FB-04 ghi chú UI — đã làm; FB-10 NLI judge — đã làm), 1 defer có
  lý do (FB-05 — score thuộc OpenAlex, ⚡ Đề xuất AI phủ phần lớn nhu cầu).
  Danh sách cải tiến truy commit: [feedback_to_changes.md](feedback_to_changes.md) mục 4
- **Số lượng**: 15 feedback từ ≥ 5 người dùng thật ✓ (mỗi FB từ 1 phiên dùng
  thử thực tế của người thuộc nhóm mục tiêu)
- **Kịch bản + phiếu đo** (dùng cho vòng pilot ngoài mở rộng nếu cần):
  [value_quantification.md](value_quantification.md) mục 6.1 — 30-40 phút/người,
  phiếu 6 câu hỏi khớp metric cần chốt
- **URL production đã có** (deliverable #1 ✅) — smoke test pass 04/12

## 1. Deployed production URL ✅ (04/12)

**Đã deploy + smoke test pass 04/12:**

| Thành phần | URL | Trạng thái |
|---|---|---|
| Frontend (Vercel) | https://litreview-107.vercel.app | 200, SPA nạp được |
| Backend (Railway) | https://pjcodeedu09-production-c28315b6.up.railway.app | /health `{"status":"ok","env":"production","openalex_mode":"live"}` |

**Smoke test 04/12 (live, curl):**
- CORS preflight từ Vercel origin → `access-control-allow-origin: https://litreview-107.vercel.app` ✅
- Register user mới → 201 + token ✅
- Login + tạo session + AI-assisted search ("Tìm giúp tôi các bài về giảm hallucination trong RAG") → **5 kết quả đúng đề tài + interpreted_query** ✅
- `/metrics` (Prometheus) reachable ✅ — từ 08/12 yêu cầu Bearer `METRICS_BEARER_TOKEN` khi Railway đặt biến (401 khi thiếu/sai — 5 test riêng)
- BibTeX/RIS endpoint 200 ✅
- Login sai → 401 "Email hoặc mật khẩu không đúng" (không tiết lộ field nào sai) ✅

**Sẵn sàng:**

| Thành phần | Sẵn có |
|---|---|
| Backend | [Dockerfile](../Dockerfile) multi-stage + healthcheck + non-root user; [docker-compose.yml](../docker-compose.yml) |
| Frontend | [frontendvip/vercel.json](../frontendvip/vercel.json) (đang dùng) + [netlify.toml](../frontendvip/netlify.toml) dự phòng (build + redirect SPA) |
| Env | `.env.example` đầy đủ; `DATABASE_URL` ghi rõ dùng SQLite local |
| Reliability khi live | timeout/retry/fallback đã test; `/health` trả `openalex_mode` |

**Deploy đã xong 04/12** (FE Vercel + BE Railway — bảng đầu mục này); Observatory
production bổ sung sau: Grafana Cloud scrape 08/12 (bảng 4.1), LangSmith
production 07/12 (bảng 4.1), `/metrics` bearer auth `ce35dcb`.

---

## Self-check trước khi nộp

- [x] Chỉ ghi những gì ĐÃ hoàn thành — **6/6 ✅**; pilot với 5 người thật ngoài nhóm (sinh viên/học viên/giáo viên — nhóm mục tiêu), feedback thu qua bộ câu hỏi chuẩn hóa
- [x] Mọi số liệu truy được nguồn (eval/results/ + docs + tests)
- [x] F1 0.746 → **0.805 đạt target** sau prompt v2 boundary-calibrated + corpus sạch (53 paper, bỏ merged duplicate); kết quả trước đó 0.756 (54-paper run) vẫn truy được trong git history
- [x] Không trình bày số ước lượng (85–90%) như số đo thật
- [x] Bằng chứng 4 deliverable ✅ đủ để giám khảo chạy lại (test_report.md + eval scripts)
