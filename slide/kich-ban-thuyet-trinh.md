# Kịch bản thuyết trình — LitReview Agent

**Thời lượng gợi ý:** 7–9 phút, 10 slide

**Người trình bày:** Lê Sỹ Long Nhật

**Mục tiêu:** giải thích sản phẩm là gì, xem một luồng dùng thử, đánh giá tính ứng dụng và nói rõ giới hạn hiện tại.

> Khi trình chiếu: dùng `←` / `→` hoặc `Space` để chuyển slide. Ở slide 4, nhấn mạnh kết quả là dữ liệu mock; không gọi đó là kết quả tìm kiếm thật. Các số thời gian trong slide 2 và 8 là ước lượng trong tài liệu dự án, chưa phải kết quả pilot.

---

## Slide 1 — Mở đầu · 30 giây

“Em xin giới thiệu LitReview Agent, một trợ lý hỗ trợ làm tổng quan tài liệu. Ý tưởng cốt lõi là giảm các thao tác lặp lại như tìm, ghi chú và đối chiếu bài báo, nhưng vẫn để người nghiên cứu kiểm tra nguồn và quyết định nội dung cuối cùng. Em sẽ đi từ bài toán, xem một lần chạy thử, rồi đánh giá sản phẩm hữu ích đến đâu và còn thiếu gì.”

**Chuyển ý:** “Trước hết, vấn đề mà sản phẩm muốn xử lý không chỉ là tìm được bài báo.”

## Slide 2 — Bài toán · 45 giây

“Với một review nhỏ khoảng 20 bài, người nghiên cứu phải tìm bài, đọc abstract, ghi lại phương pháp và kết quả, so sánh các nghiên cứu rồi kiểm tra từng citation. Tài liệu dự án ước tính quy trình này tốn 10 đến 16 giờ. Đây là ước lượng theo từng bước công việc, chưa phải số liệu khảo sát người dùng. Phần tốn công và dễ sai là lặp đi lặp lại giữa nhiều nguồn và khó truy lại một nhận định đến đúng paper.”

**Chuyển ý:** “LitReview Agent gom các bước đó thành một luồng có thể rà soát.”

## Slide 3 — Sản phẩm là gì? · 50 giây

“Người dùng bắt đầu bằng câu hỏi nghiên cứu. Hệ thống tìm metadata và abstract qua OpenAlex, xếp hạng paper để ưu tiên, sau đó AI đề xuất kết quả sàng lọc cùng lý do và evidence. Người dùng chọn paper nào được đưa vào corpus. Từ corpus đó, sản phẩm hỗ trợ tóm tắt, hỏi đáp, bảng so sánh và bản nháp. Bản nháp phải được người dùng duyệt trước khi xuất DOCX. Vì vậy đây là workflow nghiên cứu có AI hỗ trợ, không phải chatbot tự viết một bài hoàn chỉnh.”

**Chuyển ý:** “Em đã thử trực tiếp phần đầu của luồng này.”

## Slide 4 — Dùng thử · 1 phút 20 giây

“Em chạy backend cục bộ trong môi trường mock để tránh phụ thuộc API key và không gửi dữ liệu ra ngoài. Em đăng ký một tài khoản demo, tạo session với câu hỏi về retrieval augmented generation và hallucination, rồi tìm ba kết quả. API trả về thành công; ví dụ paper đầu tiên là *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks* — mã mẫu `W10000001`, năm 2021. Hai kết quả còn lại cũng là dữ liệu mô phỏng. Vì vậy thao tác này xác nhận luồng đăng nhập, tạo session và tìm kiếm hoạt động trong môi trường mock; nó không chứng minh chất lượng search live.”

“Khi demo trước lớp, em có thể mở giao diện, đăng ký tài khoản mới, tạo session và nhập cùng câu hỏi. Nếu chỉ dùng môi trường mock, cần chỉ rõ banner/dữ liệu mẫu. Muốn demo kết quả live và các chức năng LLM thì phải cấu hình OpenAlex live, API key và backend/frontend đang chạy.”

**Chuyển ý:** “Sau khi có paper, giá trị của sản phẩm nằm ở các đầu ra có thể truy ngược.”

## Slide 5 — Đầu ra có thể kiểm tra · 45 giây

“Thứ nhất, summary được chia thành năm trường để dễ đối chiếu; trường nào không có trong abstract thì nên ghi là chưa được đề cập. Thứ hai, người dùng hỏi đáp trên corpus đã xác nhận và xem citation/evidence. Nếu corpus không có căn cứ, hệ thống được thiết kế để báo thiếu evidence thay vì tự điền kiến thức ngoài. Thứ ba, người dùng tạo comparison matrix và draft, chỉnh sửa rồi approve. Khi claim thiếu nguồn, approval gate có thể chặn xuất.”

## Slide 6 — Vai trò con người · 40 giây

“AI đề xuất nhãn và tổng hợp thông tin. Con người quyết định paper nào được giữ, sửa nội dung và phê duyệt bản cuối. Cách chia vai này quan trọng vì screening sai có thể làm lệch toàn bộ review. Em xem hệ thống như công cụ tăng tốc và truy vết, không thay thế đọc phản biện, phương pháp nghiên cứu hay trách nhiệm tác giả.”

## Slide 7 — Kết quả đánh giá · 55 giây

“Repo ghi nhận screening Macro-F1 là 0,746 trên 15 paper, thấp hơn mục tiêu 0,80; đây là phần cần cải thiện, và nhãn tham chiếu còn heuristic. Summary faithfulness đạt 23 trên 23 trường đối chiếu trong 6 paper; citation traceability đạt 6 trên 6 claim; các kịch bản E2E đạt 14 trên 14. Kiểm tra RAG abstention mới có 2 kịch bản. Các số này là đánh giá nội bộ với mẫu nhỏ, không đại diện cho mọi lĩnh vực hay một thử nghiệm độc lập với người dùng.”

**Chuyển ý:** “Vậy trong thực tế, ai nên dùng và cho loại công việc nào?”

## Slide 8 — Tính ứng dụng · 55 giây

“Phù hợp nhất là sinh viên, học viên cao học hoặc nhóm nghiên cứu đang khảo sát tài liệu ban đầu, cần chuẩn hóa ghi chú cho vài chục paper và tạo một bản nháp để tiếp tục viết. Tài liệu dự án ước tính một review 20 bài có thể rút từ 10–16 giờ xuống khoảng 45–75 phút, nhưng phần thời gian người duyệt vẫn là ước lượng và chưa được kiểm chứng bằng pilot. Vì vậy em trình bày đây là tiềm năng cần đo, không phải cam kết tiết kiệm cho mọi người.”

## Slide 9 — Giới hạn · 50 giây

“MVP hiện dùng OpenAlex và dữ liệu metadata/abstract; chưa đọc toàn văn PDF, bảng hay hình. Độ bao phủ tìm kiếm phụ thuộc nguồn và chủ đề. Sản phẩm chưa thay thế systematic review protocol hoặc giúp kết luận research gap cho cả lĩnh vực. Theo Gate 3, hiện chưa có URL production và pilot với ít nhất năm người dùng thật chưa được chạy. Trước khi triển khai rộng, cần kiểm tra với đề tài thực và người dùng mục tiêu.”

## Slide 10 — Kết luận và đề xuất · 40 giây

“Tóm lại, LitReview Agent là trợ lý cho phần việc lặp lại của literature review: tìm, sàng lọc, tóm tắt, truy evidence và chuẩn bị draft. Tính ứng dụng rõ nhất là giai đoạn khảo sát tài liệu ban đầu ở quy mô nhỏ đến vừa, với người nghiên cứu vẫn kiểm soát quyết định. Bước tiếp theo nên là pilot có kiểm soát với ít nhất năm người dùng: đo thời gian thực, tỷ lệ phải sửa screening, độ đúng citation và mức độ tin cậy. Từ đó mới quyết định mở rộng hoặc tập trung cải thiện chất lượng.”

**Câu hỏi kết:** “Nếu dùng thử với đề tài của thầy/cô hoặc các bạn, bước nào trong quy trình hiện tại gây mất thời gian nhất?”

---

## Checklist demo trực tiếp

1. Mở giao diện và đăng nhập/đăng ký tài khoản demo.
2. Tạo research session với câu hỏi: `How can retrieval augmented generation reduce hallucination in scientific QA?`
3. Tìm kiếm: `retrieval augmented generation hallucination`.
4. Nếu chạy `OPENALEX_MOCK=true`, nói rõ dữ liệu mẫu và không trình bày các paper như kết quả live.
5. Chọn paper vào working set, cho xem xếp hạng và luồng sàng lọc nếu LLM đã cấu hình.
6. Chỉ demo summary/RAG/draft/export khi backend đã có key và corpus phù hợp; kiểm tra evidence/citation trước khi trình bày.
7. Khi demo lỗi/quota hết, quay lại slide 7 và nói đúng trạng thái: các metric trong repo là kết quả eval đã ghi, còn thao tác live của buổi trình bày chưa chạy được.

## Nguồn nội bộ để đối chiếu trước buổi trình bày

- [README.md](../README.md) — quy trình sử dụng và cấu hình.
- [docs/brief.md](../docs/brief.md), [docs/prd.md](../docs/prd.md) — bài toán, scope và non-goals.
- [docs/value_quantification.md](../docs/value_quantification.md) — ước lượng thời gian và ứng dụng.
- [docs/gate-3.md](../docs/gate-3.md) — metric, trạng thái deploy và pilot.
- [eval/results/](../eval/results/) — kết quả eval chi tiết.
