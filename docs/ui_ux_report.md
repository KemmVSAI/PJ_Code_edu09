# UI/UX Report — Số bước, chi tiết chăm chút, trạng thái (P-107)

> Phục vụ checklist B3 (mục #61 responsive, #62 số bước trước/sau, #67 chi tiết
> nhỏ, #68 trải nghiệm mượt + bản sắc). Bằng chứng dựa trên audit code +
> hướng test thủ công từng bước (kèm khi cần chạy lại).

---

## 1. Số bước trước/sau — flow chính "RQ → bản draft có citation xuất được"

### Trước (quy trình thủ công, cùng đầu ra)

| # | Việc | Công cụ |
|---|---|---|
| 1 | Mở Google Scholar, gõ query | Scholar |
| 2 | Đọc ~50 title/abstract, mở tab lưu 20 bài | Scholar + trình duyệt |
| 3 | Chép metadata 20 bài vào Word/Zotero | Word/Zotero |
| 4 | Đọc kỹ 20 abstract, ghi chú liên quan + lý do | Word |
| 5 | Viết tóm tắt 5 trường × 20 bài | Word |
| 6 | Mở lại từng bài khi cần đối chiếu câu hỏi | Scholar + Word |
| 7 | Viết draft, chèn citation tay | Word |
| 8 | Soát từng citation có thật không | Scholar |
| 9 | Format lại theo template, xuất file | Word |
| | **≈ 30–40 thao tác lớn (context switch liên tục 3+ công cụ)** | |

### Sau (LitReview Agent — đã đo trên UI thật)

| # | Thao tác trên UI | Ở đâu |
|---|---|---|
| 1 | Đăng nhập → **New session** (vào thẳng workspace, RQ điền trước) | Dashboard |
| 2 | Gõ query → **Search** → bấm Add to session ×N | Tab Academic search |
| 3 | **Run AI screening** → đọc reason/evidence → Include/Exclude | Tab Smart screening |
| 4 | **Generate** tóm tắt + Matrix (1 view gộp) | Tab So sánh & Tóm tắt |
| 5 | Gõ câu hỏi → chat Trợ lý tự lấy evidence (có citation, abstain khi thiếu) | Tab Hỏi đáp |
| 6 | Xem claims + sửa + **Approve** → **Export DOCX** (+ BibTeX/RIS) | Tab Review & Export |
| | **≈ 9–12 thao tác, 1 ứng dụng, 4 tab chính** | |

**Giảm: ~70% số thao tác lớn, xóa context switch giữa ≥3 công cụ, thời gian
từ 10–16 giờ còn ~45–75 phút** (chi tiết định lượng: value_quantification.md
mục 2). Thứ tự tab (Academic search → Smart screening → So sánh & Tóm tắt →
Hỏi đáp; Review & Export là trang riêng) khớp đúng thứ tự công việc thật của người làm
review — không bắt người dùng đoán bước tiếp theo (kèm nút dẫn hướng khi
thiếu điều kiện, VD: corpus rỗng → hiện hướng dẫn chạy screening trước).

---

## 2. Chi tiết nhỏ được chăm chút (mục #67) — audit từng loại

| Chi tiết | Hiện trạng | Bằng chứng code |
|---|---|---|
| Toast thông báo | Có — success/error/info cho action chính (tạo session, generate, export) | `toast.*` trong Index/ReviewExport |
| Xác nhận hành động phá hủy | Có — AlertDialog component sẵn (shadcn); delete session hiện toast "not implemented" (không xóa dữ liệu — an toàn hơn confirm giả) | components/ui/alert-dialog.tsx |
| **Hoàn tác (undo)** | **Có 2 chỗ thật**: Summary field revert về giá trị AI (`revertEdit`); Matrix xóa cột khôi phục được (`restoreColumn`) | use-review-tools.ts:270, ComparisonMatrix.tsx:129 |
| Loading state | Skeleton ở 6/6 màn hình dữ liệu (search, screening, summary, matrix, dashboard, RAG) | `Skeleton` trong 6 component |
| Empty state | Corpus rỗng → hướng dẫn chạy screening; chưa có draft → hướng dẫn Generate; session trống → hướng dẫn tạo | Empty states trong SmartScreening/ReviewExport/Index |
| Error state | Error banner + **nút Retry** (search), toast lỗi (action), role="alert" cho screen reader | AcademicSearch.tsx (search.retrySearch) |
| A11y | aria-busy/aria-label/aria-invalid/role="alert"/role="status" rải khắp; focus-visible ring; SheetTitle sr-only | Toàn bộ component research |
| Dark mode | Toggle theme + token màu semantic (success/warning/info/destructive) light+dark, WCAG AA | ThemeToggle.tsx, global.css |
| Song ngữ | VI/EN đầy đủ (~520 key/locale), switcher, persist localStorage, `document.lang` cập nhật | LanguageSwitcher.tsx, i18n/ |
| Trạng thái số liệu | `tabular-nums` cho cột số (citations, %, hash) — không nhảy chữ khi refresh | ResultCard, StatCards |

## 3. Responsive (mục #61) — hiện trạng + điểm còn lại

| Màn hình | Hiện trạng | Bằng chứng |
|---|---|---|
| Desktop ≥1280px | 3 cột đầy đủ (claims list + draft + inspector) | `xl:block` panel hai bên |
| Laptop 1024–1279 | 2 cột, panel phải ẩn | `lg:block` / `hidden xl:` |
| Tablet/mobile <1024 | Sidebar → Sheet mobile nav; grid đổ 1 cột; bảng cuộn ngang | `hidden lg:block` + `Sheet` (AppLayout) |

**Còn lại để chốt "ổn trên kích thước phổ biến"**: 1 lượt test thủ công ma
trận 3 kích thước (375 / 768 / 1440) × 4 trang chính — checklist dưới mục 5,
khoảng 20 phút. Đây là việc chạy, không phải code mới.

## 4. Trải nghiệm mượt + bản sắc (mục #68)

- **Bản sắc riêng**: dark mode semantic tokens + i18n VI/EN + banner MOCK MODE
  trung thực (không giả live) — điểm khác biệt so với template gốc.
- **Mượt**: ranking/slider đổi real-time không gọi API; skeleton mượt; số
  tabular-nums; transitions nhẹ qua tailwind.
- **Điểm còn "không mượt"** — đã dò và xử lý:
  - ~~Mock service delay 700–1200ms~~ → dead code, không import runtime
    (research-service.ts chỉ còn ResearchServiceError — đã dọn import chết ở
    2 hooks, 27/11).
  - `session.jsonl` cũ không ảnh hưởng UI.

## 5. Checklist test responsive 20 phút (chạy để chốt #61)

| Kích thước | Trang | Kiểm tra | Pass? |
|---|---|---|---|
| 1440 | Dashboard, Search, Screening, Review | 3 cột, không tràn | ☐ |
| 1024 | Cả 4 trang | Panel phải ẩn, nội dung chính đọc được | ☐ |
| 768 (tablet) | Cả 4 trang | Grid 1 cột, bảng cuộn ngang, nav dùng được | ☐ |
| 375 (mobile) | Dashboard + Search | Nav sheet mở/đóng, nút action không chồng chữ | ☐ |
| Dark mode | Cả 4 trang | Token màu đọc rõ cả light/dark | ☐ |
| VI ↔ EN | Cả 4 trang | Không còn key lộ ra ("nav.xxx") | ☐ |

Kết quả điền vào đây rồi chuyển #61 → "Đã có". Sau pilot user thì #65/#66
có bằng chứng thật.
