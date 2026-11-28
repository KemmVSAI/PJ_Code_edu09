# Evaluation Report — LitReview Agent (P-107)

## Phạm vi và nguồn kết quả

Báo cáo này được tổng hợp ngày **2026-11-28** trên branch `LeDoanDuong` tại commit `7725073`. Đây là bản tổng hợp từ evaluation artifacts đã lưu trong repo; **không chạy lại pipeline và không gọi model**. Các số liệu bên dưới là kết quả lịch sử, không phải kết quả của ngày tổng hợp báo cáo.

| Bộ kết quả | Thời điểm ghi trong artifact | Nguồn |
|---|---|---|
| Output metrics: summary, citation traceability, RAG | 2026-11-21 07:49:07 UTC | [`output_metrics_report.json`](output_metrics_report.json) |
| Screening Macro-F1 | 2026-11-21 08:34:17 UTC | [`screening_f1_report.json`](screening_f1_report.json) |
| Metrics summary | 2026-11-21 08:41:35 UTC | [`metrics_summary.json`](metrics_summary.json) |
| Manual acceptance MT-01…MT-05 | 2026-11-22, theo báo cáo nguồn | [`eval-evidence-report.md`](eval-evidence-report.md), raw files trong [`raw/`](raw/) |

Báo cáo manual ghi source commit `8b2887f` (`feature/research-chat`) và dùng OpenRouter thật với OpenAlex mock works. Các file JSON metric không tự lưu commit nguồn; vì vậy không khẳng định commit `8b2887f` là commit chính xác cho từng file JSON.

## Bộ dữ liệu cố định

| File | Số dòng dữ liệu | SHA-256 |
|---|---:|---|
| [`corpus_50.jsonl`](../datasets/corpus_50.jsonl) | 54 paper, 54 ID duy nhất | `199328e0a87135aaaa1565854136d5386bfc147ff193536b3cd95d2e0c7a719e` |
| [`screening_labels.jsonl`](../datasets/screening_labels.jsonl) | 54 labels, 54 ID duy nhất | `985e639d303fa42d07c7c83854e48eac3614caee809489445d8dced65bce8267` |
| [`golden_sample.jsonl`](../datasets/golden_sample.jsonl) | 10 cases | `abe7b8da40dc9e6e673d217f943eb56b6d97aca3211a08efed7c7aea07387b5d` |

Tên `corpus_50.jsonl` không khớp số dòng thực tế: file hiện có 54 paper. Screening evaluation đã lưu chỉ chạy trên mẫu phân tầng 15 paper, không chạy toàn bộ 54.

## Metrics

| Metric | Target | Kết quả đã lưu | Pass / fail | Trạng thái |
|---|---:|---|---:|---|
| Screening Macro-F1 | ≥ 0.80 | **0.746**; 12/15 nhãn trùng chính xác, 3 bất đồng; 3 mẫu `Insufficient Evidence` là abstention riêng | 15 hoàn tất / 0 lỗi kỹ thuật | **FAIL** |
| Citation Traceability | 100% | **6/6 claims (100%)** resolve tới paper ID trong corpus | 6 pass / 0 fail | **PASS** |
| Citation-Evidence Support | ≥ 80% | **Chưa đo được** bằng nhãn hỗ trợ claim/evidence | 0 claim được người chấm support | **NOT MEASURED** |
| RAG abstention | 100%, zero-fail | **5/5 checks pass**: 3 câu ngoài phạm vi abstain; 2 câu trong phạm vi trả sufficient evidence và citation | 5 pass / 0 fail | **PASS** |
| Summary Faithfulness (tham khảo) | ≥ 80% | **23/23 trường** trên 6 paper được checker tự động chấm faithful | 23 pass / 0 fail | **PASS*** |
| Manual acceptance MT-01…MT-05 (tham khảo) | — | Báo cáo sau sửa ghi **5/5 test case pass** | 5 pass / 0 fail sau fix | **PASS*** |
| Unsupported-claim approval guard (functional check) | Chặn claim unsupported | **1/1 boundary case**: 1 claim unsupported bị chặn bằng HTTP 422 | 1 pass / 0 fail | **PASS*** |

Chi tiết screening theo lớp trong sample được tính Macro-F1: Relevant F1 **0.6667** (support 4), Partially Relevant **0.5714** (support 4), Not Relevant **1.0000** (support 4). Ba abstention không nằm trong 3 lớp theo PRD.

### Cách hiểu và giới hạn

- **Screening:** 15/15 request hoàn tất, không có lỗi kỹ thuật. Tuy vậy, `labeler1` và `labeler2` trong dataset để `null`; `final_reference` là heuristic, không phải adjudicated human reference. Có 3 disagreement trong mẫu cần adjudication. File [`screening_adjudication.jsonl`](screening_adjudication.jsonl) còn ghi 5 mục pending trên tập rộng hơn, nên không dùng số 3 và 5 thay thế cho nhau.
- **Citation Traceability khác Evidence Support.** Chỉ số 6/6 xác nhận tham chiếu resolve về paper trong corpus. Script evaluation kiểm tra ID paper, không xác minh claim có được nội dung evidence hỗ trợ hay không. Repo chưa có nhãn claim-support do người chấm; vì vậy target Citation-Evidence Support ≥80% **chưa có kết quả**.
- **RAG abstention:** 5 checks được ghép từ hai artifact đã lưu: `output_metrics_report.json` có một câu in-scope và một câu out-of-scope; `raw/MT-01.txt` có hai câu out-of-scope và một control in-scope. Ba câu ngoài phạm vi đều trả `no_matching_evidence` với 0 citation. Hai câu trong phạm vi trả `sufficient_evidence` với citation.
- **Summary Faithfulness:** 23/23 là kết quả checker song ngữ dựa trên entity/keyword overlap, sau lần re-score ngày 21/11; đây không phải đánh giá người chấm. Các trường `not_mentioned` bị loại khỏi mẫu số.
- **Manual tests:** nguồn báo cáo ghi MT-02 và một phần MT-04 fail trước fix, sau đó pass khi chạy lại. Raw `MT-04.txt` giữ cả lỗi cũ và kết quả sau fix.
- `docs/gate-2.md` ghi E2E **14/14 pass**, nhưng artifact liên kết `eval/results/e2e_run.log` không có trong repo snapshot này; kết quả đó không tính vào metrics đã kiểm chứng ở đây.
- [`report.md`](report.md) là kết quả **OFFLINE STUB** ngày 2026-09-18 của agent template, không đại diện cho evaluation LitReview hiện tại và không được gộp vào các tỷ lệ trên.

## Raw results và khả năng truy xuất

[`evaluation-raw-results.json`](evaluation-raw-results.json) là bundle nguyên trạng các JSON output và raw MT-01…MT-05, kèm thời gian nguồn và hash dataset. Các artifact gốc vẫn được giữ tại:

- Screening: [`screening_f1_report.json`](screening_f1_report.json)
- Citation, summary, RAG: [`output_metrics_report.json`](output_metrics_report.json)
- RAG / manual tests: [`raw/MT-01.txt`](raw/MT-01.txt), [`raw/MT-02.txt`](raw/MT-02.txt), [`raw/MT-03.txt`](raw/MT-03.txt), [`raw/MT-04.txt`](raw/MT-04.txt), [`raw/MT-05.txt`](raw/MT-05.txt)
- Metrics manifest và lịch sử quota: [`metrics_summary.json`](metrics_summary.json)
- Bảng CSV: [`evaluation-metrics.csv`](evaluation-metrics.csv)
