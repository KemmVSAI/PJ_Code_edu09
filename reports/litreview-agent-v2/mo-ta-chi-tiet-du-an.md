# LitReview Agent — Mô tả chi tiết dự án

**Đề tài:** EDU-09 — Agent hỗ trợ literature review có evidence · **Đội:** P-107 · **Gate 3 · 12/2026**

Tài liệu mô tả chi tiết theo mạch **10 slide Gate 3** (`index.html`): Bài toán → Giải pháp kỹ thuật → Tính khả thi → Hướng phát triển. Mọi con số giữ nguyên như đã audit (nguồn chi tiết: [data-sources.md](data-sources.md)); phần lấy thêm từ deck báo cáo 17 slide được ghi rõ nguồn riêng.

---

## 1. Bài toán

### 1.1 Bối cảnh

- Số lượng công bố khoa học tăng nhanh: **3.525.866 publication năm 2024** (NSF/NCSES — phụ lục deck báo cáo). Rà thủ công toàn bộ văn bản liên quan của một chủ đề đã vượt khả năng một người/nhóm nhỏ.
- Literature review là bắt buộc trong nghiên cứu nhưng gần như toàn bộ là việc tay, rải rác giữa nhiều công cụ: tìm kiếm, bảng tính, trình soạn thảo.

### 1.2 Chi phí thủ công của một review 20 paper

Ước lượng theo từng bước công việc (`value_quantification.md`) — **chưa phải kết quả khảo sát**; số đo thật sẽ chốt ở vòng pilot. Tổng **10–16 giờ** (≈13 giờ):

| Bước công việc | Thời gian ước tính |
|---|---|
| Tóm tắt 5 trường × 20 paper | 3–4 giờ |
| Sàng lọc abstract | 2–3 giờ |
| Viết draft + citation | 2–3 giờ |
| Soát citation không bịa | 1–2 giờ |
| Tìm + chọn paper · Hỏi đáp | 2–4 giờ |

### 1.3 Hai rủi ro cốt lõi

1. **Sàng lọc sai → cả review xây trên nền sai.** Một paper không liên quan lọt vào corpus sẽ lan xuống tóm tắt, hỏi đáp và draft.
2. **Citation bịa → rủi ro uy tín lúc bảo vệ.** Bằng chứng đo thật (Walters & Wilder 2023, Scientific Reports): **55%** tài liệu tham khảo của GPT-3.5 và **18%** của GPT-4 không tương ứng công trình có thật. *Lưu ý: số của model và cách hỏi năm 2023 — không phải benchmark của LitReview.*

### 1.4 Đặt vấn đề

Dùng LLM thô để "viết hộ" review chỉ khuếch đại rủi ro (2). Yêu cầu ngược lại của đề tài: **AI làm phần lặp lại, con người giữ mọi quyết định, và mọi claim phải truy ngược được đến từng paper.**

---

## 2. Giải pháp kỹ thuật

### 2.1 Ba trụ cột thiết kế

1. **Nguồn dữ liệu công khai:** OpenAlex — metadata + abstract, free, không cần key, giới hạn ≤ 50 paper/session.
2. **Human-in-the-loop:** AI đề xuất — người quyết. Include/Exclude từng paper, sửa draft, phê duyệt trước khi xuất.
3. **Chuỗi bằng chứng:** Claim → Citation → Evidence → Paper. Evidence là **trích nguyên văn từ abstract**, không phải đoạn AI tự sinh.

Câu định nghĩa trên slide Solution: *"Một workflow thống nhất: tìm → sàng lọc → tóm tắt → hỏi đáp → draft → export — không đủ căn cứ thì không trả lời, mọi claim truy ngược được."*

### 2.1b Kiểm tra gap — chức năng nổi bật (tab riêng)

Workflow kiểm tra khoảng trống nghiên cứu có kiểm soát và audit được (nguồn: `docs/gap_investigation.md`, `src/services/gap_service.py`, 6 endpoint `/gaps/*` trong `src/api/routes.py`):

1. **Giả thuyết:** LLM đề xuất một hypothesis có kiểm chứng (dựa trên paper ID trong corpus, kèm rationale), hoặc người viết thủ công. Đề xuất không bao giờ được gắn nhãn "phát hiện đã chứng minh".
2. **Tiêu chí:** người định nghĩa tiêu chí bao gồm + từ khóa tìm phản chứng (tùy chọn giới hạn năm xuất bản).
3. **Tra cứu có audit:** backend tra OpenAlex với query gốc + tối đa 2 biến thể mở rộng; mỗi query, nguồn, mốc UTC, giới hạn năm, số kết quả, danh sách paper trả về và lỗi đều được lưu.
4. **Duyệt từng bài:** người đọc từng paper ứng viên và đánh giá có đề cập chủ đề đề xuất hay không, ghi reason cho mỗi đánh giá dứt khoát. Có bài khớp → chuyển thành `counterexample_found`.
5. **Kết luận:** chỉ hai trạng thái — `refuted` (đã có nghiên cứu tương tự) hoặc `bounded_gap` (đã duyệt hết kết quả tải về, không bài nào khớp). Lỗi tìm kiếm, bài chưa rõ/chưa duyệt, corpus thay đổi đều **chặn kết luận**. Báo cáo tải về dạng JSON.

**Ranh giới nghĩa (quan trọng):** `bounded_gap` = *"không tìm thấy phản chứng trong số kết quả OpenAlex đã tải, theo chiến lược tìm kiếm đã ghi"* — **không** có nghĩa chủ đề "chưa ai nghiên cứu toàn lĩnh vực". Workflow không đọc full-text PDF. Draft sinh ra loại các gap claim suy đoán, chỉ gắn `bounded_gap` đã finalize kèm caveat phạm vi; investigation đã finalize không sửa được — chạy cái mới để sửa kết luận. Chưa có benchmark đo chất lượng phát hiện gap (cần nhãn chuyên gia riêng).

**Gắn với 3 gate:** gap claim suy đoán bị loại khỏi draft (guardrail Generator); chỉ `bounded_gap` đã finalize mới được dẫn vào draft kèm ID và caveat phạm vi.

### 2.2 Kiến trúc — hai đường xử lý, một nguồn dữ liệu

Ba tầng chính:

| Tầng | Công nghệ | Vai trò |
|---|---|---|
| UI | React 19 + Vite | Workspace của người nghiên cứu |
| API | FastAPI (`/api/v1`) | Workflow có cấu trúc + agent chat dùng chung dịch vụ — 49 endpoint |
| Services | Services + SQLite WAL | Session · Corpus · Draft · Approval snapshot |

- **Đường 1 — workflow có cấu trúc:** các bước nền (search, ranking, screening, summary, draft, export) chạy theo luồng định trước, có gate.
- **Đường 2 — agent chat (phụ, ReAct trên LangGraph 1.x):** entry → guardrail → reason → act → **HITL interrupt** → finalize; **10 tools** (`search_knowledge`…; các tool rủi ro bắt buộc qua HITL).
- **Persistence:** SQLite WAL — `session_store.py`, nguồn persistence duy nhất, query theo `(session_id, paper_id)`.
- **LLM cascade:** model khác nhau cho classify / generate / judge; **key rotation + fallback ×3, fail-loudly** khi hết quota.

### 2.3 Workflow 5 bước + 3 gate

**5 bước** (AI và người xen đúng chỗ):

| # | Bước | Ai | Ghi chú |
|---|---|---|---|
| 01 | Search + Ranking | AI · 1–2s | OpenAlex thật, điểm 0–100 sắp thứ tự đọc |
| 02 | Smart Screening | AI · ~6s/paper | 4 nhãn + reason + evidence nguyên văn |
| 03 | Human Review | Người | Include/Exclude — quyết định cuối thuộc người |
| 04 | Summary · RAG · Draft | AI · có citation | Chỉ dùng Confirmed Corpus hiện hành |
| 05 | Approve → Export | Người → DOCX | Snapshot bất biến + hash, chặn stale |

**3 gate cứng:**

- Claim unsupported → **chặn Approve (HTTP 422)** — boundary test 0/1/4 claims đều chặn đúng (FR-APR-09).
- Corpus đổi / draft sửa → **export khóa** — `corpus_version` tăng, snapshot stale phải duyệt lại.
- Thiếu căn cứ → **abstain** (`no_matching_evidence` · 0 citations · 0 số bịa).

**Duyệt & Xuất:** tạo draft · sửa nội dung và claim · xác minh lại · phê duyệt · xuất DOCX — trích xuất **chỉ đọc** từ snapshot đã duyệt; BibTeX/RIS từ Confirmed Corpus.

### 2.4 Phân vai AI — guardrail ở cả 4 tầng

**LLM làm gì:**

- Screening: phân loại 4 nhãn — prompt v2 boundary-calibrated, kèm reason + evidence trích nguyên văn.
- Summary 5 trường + provenance — thiếu dữ kiện → `Not mentioned`, không suy diễn từ title.
- RAG hỏi đáp trên corpus — evidence chunk nguyên văn; câu ngoài corpus → `abstain`.
- Draft + claim resolve — citation phải resolve về paper trong corpus, không thì `unsupported`.

**Không giao cho LLM:**

| Thành phần | Cách làm | Nhãn |
|---|---|---|
| Ranking | TF-IDF 45% + BM25 25% + methodology 20% + recency 10% — deterministic, replayable | 0 LLM |
| Guardrail chặn injection | Regex ở node đầu LangGraph — 3 payload × 2 đường, 0 leak system prompt/PII/key | 2.1s · 0 LLM call |
| Matrix + evidence verification | Matrix dựng từ summary thật; evidence so khớp fuzzy với abstract nguồn | 0 LLM |
| Chấm điểm | Judge ≠ Generator — model chấm khác model sinh, chống self-preference bias | model tách |

### 2.5 Observability

- **Grafana Cloud — sức khỏe hệ thống:** LLM calls / errors (5m) · 429 rate-limit · 5xx rate · HTTP rate + P95. Metrics từ `/metrics` Prometheus + custom `llm_calls_total`, `llm_latency_seconds` (`observability.py`).
- **LangSmith — truy vết từng lần chạy AI:** LangGraph agent theo node; ChatOpenAI với prompt/response + tokens + latency; run lỗi (vd. PermissionDenied) hiện rõ để mở chi tiết — fail-loudly, không silent.
- **Luồng xử lý sự cố:** Grafana phát hiện bất thường → LangSmith mở run → sửa · chạy lại xác nhận.
- *Caveat (ghi đúng như slide):* số traces/lưu lượng trong ảnh là mẫu quan sát 10/12/2026 — không phải cam kết SLA; 5xx = 0 trong cửa sổ đo, chưa chứng minh SLA.

---

## 3. Tính khả thi

### 3.1 Cách chứng minh: 53 paper gán nhãn thật, 4 bộ đo độc lập

- **Nhãn tham chiếu:** dual LLM annotation + adjudication theo PRD 15.2 (`screening_labels.jsonl`); 9 case biên được adjudicate riêng. Phân bố 53 paper: Relevant 22 · Not Relevant 19 · Partially Relevant 9 · Insufficient Evidence 3.
- Bốn bộ đo: (1) Screening Macro-F1 (`eval_screening_f1.py` — so nhãn tham chiếu, prompt v2, 15/15 → 53/53 paper hoàn thành); (2) Output metrics trên **LLM thật** (Faithfulness · Traceability · RAG abstention — OpenRouter thật, không mock); (3) E2E 8 kịch bản PRD 15.3 (happy path + 7 nhánh chặn tiêu cực — `run_e2e_scenarios.py`); (4) 345 pytest với mock LLM (không tốn quota, chạy lại được; manual MT-01…05 chạy live 2 lượt).

### 3.2 Kết quả đã đo — 6/6 metric đạt target

| Metric | Kết quả | Target / ghi chú |
|---|---|---|
| Screening Macro-F1 | **0.805** | target 0.80; 0.746 → 0.805 sau prompt v2 boundary-calibrated (run 15-paper trước đó) |
| — lớp Not Relevant | 0.927 | P .864 · R 1.000 |
| — lớp Relevant | 0.857 | P .900 · R .818 |
| — lớp Partially Relevant | 0.632 | support 9/53 — nhãn lớp mỏng |
| Summary Faithfulness | **1.0** | 23/23 trường khớp abstract · 6 paper |
| Citation Traceability | **1.0** | 6/6 claim resolve về paper thật |
| RAG Abstention | **2/2** | out-of-scope → 0 citation, 0 số bịa |
| E2E Task Completion | **14/14** | happy + 7 nhánh chặn đều PASS |
| Tests | 345/345 pytest | + vitest 13/13 · tsc 0 lỗi |
| Load test 20 users | 0 lỗi 5xx | p50 34ms |

Đo trên **LLM thật (OpenRouter) + OpenAlex thật — không mock output**. Toàn bộ nằm trong `eval/results/`, chạy lại được theo gate-2.md.

### 3.3 Chạy lại được & chi phí vận hành

- OpenAlex công khai + key rotation/fallback ⇒ **≈0 USD** chi phí vận hành (số neo trên slide Title).
- Test suite mock LLM + eval script → tái lập kết quả không tốn quota.

### 3.4 Bằng chứng ngoài (tham chiếu — không phải benchmark của sản phẩm)

- Chai et al. 2021: Research Screener giảm **60–96%** khối lượng sàng lọc trên 9 systematic + 2 scoping reviews → hướng tiếp cận AI screening có tiền lệ đo thật.
- Clark et al. 2021 (16 ca y khoa): thời gian thủ công một review — extraction 9:42, synthesis 10:00, writing 21:20, tổng 41:02 → quy mô chi phí thủ công tương đồng.
- *Hai nghiên cứu này là bằng chứng về bối cảnh/lĩnh vực, không phải kết quả của LitReview Agent.*

### 3.5 Kết quả pilot sơ bộ (nguồn: deck báo cáo 17 slide)

- 5 phiếu đánh giá scored: nhóm tiêu chí **C1–C3 = 3.6/5**, **C4 = 4.2/5**; kho feedback **14 bản ghi / 42 mục chi tiết**.
- Quy mô phiếu nhỏ — coi là tín hiệu định hướng, chưa phải khảo sát diện rộng.

### 3.6 Giới hạn đã biết (nói thẳng)

- Lớp **Partially Relevant 0.632** còn thấp — support 9/53 quá mỏng.
- **85–90% thời gian review** (slide Title) là **ước tính**, chưa đo thực tế; mục tiêu Time Reduction ≥50% thuộc kế hoạch validation, **chưa đo**.
- 5xx = 0 chỉ trong một cửa sổ đo — chưa chứng minh SLA.

---

## 4. Hướng phát triển

Định vị (slide Kết luận): *"Nhóm không xây AI viết hộ literature review — nhóm xây công cụ khiến người nghiên cứu tin được từng citation trong bản review của chính mình."*

**Ba hướng Future Scope** (khớp deck báo cáo):

1. **Đọc sâu full-text PDF** — evidence gắn với trang (bảng + đoạn), trích vào pipeline AI (repo đã có PDF preview).
2. **Cộng tác & phân vai duyệt** — nhiều nguồn tìm kiếm; lịch sử sửa và phê duyệt.
3. **Living review** — theo dõi paper mới; phát hiện thay đổi corpus; cập nhật có kiểm soát.

**Việc đo còn thiếu (kế hoạch validation):** đo thật thời gian tiết kiệm (mục tiêu ≥50%, chưa đo); mở rộng nhãn Partially Relevant; gắn cam kết SLA sau khi có cửa sổ vận hành dài hơn.

---

## Nguồn số liệu

- Deck Gate 3: `litreview-agent-v2/index.html` (10 slide) — mạch chính của tài liệu này.
- Deck báo cáo: `pj/presentation/index.html` (17 slide) — mục 3.4, 3.5 và số NSF/NCSES.
- Chi tiết từng con số: [data-sources.md](data-sources.md); nhật ký kiểm chứng: `../audit-report.md` (J.1–J.22).
- Trong repo sản phẩm P-107: `eval/results/` (screening_f1_report.json, screenshots MT-01…05), PRD 15.2/15.3, gate-2.md, value_quantification.md.
