# Nguồn dữ liệu — mọi số liệu trên slide

> Nguyên tắc: chỉ dùng số có file bằng chứng trong repo. Nếu chưa xác minh thì ghi rõ "ước lượng" ngay trên slide.

## Slide 1 — Title

| Số trên slide | Giá trị | Nguồn |
|---|---|---|
| 85–90% thời gian | ước lượng có công thức (10–16h → 45–75 phút) | `docs/value_quantification.md` mục 2 — **được ghi rõ là ước lượng, chờ pilot chốt** |
| E2E 14/14 | 14 bước PASS | `eval/results/e2e_run.log` (dòng "TỔNG HỢP E2E: 14/14 PASS") |
| Traceability 1.0 | 6/6 claims resolve | `eval/results/output_metrics_report.json` → `citation_traceability: 1.0` |
| ≈0 USD | OpenAlex free + LLM free tier | `docs/gate-3.md` mục 5.1 |

## Slide 2 — Problem

| Số | Giá trị | Nguồn |
|---|---|---|
| 10–16 giờ / trung bình ~13 giờ | ước lượng theo từng bước | `docs/value_quantification.md` mục 1 (bảng 6 bước) |
| Tóm tắt 3–4h · sàng lọc 2–3h · draft 2–3h · soát citation 1–2h · tìm 1–2h · hỏi đáp 1–2h | ước lượng từng bước | cùng bảng trên — độ dài bar chart tỉ lệ với trung vị mỗi khoảng |
| 2 rủi ro | sàng lọc sai / citation bịa | `docs/value_quantification.md` mục 1 "Rủi ro kèm theo" |

## Slide 3 — Solution (bổ sung 12/12)

| Nội dung | Nguồn |
|---|---|
| Băng "Kiểm tra gap": LLM đề xuất giả thuyết (người có thể viết tay) → người định nghĩa tiêu chí + từ khóa phản chứng → tra OpenAlex query gốc + ≤2 biến thể, lưu full audit → người duyệt từng bài → kết luận `refuted` / `bounded_gap`; lỗi search, bài chưa duyệt, corpus đổi chặn finalize; báo cáo tải JSON | `docs/gap_investigation.md` + `src/services/gap_service.py` + 6 endpoint `/gaps/*` (`src/api/routes.py` 591–661) |
| "bounded_gap = không thấy phản chứng trong phạm vi đã tìm, không phải 'chưa ai nghiên cứu'" | đúng định nghĩa `docs/gap_investigation.md` mục 12 — **không claim phát hiện gap toàn lĩnh vực, không claim E2E gap (chưa có)** |

## Slide 4 — Architecture

| Nội dung | Nguồn |
|---|---|
| 2 đường (pipeline + agent chat ReAct), SQLite WAL, LLM cascade, key rotation, fallback ×3 | `docs/architecture_diagram.md` + `docs/handover.md` mục 1 |
| 43 endpoint | `docs/handover.md` ("routes.py — 43 endpoint") |
| 10 tools | `docs/handover.md` (TOOL_REGISTRY) |

## Slide 5 — Workflow

| Số | Nguồn |
|---|---|
| ~6s/paper screening | `docs/gate-3.md` mục 5.2 (`screening_f1_report.json`) |
| 422 chặn approve khi claim unsupported, boundary 0/1/4 | `eval/results/e2e_run.log` (`happy.approve_chặn`, `unsupported.approve_chặn`) + FR-APR-09 |
| corpus đổi → stale, chặn export | `eval/results/e2e_run.log` (`edit.export_chặn`, `corpus_change.export_chặn`) |
| abstain: no_matching_evidence, 0 citations | `eval/results/output_metrics_report.json` → `rag_abstention.out_of_scope` |

## Slide 6 — Technical

| Số | Nguồn |
|---|---|
| Trọng số ranking 45/25/20/10 | `docs/pitch_and_qa.md` Q5 + `frontendvip` SmartScreening UI (screenshot) |
| Guardrail chặn 2.1s, 0 LLM call, 0 leak (3 payload × 2 đường) | `docs/gate-3.md` mục 3 (MT-04) |
| Matrix + evidence verification 0 LLM | `docs/architecture_diagram.md` (component table) |
| Judge ≠ generator | `docs/handover.md` invariant 5 |

## Slide 7 — Dataset

| Số | Giá trị | Nguồn |
|---|---|---|
| 53 paper, 0 technical failure | n_total=53, n_failed=0 | `eval/results/screening_f1_report.json` |
| Phân bố nhãn 22/19/9/3 | đếm từ `labels_true` | cùng file (donut chart vẽ đúng tỉ lệ 149.4°/129.1°/61.1°/20.4°) |
| 9 case adjudicate | adjudication_needed=9 | cùng file |
| Dual annotation + adjudication PRD 15.2 | methodology | cùng file → `methodology.ground_truth` |

## Slide 8 — Results

| Số | Giá trị | Nguồn |
|---|---|---|
| Macro-F1 **0.805** (target 0.8) | macro_f1=0.8052, pass=true | `eval/results/screening_f1_report.json` (built 2026-12-04) |
| Relevant F1 0.857 (P .900 / R .818) | per_class | cùng file |
| Not Relevant F1 0.927 (P .864 / R 1.000) | per_class | cùng file |
| Partially F1 0.632 (support 9) | per_class | cùng file |
| 0.746 → 0.805 | run 15-paper trước | `eval/results/metrics_summary.json` + gate-3 self-check |
| Faithfulness 1.0 (23/23 trường, 6 paper) | summary_faithfulness=1.0 | `eval/results/output_metrics_report.json` |
| Traceability 1.0 (6/6) | citation_traceability=1.0, n_claims=6 | cùng file |
| Abstention 2/2 | in+out scope pass, out-of-scope citations=0 | cùng file |
| E2E 14/14 | e2e_run.log | `eval/results/e2e_run.log` |
| pytest 345/345 · vitest 13/13 · tsc 0 lỗi | gate-3 deliverable #2 | `docs/gate-3.md` |
| Load test 20u, 0 lỗi 5xx, p50 34ms | 211 requests aggregated 50%=34ms | `eval/results/loadtest/load_test_stats.csv` + gate-3 mục 4.1 |
| Băng "10–16h → ~45–75 phút" (thêm 12/12) | trước/sau theo kịch bản 20 paper; thành phần AI đo thật (screen ~6s/paper, RAG 2–8s/câu, generate 1–2 phút), phần duyệt người ước tính | `docs/value_quantification.md` mục 2 — bảng trước/sau + ghi chú minh bạch "chờ pilot chốt" |

## Slide 9 — Kết luận & Future Scope

| Số | Nguồn |
|---|---|
| Human annotation 2-annotator, tool sẵn sàng | `docs/pitch_and_qa.md` Q1 + PRD 15.2 (`scripts/annotate_labels.py`) |
| Full-text PDF + thêm nguồn search | `docs/prd.md` US-08 (P2 — future) |
| Multi-tenant SQLite → Postgres | `docs/pitch_and_qa.md` Q6 + lộ trình mục 8 |
| Nạp $10 mở 1000 req/ngày | `eval/README.md` (free-tier 50 req/ngày) + gate-3 mục 5.1 Scale |

> Slide Demo & đóng góp cũ (đã bỏ 09/12): 2 screenshot `MT-01_B3_tu-choi.png` / `MT-03_B0_screening-results.png`; FE Vercel / BE Railway smoke 04/12; guardrails 4 tầng; observability Prometheus + Grafana Cloud + LangSmith; pilot 5 người · 15 feedback · 13/15 xử lý — nguồn như các dòng trước đây ở mục này, vẫn đúng ở docs gốc nếu cần nói miệng trong Q&A.

## Những gì **không** đưa vào slide (chưa xác minh)

- Độ chính xác search live (chỉ có smoke test + e2e mock) — không nói "chất lượng search đã đo".
- Số tiết kiệm thời gian thực tế của người dùng — pilot có 15 feedback định tính, chưa đo thời gian trước/sau.
- Kết quả `report.md` của eval stub offline — chỉ chứng minh pipeline, không phải kết quả LitReview (ghi chú sẵn trong `eval/README.md`).
- MT-06…MT-15 — đã định nghĩa, chưa chạy (`docs/test_report.md` mục 2).
