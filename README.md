# LitReview Agent

AI Agent hỗ trợ quy trình Literature Review từ tìm kiếm và sàng lọc bài báo đến
bản nháp có citation/evidence và export DOCX sau khi người dùng phê duyệt.

Đội: **P-107** · Mã đề: **EDU-09** · Giai đoạn: **Gate 3 — Production Ready**

Tài liệu sản phẩm:

- [Gate 1 submission index](docs/gate-1.md) · [Gate 2 — MVP Demo](docs/gate-2.md) · [Gate 3 — Production Ready](docs/gate-3.md)
- [Project Brief](docs/brief.md)
- [Bounded research-gap investigation](docs/gap_investigation.md)
- [PRD](docs/prd.md)
- [Architecture Diagram](docs/architecture_diagram.md)
- [Wireframe / UI Flow](docs/ui-flow.md) · [Wireframe chi tiết](docs/wireframes.md)
- Đánh giá & vận hành: [Định lượng giá trị](docs/value_quantification.md) · [Tradeoff & vận hành](docs/tradeoffs_and_operations.md) · [Test report + hướng dẫn giám khảo](docs/test_report.md) · [Pitch + Q&A phản biện](docs/pitch_and_qa.md) · [Handover guide](docs/handover.md) · [Phản hồi → thay đổi](docs/feedback_to_changes.md) · [UI/UX report](docs/ui_ux_report.md)
- MVP Demo video: [Google Drive](https://drive.google.com/file/d/1kM-AA1ux9JqhD_4oQjPpwFCPDpMuBu8Y/view?usp=sharing)

Technical Guidebook: <https://phoenix.note.transformerlabs.ai/technical-book>

## Sản phẩm làm được gì (MVP)

**Đăng ký / đăng nhập tài khoản** (email + mật khẩu, bearer token) → nhập
**Research Question** → hệ thống tìm paper trên **OpenAlex**, xếp hạng theo
độ liên quan (0–100), AI sàng lọc 4 nhãn kèm **lý do + evidence nguyên văn**, bạn
Accept/Reject/Override để tạo **Confirmed Corpus** → tóm tắt 5 trường, hỏi đáp có
citation, so sánh matrix → sinh **Draft synthesis** có claims → phê duyệt →
**export DOCX**. Mọi bước AI đều có Human-in-the-Loop kiểm soát.

**Trò chuyện với agent** (tab Trợ lý): một chat duy nhất điều phối được cả
pipeline — hỏi trạng thái, liệt kê corpus, chạy AI screening, sinh bản tổng hợp
— rồi gợi ý nút nhảy thẳng tới tab tương ứng sau khi chạy xong. Draft có
**claim editor**: sửa từng claim và chạy verify lại (claim không còn evidence
chặn phê duyệt). Search nhận câu "mới nhất/gần đây" → sort theo ngày xuất bản
kèm gợi ý thuật ngữ học thuật.

## Yêu cầu

- Python 3.11+ (CI dùng 3.11)
- Node.js 20+ và pnpm (frontend)
- Key OpenRouter (LLM) — free tier chạy được
- Git
- Docker — tuỳ chọn, chỉ cần nếu chạy `docker compose`

## Bắt đầu

### 1. Clone repo của đội

```bash
git clone https://github.com/AI20K-Build-Phase-Cohort-5/P-107.git
cd P-107
```

### 2. Cài backend

```bash
python3.11 -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Cấu hình biến môi trường

```bash
cp .env.example .env
```

Các biến bắt buộc / hay dùng:

| Biến | Ý nghĩa | Bắt buộc? |
|---|---|---|
| `LLM_PROVIDER` | `openai`, `openrouter` hoặc `gemini` (Gemini qua endpoint tương thích OpenAI) | ✅ |
| `OPENROUTER_API_KEYS` | key(s) LLM bắt đầu `sk-or-v1-` — CSV được phép, xoay vòng khi 429/402 | ✅ khi provider=openrouter |
| `GEMINI_API_KEYS` | key(s) Google AI Studio — CSV được phép, xoay vòng như trên | ✅ khi provider=gemini |
| `MODEL_CLASSIFY` | model rẻ cho screening/routing (vd `particle-ai/particle-1:free`) | nên đặt |
| `MODEL_GENERATE` | model mạnh cho summary/RAG/generate (vd `recursive/flint-v1.0:free`) | nên đặt |
| `MODEL_JUDGE` | model chấm eval — **phải khác** `MODEL_GENERATE` | nên đặt |
| `LLM_MAX_TOKENS_CLASSIFY` / `LLM_MAX_TOKENS_GENERATE` | max_tokens theo task (model reasoning cần cao) | mặc định ổn |
| `OPENALEX_MOCK` | `true` = dữ liệu mẫu 3 paper, không cần network (UI sẽ hiện banner cảnh báo) | tuỳ chọn |
| `METRICS_BEARER_TOKEN` | bảo vệ `/metrics` — đặt trên Railway production, scrape job Grafana Cloud dùng Bearer cùng giá trị (rỗng = public, dev/test) | tuỳ chọn |
| `LANGCHAIN_TRACING_V2` / `LANGCHAIN_API_KEY` / `LANGCHAIN_PROJECT` | LangSmith trace mọi LLM call (local + Railway cùng 3 biến) | nên đặt |
| `AI_LOG_API_KEY` | key log AI từ [dashboard Phoenix](https://phoenix.note.transformerlabs.ai/api-keys) | ✅ cho chấm điểm |
| `CORS_ORIGINS` | origin frontend được phép gọi API | mặc định ổn |

Chi tiết đầy đủ: [.env.example](.env.example).

### 4. Cài hook ghi log AI

```bash
bash scripts/setup_hooks.sh                                      # Linux / macOS / Git Bash
powershell -ExecutionPolicy Bypass -File scripts\setup_hooks.ps1 # Windows PowerShell
```

Chạy một lần sau khi clone. Hook ghi lại prompt khi bạn dùng Claude Code, Cursor,
Codex CLI, Gemini CLI, Antigravity hoặc GitHub Copilot, và cài pre-push hook để
đẩy log lên server.

### 5. Chạy backend

```bash
uvicorn src.main:app --reload --port 8000
```

- Swagger UI: <http://localhost:8000/docs>
- Kiểm tra chế độ nguồn dữ liệu: `curl http://localhost:8000/health` →
  `openalex_mode` = `live` hoặc `mock`

### 6. Chạy frontend

```bash
cd frontendvip
pnpm install
pnpm dev          # http://localhost:8080
```

Frontend gọi backend tại `VITE_API_URL` (mặc định `http://localhost:8000`).

### 7. Sample queries dùng thử

| Bước | Thao tác trên UI | Sample input |
|---|---|---|
| Đăng ký | `/register` | Email + tên + mật khẩu (≥8 ký tự) — tạo xong tự đăng nhập |
| Đăng nhập | `/login` | Email + mật khẩu đã đăng ký |
| Tạo session | Dashboard → New session | Topic: `RAG hallucination mitigation` · RQ: `Techniques for mitigating hallucination in retrieval-augmented generation systems` |
| Search | Tab Academic search | Gõ câu tự nhiên ("Tìm giúp tôi các bài về giảm hallucination trong RAG") — AI dịch thành keywords; hoặc từ khóa truyền thống. Kết quả có nút "⚡ Đề xuất AI" cho nhãn ngay trên card |
| Ranking | Tab Smart screening (header "Trọng số Ranking") | chỉnh slider Semantic/Keyword/Methodology/Recency — tổng backend chuẩn hoá về 100% |
| Screening | Tab Smart screening → nút AI screen | đọc reason + evidence từng paper rồi Include/Exclude |
| Hỏi đáp | Tab Hỏi đáp (1 ô chat) | hỏi về corpus (`Phương pháp nào hiệu quả nhất?` — agent tự lấy evidence verbatim có citation) hoặc tìm paper mới (`tìm giúp tôi các bài về X` — agent search OpenAlex); câu ngoài phạm vi → hệ thống abstain |
| So sánh & Tóm tắt | Tab So sánh & Tóm tắt | trái: generate tóm tắt từng bài; phải: ma trận đọc từ tóm tắt (status bar báo X/Y bài sẵn sàng) |
| Draft | Review & Export → Generate | cần Confirmed Corpus trước |
| Export | Review & Export → Approve → Export DOCX | chặn nếu còn claim unsupported |

### 8. Chạy REAL mode — không mock (dùng cho demo + chụp evidence)

Mặc định backend đã chạy **real**: OpenAlex thật, LLM thật qua OpenRouter. Hai thứ
dưới đây mới có thể khiến hệ thống rơi vào mock — kiểm tra để demo không bị "dữ liệu mẫu":

**1. Tắt OpenAlex mock** — kiểm tra chế độ nguồn dữ liệu:

```bash
curl http://localhost:8000/health
```

- `"openalex_mode":"live"` → OpenAlex thật (đúng để demo).
- `"openalex_mode":"mock"` → đang dùng dữ liệu mẫu 3 paper (W1000…) và UI hiện
  banner vàng. Nguyên nhân: biến `OPENALEX_MOCK=true` đang set trong shell/docker
  khi start backend. Tắt bằng cách **bỏ biến môi trường này** rồi restart backend
  (`unset OPENALEX_MOCK` trên bash, hoặc mở PowerShell mới). UI không cần đổi gì —
  banner tự ẩn khi backend chuyển về live.

**2. Đảm bảo LLM thật** — `LLM_PROVIDER=openrouter` + `OPENROUTER_API_KEY` có trong
`.env` (bắt đầu `sk-or-v1-`). Mọi nhãn Screening/Summary/RAG/Generate là output LLM
thật; chỉ các message lỗi hệ thống (không phải content) là tiếng Việt từ backend.

**Checklist demo real:**

```bash
# 1. Health check — openalex_mode phải là "live"
curl http://localhost:8000/health

# 2. Backend KHÔNG được start với OPENALEX_MOCK / OPENALEX_BASE_URL khác mặc định

# 3. Frontend KHÔNG hiển thị banner vàng "MOCK MODE"

# 4. Search thử: kết quả trả về có paper_id dạng W44xxxxx (thật),
#    citations > 0, relevance_score > 0
```

⚠️ Lưu ý quota: OpenRouter free-tier giới hạn **50 request/ngày** (account-level,
reset 00:00 UTC). Một luồng demo full (screen 3 papers → RAG 2 câu → generate →
export) tốn ~8-10 calls. Nếu giữa demo gặp 429 → hệ thống trả `classification_status
= failed` đúng thiết kế (không bịa nhãn); chờ reset hoặc nạp $10 để mở 1000 req/ngày.

### 9. Chạy test + eval

```bash
make test                # pytest 345 test (không cần API key)
make lint                # ruff
make eval                # eval offline stub
python scripts/run_e2e_scenarios.py   # E2E 8 kịch bản — cần backend + key (≈20 LLM calls)
python scripts/eval_screening_f1.py   # Macro-F1 trên corpus 53 paper (≈53 LLM calls; --resume tái dùng kết quả cũ)
python scripts/eval_output_metrics.py # Summary/Citation/RAG (≈10 LLM calls)
```

Kết quả hiện tại: Screening Macro-F1 **0.805 ≥ 0.80 (PRD)** trên 53 paper
human-adjudicated — chi tiết [docs/gate-3.md](docs/gate-3.md).

Bằng chứng kết quả: [docs/gate-2.md](docs/gate-2.md) · [docs/gate-3.md](docs/gate-3.md) · [docs/test_report.md](docs/test_report.md) · [eval/results/](eval/results/).

## Template có sẵn những gì

> Phần này mô tả điểm xuất phát của template AI20K Agent — team đã phát triển
> thành LitReview Agent (xem các mục phía trên).

- **Cấu trúc thư mục tách lớp** — `agents/`, `api/`, `services/`, `models/` đã
  chia sẵn, không phải bàn lại từ đầu.
- **Code mẫu chạy được** — LangGraph agent (state, node, tool), FastAPI routes,
  Pydantic settings, schema.
- **Docker và CI** — Dockerfile multi-stage, `docker-compose.yml`, workflow
  GitHub Actions chạy `ruff` + `pytest` khi push lên `main`/`develop` và khi mở
  pull request vào `main`.
- **Technical Guidebook 10 chương** trong `docs/guide/`, đồng thời đọc được
  online.
- **Checklist 10 deliverables** của Demo Day.
- **AI usage logging** — hook cài sẵn cho 6 công cụ AI, log tự động gửi lên
  grading server mỗi lần `git push`.

## Bắt đầu — bản ngắn (chi tiết đầy đủ ở mục "Yêu cầu" phía trên)

### 1. Clone repo của đội

```bash
git clone https://github.com/AI20K-Build-Phase-Cohort-5/P-107.git
cd P-107
```

### 2. Cài môi trường + env + hooks (chi tiết: mục 2–4 phía trên)

```bash
python3.11 -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env           # điền OPENROUTER_API_KEY + AI_LOG_API_KEY riêng từng người
bash scripts/setup_hooks.sh    # Windows: powershell -ExecutionPolicy Bypass -File scripts\setup_hooks.ps1
```

### 3. Chạy server

```bash
uvicorn src.main:app --reload --port 8000
```

Swagger UI ở <http://localhost:8000/docs>. Hoặc dùng `make run`, `make test`,
`make lint`, `make eval` (chạy agent qua golden dataset — không cần API key) — xem
`Makefile`.

## Thành viên và vai trò

| Thành viên | MSSV | GitHub | Phạm vi phụ trách |
|---|---|---|---|
| Lê Đoàn Dương | 2A202603372 | [leduong04](https://github.com/leduong04) | Hoàn thiện module Review & Export: Approval Snapshot, kiểm tra điều kiện phê duyệt và DOCX Export. |
| Phạm Tuấn Cường | 2A202603584 | [Ptuancuong](https://github.com/Ptuancuong) | Xây dựng bộ dữ liệu đánh giá học thuật (Academic Evaluation Dataset), triển khai Guardrails 4 tầng, thiết kế Wireframes và thực hiện các Test Cases liên quan. |
| Lê Sỹ Long Nhật | 2A202603881 | [LongNhat2kruoi](https://github.com/LongNhat2kruoi) | Phát triển Frontend, hoàn thiện giao diện và trải nghiệm người dùng, sản xuất Demo Video, kiểm thử từng chức năng, phát hiện và sửa lỗi, thực hiện E2E Testing, phụ trách luồng bảo vệ dữ liệu trước khi xuất báo cáo. |
| Đinh Quốc Việt | 2A202603885 | [KemmVSAI](https://github.com/KemmVSAI) | Hoàn thiện và tích hợp Research Chat: Screening, Summary, Evidence RAG, Comparison Matrix, Generate Draft; rà soát và kiểm thử các chức năng toàn hệ thống, định hướng kỹ thuật và điều phối/chốt các thay đổi quan trọng. |

## Cấu trúc thư mục

```
src/
  agents/            LangGraph agent
    graph.py         State graph (nodes + edges)
    state.py         State schema (TypedDict)
    nodes/           Node functions
    tools/           Agent tools (@tool)
  api/routes.py      FastAPI endpoints
  models/schemas.py  Pydantic schemas
  services/          session_store (SQLite), openalex, venue_quality,
                     ranking_service, screening, summary, rag, generator,
                     auth_service, llm, docx, query_preprocess, bibtex
  observability.py   Prometheus /metrics (4 chỉ số LLM) + OTel → Jaeger
  config.py          Pydantic Settings
  main.py            App entry point
tests/               pytest suite (345 test, mock LLM)
scripts/             Hook ghi log AI + eval/E2E scripts
frontendvip/         Frontend React 18 + Vite + TS (pnpm)
  client/pages/      Route components
  client/lib/        api.ts (điểm gọi backend duy nhất) + hooks
docs/
  guide/             Technical Guidebook (nguồn của bản online)
  architecture_diagram.md
  gate-1/2/3.md      Submission index từng gate
eval/                Kết quả evaluation
presentation/        Slide và video Demo Day
reports/litreview-report/  Báo cáo PDF + slide PDF (slide_107_lrv.pdf)
JOURNAL.md           Development journal (deliverable #8)
WORKLOG.md           Worklog theo ngày (deliverable #9)
.claude/ .codex/ .cursor/ .gemini/ .agents/ .github/hooks/
                     Config hook cho từng công cụ
.github/workflows/   CI
Dockerfile           Multi-stage build
docker-compose.yml   Chạy backend bằng Docker
```

## Technical Guidebook

> Giáo trình mẫu của khóa (15 chương trong `docs/guide/` — chỉ số dưới là 10
> chương chính của bản online; `docs/guide/` không thuộc scope sửa của đội).

| Chương | Nội dung | Thời gian |
|---|---|---|
| 1 | Lời mở đầu — mục tiêu, cách sử dụng | 15 phút |
| 2 | Khởi tạo dự án — clone, setup, git workflow | 4 giờ |
| 3 | Thiết kế kiến trúc — 3-tier, diagram, ADR | 6 giờ |
| 4 | LangGraph Agent — state, node, edge, tool, RAG | 8 giờ |
| 5 | FastAPI — routes, validation, error handling, streaming | 6 giờ |
| 6 | Giao diện — React 18 + Vite (bản LitReview) | 6 giờ |
| 7 | DevOps — Docker, CI/CD, deploy, logging | 6 giờ |
| 8 | Kiểm thử — unit test, integration test, RAGAS | 4 giờ |
| 9 | Demo Day — 10 deliverables, checklist | 2 giờ |
| 10 | Tài nguyên — khoá học, tài liệu, BMAD method | tham khảo |

Đọc online tại <https://phoenix.note.transformerlabs.ai/technical-book>: đăng
nhập bằng GitHub (đúng account đã được BTC mời vào org của khoá), chọn tab
**Technical Book** ở sidebar trái. Bản offline nằm trong `docs/guide/`, mở được
bằng bất kỳ markdown viewer nào.

## 10 deliverables cho Demo Day

| # | Deliverable | Vị trí | Trạng thái |
|---|---|---|---|
| 1 | Source code | `src/` | ✅ Hoàn thiện |
| 2 | README | `README.md` | ✅ Viết riêng cho LitReview Agent |
| 3 | Architecture diagram | `docs/architecture_diagram.md` | ✅ Khớp hệ thống thật |
| 4 | AI logs | LangSmith (3 biến môi trường) + auto AI usage logging | ✅ Hook 6 tool hoạt động, pre-push đẩy server; trace thật: 10 traces project ai20k-agent ([screenshots](eval/results/langsmith/screenshots/)) |
| 5 | Live URL | [FE https://litreview-107.vercel.app](https://litreview-107.vercel.app) · [BE https://pjcodeedu09-production-c28315b6.up.railway.app/health](https://pjcodeedu09-production-c28315b6.up.railway.app/health) | ✅ Deploy 04/12, smoke test pass |
| 6 | Video demo | [Google Drive](https://drive.google.com/file/d/1kM-AA1ux9JqhD_4oQjPpwFCPDpMuBu8Y/view?usp=sharing) | ✅ 3 phút, flow end-to-end |
| 7 | Pitch deck | [reports/litreview-report/slide_107_lrv.pdf](reports/litreview-report/slide_107_lrv.pdf) (PDF) · `presentation/` (deck HTML) + [docs/pitch_and_qa.md](docs/pitch_and_qa.md) | ✅ Slide + kịch bản Q&A phản biện |
| 8 | Development journal | `JOURNAL.md` | ✅ Điền thật theo sprint |
| 9 | Worklog | `WORKLOG.md` | ✅ Điền thật theo ngày |
| 10 | Evaluation evidence | `eval/` + `docs/test_report.md` | ✅ Macro-F1 0.805 ≥ target, Faithfulness/Traceability 1.0, E2E 14/14 |

## Tech stack

| Lớp | Công nghệ |
|---|---|
| Agent | LangGraph 1.x + LangChain ≥1.4 |
| Backend | FastAPI ≥0.141 + Uvicorn |
| LLM | OpenRouter / Gemini / OpenAI-compatible API, key rotation CSV, cascade classify/generate/judge |
| Giao diện | React 18 + Vite + TypeScript + TailwindCSS (frontendvip/, pnpm) |
| Lint / test | ruff + pytest (345 test) + vitest + tsc |
| DevOps | Docker + GitHub Actions (self-hosted runner) |

## AI usage logging

Mọi prompt được ghi vào `.ai-log/session.jsonl` và tự động gửi lên grading server
ở bước pre-push.

| Công cụ | Cấu hình | Thời điểm ghi |
|---|---|---|
| Claude Code | `.claude/settings.json` | mỗi prompt (`UserPromptSubmit`) |
| Cursor | `.cursor/hooks.json` | mỗi prompt và khi dừng |
| OpenAI Codex CLI | `.codex/hooks.json`, `scripts/log_codex.py` | mỗi prompt; pre-push bổ sung prompt còn thiếu từ transcript Codex của repo |
| Gemini CLI | `.gemini/settings.json` | mỗi lượt agent chạy |
| GitHub Copilot | `.github/hooks/hooks.json` | mỗi prompt và cuối session |
| Antigravity IDE | `.agents/hooks.json` | mỗi prompt, kèm lần quét lại lúc `git push` |

Dùng ChatGPT hay công cụ web khác thì log thủ công:

```bash
bash scripts/_pyrun.sh scripts/log_manual.py --tool chatgpt --prompt "What you asked"
```

### Luồng hoạt động

Log đi qua hai chặng: **ghi** (mỗi khi bạn dùng AI) và **gửi** (mỗi khi bạn `git push`).

```mermaid
flowchart LR
    subgraph S1["Chặng 1 · GHI — mỗi khi dùng AI"]
        A["Công cụ AI<br/>Claude Code, Cursor, Codex,<br/>Gemini CLI, Copilot, Antigravity"]
        B["Hook trong repo<br/>gọi scripts/log_hook.py"]
        C[".ai-log/session.jsonl<br/>mỗi event một dòng JSON"]
        A -- "prompt · gọi tool · kết thúc lượt" --> B
        B -- "chuẩn hoá, ghi 1 dòng" --> C
    end

    subgraph S2["Chặng 2 · GỬI — mỗi lần git push"]
        D["git pre-push hook<br/>(cài bằng setup_hooks)"]
        E["scripts/submit_log.py<br/>đọc token trong .env<br/>gửi lô 500 dòng"]
        F[".ai-log/archive/<br/>log đã gửi"]
        G["Gửi lỗi: giữ lại trong<br/>session.jsonl, gửi lần push sau"]
        D --> E
        E -- "thành công" --> F
        E -- "lỗi mạng / token" --> G
    end

    subgraph S3["Hệ thống chấm"]
        H["POST /api/ingest<br/>xác định đội bằng token"]
        I["Kho log · Dashboard"]
        H -- "loại bản trùng" --> I
    end

    C -- "đọc session.jsonl" --> E
    E -- "Authorization: Bearer &lt;AI_LOG_API_KEY&gt;" --> H
```

Một số điểm cần nắm:

- Hook chỉ ghi khi repo có remote `origin`; không có `origin` thì event bị bỏ qua
  (không gắn được với đội nào).
- Token `AI_LOG_API_KEY` trong `.env` quyết định log thuộc đội nào. Trường `repo`,
  `student` trong log chỉ để đối chiếu, không dùng để xác định đội.
- `git push` không bao giờ bị chặn vì lỗi gửi log: log lỗi được giữ lại và gửi lại
  ở lần push sau.

#### Chuyện gì xảy ra khi push

```mermaid
sequenceDiagram
    actor U as Thành viên đội
    participant P as git pre-push
    participant S as submit_log.py
    participant L as .ai-log/
    participant API as /api/ingest

    U->>P: git push
    P->>P: log_antigravity.py --auto ghi thêm prompt Antigravity (nếu có)
    P->>S: chạy submit_log.py
    S->>L: đổi tên session.jsonl thành session.pending.*.jsonl
    Note over L: Event mới phát sinh lúc này ghi vào session.jsonl mới,<br/>không lẫn vào lô đang gửi
    S->>API: POST tối đa 500 dòng, header Authorization: Bearer <AI_LOG_API_KEY>
    alt Gửi thành công
        API-->>S: 202 Accepted (accepted, duplicates)
        S->>L: chép file pending vào archive/YYYY-MM-DD.jsonl, xoá file pending
        S->>L: quá 500 dòng thì phần dư trả lại session.jsonl
        Note over L: Phần dư gửi ở lần push sau
    else Lỗi mạng / 401 / 403
        S->>L: trả toàn bộ file pending lại session.jsonl
        Note over L: Lần push sau tự gửi lại
    end
    P-->>U: push tiếp tục bình thường (exit 0)
```

## Đóng góp

Repo này là open source. Đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước khi mở PR.

Nội dung trong `docs/guide/` là nguồn của Technical Book và được đồng bộ lên bản
online, nên mọi thay đổi ở đó cần review của
[@AI20K-Build-Phase/book-maintainers](https://github.com/orgs/AI20K-Build-Phase/teams/book-maintainers)
— xem [.github/CODEOWNERS](.github/CODEOWNERS).

Báo lỗ hổng bảo mật theo [SECURITY.md](SECURITY.md), đừng mở public issue.

## License

[MIT](LICENSE) — dùng tự do cho mục đích giáo dục.
