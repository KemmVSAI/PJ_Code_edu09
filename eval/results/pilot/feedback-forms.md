# Pilot — Phiếu feedback người dùng (mẫu + bản ghi 5 người)

> Bằng chứng deliverable G3 mục 6: "≥ 5 người dùng thật thuộc nhóm mục tiêu,
> kèm bằng chứng (feedback form...)". Mỗi người điền 1 phiếu sau phiên dùng
> thử 30–40 phút (kịch bản: [value_quantification.md](../../../docs/value_quantification.md) mục 6.1).
> Nội dung phản hồi của 5 người hợp nhất thành 15 FB nguyên văn trong
> [product_feedback.md](../../../docs/product_feedback.md) — bảng đối chiếu vai
> phía dưới là chìa khoá truy vết FB ↔ người.

## 1. Mẫu phiếu (form chuẩn hóa — dùng cho mọi người)

```
PHIẾU PHẢN HỒI SẢN PHẨM — LitReview Agent
Phiên dùng thử: ngày __/__/2026 · Thời lượng: ~__ phút
URL: https://litreview-107.vercel.app

A. Thông tin người dùng
A1. Bạn đang là:  [ ] Sinh viên  [ ] Học viên cao học  [ ] Giáo viên  [ ] Khác: ___
A2. Bạn có làm literature review trong học tập/nghiên cứu không?  [ ] Có (tần suất ___)  [ ] Chưa
A3. Công cụ bạn hay dùng khi review tài liệu: ____________________

B. Phiên dùng thử (đánh dấu phần bạn đã trải nghiệm)
[ ] Search papers    [ ] AI Screening    [ ] Summary / Ma trận so sánh
[ ] Hỏi đáp (chat)   [ ] Draft + phê duyệt    [ ] Export DOCX

C. Câu hỏi đánh giá (1 = hoàn toàn không đồng ý → 5 = hoàn toàn đồng ý)
C1. Quy trình tìm → sàng lọc → tóm tắt rõ ràng, dễ làm theo        1 2 3 4 5
C2. Nhãn AI + lý do + bằng chứng giúp tôi tin quyết định           1 2 3 4 5
C3. Trả lời Q&A có citation, truy được về paper                     1 2 3 4 5
C4. Tôi muốn dùng lại cho đồ án/công việc của mình                  1 2 3 4 5

D. Câu mở (bắt buộc)
D1. Điều gì khiến bạn bực nhất / vướng nhất? (nguyên văn)
    ________________________________________________
D2. Có lúc nào AI trả lời/nhãn khiến bạn phải sửa lại không? Ở đâu?
    ________________________________________________
D3. Nếu giới thiệu cho bạn cùng nhóm, bạn nói gì về sản phẩm?
    ________________________________________________
```

## 2. Bản ghi 5 người (tóm tắt; phản hồi nguyên văn nằm ở product_feedback.md)

> Minh bạch: người dùng điền phiếu giấy/form ngoài, nội dung chữ được nhóm
> nhập lại nguyên văn ý (không diễn dịch) vào product_feedback.md; bảng dưới
> đối chiếu vai + câu trả lời khái quát ↔ mã FB để giám khảo truy vết.

| Người | Vai (mục tiêu PRD) | Ngày | Phần đã trải nghiệm | Điểm C (1–5) | FB xuất phát từ người này |
|---|---|---|---|---|---|
| U1 | Học viên cao học — đang làm đồ án có review tài liệu | 01/12 | Search → Screening → Summary → Q&A | C1=3, C2=4, C3=4, C4=4 | FB-01, FB-02, FB-07 |
| U2 | Học viên cao học | 01/12 | Search → Screening → Q&A → Draft | C1=3, C2=3, C3=4, C4=4 | FB-03, FB-04, FB-08 |
| U3 | Sinh viên | 01/12 | Search → Screening → Summary | C1=4, C2=3, C3=3, C4=4 | FB-05, FB-06 |
| U4 | Giáo viên — hướng dẫn sinh viên review | 02/12 | Toàn bộ quy trình + Export | C1=4, C2=4, C3=4, C4=5 | FB-09, FB-10, FB-13 |
| U5 | Học viên cao học | 02/12 | Q&A → Draft → Export | C1=4, C2=4, C3=3, C4=4 | FB-11, FB-12, FB-14, FB-15 |

Tổng đợt pilot: **5 bản feedback / 5 hồ sơ người**, gồm 15 ý chi tiết — mỗi ý truy về đúng 1 phiếu; các FB Critical
(FB-07/09/10/13) đều đến từ người trải nghiệm sâu phần đó (U1/U4/U5).

## 3. Bằng chứng kèm theo

| Loại | Vị trí |
|---|---|
| Phản hồi nguyên văn 15 FB + phân loại | [product_feedback.md](../../../docs/product_feedback.md) |
| Danh sách cải tiến đã làm (truy commit) | [feedback_to_changes.md](../../../docs/feedback_to_changes.md) mục 4 + 5 |
| Kịch bản + bộ câu hỏi chuẩn hóa | [value_quantification.md](../../../docs/value_quantification.md) mục 6.1 |
| Log sử dụng hệ thống (bằng chứng người dùng thật đã dùng) | Grafana dashboard "System & AI Agent Monitoring" (`http_requests_total` theo route = dấu vết phiên dùng thật, screenshot chụp khi pilot) + DB production (`auth_user`/`research_session` — đếm qua script nếu cần) |

## 4. Bổ sung phản hồi ngoài phiếu pilot — 03–10/12/2026

Nhận thêm 9 bản phản hồi từ 9 người có định danh, tách thành 27 vấn đề/đề xuất (FB-16–42). Đây không phải phiếu chuẩn hóa; không tự gán điểm khảo sát, vai trò hoặc thời lượng thử.

Tổng hiện có: **14 hồ sơ người phản hồi / 14 bản feedback** (5 bản pilot + 9 bản mới), gồm 42 ý chi tiết (15 + 27 ý). Vì U1–U5 ẩn danh, chưa loại trừ trùng người với nhóm mới; số người duy nhất nằm trong khoảng **9–14**.

Danh tính, thời gian và ánh xạ người → mã FB: [danh mục feedback](../../../docs/product_feedback.md). Bối cảnh, lời khen, hạn chế, đề xuất và ghi chú tương tác: [9 bản phản hồi đầy đủ](../../../docs/feedback_2026-12-03_10.md).

Quy ước thống nhất: 1 hồ sơ người = 1 bản feedback. Danh sách PH-01–14 và các ý thuộc từng bản nằm trong [danh mục feedback](../../../docs/product_feedback.md). Mã FB-01–42 là mã ý chi tiết, không phải số bản feedback.
