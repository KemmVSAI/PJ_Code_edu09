# Tradeoff & Vận hành — P-107

> Phục vụ checklist B1 (mục #42 tradeoff có căn cứ dữ liệu, #43 trace chuỗi
> suy luận, #44 giám sát vận hành, #45 sẵn sàng mở rộng).
>
> Mọi quyết định kỹ thuật dưới đây đều ghi: **lựa chọn → phương án bị loại →
> căn cứ dữ liệu (số đo, không cảm tính) → điều kiện đảo quyết định**.

---

## 1. Bảng tradeoff — quyết định có căn cứ dữ liệu

### T1. Model routing theo task (cascade classifier/generator)

> *(Model cụ thể dưới đây là của giai đoạn OpenRouter — hiện tại `LLM_PROVIDER=gemini`
> với model tương ứng trong `.env`; cơ chế cascade 2 tier KHỐI ĐỔI.)*

| | Chọn | Bị loại | Căn cứ dữ liệu |
|---|---|---|---|
| **Quyết định** | 2 tier: `classify` = particle-1:free (non-reasoning) cho screening/RAG/route; `generate` = flint-v1.0:free (reasoning) cho summary/generate | 1 model duy nhất cho mọi task (bản template cũ) | RAG không cần reasoning: đổi tier classify → **12.4s → 7.6s** (−39%, raw MT-01) giữ nguyên chất lượng (sufficient_evidence + citation đúng). Screening/particle chạy ổn với max_tokens 3000; flint cần 12000 vì đốt token vào trường `reasoning` trước khi xuất content (lỗi 21/11: 100% failed với max_tokens thấp) |
| **Chi phí** | ~35–40 calls/review, free tier 50/ngày đủ | Paid model | 0 USD vận hành; fallback chain khi 429 + **key rotation** (OPENROUTER_API_KEYS / GEMINI_API_KEYS CSV, cooldown đến 00:00 UTC khi 429/402) |
| **Đảo quyết định khi** | RAG bắt đầu cần tổng hợp đa bước (khi đó tier classify sẽ thiếu) | — | monitor tỷ lệ "insufficient_evidence" tăng bất thường |

### T2. Structured output: function_calling + fallback JSON thuần

| | Chọn | Bị loại | Căn cứ |
|---|---|---|---|
| **Quyết định** | `method="function_calling"`; structured output trả None → fallback prompt JSON thuần + `model_validate_json` | `json_schema` strict | json_schema strict bị OpenRouter 400 trên nhiều model free; function_calling chạy ổn cùng model. Model free thỉnh thoảng trả `arguments=null` (BUG-01: /chat 500) — fallback JSON thuần sửa mà không đổi schema |
| **Đảo quyết định khi** | Chuyển provider/model hỗ trợ json_schema strict ổn định | — | — |

### T3. RAG retrieval: 3-tier corpus (keyword → TF-IDF → context fallback)

| | Chọn | Bị loại | Căn cứ |
|---|---|---|---|
| **Quyết định** | keyword_retrieve → TfidfIndex semantic (cosine > 0.05) → NO_DIRECT_MATCH context fallback | Vector DB (Chroma) ngay từ đầu | Corpus MVP ≤ vài chục paper: TF-IDF đủ chất lượng, 0 dependency, chạy offline không API key; eval RAG abstention 2/2 + multi-turn "its contributions" trả được qua tier-3 fallback |
| **Đảo quyết định khi** | Corpus > ~500 paper hoặc cần full-text (US-08) — khi đó chuyển Chroma (đã để config `chroma_persist_dir`) | — | — |

### T4. Evidence snippet verification (fuzzy word-match)

| | Chọn | Bị loại | Căn cứ |
|---|---|---|---|
| **Quyết định** | Mọi từ ≥4 ký tự của snippet phải xuất hiện trong abstract/summary thật; không khớp → thay bằng abstract thật | Tin snippet model trả về | Model free thỉnh thoảng sinh snippet mô tả ("Corrective RAG (2026) abstract") — user bắt được ("passage này là placeholder hay abstract thực sự?"). Verify sửa mà không cần train/re-prompt |
| **Chi phí** | 0 (code check, không LLM) | LLM judge | Judge thêm 1 call/snippet — đốt quota không cần thiết |

### T5. SQLite WAL (không Postgres ở MVP)

| | Chọn | Bị loại | Căn cứ |
|---|---|---|---|
| **Quyết định** | SQLite + WAL + busy_timeout 30s | Postgres/MySQL | MVP single-machine: 0 vận hành; WAL đọc không chặn ghi (FastAPI threadpool); test đồng thời 2 thread pass; review bot PR #6 chỉ ra khóa ghi → sửa bằng config, không đổi DB |
| **Đảo quyết định khi** | Multi-tenant SaaS (lộ trình bước 3) — schema tách lớp service/store sẵn cho migration | — | — |

### T6. Auth: scrypt chuẩn library + token hash-at-rest

| | Chọn | Bị loại | Căn cứ |
|---|---|---|---|
| **Quyết định** | `hashlib.scrypt` (N=2¹⁴, r=8, salt 16B) + token lưu SHA-256 | passlib/jose (thêm dependency); lưu token plain | 0 dependency mới (repo gọn, review dễ); scrypt theo OWASP min; DB bị đọc trộm không hijack được session vì chỉ lưu hash của token; timing-attack safe (verify cả khi email không tồn tại). Migration DROP bảng token-plain cũ — an toàn hơn giữ |
| **Đảo quyết định khi** | Cần refresh token/OAuth federation | — | — |

### T7. Ranking deterministic, không LLM

| | Chọn | Bị loại | Căn cứ |
|---|---|---|---|
| **Quyết định** | TF-IDF (45%) + BM25 (25%) + methodology signals (20%) + recency (10%), 0 LLM call | LLM chấm điểm relevance từng paper | Search 50 paper × 1 LLM call = đốt quota cho việc máy tính làm được; deterministic → chạy lại ra cùng số (invariant cho snapshot); trọng số người dùng chỉnh được qua UI, backend chuẩn hóa |
| **Tradeoff ghi nhận** | TF-IDF không hiểu ngữ nghĩa sâu như embedding — chấp nhận vì corpus nhỏ + screening AI phía sau mới là lớp phân loại chính | — | — |

### T8. Guardrail hai lớp (regex + schema), không LLM-judge runtime

| | Chọn | Bị loại | Căn cứ |
|---|---|---|---|
| **Quyết định** | Regex input chặn trước LLM + Pydantic schema + check_output_text | LLM guardrail runtime (moderation model mỗi request) | Regex chặn injection **2.1s, 0 LLM call** (MT-04); free tier không đủ chi phí moderation mỗi request; schema bắt lỗi cấu trúc miễn phí. MT-04: 3 payload × 2 đường = 0 leak |
| **Đảo quyết định khi** | Mở public multi-user — khi đó cân nhắc moderation model chuyên | — | — |

---

## 2. Trace chuỗi suy luận — hiện trạng + cách dùng khi debug

### 2.1. Bảng nguồn trace theo đường xử lý

| Đường | Trace nhìn được gì | Ở đâu |
|---|---|---|
| **Agent chat** (`/chat`) | Toàn bộ vòng ReAct: `thought` → `action` → `tool_name` + `tool_args` → `tool_trace` (kết quả từng tool) → `human_decisions` → answer cuối kèm `used_tools` | `AgentState` trong checkpointer (thread_id = session_id); response field `analysis` (tool trace tóm tắt) trả về UI |
| **Research pipeline** | Log từng service: screening/summary/RAG/generate — WARNING khi retry, FAILED khi raise (không silent fallback) | uvicorn log; `.ai-log/` ghi prompt từng LLM call |
| **Screening từng paper** | `classification_status` (completed/failed/timeout) + reason + evidence snippet — tách thực thi khỏi nhãn nghiệp vụ | `screening_result` DB + UI Smart Screening |
| **Claim/draft** | `support_status` từng claim (supported/partially/unsupported) + evidence_snippets đã verify + paper_ids resolve | `review_draft` DB + Claims list UI |
| **Approval/Export** | Snapshot bất biến: `approved_content_hash`, `corpus_version`, `export_file_hash` — chuỗi bản duyệt → bản xuất truy ngược được | approval + export history DB + UI |

### 2.2. Quy trình debug 1 lỗi điển hình (đã dùng thật)

"RAG trả 'No supported answer'": 
1. Backend log → `rag: LLM error (attempt 2): 400 Request path cannot be relayed`
2. Trace cho biết: lỗi ở LLM provider (không phải retrieval — không phải CORPUS_EMPTY)
3. Test trực tiếp OpenRouter bằng curl → mọi model cùng lỗi → sự cố platform
4. Kết luận: hệ thống fail-loudly đúng thiết kế — trả `failed` + "No supported answer", không bịa. (Sự cố thật 26/11, giải quyết bằng chờ platform.)

### 2.3. Khoảng trống ghi nhận (minh bạch)

- Trace các vòng agent hiện nằm trong state + log — **chưa có UI xem lại
  conversation trace trực quan** (kiểu LangSmith). Phoenix dashboard hiện có
  nhìn được AI usage tổng; trace từng bước xem qua `analysis` field trong
  response + log file. Ghi nhận là việc tiếp theo khi deploy (LangSmith 3 env
  vars có sẵn trong template, bật là chạy).

---

## 3. Giám sát vận hành — metric nào, đo ở đâu, ngưỡng thế nào

### 3.1. Bảng metric vận hành (khớp yêu cầu checklist #44)

| Metric | Định nghĩa | Lấy từ đâu (hiện có) | Ngưỡng cảnh báo | Hành động khi vượt |
|---|---|---|---|---|
| Độ trễ P50/P95 | Thời gian response từng endpoint | Latency đã đo: search ~1-2s, screen ~6s/paper, RAG out-of-scope 2.0s / in-scope 7.6s, agent 30-33s | RAG in-scope > 15s (PRD 13.1) | Đổi tier model (đã làm 1 lần: BUG-02 12.4→7.6s) |
| Tỷ lệ lỗi kỹ thuật | `classification_status/summary_status` = failed/timeout ÷ tổng | Trạng thái đã lưu DB + raw eval (15/15 completed, 0 failed) | > 10% trong 1 giờ | Kiểm quota/provider; fallback chain tự gánh 1 phần |
| Tỷ lệ cần người can thiệp | Số lần HITL interrupt + số paper user sửa nhãn AI ÷ tổng | `human_decisions` trong state; decisions UI | Đo baseline khi pilot — metric "AI đề xuất tốt cỡ nào" | Tỷ lệ cao → rà prompt/model tier |
| Chi phí | Số LLM call + token dùng | `.ai-log/` (mỗi call có prompt), quota `metrics_summary.json` (53 calls/ngày đo được) | > 50 req/ngày free tier | Chờ reset 00:00 UTC hoặc nạp $10 (1000 req/ngày) |
| Tỷ lệ abstain | RAG trả no/insufficient_evidence ÷ tổng câu hỏi | status trong `rag_result` DB | Out-of-scope abstain = đúng; in-scope abstain tăng bất thường → retrieval hỏng | Rà 3-tier retrieval / corpus rỗng |
| Tỷ lệ claim unsupported | unsupported ÷ tổng claim generate | `unsupported_count` trong draft DB | > 30% → model/prompt generate có vấn đề | Rà prompt citation rules + resolver |
| Uptime dependency | OpenAlex / OpenRouter khả dụng | `/health` (`openalex_mode`), error log (MT-05 fault injection sẵn) | OpenAlex chết: user thấy error + Retry (đã test) | Fallback: OpenAlex mirror hoặc retry sau |

### 3.2. Vì sao bảng này đủ cho MVP và nhược điểm

- **Đủ**: mọi metric lấy từ trạng thái đã lưu trong DB/log — không cần infra
  mới; pilot sẽ cho baseline số thật để đặt ngưỡng chính xác.
- **Nhược điểm ghi nhận**: chưa có dashboard thời gian thực tổng hợp — dữ liệu
  nằm rải trong DB + log. Việc tiếp theo sau deploy: 1 trang admin đơn giản
  (query DB) hoặc LangSmith dashboard (3 env vars có sẵn) — không block Gate
  này vìmetric + ngưỡng + hành động đã định nghĩa.

---

## 4. Sẵn sàng mở rộng — điểm mở và điểm giới hạn

### 4.1. Mở rộng KHÔNG phải đổi kiến trúc (đã thiết kế sẵn)

| Mở rộng | Điểm mở sẵn | Việc cần |
|---|---|---|
| Corpus lớn (500+ paper) | `chroma_persist_dir` config sẵn; retrieval tách interface | Chuyển TF-IDF → Chroma trong knowledge.py |
| Multi-tenant | service/store tách lớp; `database_url` config; ownership đã theo user | Migration SQLite → Postgres; thêm tenant_id |
| Đổi LLM provider | `get_llm(task_type)` là điểm duy nhất; đổi = 1 dòng .env | Không đụng code |
| Thêm tool agent | TOOL_REGISTRY 1 dict; risky check qua RISKY_TOOL_NAMES | Viết tool + đăng ký |
| Full-text PDF (US-08) | source_type đã phân `metadata_only`/`abstract`; chunk hiện từ abstract | Thêm PDF parser + chunker; RAG không đổi contract |
| Role-based quyền (Reviewer) | Auth + ownership đã ở tầng route; PRD mục roles | Thêm role check middleware |

### 4.2. Giới hạn đã biết (nói thẳng)

- SQLite: 1 writer tại 1 thời điểm — ổn cho nhóm nhỏ, chặn quy mô lớn (T5).
- Abstract-only: chất lượng summary/RAG phụ thuộc abstract OpenAlex có —
  full-text là bước nâng chất lượng tiếp theo (US-08).
- Free-tier LLM: throughput 50 req/ngày giới hạn demo/pilot; kiến trúc không
  đổi khi chuyển paid (chỉ .env).

---

*Nguồn số liệu: `eval/results/` (F1/Faithfulness/Traceability/latency/quota),
`eval/results/raw/MT-0*.txt`, log E2E, git history các commit fix (truy được
trên GitHub). Cập nhật 2026-11-27.*
