# Daily Commit Log

Sổ theo dõi các thay đổi nhỏ, có ý nghĩa và có thể review. Mỗi ngày chọn một
việc vừa sức, hoàn tất một phần có thể kiểm tra, rồi tạo commit mô tả đúng thay
đổi. Không cần tạo commit nếu hôm đó chưa có thay đổi hoàn chỉnh.

## Cách dùng

1. Chọn một mục tiêu nhỏ, tốt nhất chỉ chạm một khu vực.
2. Ghi lại file đã sửa và cách tự kiểm tra kết quả.
3. Commit với message ngắn theo dạng `docs: ...`, `fix: ...`, `test: ...` hoặc
   `refactor: ...`.
4. Điền mã commit sau khi commit thành công.

## Nhật ký

<!-- Sao chép mẫu bên dưới cho mỗi ngày có thay đổi. -->

### YYYY-MM-DD

- **Mục tiêu:**
- **Đã làm:**
- **File:**
- **Kiểm tra:**
- **Commit:** `xxxxxxxx` — `type: mô tả ngắn`
- **Tiếp theo (tuỳ chọn):**

## Ý tưởng cho các phiên làm việc ngắn

- [ ] Rà một phần tài liệu và sửa một liên kết hoặc hướng dẫn đã lỗi thời.
- [ ] Bổ sung một test cho một hành vi còn thiếu.
- [ ] Sửa một lỗi nhỏ có thể tái hiện và ghi lại cách kiểm tra.
- [ ] Cải thiện một thông báo lỗi hoặc nhãn giao diện.
- [ ] Đối chiếu một con số trong tài liệu với artifact nguồn.
- [ ] Xóa một đoạn code hoặc cấu hình không còn được dùng sau khi xác nhận tham chiếu.
- [ ] Cập nhật hướng dẫn setup sau khi kiểm chứng lệnh trên môi trường hiện tại.

## Quy ước

- Một commit nên chứa một thay đổi liên quan; tránh gom việc không liên quan.
- Không ghi công việc chưa làm hoặc kết quả chưa kiểm tra.
- Nếu việc lớn, ghi bước tiếp theo và commit phần hoàn chỉnh hiện tại.
- Trước khi push, xem lại `git diff` và trạng thái working tree.
