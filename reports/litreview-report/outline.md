# LitReview Agent — Báo cáo bám sát repo

Cập nhật 10/12/2026. 24 slide HTML, bản code 4095adb. Giữ bảng so sánh thị trường, bổ sung giao diện thật và chức năng Kiểm tra gap.

## Cấu trúc

| Slide | Chủ đề | Thông điệp |
|---|---|---|
| 1 | LitReview Agent | LitReview Agent. |
| 2 | Mục tiêu của repo | Mục tiêu: từ câu hỏi đến bản nháp có nguồn |
| 3 | Nhu cầu: quy mô tài liệu | 3,53 triệu công bố khoa học–kỹ thuật trong 2024 |
| 4 | Nhu cầu: công sức review | Ba công việc gần sản phẩm đã tốn hơn 41 giờ |
| 5 | Bằng chứng cho hướng giải pháp | Hỗ trợ sàng lọc đã có bằng chứng về giảm công |
| 6 | Nhu cầu: kiểm chứng AI | Trích dẫn AI cần được đối chiếu với nguồn thật |
| 7 | Bài toán | Những vướng mắc người thử đã gặp |
| 8 | Solution | Từ kết quả tìm kiếm đến tập bài đã chọn |
| 9 | Quy trình | 5 tab nghiên cứu, một trang Duyệt & Xuất |
| 10 | Kiểm tra gap | Kiểm tra gap có giới hạn và dấu vết tìm kiếm |
| 11 | So sánh thị trường | So sánh theo công việc người dùng cần làm |
| 12 | Định vị sản phẩm | Kiểm soát tập bài và bản tổng hợp cuối cùng |
| 13 | Kiến trúc | Workflow và chat dùng chung dữ liệu phiên |
| 14 | Kiểm soát bằng chứng | Duyệt nội dung trước khi xuất tài liệu |
| 15 | Screening F1 | Macro-F1 đạt 0,805 trên báo cáo hiện có |
| 16 | Chất lượng đầu ra | Kết quả đầu ra trên bộ đánh giá nhỏ |
| 17 | Đối chiếu repo | Những gì đã kiểm tra trực tiếp trong repo |
| 18 | Monitoring · Grafana | Monitoring: theo dõi sức khỏe hệ thống |
| 19 | Observability · LangSmith | Observability: truy vết từng lần chạy AI |
| 20 | Pilot người dùng | Ý định dùng lại đạt 4,2/5 ở nhóm pilot |
| 21 | Feedback hiện có | 14 hồ sơ tương ứng 14 bản feedback |
| 22 | Ưu tiên từ feedback | Đối chiếu feedback với hiện trạng code |
| 23 | Future Scope — Big Update | Phạm vi mở rộng sau bản hiện tại |
| 24 | Mục tiêu và cách nghiệm thu | Thành công phải đo được trên chính LitReview |

## Đối chiếu thực tế

- Chạy Vite và FastAPI, dùng database local riêng trong `.preview/`.
- Đăng ký tài khoản thử, tạo session, tìm OpenAlex bằng `retrieval augmented generation`: trả 10 kết quả.
- Mở đủ 5 tab: Tìm kiếm học thuật, Sàng lọc thông minh, So sánh & Tóm tắt, Hỏi đáp, Kiểm tra gap.
- Mở Duyệt & Xuất: quan sát trạng thái chưa có corpus/draft, nút DOCX, BibTeX và RIS.
- Đọc ResearchChat.tsx, SmartScreening.tsx, ReviewExport.tsx, routes.py và gap_investigation.md để đối chiếu chức năng.
- Chưa chạy screening, gap investigation, generate hoặc export E2E mới. Không dùng ảnh UI làm bằng chứng model trả đúng.

## Điều chỉnh nội dung

- Bỏ số 10–16 giờ ở slide bài toán vì đó là ước lượng, thay bằng vướng mắc có nguồn feedback.
- Xếp hạng thuộc tab Sàng lọc; Corpus là tập dữ liệu, không phải tab riêng.
- Kiểm tra gap đã có trong repo. Kết luận bounded_gap chỉ có giá trị trong phạm vi tìm kiếm đã ghi lại.
- Repo có preview PDF và mở liên kết toàn văn; full-text trong roadmap nghĩa là trích xuất vào pipeline AI.
- BibTeX và RIS đã có, bản tổng hợp hiện APA 7. Chưa suy diễn có lựa chọn IEEE/APA khi xuất DOCX.
- 14 hồ sơ / 14 bản feedback, gồm 42 ý. 5 hồ sơ cũ ẩn danh nên chưa xác nhận 14 người duy nhất. 4,2/5 chỉ từ 5 phiếu chấm điểm.
- Kết quả eval giữ nguyên nguồn/thời điểm. Thay slide test lịch sử bằng những kiểm tra đã thực hiện trong phiên này.

## Nguồn thị trường

Đối chiếu ngày 10/12/2026 từ tài liệu chính thức; chưa benchmark trực tiếp.

- [Perplexity Deep Research](https://www.perplexity.ai/help-center/en/articles/10738684-what-is-research-mode)
- [Elicit Systematic Literature Reviews](https://elicit.com/solutions/systematic-review)
- [How Consensus Works](https://help.consensus.app/en/articles/9922673-how-consensus-works)

## Quy cách trình bày

Canvas 1280×720, lề 64px. Vùng heading y=60, nội dung y=184, nguồn y=648. Tiêu đề 40px, nội dung 20px, số liệu 72px; đơn vị nằm chung baseline. Không dùng mũi tên sát nhãn trong sơ đồ. 5 cột workflow có cùng chiều cao tiêu đề và mô tả.

## Bằng chứng cho tính cần thiết

Ba slide sau trang bìa bổ sung số liệu bên ngoài, sau đó nối vào feedback của dự án. Nguồn, định nghĩa và giới hạn xem [evidence_sources.md](evidence_sources.md). Đây là bằng chứng về nhu cầu hỗ trợ review, chưa chứng minh hiệu quả của riêng LitReview.

## Hiệu ứng trình chiếu

- Chuyển slide theo hướng điều hướng, 260 ms.
- Tiêu đề và nhóm nội dung xuất hiện trong tối đa khoảng 700 ms; không cần bấm nhiều lần mới thấy hết một slide.
- Thanh biểu đồ mở từ gốc, số liệu giữ nguyên để không tạo số trung gian gây hiểu nhầm.
- M hoặc nút Hiệu ứng bật/tắt chuyển động; R hoặc Phát lại chạy lại hiệu ứng slide hiện tại.
- Theo thiết lập giảm chuyển động của hệ điều hành: chỉ chuyển độ mờ ngắn, không dịch chuyển hoặc kéo thanh.
- Bản in/PDF hiện đầy đủ nội dung, không bị phụ thuộc thời điểm của hiệu ứng.

## Mục tiêu và lập luận đã làm rõ

Mở đầu bằng người dùng, nhiệm vụ, đầu vào và đầu ra từ brief/PRD. Số liệu quy mô là bối cảnh; công sức theo tác vụ giải thích phạm vi sản phẩm; Research Screener chứng minh tiềm năng của hướng hỗ trợ sàng lọc; eval và pilot mới là bằng chứng riêng của repo. Kết thúc bằng ba tiêu chí nghiệm thu trong brief và đề xuất đo thời gian đối chứng. Không cam kết mức tiết kiệm khi chưa đo.

## Monitoring và Observability

Hai slide sau phần đối chiếu repo, trình bày lại nội dung ảnh Grafana và LangSmith do người dùng gửi ngày 10/12/2026. Không nhúng ảnh gốc vì ảnh inline chưa có đường dẫn tệp trong workspace. Grafana: 5.17 calls (5m), 2.07 errors (5m), 0 rate-limit hits (5m), 0% 5xx rate (5m), Last 2 days. Chưa xác minh PromQL/reducer nên không quy đổi thành tổng hay tỷ lệ. LangSmith: 27 traces, Last 1 day; bảng chỉ trích sáu dòng thấy được. Giữ lỗi PermissionDenied và không suy diễn nguyên nhân gốc hoặc SLA. Các ảnh cũ trong eval/results không dùng thay cho snapshot mới.
