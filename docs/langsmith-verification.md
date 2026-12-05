# LangSmith — Lấy bằng chứng trace (hạng mục Reliability)

> Mentor requirement: "nhóm nào cũng phải làm LangSmith nếu dính agent". Hệ thống
> đã cấu hình sẵn — **không sửa code** (LangChain tự đọc env vars). Tài liệu này
> chỉ dẫn bước lấy bằng chứng: 1 screenshot trace LLM thật trên dashboard LangSmith.

## 1. Trạng thái cấu hình (đã xong trong code)

| Thành phần | Vị trí |
|---|---|
| Env vars | `.env.example` dòng 65–68: `LANGCHAIN_API_KEY` + `LANGCHAIN_PROJECT=ai20k-agent` + `LANGCHAIN_TRACING_V2=true` |
| Cơ chế | LangChain/LangGraph tự đọc 3 biến trên ở runtime — mọi LLM call (cascade classify/generate/judge) + agent graph node đều được trace, không thêm 1 dòng code nào |
| Ứng dụng | Mỗi LLM call đi qua `get_llm(task_type)` ([src/services/llm.py](../src/services/llm.py)) — 1 ChatOpenAI client ⇒ 1 run trên LangSmith |

## 2. Bước làm (≈ 5 phút)

### Bước 1 — Đảm bảo key đã có trong `.env`

```powershell
# Chỉ xem TÊN biến, không in giá trị
Select-String -Path .env -Pattern "^LANGCHAIN_" | ForEach-Object { $_.Line.Split("=")[0] }
```

Cần thấy 3 dòng: `LANGCHAIN_API_KEY`, `LANGCHAIN_PROJECT`, `LANGCHAIN_TRACING_V2`.
Nếu thiếu key thật: đăng nhập <https://smith.langchain.com> → Settings → API Keys
→ *Create API Key* → dán vào `LANGCHAIN_API_KEY=...` trong `.env`.

### Bước 2 — Chạy backend + 1 luồng sinh LLM call

```powershell
make run
```

(Sau đó dùng UI http://localhost:8080 hoặc gọi API.) Luồng nhanh nhất có LLM call:
tạo session → add 1 paper → tab Smart Screening → bấm **Run AI screening** (1 call
`classify`). Hoặc tab Trợ lý chat 1 câu (calls `agent`). Mỗi call ~5–15s.

### Bước 3 — Mở dashboard LangSmith

1. Truy cập <https://smith.langchain.com> → project **`ai20k-agent`** (hoặc giá trị
   `LANGCHAIN_PROJECT` trong `.env` của bạn)
2. Danh sách **Traces** hiện các run mới nhất — mỗi run 1 dòng: tên run
   (ChatOpenAI / chain node), model, tokens, latency, thời điểm

### Bước 4 — Chụp bằng chứng (screenshot nộp bài)

Vào 1 run vừa sinh → màn chi tiết hiển thị:

- **Input/Output đầy đủ** của prompt + response (chứng minh "trace prompt/response/tokens" — đúng deliverable #4 AI Logs)
- **Latency + token count** từng call
- Với luồng qua agent: thấy **cây node** (reason → act → assess → finalize) — chứng minh agent graph được trace

Chụp 2 màn hình là đủ:

| # | Chụp gì | Chứng minh |
|---|---|---|
| 1 | Danh sách Traces (project ai20k-agent) có run mới | LangSmith đang nhận trace từ app thật |
| 2 | Chi tiết 1 run: prompt/response + tokens + latency | Deliverable #4 "AI logs" — truy vết được LLM call |

Lưu vào `eval/results/langsmith/` (tạo thư mục nếu chưa có):
`screenshots/langsmith-traces-list.png`, `screenshots/langsmith-run-detail.png`
— rồi ghi link vào [gate-3.md](gate-3.md) bảng mục 4.1 dòng LangSmith.

## 3. Lưu ý

- **Không commit `.env`** (chứa key thật) — chỉ commit `.env.example` (đã có sẵn mẫu).
- Key LangSmith free tier đủ dùng (5.000 traces/tháng free).
- Trace chỉ sinh khi `LANGCHAIN_TRACING_V2=true` và có key hợp lệ — app vẫn chạy
  bình thường khi thiếu (degrade an toàn, không crash).
- Trace cũng phủ **NLI judge** (`nli_check_claims` dùng `get_llm("judge")`) — nếu
  muốn chụp riêng judge: Generate draft → từng claim có 1 run judge độc lập.
