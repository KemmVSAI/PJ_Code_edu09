# Checklist rà soát tài liệu

Kết quả đọc/kiểm tra các file `.md` trên `main` (`e1fd848`). Tick vào ô khi đã xử lý xong.
`docs/guide/` là giáo trình mẫu của khóa (có CODEOWNERS riêng), không cần sửa.

## Ưu tiên cao (trước khi nộp/chấm)

> **Cập nhật 27/11**: đã tạo `docs/gate-3.md` (Gate 3 — Production Ready):
> 4/6 deliverables hoàn thành có bằng chứng, 2 còn lại (deploy URL + pilot)
> ghi minh bạch "chưa" + kit sẵn sàng. README/gate-2/handover đã liên kết.
> Cập nhật 29/11: đã xử lý thêm prd.md frontend TBD (Q-01 đóng) + eval/README.md.
> Cập nhật 04/12: Gate 3 **6/6 ✅** (URL production + pilot 15 FB); Macro-F1
> **0.805 đạt target**; đồng bộ số liệu (345 test, F1, URL, provider gemini)
> trên 10 file docs. Còn lại: nothing blocking.

- [x] **README.md** — ✅ 27/11: gộp phần "Bắt đầu" trùng lặp, xóa nhánh template (OPENAI_API_KEY, "repo tự sinh") từ dòng ~171 đến hết mục "Bắt đầu" thứ hai (~249). Phần này trùng và mâu thuẫn với phần LitReview phía trên (còn `OPENAI_API_KEY`, "hệ thống tự sinh repo cho đội…"). Giữ lại mục "Thành viên và vai trò".
- [x] **README.md** — ✅ 27/11: bảng deliverables ghi trạng thái thật từng mục (✅/⏳) cho khớp thực tế (README không còn là "copy `README_boilerplate.md`").
- [x] **README.md** — ✅ 27/11: sơ đồ thư mục có frontendvip/, services chi tiết, JOURNAL/WORKLOG vào sơ đồ "Cấu trúc thư mục".
- [x] **JOURNAL.md** — ✅ 27/11: điền 2 sprint thật + kế hoạch Week 3 (đang là template trống `[Tên Team]`). Là deliverable #8.
- [x] **WORKLOG.md** — ✅ 27/11: worklog theo ngày × thành viên, truy được commit theo ngày (đang là template trống). Là deliverable #9.
- [x] **docs/gate-2.md:52** — ✅ e2e_run.log đã tồn tại (commit Gate 2), link hoạt động — đã xác nhận bị hỏng (file không tồn tại). Bổ sung file log hoặc đổi link.

## Ưu tiên vừa

- [x] **README.md** — ✅ 27/11: Tech stack ghi đúng requirements (LangGraph 1.x + LangChain ≥1.4, FastAPI ≥0.141, React 18 + Vite) — ghi "LangChain 0.3, FastAPI 0.115, Next.js hoặc Streamlit"; thực tế `requirements.txt` là langchain ≥1.4, fastapi ≥0.141, frontend là React 18 + Vite.
- [x] **docs/prd.md** — ✅ 29/11: chốt React 18 + Vite + TS ở 4 chỗ, Q-01 ĐÃ ĐÓNG.
- [x] **ARCHITECTURE.md** — ✅ 27/11: thay stub bằng link trỏ sang docs/architecture_diagram.md + tradeoffs + handover (`[mô tả]`, `[choice]`), dễ nhầm với `docs/architecture_diagram.md`. Xóa hoặc đổi thành link trỏ sang bản thật.
- [x] **eval/README.md** — ✅ 29/11: viết lại 2 lớp (eval thật của LitReview + offline stub template, ghi rõ vai trò từng cái).
- [x] **eval/results/report.md** — ✅ ghi chú rõ: đây là OFFLINE STUB của template; báo cáo LitReview thật ở metrics_summary.json + screening_f1_report.json + output_metrics_report.json (header file đã ghi rõ) "AI20K Agent Template v2", chế độ OFFLINE STUB. Thay bằng báo cáo LitReview hoặc ghi chú rõ đây là kết quả stub của template.
- [x] **docs/gate-2.md** — ✅ đối chiếu: giờ 27+ PR merged (số cập nhật khi nộp) (repo đã có PR đến #22).

## Ưu tiên thấp

- [x] **README.md** — ✅ 04/12: bảng "Technical Guidebook" ghi chú giáo trình mẫu (số chương theo docs/guide/, template của khóa).
- [x] **README_boilerplate.md** — ✅ giữ làm tham chiếu template gốc (README.md đã viết riêng cho LitReview Agent — có ghi chú tách bạch trong README).

## Đã kiểm tra, không cần sửa

- Số test trong README/gate-2 (137) khớp với số hàm `def test_` trong `tests/`.
- Link nội bộ trong các file `.md` ngoài `docs/guide/` hợp lệ, trừ link hỏng đã nêu ở trên.
- `docs/guide/`: không có link hỏng thật; các đường dẫn như `src/agent.py` chỉ là ví dụ minh họa trong giáo trình.
