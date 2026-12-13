# LitReview Agent — Slide deck 10 slide · 5 phút 10

Bộ slide thuyết trình Gate 3 cho đề tài **EDU-09 · đội P-107**. File HTML duy nhất, không cần build, không dependency.

## Chạy

Mở trực tiếp `index.html` bằng trình duyệt — **không cần mạng**: font đã nằm cục bộ trong `fonts/`.

```powershell
cd C:\code\nhom404\slide\pj\presentation\litreview-agent-v2
start index.html
```

Nếu muốn serve local (đề xuất khi trình chiếu để tránh trình duyệt chặn `file://`):

```powershell
python -m http.server 8901
```

Mở `http://localhost:8901` → nhấn **F11** toàn màn hình.

## Điều khiển

| Hành động | Phím |
|---|---|
| Slide sau | `→` · `Space` · `PageDown` · click nửa phải màn hình · swipe trái (mobile) |
| Slide trước | `←` · `PageUp` · click nửa trái màn hình · swipe phải |
| Về đầu / cuối | `Home` / `End` |
| Chấm slide | các dot ở đáy màn hình |

- Slides luôn 16:9 (canvas 1920×1080 scale trọn), không vỡ layout trên mọi màn hình.
- Nhấn `Ctrl+P` → in mỗi slide 1 trang PDF 1920×1080 (bỏ qua animation).
- Tôn trọng `prefers-reduced-motion`.

## Cấu trúc

```
litreview-agent-v2/
├── index.html          # 10 slides · thiết kế "Daylight" (nền sáng #f6f7fb + indigo/teal)
├── fonts.css           # @font-face trỏ tới fonts/ — sinh tự động, không sửa tay
├── fonts/              # 33 file woff2 (latin + latin-ext + vietnamese) — 3 họ: Fraunces, IBM Plex Sans, IBM Plex Mono
├── fetch-fonts.py      # tải lại bộ font cục bộ (chạy sau khi đổi font trong index.html)
├── assets/
│   ├── demo-rag-abstain.png      # screenshot thật: RAG abstain khi thiếu evidence (= MT-01_B3)
│   ├── demo-screening.png        # screenshot thật: smart screening + AI label (= MT-03_B0; không dùng trên slide — giữ dự phòng)
│   ├── metrix_grafana.png        # ảnh thật Grafana Cloud (slide 9 Observability; nguồn deck báo cáo)
│   └── trace_langchain.png       # ảnh thật LangSmith traces (slide 9 Observability)
├── speaker-notes.md    # lời thoại 310 giây, đủ transition + 3 câu Q&A
├── data-sources.md     # nguồn từng con số (truy về eval/results/ và docs/)
├── mo-ta-chi-tiet-du-an.md  # mô tả chi tiết dự án theo mạch 10 slide (bài toán → giải pháp → khả thi → hướng phát triển)
├── litreview-agent-v2.pdf   # bản PDF xuất sẵn (vector, 10 trang 16:9)
└── README.md
```

Toàn bộ deck **không có tài nguyên ngoài**: mở bằng `file://` là chạy, không gọi ra internet.

## 10 slide & thời lượng

1. **Title** (15s) — tên + 4 con số neo
2. **Problem** (25s) — 13 giờ thủ công + 2 rủi ro (kèm bằng chứng GPT-3.5 55% / GPT-4 18% bịa citation — Walters & Wilder 2023)
3. **Solution** (25s) — 1 câu + 3 trụ cột
4. **Architecture** (35s) — 2 đường xử lý, 1 store
5. **Workflow** (35s) — 5 bước + 3 gate + băng Duyệt & Xuất
6. **Technical** (35s) — AI làm gì / không giao cho AI
7. **Dataset** (35s) — donut 53 paper + 4 bộ đo
8. **Results** (40s) — F1 theo lớp + 5 metric cards
9. **Observability** (30s) — ảnh Grafana + LangSmith, luồng sự cố, caveat SLA
10. **Kết luận & Future Scope** (35s) — câu chốt + 3 hướng phát triển

Tổng: **310 giây**. Lời thoại chi tiết: [speaker-notes.md](speaker-notes.md).

Cập nhật 11/12: kiểm tra mạch WHY→WHAT→HOW→PROOF→VALUE→NEXT — bổ sung bằng chứng citation bịa (Walters & Wilder 2023) vào slide Problem; đưa screenshot Smart Screening thật vào slide Quy trình (ảnh có sẵn trong assets, md5 khớp MT-03_B0). Số liệu không đổi.

Cập nhật 11/12 (lượt 2): thêm slide 9 **Observability & Reliability** (đúng phong cách v2 — card grammar của s8, font display Fraunces, kicker "Vận hành"); 2 ảnh dashboard thật (metrix_grafana.png, trace_langchain.png); deck 9→10 slide, 280→310s; đánh số lại 01→10/10.

Cập nhật 11/12 (lượt 3): S5 bỏ ảnh (thay bằng băng "Duyệt & Xuất" từ deck báo cáo); S9 bỏ 3 card thông số, 2 ảnh dashboard phóng to song song + figcaption mở rộng; nâng font nhỏ nhất còn ≥14px toàn deck (trước 12–13.5px).

Cập nhật 12/12 (lượt 4): nâng cỡ chữ nội dung toàn deck (mọi text ≥19px trong tọa độ 1920×1080; S4 `.tnm` 28px, `.tdt` 22px) sau khi đo thấy stage co 2/3 ở màn 1280×720 khiến chữ hiển thị chỉ ~10px. Cũng bỏ thư mục `pdf-fonts/` thừa.

Cập nhật 12/12 (lượt 5): **self-host font** — bỏ phụ thuộc Google Fonts CDN. `fonts.css` + `fonts/*.woff2` nằm ngay trong thư mục deck, `index.html` trỏ tới `fonts.css`. Script `fetch-fonts.py` tải lại bộ font khi cần. Deck mở được bằng `file://` hoàn toàn offline. Xuất PDF vector (`litreview-agent-v2.pdf`, 3.1 MB) bằng Chromium print pipeline — chữ chọn/copy được.