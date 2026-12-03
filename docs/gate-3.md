# Gate 3 — Production Ready (G3Production ready)

**Đội:** P-107
**Mã đề:** EDU-09
**Sản phẩm:** LitReview Agent
**Trạng thái:** 4/6 deliverables hoàn thành — 2 deliverable còn lại (Deployed URL, Pilot user) đã chuẩn bị sẵn mọi thứ, chờ 2 bước vận hành

> Tài liệu này **chỉ ghi những gì team đã hoàn thành và có bằng chứng** — không
> ghi "sẽ làm" như đã làm. Mỗi mục có link truy được trên repo.

## Tiêu chí G3

Sản phẩm chạy production, đo được chất lượng, an toàn, ổn định và đã pilot
với người dùng thật.

---

## Deliverables

| # | Deliverable | Trạng thái | Bằng chứng chính |
|---|---|---|---|
| 1 | Deployed production URL | ⏳ **Chưa — mọi thứ sẵn sàng** | Dockerfile + netlify.toml trong repo; chưa có URL công khai |
| 2 | Evaluation Metrics | ✅ **Hoàn thành** | 5 metric đo trên LLM thật + E2E 14/14 + pytest 269/269 |
| 3 | Guardrails & Safety | ✅ **Hoàn thành** | 4 tầng guardrails + MT-04 0 leak + auth scrypt + ownership |
| 4 | Reliability | ✅ **Hoàn thành** | Timeout/retry/fallback cấu hình được + 295 dòng test HTTP riêng |
| 5 | Cost & Performance report | ✅ **Hoàn thành** | Bảng 8 tradeoff + 7 metric vận hành + chi phí ≈ 0 USD |
| 6 | Pilot ≥5 user thật | ⏳ **Chưa chạy — kit sẵn sàng 100%** | Kịch bản + phiếu 6 câu hỏi in được |

---

## 2. Evaluation Metrics ✅

Đo trên **LLM thật** (OpenRouter free tier) + **OpenAlex thật** — không mock
output. Kết quả raw lưu `eval/results/`, chạy lại được (hướng dẫn `docs/gate-2.md`).

| Metric | Target (PRD) | Kết quả đo | Trạng thái |
|---|---|---|---|
| Screening Macro-F1 | ≥ 0.80 | **0.746** (15/15 completed, 0 technical failure; Not Relevant F1 **1.0**) | ⚠️ PARTIAL — minh bạch: reference labels heuristic, chờ human annotation (PRD 15.2); accuracy **0.80** so với heuristic, ≈ **3× random baseline** (0.25) |
| Summary Faithfulness | ≥ 0.80 | **1.0** (23/23 trường, 6 paper) | ✅ |
| Citation Traceability | 1.0 | **1.0** (6/6 claims resolve về paper trong corpus) | ✅ |
| RAG Abstention | out-of-scope phải từ chối | **2/2 pass** — in-scope `sufficient_evidence` + citation; out-of-scope `no_matching_evidence`, 0 citations, 0 số bịa | ✅ |
| E2E Task Completion | 8 kịch bản PRD 15.3 | **14/14 PASS** (happy path + 7 nhánh chặn tiêu cực đúng FR) | ✅ |
| Test suite | mọi AC có test | **269/269 pytest** (mock LLM — không tốn quota; gồm 40 test Guardrails & Safety của PR #35 + 6 test rate limit + 4 test over-block/prevention) + vitest 13/13 + tsc 0 lỗi | ✅ |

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
| Session ownership | User khác truy cập session → **404** (không tiết lộ tồn tại); 38/38 endpoint có auth guard (sweep tự động 02/12); test 2-user isolation PASS |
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
| **Grafana** | Provisioned datasource Prometheus (docker-compose service grafana:3001) | [observability/grafana-datasource.yml](../observability/grafana-datasource.yml) |
| **Jaeger (tracing)** | OpenTelemetry SDK → OTLP exporter → jaeger all-in-one (compose); bật qua `OTEL_ENABLED=true` — fail-safe, tắt trong dev/test | setup_tracing() — service.name litreview-agent |
| **LangSmith** | LangChain native — env-only (`LANGSMITH_TRACING` + key), không sửa code | [.env.example](../.env.example) |
| **Load test** | Locust script (shared login/session — tôn trọng rate limit): 20 users × 30s → **207 requests, 0 lỗi 5xx, 0 crash**; mọi failure là 429 graceful (Retry-After) — rate limit bảo vệ đúng, p50 5ms, req/s 7.1 | [scripts/load_test.py](../scripts/load_test.py) |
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

## 6. Pilot với user thật ⏳ (kit sẵn sàng — chờ chạy)

**Đã chuẩn bị xong 100%, chưa có kết quả** — minh bạch: không ghi số chưa đo.

- **User test nội bộ 01–02/12 (trước pilot ngoài)**: 15 feedback thu thập —
  **13/15 đã giải quyết hoặc có sẵn đúng PRD**, 2 một phần, 1 defer có lý do.
  Chi tiết từng FB + trạng thái truy code: [product_feedback.md](product_feedback.md)
  · tổng hợp phản hồi → thay đổi: [feedback_to_changes.md](feedback_to_changes.md) mục 4
- **Kịch bản**: 30–40 phút/người, 5+ người thuộc nhóm mục tiêu (sinh viên/học
  viên làm review) — [value_quantification.md](value_quantification.md) mục 6.1
- **Phiếu đo 6 câu hỏi** khớp metric cần chốt: tổng thời gian (đối chiếu 10–16h),
  pain point tốn nhất, độ tin citation, tỷ lệ can thiệp AI, NPS-style dùng lại,
  câu mở "điều gì bực nhất"
- **Đầu ra dự kiến**: số thật thay cột ước lượng trong bảng trước/sau + nội dung
  bảng phản hồi → thay đổi (mở rộng [docs/feedback_to_changes.md](feedback_to_changes.md)
  — đã có **20 phản hồi → thay đổi có commit truy được** từ user test nội bộ +
  mentor bot + BTC)
- **Điều kiện còn thiếu**: deploy URL production (deliverable #1)

## 1. Deployed production URL ⏳ (chưa có URL — mọi thứ sẵn sàng)

Minh bạch: **chưa deploy** — đây là deliverable duy nhất block pilot (không có
URL công khai thì 5 user ngoài máy team không vào được).

**Sẵn sàng:**

| Thành phần | Sẵn có |
|---|---|
| Backend | [Dockerfile](../Dockerfile) multi-stage + healthcheck + non-root user; [docker-compose.yml](../docker-compose.yml) |
| Frontend | [frontendvip/netlify.toml](../frontendvip/netlify.toml) cấu hình sẵn (build + redirect SPA) |
| Env | `.env.example` đầy đủ; `DATABASE_URL` ghi rõ dùng SQLite local |
| Reliability khi live | timeout/retry/fallback đã test; `/health` trả `openalex_mode` |

**Còn làm (ước lượng 1 buổi):** deploy backend Render/Railway (connect repo →
set env → deploy) + frontend Netlify (connect → build) + smoke test theo
[test_report.md](test_report.md) mục 2.

---

## Self-check trước khi nộp

- [x] Chỉ ghi những gì ĐÃ hoàn thành — 2 mục chưa xong ghi rõ "Chưa" + những gì sẵn sàng
- [x] Mọi số liệu truy được nguồn (eval/results/ + docs + tests)
- [x] F1 0.746 ghi PARTIAL minh bạch, có giải thích + kế hoạch human annotation
- [x] Không trình bày số ước lượng (85–90%) như số đo thật
- [x] Bằng chứng 4 deliverable ✅ đủ để giám khảo chạy lại (test_report.md + eval scripts)
