# Số liệu về tính cần thiết của đề tài

Đối chiếu ngày 10/12/2026. Các số liệu giải thích nhu cầu hỗ trợ literature review; không phải phép đo hiệu quả của LitReview. Năm quan sát, đối tượng và giới hạn được giữ trên slide hoặc ghi chú thuyết trình.

| Nguồn | Số liệu dùng | Phạm vi và cách tính |
|---|---|---|
| [NSF/NCSES, The State of U.S. Science and Engineering 2026, Figure 29](https://www.ncses.nsf.gov/pubs/nsbsep20261/figure/29) | 2022: 3.238.106; 2023: 3.285.108; 2024: 3.525.866 công bố | Công bố khoa học–kỹ thuật toàn cầu từ tập tạp chí/kỷ yếu trong Scopus, dữ liệu truy cập 08/2025. Nhãn slide làm tròn triệu bài: 3,24 / 3,29 / 3,53. Thanh dùng số gốc, trục 0–4 triệu. |
| [Borah et al., BMJ Open (2017), Results và Table 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC5337708/) | Trung bình 67,3 tuần, biến thời gian n=192; tỷ lệ giữ lại trung bình 2,94% | 195 công bố chứa 197 review can thiệp y khoa, dữ liệu PROSPERO thu ngày 01/07/2014. Thời gian từ ngày bắt đầu dự án được đăng ký đến công bố; không phải giờ lao động. Tỷ lệ giữ lại là trung bình tỷ lệ theo review, không phải phép chia trên toàn mẫu. DOI: 10.1136/bmjopen-2016-012545. |
| [Walters & Wilder, Scientific Reports (2023), Abstract và Table 3](https://www.nature.com/articles/s41598-023-41032-5) | 55% tài liệu tham khảo bịa ở GPT-3.5, 18% ở GPT-4 | 636 references trong 84 bài review ngắn, 42 chủ đề. Dùng tỷ lệ làm tròn do tác giả công bố; trục 0–100%. Kết quả model/cách hỏi năm 2023, không đại diện cho model hiện tại hay LitReview. DOI: 10.1038/s41598-023-41032-5. |

## Liên hệ với repo

### Bổ sung sau khi làm rõ mục tiêu

- [Clark et al., JMIR Medical Education (2021), Table 5](https://mededu.jmir.org/2021/2/e24418): trích dữ liệu 9:42, tổng hợp 10:00, viết kết quả 21:20. Tổng tự tính **41:02 giờ**, gồm làm và học tác vụ, từ một review có 16 nghiên cứu. Thay số 67,3 tuần trên slide bằng lao động theo tác vụ; giữ nguồn Borah ở bảng trên để tham khảo. Phạm vi full-text của nghiên cứu rộng hơn repo.
- [Chai et al., Systematic Reviews (2021)](https://link.springer.com/article/10.1186/s13643-021-01635-3): Research Screener giảm khối lượng sàng lọc 60–96% trên 9 systematic review và 2 scoping review; 10/11 thuộc khoa học sức khỏe. Đây là tiềm năng của hướng giải pháp, không phải benchmark LitReview.
- Mục tiêu sản phẩm lấy từ `docs/brief.md`, `docs/prd.md` và README: phục vụ người nghiên cứu, tạo corpus được xác nhận và draft có citation/evidence, phê duyệt trước khi xuất DOCX. Ba ngưỡng nghiệm thu trong brief: hoàn thành E2E ≥80%, citation truy xuất 100%, claim được người đánh giá xác nhận có căn cứ ≥80%. Chưa có phép đo tác động đủ để công bố mức tiết kiệm thời gian của sản phẩm.

- Khối lượng công bố: tìm OpenAlex, xếp hạng và đưa bài vào corpus có quyết định của người dùng.
- Công sức sàng lọc: lý do screening, quyết định giữ/loại, summary theo trường và ma trận.
- Kiểm chứng AI: evidence, claim editor, verify và approval snapshot. Có cơ chế không đồng nghĩa verifier luôn đúng; giữ phản hồi FB-29 cần kiểm tra lại.

Không quy đổi 67,3 tuần thành mức tiết kiệm của sản phẩm. Không gọi tỷ lệ lỗi năm 2023 là tỷ lệ lỗi AI năm 2026. Không trộn số liệu Scopus của các phiên bản báo cáo khác nhau.
