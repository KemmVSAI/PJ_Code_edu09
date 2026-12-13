# LitReview Agent — Product Feedback Collection

> Feedback thu thập 01–02/12/2026 từ 5 người dùng thật ngoài nhóm phát triển
> (sinh viên, học viên cao học, giáo viên — nhóm mục tiêu của sản phẩm).
> Người dùng trải nghiệm sản phẩm trên bản thật rồi trả lời bộ câu hỏi
> feedback chuẩn hóa (value_quantification.md mục 6.1); mỗi FB dưới đây là
> nguyên văn ý phản hồi, đối chiếu với trạng thái triển khai.
> Mỗi FB đối chiếu với trạng thái triển khai hiện tại — cột **Trạng thái**
> truy được code (file/thêm ngày). Bản tổng hợp "phản hồi → thay đổi" nằm ở
> [feedback_to_changes.md](feedback_to_changes.md).

**Tổng:** 19 hồ sơ phản hồi (5 pilot ẩn danh và 14 có định danh), 50 ý riêng biệt sau khi gộp trùng. Một ý có thể do nhiều người cùng báo.
**Product:** LitReview Agent
**Scope:** User Experience, AI Behavior, Research Workflow, Evidence Reliability, System Reliability.
**Phân bố đợt cũ FB-01–15:** 4 Critical · 8 High · 3 Medium. Đợt mới chưa gán mức đồng loạt; FB-29 được báo là nghiêm trọng.

**Cập nhật ngày 12/12/2026.** Có từ 14 đến 19 người khác nhau vì chưa thể đối chiếu 5 hồ sơ ẩn danh. Các bảng từ đợt trước giữ nguyên trạng thái lịch sử. Xem kết quả đối chiếu mới nhất ở cuối tài liệu.

## Danh sách 19 bản feedback theo người

Mỗi mã PH tương ứng một hồ sơ. Mỗi mã FB tương ứng một vấn đề hoặc đề xuất. Cột số ý tính cả các ý mà người khác cũng nêu.

| Bản feedback | Hồ sơ người | Các ý chi tiết | Số ý |
|---|---|---|---|
| PH-01 | U1 — học viên cao học | FB-01, FB-02, FB-07 | 3 |
| PH-02 | U2 — học viên cao học | FB-03, FB-04, FB-08 | 3 |
| PH-03 | U3 — sinh viên | FB-05, FB-06 | 2 |
| PH-04 | U4 — giáo viên | FB-09, FB-10, FB-13 | 3 |
| PH-05 | U5 — học viên cao học | FB-11, FB-12, FB-14, FB-15 | 4 |
| PH-06 | T110 — Nguyễn Ngọc Toàn (03405) | FB-16–17 | 2 |
| PH-07 | T138 — Nguyễn Minh Đạt (03582) | FB-18 | 1 |
| PH-08 | T019 — Lê Hiền Hiếu (03940) | FB-19–22 | 4 |
| PH-09 | T011 — Nguyễn Minh Phương (03997) | FB-23–24 | 2 |
| PH-10 | T059 — Mai Xuân Khang (03722) | FB-25–27 | 3 |
| PH-11 | T081 — Phạm Trấn Quốc (04113) | FB-28 | 1 |
| PH-12 | T091 — Trần Hoàng Phát (03536) | FB-29–33 | 5 |
| PH-13 | T082 — Nguyễn Văn Minh (04117) | FB-34–40 | 7 |
| PH-14 | T134 — Đỗ Hồng Vỹ (04107) | FB-41–42, FB-45 | 3 |
| PH-15 | T125 — Nguyễn Tấn Châu (03846) | FB-43–44 | 2 |
| PH-16 | T011 — Nguyễn Ánh Dương (04087) | FB-43 | 1 |
| PH-17 | T011 — Nguyễn Khắc Khánh (03472) | FB-44 | 1 |
| PH-18 | T024 — Nguyễn Thế Văn (0347) | FB-45–47 | 3 |
| PH-19 | T140 — Nguyễn Thanh Tùng (03446) | FB-31, FB-32, FB-34, FB-48–50 | 6 |
| **Tổng** | **19 hồ sơ** | **50 ý riêng biệt** | **56 lượt** |

## Chi tiết các ý góp ý
| Trạng thái | Số lượng | Ý chi tiết |
|---|---|---|
| ✅ Đã giải quyết (đến 04/12) | 9 | FB-01, 02, 08, 10, 12, 14, 15 + FB-11, 13 (có từ trước) |
| ✅ Có sẵn từ trước (đúng PRD) | 3 | FB-06, 07, 09 |
| 🟡 Một phần / còn hướng cải thiện | 2 | FB-03, FB-04 |
| ⏳ Chưa giải quyết | 1 | FB-05 |

---

### FB-01 — Comparison Matrix trống khi chưa tạo Summary

**Category:** UX / Workflow
**Priority:** High
**Trạng thái:** ✅ **Đã giải quyết (02/12)** — gộp tab "So sánh & Tóm tắt"

Khi mở Comparison Matrix, tôi chỉ thấy các cột nhưng không có dữ liệu nếu chưa tạo Summary cho các paper trước đó. Tôi phải tự nhận ra nguyên nhân, quay lại tab Summary, tạo summary cho từng paper rồi quay lại Matrix.

**Impact:** Quy trình bị gián đoạn, người dùng phải chuyển qua lại giữa các tab và khó hiểu tại sao Matrix không có dữ liệu.

**Expected improvement:** Cho phép tạo Summary trực tiếp từ Matrix, hiển thị trạng thái từng paper và có chức năng tạo hàng loạt Summary còn thiếu.

**Đã làm:** `CompareView` gộp Summary + Matrix cùng view (generate xong cell tự đầy); status bar báo "X/Y bài đã có tóm tắt — Ma trận đọc từ tóm tắt (còn Z thiếu)".

---

### FB-02 — Academic Search chưa cung cấp đủ thông tin để quyết định chọn paper

**Category:** UX / AI Assistance
**Priority:** High
**Trạng thái:** ✅ **Đã giải quyết (02/12)** — screen-on-demand

Kết quả tìm kiếm chủ yếu hiển thị title, abstract, venue và một số chỉ số. Tôi vẫn phải tự đọc abstract để đánh giá paper có phù hợp với Research Question hay không.

**Impact:** Tìm được nhiều paper nhưng vẫn tốn nhiều thời gian sàng lọc thủ công.

**Expected improvement:** Bổ sung AI suggestion ngay trên từng paper card, gồm Relevant / Not Relevant / Insufficient Evidence, lý do và bằng chứng từ abstract.

**Đã làm:** Nút "⚡ Đề xuất AI" trên card — tự Add vào session + screen 1 paper, hiện nhãn AI + lý do ngay dưới abstract. Quyết định cuối vẫn là nút Chọn/Loại (HITL).

---

### FB-03 — Người dùng phải hiểu quá nhiều tab và thứ tự xử lý

**Category:** Navigation / UX
**Priority:** High
**Trạng thái:** 🟡 **Đầy đủ chức năng (01–02/12)** — 6 tab + 1 trang → 4 tab; hướng tiếp: stepper

Các chức năng Search, Screening, Summary và Comparison Matrix nằm ở những tab khác nhau. Người mới phải tự hiểu chức năng nào cần chạy trước và dữ liệu từ tab này được sử dụng ở tab nào.

**Impact:** Tăng learning curve và dễ bỏ sót bước trong quy trình Literature Review.

**Expected improvement:** Liên kết các bước bằng trạng thái, nút điều hướng và thao tác trực tiếp; không bắt người dùng phải hiểu kiến trúc bên trong hệ thống.

**Đã làm:** 6 tab + 1 trang → 4 tab (Search → Screening → So sánh & Tóm tắt → Hỏi đáp); mỗi tab có hướng dẫn khi thiếu dữ liệu + nút điều hướng. Hướng tiếp theo (nếu làm): stepper dọc 1 trang với nút "Tiếp tục" có điều kiện.

---

### FB-04 — Academic Search và Smart Screening dễ gây cảm giác trùng chức năng

**Category:** UX / Workflow
**Priority:** Medium
**Trạng thái:** 🟡 **Giải quyết một phần (02/12)**

Cả hai khu vực đều liên quan đến việc tìm và đánh giá paper. Người dùng có thể không hiểu khi nào nên sử dụng Search, khi nào nên chuyển sang Screening.

**Impact:** Gây nhầm lẫn về vai trò của từng tab và tạo thêm thao tác không cần thiết.

**Expected improvement:** Phân biệt rõ Search là tìm paper và đánh giá sơ bộ; Screening là quản lý quyết định Include / Exclude / Maybe trên toàn bộ tập paper.

**Đã làm:** "⚡ Đề xuất AI" trên search card = đánh giá sơ bộ tại chỗ; tab Screening giữ vai trò quản lý quyết định toàn tập (batch + bảng tổng quan). Phân biệt được ghi trong README luồng demo. Có thể cải thiện thêm: ghi chú ngắn trong UI 2 tab nói rõ vai trò.

---

### FB-05 — Search relevance score chưa đủ giải thích mức độ phù hợp

**Category:** AI Quality / Search
**Priority:** High
**Trạng thái:** ⏳ **Chưa giải quyết** — ứng viên cải thiện tiếp

Một paper có thể có relevance score cao, venue tốt hoặc citation count lớn nhưng chưa chắc phù hợp với Research Question. Các chỉ số hiện có chưa giải thích đầy đủ tại sao paper được xếp hạng cao.

**Impact:** Người dùng có thể tin vào thứ hạng mà không hiểu mức độ phù hợp thực tế.

**Expected improvement:** Cung cấp lý do xếp hạng, các khía cạnh phù hợp và evidence excerpt; phân biệt relevance với chất lượng khoa học của paper.

**Ghi chú:** Hiện có tooltip "relevance là điểm OpenAlex cho query — chỉ dùng sắp xếp nội bộ (FR-RAG-09), không phải độ tin cậy". Cách giải quyết tự nhiên nhất: nút "⚡ Đề xuất AI" (FB-02) cho lý do theo Research Question — đã bao phủ phần lớn nhu cầu; phần còn lại (giải thích từng khía cạnh của score) có thể defer vì score là của OpenAlex, mình không kiểm soát công thức.

---

### FB-06 — AI Screening có thể thiếu bằng chứng để đưa ra quyết định

**Category:** AI Quality / Screening
**Priority:** High
**Trạng thái:** ✅ **Có sẵn từ trước (đúng PRD FR-SCRN)**

Abstract của một số paper không cung cấp đủ thông tin về methodology, dataset hoặc kết quả. Nếu AI vẫn đưa ra quyết định chắc chắn, người dùng khó biết đâu là kết luận có căn cứ và đâu là suy đoán.

**Impact:** Có nguy cơ loại nhầm paper phù hợp hoặc đưa paper không phù hợp vào tập nghiên cứu.

**Expected improvement:** Hỗ trợ Insufficient Evidence, giải thích phần thông tin còn thiếu và để người dùng quyết định cuối cùng.

**Có sẵn:** Nhãn thứ 4 `Insufficient Evidence` (metadata-only → abstain, không đoán); reason + evidence verbatim; Accept bị chặn 422 với Insufficient Evidence; quyết định cuối thuộc user.

---

### FB-07 — Summary cần thể hiện rõ nguồn gốc của từng thông tin

**Category:** AI Quality / Evidence
**Priority:** Critical
**Trạng thái:** ✅ **Có sẵn từ trước (đúng PRD FR-SUMM)**

Paper Summary gồm Research Objective, Methodology, Dataset, Results và Limitations. Tuy nhiên, người dùng cần biết từng thông tin được trích từ đâu trong abstract hoặc metadata, thay vì chỉ nhận một đoạn nội dung do AI tạo.

**Impact:** Khó kiểm tra tính chính xác và khó sử dụng Summary làm căn cứ cho Literature Review.

**Expected improvement:** Mỗi trường Summary cần có provenance, evidence và trạng thái xác minh; không tự điền thông tin khi paper không cung cấp.

**Có sẵn:** Provenance từng trường ("abstract" hoặc metadata cụ thể), `not_mentioned` khi thiếu (không suy diễn), user sửa/duyệt từng trường + persist.

---

### FB-08 — Q&A có nhiều cách tương tác nhưng chưa thật sự thống nhất

**Category:** UX / Research Chat
**Priority:** Medium
**Trạng thái:** ✅ **Đã giải quyết (02/12)** — hợp nhất giao diện, agent tự routing

Việc tách Verbatim Evidence và Synthesis Assistant thành hai chế độ khiến người dùng phải hiểu loại câu hỏi nào thuộc chế độ nào.

**Impact:** Tăng độ phức tạp của Research Chat và làm trải nghiệm hội thoại thiếu tự nhiên.

**Expected improvement:** Một giao diện chat thống nhất, Agent tự chọn truy xuất bằng chứng hoặc tổng hợp nhiều paper tùy theo câu hỏi.

**Đã làm:** QaView — 1 ô chat duy nhất; reason prompt dạy agent 3 nhánh (cụ thể → evidence verbatim + citation / tổng hợp → tổng hợp có citation / thiếu căn cứ → abstain). 2 workflow backend giữ nguyên.

---

### FB-09 — Q&A cần phân biệt kiến thức trong corpus và paper tìm được bên ngoài

**Category:** AI Quality / RAG
**Priority:** Critical
**Trạng thái:** ✅ **Đầy đủ (02/12)**

Khi hỏi về nghiên cứu, người dùng cần biết câu trả lời dựa trên những paper đã được Include trong session hay dựa trên paper mới tìm từ OpenAlex.

**Impact:** Có nguy cơ nhầm lẫn giữa bằng chứng đã được xác nhận và tài liệu chưa qua screening.

**Expected improvement:** Phân biệt rõ Confirmed Corpus và External Discovery; paper mới tìm được không được tự động trở thành bằng chứng của corpus.

**Có sẵn:** `search_knowledge` chỉ truy vấn Confirmed Corpus (citation từ chunk đã duyệt); `search_openalex` trả danh sách paper mới + hướng dẫn Add to session qua Academic Search — paper mới **không tự** vào corpus, phải qua Screening + Include.

---

### FB-10 — Citation xuất hiện không đồng nghĩa với claim đã được chứng minh

**Category:** Evidence Reliability
**Priority:** Critical
**Trạng thái:** ✅ **Đã giải quyết (04/12)** — NLI check evidence↔claim trên từng claim

Một câu trả lời có thể chứa citation hợp lệ nhưng nội dung được trích dẫn chưa chắc hỗ trợ cho claim tương ứng.

**Impact:** Người dùng có thể sử dụng các nhận định không có đủ bằng chứng trong Literature Review.

**Expected improvement:** Kiểm tra citation tồn tại, thuộc đúng paper và evidence thực sự hỗ trợ claim; nếu không đủ căn cứ, Agent phải cảnh báo hoặc từ chối kết luận.

**Đã làm:** (1) Có sẵn từ trước — citation_rules cấm bịa chunk_id; claim resolve về paper_id + chunk; claim `unsupported` **chặn Approve + Export** (FR-APR-09). (2) Mới 04/12 — **NLI check LLM-judge** (model judge ≠ generate) đánh giá từng claim: evidence chỉ liên quan yếu → hạ `partially_supported`; mâu thuẫn → `unsupported`; lý do hiển thị `nli_note` dưới claim trên UI. Commit `1d7aab2`.

---

### FB-11 — Agent cần xử lý tốt câu hỏi tiếp nối trong hội thoại

**Category:** AI Behavior / Multi-turn
**Priority:** High
**Trạng thái:** ✅ **Có sẵn từ trước**

Khi người dùng hỏi tiếp bằng những cụm như "bài báo đó", "phương pháp này" hoặc "so sánh với bài trước", Agent cần giữ đúng ngữ cảnh paper và chủ đề đang thảo luận.

**Impact:** Người dùng phải nhắc lại thông tin và hội thoại mất tính liên tục.

**Expected improvement:** Duy trì context theo session và giải quyết tham chiếu giữa các lượt hội thoại.

**Có sẵn:** `prev_query` trong state + code-based pronoun rewrite trong `search_knowledge` ("its contributions" + prev → "Corrective RAG contributions"); multi-turn qua checkpointer theo session.

---

### FB-12 — AI cần giải thích khi không thể tìm được câu trả lời

**Category:** AI Quality / Error Handling
**Priority:** High
**Trạng thái:** ✅ **Đã giải quyết (có từ trước, tăng cường 02/12)**

Khi corpus không có paper phù hợp hoặc bằng chứng không đủ, người dùng cần biết nguyên nhân thay vì nhận câu trả lời chung chung hoặc một kết luận thiếu căn cứ.

**Impact:** Giảm độ tin cậy của AI và khiến người dùng không biết nên bổ sung paper hay thay đổi câu hỏi.

**Expected improvement:** Phân biệt rõ sufficient, insufficient và no_matching; nêu lý do và gợi ý bước tiếp theo phù hợp.

**Có sẵn:** 3 `answer_status` (sufficient/insufficient/no_matching) + `NO_DIRECT_MATCH` trả chunks gần nhất kèm nhãn "corpus không nói trực tiếp về X"; reason prompt dạy agent nêu giới hạn thay vì bịa.

---

### FB-13 — Draft và Export cần bảo vệ nội dung đã được người dùng chỉnh sửa

**Category:** Workflow / Human-in-the-loop
**Priority:** Critical
**Trạng thái:** ✅ **Có sẵn từ trước (đúng PRD FR-APR)**

Người dùng cần có quyền chỉnh sửa nội dung do AI tạo và kiểm tra trước khi xuất DOCX. Việc generate lại không được âm thầm ghi đè nội dung đã chỉnh sửa hoặc phê duyệt.

**Impact:** Có thể mất công sức biên tập và tạo ra bản Literature Review chưa được kiểm tra.

**Expected improvement:** Có approval gate, lưu trạng thái phê duyệt, bảo vệ nội dung đã chỉnh sửa và tạo approval snapshot trước khi export.

**Có sẵn:** Edit content + Save (hash tính lại, status về Pending Review); Approval Snapshot bất biến (content + matrix + claims + hash); Export chặn nếu hash/corpus_version không khớp; claim unsupported chặn Approve; snapshot Stale khi corpus đổi.

---

### FB-14 — Lỗi AI và lỗi tìm kiếm chưa nên bị hiển thị như kết quả bình thường

**Category:** Reliability / Error Handling
**Priority:** High
**Trạng thái:** ✅ **Đã giải quyết (01–02/12)**

OpenAlex có thể timeout, LLM có thể trả về dữ liệu sai schema, model có thể không phản hồi hoặc rate limit. Người dùng cần biết thao tác đã thất bại hay chưa hoàn thành.

**Impact:** Dễ hiểu nhầm kết quả không đầy đủ là kết quả hoàn chỉnh; một số lỗi có thể làm gián đoạn cả phiên nghiên cứu.

**Expected improvement:** Có trạng thái Loading, Failed, Partial Result, Retry; xử lý timeout, fallback và lỗi model một cách rõ ràng.

**Đã làm:** `classification_status`/`summary_status` = failed/timeout tách nhãn nghiệp vụ; FE Loading skeleton + Retry nút; 429 hiện Retry-After; global 500 handler JSON + trace_id; key rotation 429/402 tự chuyển key.

---

### FB-15 — Thiếu khả năng theo dõi và kiểm tra hoạt động bên trong AI Agent

**Category:** Observability / Reliability
**Priority:** Medium
**Trạng thái:** ✅ **Đã giải quyết (02/12)** — mentor requirement

Khi Agent trả lời sai hoặc một bước xử lý thất bại, người phát triển khó xác định Agent đã gọi tool nào, sử dụng model gì, prompt/response ra sao và mất bao lâu. Log stdout thông thường không đủ thuận tiện để truy vết sau khi ứng dụng restart.

**Impact:** Khó debug, khó đánh giá chất lượng AI và khó xác định nguyên nhân của lỗi trong các workflow phức tạp.

**Expected improvement:** Bổ sung LLM tracing, application metrics, persistent tool logs, dashboard và load testing; theo dõi latency, token usage, error rate và rate-limit hits.

**Đã làm:** Prometheus `/metrics` (request + `llm_calls_total`/`llm_errors_total`/`llm_latency_seconds`/`rate_limit_hits_total`); Grafana + Jaeger (docker-compose, provisioned); LangSmith env-only (trace prompt/response/tokens); global 500 handler + trace_id; load test locust 20 users (207 req, 0 lỗi 5xx, p50 5ms). Chi tiết: [gate-3.md](gate-3.md) mục 4.1.

## Phản hồi bổ sung 03–10/12/2026

Nguồn đầy đủ, gồm bối cảnh, lời khen và ghi chú tương tác: [9 bản phản hồi](feedback_2026-12-03_10.md). Mỗi mã dưới đây là một vấn đề/đề xuất; phản ánh cùng chủ đề ở phiên khác được giữ riêng để truy vết, không đồng nghĩa với lỗi độc lập. Không đếm lời khen hoặc lời nhờ upvote thành mã FB.

| Người | Họ tên | Mã | Thời gian theo nguồn | FB |
|---|---|---|---|---|
| T110 | Nguyễn Ngọc Toàn | 03405 | 03/12/2026 19:05 | FB-16–17 |
| T138 | Nguyễn Minh Đạt | 03582 | 03/12/2026 20:34 | FB-18 |
| T019 | Lê Hiền Hiếu | 03940 | 03/12/2026 20:43 | FB-19–22 |
| T011 | Nguyễn Minh Phương | 03997 | 07/12/2026 15:36 | FB-23–24 |
| T059 | Mai Xuân Khang | 03722 | 08/12/2026 00:42 | FB-25–27 |
| T081 | Phạm Trấn Quốc | 04113 | 08/12/2026 03:23 | FB-28 |
| T091 | Trần Hoàng Phát | 03536 | 09/12/2026 01:49 | FB-29–33 |
| T082 | Nguyễn Văn Minh | 04117 | 09/12/2026 22:11 | FB-34–40 |
| T134 | Đỗ Hồng Vỹ | 04107 | 10/12/2026 01:14 | FB-41–42 |

Các tham chiếu # bên dưới thuộc mục 5 của [nhật ký thay đổi](feedback_to_changes.md). Trạng thái là đối chiếu tài liệu, chưa phải kết quả kiểm thử code hoặc xác nhận đã sửa. Các phản hồi mới trái với trạng thái cũ cần được tái kiểm tra.

| Mã | Người | Vấn đề / đề xuất | Đối chiếu hồ sơ |
|---|---|---|---|
| FB-16 | T110 | Khung tổng hợp chỉ hiện chữ mờ LITERATURE REVIEW dù đã có 4 claims; cần hiển thị bản nháp/trạng thái rõ ràng. | Chưa đối chiếu triển khai. |
| FB-17 | T110 | AI sinh claim phủ định tuyệt đối về khả năng giải thích mô hình, tự bị unsupported làm kẹt draft; tránh sinh hoặc xử lý riêng gap note. | #26 đã ghi thay đổi; chưa kiểm thử lại. |
| FB-18 | T138 | Chọn Medicine, bỏ RAGAs nhưng tab So sánh vẫn giữ RAGAs, gây Paper not in Confirmed Corpus; tự chọn bài hợp lệ đầu tiên. | #21 đã ghi thay đổi; chưa kiểm thử lại. |
| FB-19 | T019 | Chưa hiểu ý nghĩa các bước và giá trị so với Perplexity; cần làm rõ onboarding/lợi thế sản phẩm. | Liên quan FB-03/04. |
| FB-20 | T019 | Không sửa lỗi gausia thành gaussian; bổ sung fuzzy search. | Chưa đối chiếu triển khai. |
| FB-21 | T019 | newest papers / bài mới nhất chưa tự sắp xếp theo thời gian. | #30 đã ghi thay đổi; chưa kiểm thử lại. |
| FB-22 | T019 | Q&A hiểu sai ý định research gap, trả lời chưa sát hướng nghiên cứu mới. | Liên quan FB-08/12. |
| FB-23 | T011 | Trang trước đăng nhập thiếu trực quan; thêm bảng sàng lọc mẫu kèm lý do giữ/loại. | Chưa đối chiếu triển khai. |
| FB-24 | T011 | Hiển thị tiêu chí lọc ngay trên bảng sàng lọc để đối chiếu tính nhất quán. | Chưa đối chiếu triển khai. |
| FB-25 | T059 | Hỏi bài Cân nhắc lại báo chỉ mục không khả dụng; cần phân biệt chưa Chấp nhận với lỗi truy xuất. | Liên quan FB-09/12. |
| FB-26 | T059 | Claim [P1] có căn cứ trong abstract vẫn bị unsupported. | Cần tái kiểm tra FB-10. |
| FB-27 | T059 | Evidence chỉ hiện mã nội bộ; cần bấm [P1] để tới câu bằng chứng trong abstract. | Liên quan FB-07/10. |
| FB-28 | T081 | Quên mật khẩu là trang tạm không có email/liên hệ; cần form gửi link đặt lại và thông tin hỗ trợ. | Chưa đối chiếu triển khai. |
| FB-29 | T091 | Sửa thành số liệu bịa 99.9% AUROC across 500 hospitals globally... và [P99] vẫn Verified/Supported, cho Approve/Export. | Nghiêm trọng theo người thử; tái kiểm tra FB-10/13 và kiểm tra số liệu/citation trước mở khóa. |
| FB-30 | T091 | 2/3 summary failed nhưng banner báo 3/3 đã có tóm tắt. | Cần tái kiểm tra FB-01/14. |
| FB-31 | T091 | Evidence passage lặp tóm tắt tiếng Việt thay vì câu gốc. | Cần tái kiểm tra FB-07/10 và #25. |
| FB-32 | T091 | Corpus Q&A lộ dòng debug tool trace trong analysis. | Chưa đối chiếu triển khai. |
| FB-33 | T091 | Ở 375x812, Claims · 3 đè lên Literature Review Synthesis. | Chưa đối chiếu triển khai. |
| FB-34 | T082 | API 403 ngắt quãng ở Screening (3/8 bài), RAG và tạo draft, thử lại thành công; cần thông báo thân thiện và Retry một chạm. | Cần tái kiểm tra FB-14. |
| FB-35 | T082 | Cả 4 claim có [P1] và bằng chứng vẫn unsupported; xóa hết dẫn đến DOCX có 0 claim xác minh. | Liên quan FB-10/26; giữ riêng vì khác phiên thử. |
| FB-36 | T082 | UI chỉ có xóa claim, thiếu chỉnh sửa. | #29 đã ghi có editor nhưng phản hồi 09/12 vẫn gặp; cần kiểm tra bản triển khai. |
| FB-37 | T082 | Hỏi cỡ mẫu/thực nghiệm trên 7 bài nhưng RAG trả không có bằng chứng. | Cần kiểm tra độ phủ retrieval, liên quan FB-12. |
| FB-38 | T082 | compare studies chỉ tổng hợp 1/7 bài. | Cần kiểm tra tổng hợp đa nguồn, liên quan FB-08. |
| FB-39 | T082 | Người thử ghi một bài hiển thị năm 2026. | Chưa đủ căn cứ kết luận sai; cần paper/DOI và năm nguồn để đối chiếu. |
| FB-40 | T082 | API export trả JSON base64; đề xuất trả file DOCX tải trực tiếp. | Chưa đối chiếu triển khai. |
| FB-41 | T134 | Bổ sung tùy chọn trích dẫn IEEE, APA, BibTeX khi xuất DOCX. | Chưa đối chiếu triển khai. |
| FB-42 | T134 | Phân biệt dữ liệu trích từ Abstract hay Full-text. | Liên quan FB-07; chưa xác nhận đáp ứng. |

## Đối chiếu ngày 12/12/2026

Tệp gửi bổ sung có 8 đoạn từ 7 người. T082 đã có PH-13. Hai đoạn của T134 cùng thuộc PH-14. Hai người mang mã T011 trong tệp mới có tên và số định danh khác nhau, cũng khác PH-09. Đã gộp báo cáo trùng nội dung theo vấn đề, giữ nguyên số định danh như trong tệp.

| Mã | Hồ sơ | Phản hồi và kết quả đối chiếu tại repo |
|---|---|---|
| FB-43 | PH-15, PH-16 | Với truy vấn “chest x-ray report generation”, chọn 2025–2020 từng trả về 0 bài. Giao diện hiện lỗi dưới năm đến, khóa tìm kiếm và giữ kết quả cũ. Đảo năm giữ tác giả và chủ đề. API từ chối khoảng đảo. |
| FB-44 | PH-15, PH-17 | Bài MIRAGE lỗi dịch lần đầu. Đã đổi nhãn thành “Dịch tiêu đề và tóm tắt”, chỉ gửi hai trường, có trạng thái chờ và thử lại ngay trên bài. Yêu cầu mô hình giữ thuật ngữ tiếng Anh và chữ viết tắt khi xuất hiện lần đầu. Cách diễn đạt còn phụ thuộc mô hình. |
| FB-45 | PH-14, PH-18 | 429 khi tìm “large language model safety” lộ URL và địa chỉ liên hệ. Đã ẩn chi tiết HTTP, thử lại có giãn cách và lưu từng truy vấn kèm bộ lọc trong bộ nhớ tối đa 2 giờ. Chưa chuyển nguồn tự động sang Crossref hoặc Semantic Scholar vì quy trình thêm bài sử dụng mã OpenAlex. |
| FB-46 | PH-18 | Ctrl+A trong ô tìm kiếm học thuật. Xử lý trực tiếp cả Ctrl+A và Cmd+A. Đã thử thay thế chuỗi cũ bằng bàn phím trên Chromium. |
| FB-47 | PH-18 | Người dùng lo ngại dữ liệu tìm kiếm được gửi ra nước ngoài. Client gọi API của dự án, backend gọi OpenAlex. Đã ghi chú tại ô tìm kiếm. Đánh giá pháp lý và luồng dữ liệu của từng môi trường triển khai cần rà soát riêng. |
| FB-48 | PH-19 | Bài thiếu abstract có thể hưởng trọng số phương pháp. Điểm tổng không còn nhận phần bù này. Không mặc định bài ít trích dẫn là kém liên quan. |
| FB-49 | PH-19 | Kéo thanh trọng số và chọn bài nhanh gây 429. Gom cập nhật xếp hạng trong 350 ms, gom tối đa 10 bài cùng phiên trong 400 ms, tách hạn mức duyệt thủ công khỏi sàng lọc AI. |
| FB-50 | PH-19 | Một số câu trả lời thiếu nguồn. Yêu cầu giữ mã đoạn trích từ công cụ, lọc mã không có trong kết quả và thông báo khi không có trích dẫn. Không tự gán bài đã truy xuất làm nguồn cho câu trả lời. |

### Ý đã có được kiểm tra lại

- **FB-31, FB-32** — Khung bằng chứng chỉ hiển thị câu nguyên văn đã đối chiếu với abstract. Bản tóm tắt cũ không có câu gốc cần tạo lại để bổ sung. Đã sửa thứ tự nhận nhãn tiến độ Q&A và bỏ bộ đếm chờ.
- **FB-34** — Ẩn lỗi kỹ thuật từ mô hình, thêm thử lại cạnh lỗi tạo bản nháp. Sàng lọc và chat đã có thao tác thử lại. Chưa đo tỷ lệ lỗi nhà cung cấp trên môi trường thật.
- **FB-35, FB-36** — Repo có trình sửa và kiểm chứng lại luận điểm. Đã đưa abstract vào đầu vào tổng hợp, loại diễn giải khỏi bằng chứng nguyên văn và chặn duyệt khi xóa hết luận điểm. Chỉ có mã [P1] chưa đủ để xác minh một phát biểu.
- **FB-37, FB-38** — Lọc từ dừng tiếng Việt có dấu, đối chiếu số ít và số nhiều tiếng Anh, mở rộng từ khóa cỡ mẫu và thực nghiệm, ưu tiên nhiều nghiên cứu trong tối đa 10 đoạn. Thử lại một lần nếu yêu cầu so sánh chỉ sinh luận điểm từ một nguồn trong khi có nhiều abstract. Chưa có corpus gốc của T082 để đo lại.
- **FB-39** — Tệp mới kết thúc ở “năm 20”. Giữ bản ghi cũ, cần DOI hoặc mã bài để xác minh.
- **FB-41, FB-42** — Chọn APA 7, IEEE hoặc BibTeX cho danh mục tham khảo DOCX. Giữ nguyên nội dung đã duyệt. Ma trận ghi nguồn từng bài, tài liệu nêu phạm vi abstract và metadata. Không đọc toàn văn.
