# Kịch bản thuyết trình — LitReview Agent (10 slide · 5 phút 10)

> Tổng thời lượng: **280 giây**. Con số trong ngoặc là nguồn truy được trong repo — chỉ nói những gì có bằng chứng.

| Slide | Thời lượng | Nội dung |
|---|---:|---|
| 1 · Title | 15s | Mở đầu + 4 con số neo |
| 2 · Problem | 25s | Pain point 13 giờ + 2 rủi ro |
| 3 · Solution | 25s | 1 câu giải pháp + 3 trụ cột |
| 4 · Architecture | 35s | 2 đường xử lý, 1 nguồn dữ liệu |
| 5 · Workflow | 35s | 5 bước + 3 gate |
| 6 · Technical | 35s | AI làm gì / không giao cho AI |
| 7 · Dataset | 35s | 53 paper + 4 bộ đo |
| 8 · Results | 40s | 6/6 metric + F1 theo lớp |
| 9 · Kết luận & Future Scope | 35s | Câu chốt + 4 hướng phát triển |

---

## Slide 1 — Title · 15 giây

"Em xin giới thiệu **LitReview Agent** — đề tài EDU-09, đội P-107. Đây là trợ lý literature review mà mọi nhận định đều truy ngược được đến paper gốc: AI làm phần việc lặp lại, con người giữ mọi quyết định. Trong 5 phút tới: bài toán, cách xây, và số liệu đo thật."

*(chuyển ý: "Trước hết, vấn đề không chỉ là tìm được bài báo.")*

## Slide 2 — Problem · 25 giây

"Một review nhỏ 20 bài báo tốn **10 đến 16 giờ** làm thủ công — theo ước lượng từng bước trong tài liệu dự án. Ba việc tốn nhất: tóm tắt 3–4 giờ, sàng lọc 2–3 giờ, soát citation 1–2 giờ. Nhưng cái đáng sợ hơn là 2 rủi ro: sàng lọc sai thì cả review xây trên nền sai; citation bịa thì phát hiện đúng lúc bảo vệ — rủi ro uy tín, không chỉ mất thời gian."

*(chuyển ý: "Nên chúng tôi không xây một chatbot viết hộ — mà là một workflow có kiểm soát.")*

## Slide 3 — Solution · 25 giây

"Một workflow thống nhất: tìm, sàng lọc, tóm tắt, hỏi đáp, draft, export. Ba nguyên tắc thiết kế: một là nguồn dữ liệu công khai — OpenAlex, chỉ metadata và abstract. Hai là human-in-the-loop: AI chỉ đề xuất, người quyết paper nào vào corpus, phê duyệt trước khi xuất. Ba là chuỗi bằng chứng: claim dẫn citation, citation trỏ evidence, evidence là **trích nguyên văn từ abstract** — không phải đoạn AI tự sinh. Nguyên tắc xuyên suốt: **không đủ căn cứ thì không trả lời**.

Và một chức năng nổi bật: tab **Kiểm tra gap** — trả lời câu hỏi "nghiên cứu còn thiếu gì". LLM đề xuất một giả thuyết dựa trên corpus, người định nghĩa tiêu chí và từ khóa tìm phản chứng, hệ thống tra OpenAlex và lưu lại toàn bộ chiến lược tìm kiếm; người duyệt từng bài trả về rồi mới kết luận được — hoặc **refuted** (đã có nghiên cứu tương tự), hoặc **bounded_gap**: không thấy phản chứng *trong phạm vi đã tìm* — không phải khẳng định "chưa ai nghiên cứu". Lỗi tìm kiếm, bài chưa duyệt hay corpus đổi đều chặn kết luận."

*(chuyển ý: "Kiến trúc gồm hai đường xử lý.")*

## Slide 4 — Architecture · 35 giây

"Kiến trúc ba tầng: React + Vite là workspace của người nghiên cứu; FastAPI phục vụ cả workflow có cấu trúc lẫn agent chat; dưới cùng là Services + SQLite WAL — nguồn persistence duy nhất, mọi query theo cặp session–paper. Đường chat đi theo ReAct với 10 tool — riêng node guardrail đứng trước mọi LLM call. LLM chạy cascade classify / generate / judge, có key rotation và fallback 3 lớp — hết quota thì fail-loudly. Chi tiết workflow từng bước ở slide sau, không lặp ở đây."

## Slide 5 — Workflow · 35 giây

"Nhìn theo vai trò: AI search và xếp hạng trong 1–2 giây; AI screening ~6 giây mỗi paper, trả 4 nhãn kèm reason và evidence; người bấm Include hoặc Exclude — bước quyết định; AI sinh summary, RAG, draft chỉ trên corpus đã xác nhận; người approve và export. Ba cái gate bảo vệ: claim không có nguồn thì **chặn Approve mã 422** — boundary test với 0, 1, 4 claims đều chặn đúng; corpus đổi hoặc draft sửa thì snapshot stale, export khóa; thiếu căn cứ thì hệ thống abstain tường minh."

*(chuyển ý: "Ranh giới giữa AI và con người là quyết định thiết kế quan trọng nhất.")*

*(điểm cuối: "Duyệt & Xuất là trang riêng — tạo draft, sửa claim, xác minh lại, phê duyệt rồi mới xuất DOCX; file chỉ đọc từ snapshot đã duyệt.")*
## Slide 6 — Technical · 35 giây

"LLM chỉ nhận các nhiệm vụ ngôn ngữ đo được: phân loại, tóm tắt 5 trường, hỏi đáp, viết draft. Còn bốn việc chúng tôi **không** giao cho LLM. Ranking là deterministic — TF-IDF, BM25, methodology, recency — 0 LLM call, chạy lại ra cùng số. Guardrail chặn prompt injection bằng regex ngay node đầu: 2.1 giây, 0 LLM call, 0 leak. Matrix và evidence verification chạy không cần model. Và model chấm điểm luôn khác model sinh bài — chống self-preference. Đây là lý do từng bước đo metric riêng được."

*(chuyển ý: "Tất cả những điều đó được đo bằng bộ eval 4 lớp.")*

## Slide 7 — Dataset · 35 giây

"Chúng tôi gán nhãn thật cho **53 paper**: 22 Relevant, 19 Not Relevant, 9 Partially, 3 Insufficient Evidence — bằng dual annotation kèm adjudication cho 9 case biên, đúng PRD 15.2. Trên tập này chạy 4 bộ đo: screening Macro-F1; output metrics trên LLM thật — faithfulness, traceability, abstention; E2E 8 kịch bản của PRD gồm cả 7 nhánh chặn tiêu cực; và 345 pytest với mock LLM — không tốn quota, chạy lại được. Toàn bộ raw results lưu trong `eval/results/`, giám khảo chạy lại theo hướng dẫn 10 phút."

*(chuyển ý: "Kết quả đây.")*

## Slide 8 — Results · 40 giây

"**Sáu trên sáu metric đạt target.** Macro-F1 **0.805** trên 53 paper — vượt target 0.80. Relevant 0.857, Not Relevant 0.927 — hai lớp quyết định chất lượng corpus. Partially chỉ 0.632 vì nhãn lớp này còn mỏng — 9/53 — và chúng tôi nói thẳng điều đó. So với run trước: 0.746 lên 0.805 nhờ prompt v2 boundary-calibrated. Faithfulness **1.0** — 23/23 trường khớp abstract. Traceability **1.0** — 6/6 claim resolve. Abstention 2/2. E2E **14/14**. 345/345 test. Load test 20 users: không lỗi 5xx. Mọi số đo trên LLM thật, không mock output.

**Băng cuối — khép mạch thời gian:** "Và để khép lại bài toán 13 giờ ở đầu bài: thành phần AI đo được — screening 6 giây/paper, hỏi đáp có citation, draft 1–2 phút — kịch bản 20 paper ước tính còn **45–75 phút** gồm cả thời gian duyệt của người, tiết kiệm ước tính 85–90%. Đây vẫn là ước tính, chốt khi pilot đo thời gian trước/sau."

*(chuyển ý: "Tất cả số liệu đó gói lại trong một câu kết luận.")*

## Slide 9 — Observability & Reliability · 30 giây

"Hai công cụ canh chừng hệ thống: Grafana Cloud theo dõi sức khỏe — số call LLM, lỗi, rate-limit, 5xx; LangSmith truy vết từng lần chạy AI — thấy agent chạy bao lâu, lỗi ở node nào, kể cả run lỗi PermissionDenied. Luồng xử lý sự cố: Grafana phát hiện bất thường, mở run trong LangSmith, sửa rồi chạy lại để xác nhận. Cần nói rõ: số trong ảnh là mẫu quan sát một ngày, chưa phải cam kết SLA."

*(chỉ vào 2 ảnh dashboard — ảnh thật từ Grafana Cloud và LangSmith ngày 10/12; chi tiết load test/fallback đã nói ở slide Kiến trúc.)*


## Slide 10 — Kết luận & Future Scope · 35 giây

"Nhóm không xây AI viết hộ literature review — mà là công cụ khiến người nghiên cứu **tin được từng citation** trong bản review của chính mình. Ba hướng phát triển tiếp theo, bám đúng feedback và khoảng trống hiện có: đọc sâu full-text PDF — evidence gắn với từng trang; cộng tác và phân vai duyệt trong workspace; và living review — theo dõi paper mới, cập nhật corpus có kiểm soát. Cảm ơn — em sẵn sàng cho câu hỏi."

---

## 3 câu trả lời Q&A cần thuộc (từ docs/pitch_and_qa.md)

1. **"Partially Relevant chỉ 0.632?"** → 0.805 đo trên 53 paper human-adjudicated; Partially là ranh giới phán đoán, support chỉ 9/53; AI nghiêng giữ paper cho người duyệt thay vì bỏ; đường nâng: human annotation 2-annotator.
2. **"Khác ChatGPT gì?"** → Evidence nguyên văn đã verify (không phải đoạn model tự sinh); Traceability 1.0, claim không resolve thì `unsupported` và **chặn Approve**; thiếu căn cứ thì abstain với 0 citation.
3. **"Ranking là độ tin cậy?"** → Không — deterministic, chỉ để sắp thứ tự đọc; độ tin cậy thuộc Screening + quyết định của người (invariant *Ranking ≠ Screening*).
