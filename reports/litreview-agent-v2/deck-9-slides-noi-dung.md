# Thống kê nội dung — deck Gate 3 `litreview-agent-v2` (10 slide · 310 giây)

> Trích từ source HTML ngày 11/12/2026, sau lần vá mạch WHY→NEXT (J.18) và thêm slide Observability (J.19). Thiết kế "Daylight" (nền sáng #f6f7fb + indigo/teal), canvas 1920×1080.

> ⚠️ Đã đổi tên file thành `deck-10-slides-noi-dung.md` — bản dưới đây là lịch sử 9 slide trước khi thêm slide 9 Observability; xem [deck-10-slides-noi-dung.md](deck-10-slides-noi-dung.md) cho bản mới.

## Slide 1 · Title (15s)
- **Kicker:** Mã đề EDU-09 · Đội P-107 · Gate 3 · 12/2026
- **Tiêu đề:** LitReview Agent
- **Tagline:** *Literature review có evidence, truy ngược được đến từng paper — AI làm phần lặp lại, con người giữ mọi quyết định.*
- 4 số neo: **85–90%** thời gian review (ước tính) · **14/14** E2E pass · **1.0** citation traceability · **≈0 USD** chi phí vận hành
- Footer: LitReview Agent · P-107 ● 01/09

## Slide 2 · Vấn đề (25s) — chặng WHY
- **Tiêu đề:** Một review 20 paper — 13 giờ thủ công
- Số lớn: **10–16 giờ** — "Tìm kiếm, sàng lọc, tóm tắt, hỏi đáp, viết draft, soát citation — tất cả làm tay, rải rác giữa nhiều công cụ."
- Caveat: ước lượng theo từng bước (value_quantification.md), chưa phải khảo sát; số thật chốt ở vòng pilot
- Bar chart 5 việc (giờ): Tóm tắt 5 trường × 20 paper **3–4** · Sàng lọc abstract **2–3** · Viết draft + citation **2–3** · Soát citation **1–2** · Tìm + chọn · Hỏi đáp **2–4**
- 2 rủi ro: *Sàng lọc sai → cả review xây trên nền sai* · *Citation bịa → rủi ro uy tín lúc bảo vệ* — **kèm bằng chứng đo thật: 55% (GPT-3.5) / 18% (GPT-4) tài liệu tham khảo không tương ứng công trình có thật** (Walters & Wilder 2023, Scientific Reports; caveat "model và cách hỏi năm 2023")

## Slide 3 · Giải pháp (25s) — chặng WHAT
- **Tiêu đề (câu giá trị):** Một workflow thống nhất: tìm → sàng lọc → tóm tắt → hỏi đáp → draft → export — **không đủ căn cứ thì không trả lời**, mọi claim truy ngược được
- 3 trụ cột:
  1. **Nguồn dữ liệu** — OpenAlex, metadata + abstract; công khai, free, không key; ≤50 paper/session
  2. **Human-in-the-loop** — AI đề xuất, người quyết Include/Exclude từng paper, sửa draft, phê duyệt trước khi xuất
  3. **Chuỗi bằng chứng** — Claim → Citation → Evidence → Paper; evidence là trích nguyên văn từ abstract, không phải đoạn AI tự sinh

## Slide 4 · Kiến trúc (35s) — chặng HOW
- **Tiêu đề:** Hai đường xử lý, một nguồn dữ liệu
- **Đường chính (research pipeline):** Search OpenAlex (openalex.py) → Ranking 0–100 (0 LLM · deterministic) → AI Screening (4 nhãn + evidence) → Human Review (Include/Exclude) → Summary · RAG · Draft (generate tier) → Approve (snapshot hash) → DOCX Export (chặn stale)
- **Đường phụ (agent chat ReAct):** entry → guardrail → reason → act → HITL interrupt → finalize
- Hạ tầng: 10 tools (search_knowledge, HITL risky tools…) · SQLite WAL (session_store.py — nguồn persistence duy nhất, query theo session_id+paper_id) · OpenAlex API · LLM cascade (classify/generate/judge) · Key rotation + fallback ×3 (fail-loudly khi hết quota)
- Footer kỹ thuật: FastAPI + React 19 + Vite · LangGraph 1.x · 49 endpoint

## Slide 5 · Quy trình (35s) — chặng HOW
- **Tiêu đề:** Từ research question đến DOCX đã duyệt
- 5 bước (AI/NGƯỜI + thời gian): 01 Search + Ranking (AI · 1–2s) → 02 Smart Screening (AI · ~6s/paper) → 03 Human Review (NGƯỜI) → 04 Summary · RAG · Draft (AI · có citation) → 05 Approve → Export (NGƯỜI → DOCX; snapshot bất biến + hash, chặn stale)
- 3 gate: ⚠️ Claim unsupported → chặn Approve 422 (boundary test 0/1/4 — FR-APR-09) · 🚫 Corpus đổi/draft sửa → export khóa (snapshot stale) · ✓ Thiếu căn cứ → abstain (no_matching_evidence, 0 citations, 0 số bịa)
- **📸 Screenshot thật:** Tab Smart Screening chạy thật — nhãn 4 lớp + reason + điểm relevance (bản ghi MT-03_B0)

## Slide 6 · Phương pháp (35s) — chặng HOW
- **Tiêu đề:** AI đúng chỗ — guardrail ở cả 4 tầng
- **LLM làm gì:** 🏷️ Screening 4 nhãn (prompt v2 boundary-calibrated, reason + evidence nguyên văn) · 📝 Summary 5 trường + provenance (thiếu → "Not mentioned") · 💬 RAG trên corpus (chunk nguyên văn; ngoài corpus → abstain) · 🧩 Draft + claim resolve (citation phải resolve về paper trong corpus)
- **Không giao cho LLM:** Ranking 0 LLM (TF-IDF 45% + BM25 25% + methodology 20% + recency 10% — deterministic, replayable) · Guardrail chặn injection 2.1s · 0 LLM call (regex node đầu, 3 payload × 2 đường, 0 leak) · Matrix + Evidence verification 0 LLM (fuzzy so khớp abstract nguồn) · Judge ≠ Generator (model chấm khác model sinh — chống self-preference)

## Slide 7 · Dữ liệu & thực nghiệm (35s) — chặng PROOF
- **Tiêu đề:** 53 paper gán nhãn thật, 4 bộ đo độc lập
- Donut 53 papers · 0 failed: Relevant **22** · Not Relevant **19** · Partially Relevant **9** · Insufficient Evidence **3**
- Chú thích nhãn tham chiếu: dual LLM annotation + adjudication theo PRD 15.2 (screening_labels.jsonl); 9 case biên adjudicate riêng
- 4 bộ đo: 🎯 Screening Macro-F1 (eval_screening_f1.py; 15/15 → 53/53) · 🔎 Output metrics trên LLM thật (Faithfulness · Traceability · RAG abstention — OpenRouter thật, không mock) · 🧪 E2E 8 kịch bản PRD 15.3 (happy + 7 nhánh chặn; run_e2e_scenarios.py) · 🛡️ 345 pytest (mock LLM, chạy lại được) + manual MT-01…05 live 2 lượt
- Nguồn: eval/results/ · chạy lại được theo gate-2.md

## Slide 8 · Kết quả (40s) — chặng PROOF
- **Tiêu đề:** 6/6 metric đạt target
- Bar chart F1 theo lớp (53 paper human-adjudicated; nguồn screening_f1_report.json · built 2026-12-04): Macro-F1 **0.805** (target 0.80) · Not Relevant **0.927** (P .864 · R 1.000) · Relevant **0.857** (P .900 · R .818) · Partially **0.632** (support 9/53 — nhãn lớp mỏng)
- Ghi chú cải thiện: ⌀ 0.746 → 0.805 sau prompt v2 (run 15-paper trước đó)
- 6 metric cards: Summary Faithfulness **1.0** (23/23 trường · 6 paper) · Citation Traceability **1.0** (6/6 claim) · RAG Abstention **2/2** (out-of-scope → 0 citation) · E2E **14/14** (happy + 7 nhánh chặn) · pytest **345/345** (+ vitest 13/13 · tsc 0 lỗi) · Load test **0 lỗi 5xx** (20 users · p50 34ms)
- Dòng minh bạch: đo trên LLM thật (OpenRouter) + OpenAlex thật — không mock output

## Slide 9 · Kết luận & Future Scope (35s) — chặng VALUE + NEXT
- **Câu chốt:** *Chúng tôi không xây AI viết hộ literature review — chúng tôi xây công cụ khiến người nghiên cứu tin được từng citation trong bản review của chính mình.*
- Future Scope (4 hướng, đề xuất — chưa tính năng hoàn thành):
  1. **Human annotation 2-annotator** — làm chắc F1 lớp Partially; tool annotate_labels.py sẵn sàng (PRD 15.2)
  2. **Full-text PDF + thêm nguồn search** — vượt giới hạn metadata-only (US-08)
  3. **Multi-tenant Postgres** — SQLite → Postgres khi mở cho nhiều nhóm
  4. **Nạp $10 mở 1000 req/ngày** — gỡ giới hạn free-tier 50 req/ngày cho demo quy mô lớn
- Cảm ơn — P-107 · EDU-09

---

## Tổng kết theo mạch 6 chặng
| Chặng | Slide | Nội dung cốt lõi |
|---|---|---|
| WHY | 2 | 13h thủ công + 2 rủi ro (có bằng chứng Walters 55%/18%) |
| WHAT | 3 | 1 câu giá trị + 3 trụ cột |
| HOW | 4, 5, 6 | Kiến trúc 2 đường · 5 bước + 3 gate + ảnh thật · AI đúng chỗ |
| PROOF | 7, 8 | 53 paper · 4 bộ đo · 6/6 metric đạt |
| VALUE | 1 + 9 | 4 số neo mở đầu + câu chốt tin được citation |
| NEXT | 9 | 4 hướng future scope |

## Phân loại nguồn số liệu
- **Tự đo (repo):** F1 0.805 (0.857/0.927/0.632) · 23/23 · 6/6 · 2/2 · 14/14 · pytest 345 · load test p50 34ms · 0.746→0.805 · 49 endpoint · guardrail 2.1s
- **Nguồn ngoài (có citation):** Walters & Wilder 2023 (55%/18%) — slide 2
- **Ước lượng có ghi chú:** 10–16 giờ/13h (chờ pilot chốt) · 85–90% thời gian (slide 1)
- **Ảnh thật:** demo-screening.png (= MT-03_B0, slide 5) · demo-rag-abstain.png (= MT-01_B3, chưa dùng trên slide — sẵn sàng nếu cần)

## So với deck báo cáo 17 slide (`pj/presentation/index.html`)
| | Deck 9-slide (v2) | Deck 17-slide (báo cáo) |
|---|---|---|
| Mục đích | Pitch Gate 3, 4′40″ | Báo cáo đầy đủ, ~5′ |
| Mạch | WHY→NEXT gọn | PROBLEM→…→ROADMAP |
| Điểm mạnh | Tập trung, có số neo, 1 ảnh thật | Screenshot nhiều hơn, Impact tách bạch đã đo/kỳ vọng/chưa đo |
| Điểm v2 chưa có | Chưa có slide Impact riêng (đã đo/kỳ vọng/chưa đo) | — |
| Thời lượng | 280s | ~300s |
