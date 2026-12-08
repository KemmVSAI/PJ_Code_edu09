# LitReview Agent

LitReview Agent là prototype web hỗ trợ quy trình literature review: từ tìm kiếm và sàng lọc paper, thu thập evidence, soạn thảo báo cáo, đến review claim và export tài liệu.

## Chạy dự án

Mở hai terminal PowerShell. Tại thư mục gốc repo, chạy backend trong terminal 1:

```powershell
cd "F:\AI_Thuc_Chien\Build Phase\P-107"
.venv\Scripts\python -m uvicorn src.main:app --reload --port 8000
```

Trong terminal 2, chạy frontend:

```powershell
cd "F:\AI_Thuc_Chien\Build Phase\P-107\frontendvip"
pnpm install
pnpm dev --host 127.0.0.1 --port 8080 --strictPort
```

Mở đúng địa chỉ Vite in ra trong terminal: `http://127.0.0.1:8080`. Nếu cổng 8080 bận, dừng phiên frontend cũ bằng `Ctrl+C` rồi chạy lại. Khi sửa CSS, Vite tự tải lại; nếu trình duyệt còn giữ bản cũ, nhấn `Ctrl+Shift+R`.

Các trang: `/` (Bảng điều khiển), `/research-chat` (5 tab, gồm Kiểm tra gap), `/review-export` (chọn session để xem bản nháp). Bạn cần đăng nhập; từ Bảng điều khiển bấm một session để vào đúng dữ liệu.

Các lệnh thường dùng:

```powershell
pnpm typecheck  # Kiểm tra TypeScript
pnpm test       # Chạy unit tests
pnpm build      # Build production
pnpm start      # Chạy bản build production
```

## Các trang và chức năng

### Đăng nhập / Đăng ký — `/login`, `/register`

- Đăng ký: email + tên hiển thị + mật khẩu (≥8 ký tự, xác nhận 2 lần).
- Đăng nhập: bearer token lưu `localStorage` ("litreview.token"); reload giữ
  phiên qua `GET /auth/me`; logout thu hồi token server-side.
- Mọi trang app (Dashboard, Research Chat, Draft Editor, Review & Export) bắt
  buộc đăng nhập (route guard); chưa đăng nhập → đá về `/login`.
- Backend: `src/services/auth_service.py` (scrypt hash + token) + routes
  `/api/v1/auth/register|login|logout|me` — test `tests/test_auth.py`.

### Dashboard — `/`

- Tổng quan các research session.
- Thống kê số paper, tiến độ và trạng thái dự án.
- Danh sách recent projects.
- Tạo research session mới.

### Research Chat — `/research-chat`

Không gian nghiên cứu chính với các tab:

- **Assistant:** hỏi đáp theo chủ đề nghiên cứu.
- **Academic search:** tìm kiếm và lọc paper theo từ khóa, năm, tác giả và domain.
- **Smart screening:** quyết định include, exclude hoặc maybe cho paper.
- **Paper summaries:** xem tóm tắt và nhận định chính.
- **Evidence RAG:** hỏi đáp dựa trên evidence đã thu thập.
- **Comparison matrix:** so sánh các nghiên cứu theo nhiều trường dữ liệu.

Panel phụ hỗ trợ xem research tools, paper details và evidence passage.

### Draft Editor — `/draft-editor`

AI-powered Literature Review Draft Editor gồm:

- Document outline với 7 phần mặc định:
  1. Introduction
  2. Related Work
  3. Research Methodologies
  4. Comparison of Existing Studies
  5. Research Limitations
  6. Potential Research Gaps
  7. References
- Chỉnh sửa trực tiếp tiêu đề và nội dung document.
- Word count, số citation và trạng thái save.
- Chọn writing style: Academic, Concise, Critical.
- Chọn citation style: APA, IEEE, Harvard.
- Regenerate section và rewrite paragraph bằng evidence đã chọn.
- Evidence panel hiển thị paper, section và original excerpt.
- Highlight AI research gap suggestion.
- Cảnh báo unsupported claim cần bổ sung hoặc kiểm chứng.
- Save draft và gửi sang Review & Export.

### Review & Export — `/review-export`

Workspace review ba panel:

- **Panel trái:** sections, claims và review status.
- **Panel giữa:** document preview với claim, citation và reviewer comment.
- **Panel phải:** evidence inspector, citation metadata và reviewer actions.

Claim review hỗ trợ các trạng thái:

- Verified
- Needs Review
- Unsupported
- Rejected

Các thao tác reviewer:

- Approve
- Edit Claim
- Request Revision
- Reject
- Thêm comment cho claim.

Citation inspector hiển thị title, authors, year, DOI và source metadata. Evidence inspector hiển thị original excerpt, page/section, claim liên quan và verification status.

Review workflow hỗ trợ:

- **Researcher:** sửa draft, xử lý claim và submit for review.
- **Reviewer:** kiểm tra evidence, comment, approve hoặc request revision.
- Trạng thái document: Draft, Submitted for Review, Changes Requested, Approved.

DOCX export hỗ trợ APA, IEEE và Harvard. Nút export cuối chỉ được bật khi toàn bộ claim đã được xử lý.

## Mở rộng hoặc thu gọn sidebar

- Trên desktop, dùng nút sidebar ở góc trái header để ẩn hoặc mở lại navigation.
- Khi sidebar bị ẩn, nút mở lại vẫn còn trong header.
- Trên mobile, dùng nút menu để mở navigation dạng drawer.

## Cấu trúc thư mục chính

```text
client/
├── components/       # UI dùng chung, layout và research components
├── lib/               # Dữ liệu mẫu, research service và utilities
├── pages/             # Các trang của ứng dụng
├── App.tsx            # Routing chính
└── global.css         # Design tokens (HSL) + global styles
server/                # Express server và API routes
shared/                # Types dùng chung giữa client và server
tailwind.config.ts     # Mapping token → utility classes
```

## Design system (tokens)

Màu không hardcode hex trong component — mọi màu đi qua **semantic tokens** HSL
định nghĩa trong `client/global.css` (`:root` light, `.dark` dark) và map thành
utility qua `tailwind.config.ts`:

- **Bề mặt**: `background` → `card` → `popover` nhấc dần từng bậc (dark mode
  phân biệt rõ trang / card / dropdown); `table-header` / `table-hover` riêng
  cho bảng; `sidebar-*` cho điều hướng.
- **Trạng thái**: `success` / `warning` / `info` / `destructive` (+ `*-foreground`
  và `*-soft` / `*-soft-foreground` cho badge, banner, chip). Chip/badge dùng
  chung qua `STATUS_CHIP_STYLES` trong `client/components/research/research-ui.ts`.
- **Kiểm chứng WCAG AA ≥ 4.5:1** cho cặp fg/bg chính ở cả hai theme (nút primary
  5.6:1 light / 6.2:1 dark, text thường ≥ 14:1, muted ≥ 4.5:1, banner lỗi ≥ 6.7:1).

Dark/light là hai theme tonal (không đảo màu); theme qua class `dark` trên
`<html>` (next-themes, chống flash bằng script blocking trong `index.html`).

## Ghi chú

Đây là end-to-end clickable prototype. Dữ liệu paper, evidence, reviewer actions và export preview hiện được mô phỏng ở phía client để phục vụ demo UI/UX.
