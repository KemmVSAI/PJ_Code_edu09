# Hướng dẫn chạy local trên Windows (PowerShell)

> Dành cho thành viên đội P-107 chạy app trên Windows. README và CLAUDE.md dùng lệnh
> `make` / bash; trên PowerShell các lệnh đó không có sẵn, tài liệu này là bản tương đương.
> Các lỗi dưới đây đều đã gặp thật khi dựng môi trường chụp ảnh bằng chứng (2026-11-28).

## 1. Cài một lần

```powershell
# Backend (ở thư mục gốc repo)
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env        # rồi sửa .env theo mục 2

# Frontend
npm install -g pnpm@10.14.0   # đúng phiên bản trong frontendvip/package.json
cd frontendvip
pnpm install
```

## 2. Cấu hình `.env` (bắt buộc điền key LLM thật)

Backend chạy được mà `.env` còn key mẫu thì **mọi lệnh gọi LLM đều lỗi 401** (screening,
summary, RAG, generate chuyển `failed`). Đây là đúng thiết kế (không bịa nhãn khi lỗi), nên
UI chỉ hiện "Chưa có sàng lọc AI" mà không báo lỗi to.

Cấu hình đang dùng cho demo (04/12 — Gemini free qua Google AI Studio):

```ini
LLM_PROVIDER=gemini
GEMINI_API_KEYS=<key riêng của bạn>          # CSV được phép: key1,key2 — xoay vòng khi 429/402
MODEL_CLASSIFY=gemini-3.5-flash-lite        # bỏ trống cũng được — smart defaults
MODEL_GENERATE=gemini-3.5-flash-lite        # gemini-3.5-flash khi capacity ổn
MODEL_JUDGE=gemini-3.1-flash-lite           # phải khác MODEL_GENERATE
```

Cấu hình thay thế OpenRouter (provider ban đầu):

```ini
LLM_PROVIDER=openrouter
OPENROUTER_API_KEYS=sk-or-v1-<key của bạn>  # CSV được phép, xoay vòng khi 429/402
MODEL_CLASSIFY=particle-ai/particle-1:free
MODEL_GENERATE=recursive/flint-v1.0:free
MODEL_JUDGE=particle-ai/particle-1:free     # phải khác MODEL_GENERATE
```

- **Key là của riêng từng người, không commit, không gửi vào chat/nhóm công khai.**
  `.env` đã nằm trong `.gitignore`.
- Quota free-tier khoảng 50 request/ngày, reset 00:00 UTC (07:00 giờ Việt Nam).
  Gặp 429 thì `classification_status = failed` là hành vi đúng.
- `.env` chỉ đọc khi backend khởi động: sửa xong phải **Ctrl+C rồi chạy lại backend**.

Frontend chạy ở cổng 8080 (Vite). Nếu đăng ký/đăng nhập báo `Failed to fetch`, kiểm tra
`.env` có `CORS_ORIGINS` chứa `http://localhost:8080`:

```ini
CORS_ORIGINS=http://localhost:3000,http://localhost:5173,http://localhost:8080,http://localhost:8081
```

## 3. Chạy hằng ngày (cần 2 terminal)

| Việc          | Linux/macOS (README) | PowerShell                                                                         |
| ------------- | -------------------- | ---------------------------------------------------------------------------------- |
| Chạy backend  | `make run`           | `.venv\Scripts\python -m uvicorn src.main:app --reload --host 0.0.0.0 --port 8000` |
| Chạy frontend | `pnpm dev`           | `cd frontendvip` rồi `pnpm dev`                                                    |
| Test backend  | `make test`          | `.venv\Scripts\python -m pytest tests/ -v`                                         |
| Lint          | `make lint`          | `.venv\Scripts\python -m ruff check src tests`                                     |

- Backend chạy xong thì terminal đứng im sau dòng `Application startup complete.` là bình
  thường (đang chờ request), đừng tắt.
- Kiểm tra chế độ dữ liệu: `curl http://localhost:8000/health`. Demo phải có
  `"openalex_mode":"live"`.
- Mở app: http://localhost:8080.

## 4. Lưu ý khi chạy test

`pytest` dùng chung file `data/app.db` với app đang chạy, nên mỗi lần chạy test sẽ thêm
session rác ("RAG hallucination mitigation", "legacy session"…) vào dashboard. Không ảnh
hưởng kết quả, nhưng nên tạo session mới khi chụp ảnh/demo thay vì mở session cũ.

## 5. Lỗi thường gặp

| Triệu chứng                                  | Nguyên nhân                                    | Cách xử lý                                                   |
| -------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| `make : The term 'make' is not recognized`   | Windows không có `make`                        | Dùng lệnh PowerShell ở mục 3                                 |
| `pnpm : The term 'pnpm' is not recognized`   | Chưa cài pnpm                                  | `npm install -g pnpm@10.14.0`                                |
| Đăng ký báo `Failed to fetch`                | CORS chưa cho cổng 8080                        | Sửa `CORS_ORIGINS` (mục 2), chạy lại backend                 |
| Bấm "Chạy AI sàng lọc" xong không có nhãn AI | Key LLM sai/mẫu (lỗi 401) hoặc hết quota (429) | Điền key thật vào `.env`, chạy lại backend, bấm sàng lọc lại |
| `running scripts is disabled` khi cài pnpm   | PowerShell chặn script                         | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`        |
