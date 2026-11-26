# Checklist rà soát tài liệu

Kết quả đọc/kiểm tra các file `.md` trên `main` (`e1fd848`). Tick vào ô khi đã xử lý xong.
`docs/guide/` là giáo trình mẫu của khóa (có CODEOWNERS riêng), không cần sửa.

## Ưu tiên cao (trước khi nộp/chấm)

- [ ] **README.md** — xóa phần template cũ từ dòng ~171 đến hết mục "Bắt đầu" thứ hai (~249). Phần này trùng và mâu thuẫn với phần LitReview phía trên (còn `OPENAI_API_KEY`, "hệ thống tự sinh repo cho đội…"). Giữ lại mục "Thành viên và vai trò".
- [ ] **README.md** — sửa bảng "10 deliverables" cho khớp thực tế (README không còn là "copy `README_boilerplate.md`").
- [ ] **README.md** — thêm `frontendvip/` vào sơ đồ "Cấu trúc thư mục".
- [ ] **JOURNAL.md** — điền nhật ký thật (đang là template trống `[Tên Team]`). Là deliverable #8.
- [ ] **WORKLOG.md** — điền worklog thật theo ngày (đang là template trống). Là deliverable #9.
- [ ] **docs/gate-2.md:52** — link `eval/results/e2e_run.log` bị hỏng (file không tồn tại). Bổ sung file log hoặc đổi link.

## Ưu tiên vừa

- [ ] **README.md** (mục Tech stack) — ghi "LangChain 0.3, FastAPI 0.115, Next.js hoặc Streamlit"; thực tế `requirements.txt` là langchain ≥1.4, fastapi ≥0.141, frontend là React 18 + Vite.
- [ ] **docs/prd.md** (dòng 88, 96, 260, 360) — frontend vẫn ghi "Next.js hoặc Streamlit, TBD". Chốt React/Vite và đóng câu hỏi Q-01.
- [ ] **ARCHITECTURE.md** — template trống (`[mô tả]`, `[choice]`), dễ nhầm với `docs/architecture_diagram.md`. Xóa hoặc đổi thành link trỏ sang bản thật.
- [ ] **eval/README.md** — đang mô tả golden dataset 10 case của template. Viết lại cho eval của LitReview (screening F1, output metrics, E2E).
- [ ] **eval/results/report.md** — báo cáo "AI20K Agent Template v2", chế độ OFFLINE STUB. Thay bằng báo cáo LitReview hoặc ghi chú rõ đây là kết quả stub của template.
- [ ] **docs/gate-2.md** — kiểm tra lại số "11 PR merged" (repo đã có PR đến #22).

## Ưu tiên thấp

- [ ] **README.md** — bảng "Technical Guidebook" liệt kê 10 chương, thực tế có 15 (`chapter-01` … `chapter-15`).
- [ ] **README_boilerplate.md** — xóa nếu không dùng nữa vì README đã có nội dung thật.

## Đã kiểm tra, không cần sửa

- Số test trong README/gate-2 (137) khớp với số hàm `def test_` trong `tests/`.
- Link nội bộ trong các file `.md` ngoài `docs/guide/` hợp lệ, trừ link hỏng đã nêu ở trên.
- `docs/guide/`: không có link hỏng thật; các đường dẫn như `src/agent.py` chỉ là ví dụ minh họa trong giáo trình.
