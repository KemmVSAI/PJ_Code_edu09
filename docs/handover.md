# Handover Guide — Nhận bàn giao LitReview Agent và làm tiếp

> Phục vụ checklist B4 (mục #79 "người ngoài nhận bàn giao làm tiếp được ngay").
> Đọc docs này + CLAUDE.md (invariants kỹ thuật) là đủ bắt đầu. Mọi link truy
> được trên repo.

## 1. Bản đồ code — ai giữ gì, ở đâu

```
src/
  main.py                  App entry, mount /api/v1, /health (openalex_mode)
  config.py                Pydantic Settings — mọi env var, giá trị mặc định
  api/routes.py            43 endpoint: auth(4) + session/ownership + W1–W5 + chat/SSE + claim mgmt (draft/claims PATCH + verify)
  models/schemas.py        Pydantic contracts: PaperOut, SessionOut, Rank*, Draft*, Auth*
  services/
    session_store.py       NƠI DUY NHẤT chạm SQLite (46 hàm; WAL, per-thread conn)
    openalex.py            Connector search/get_by_id; normalize work JSON
    venue_quality.py       Bảng tra hạng venue (CORE A*/A/B/C + SJR Q1/Q2), lru_cache
    ranking_service.py     Ranking 4 tiêu chí — DETERMINISTIC, 0 LLM
    screening.py           LLM 4 nhãn + evidence; retry; fail → không gán nhãn giả;
                           prompt v2 boundary-calibrated (F1 0.805)
    summary_service.py     Tóm tắt 5 trường; "Not mentioned" khi thiếu
    rag_service.py         RAG trên Confirmed Corpus; abstain khi thiếu evidence
    generator_service.py   Matrix (không LLM) + Draft + claim resolve/verify
                           (contiguous verbatim + evidence-match fallback) + NLI check
    auth_service.py        scrypt + token hash-at-rest + ownership
    llm.py                 get_llm(task) — cascade classify/generate/judge + fallback
                           + key rotation (OPENROUTER_API_KEYS / GEMINI_API_KEYS CSV)
    query_preprocess.py    Tách năm + strip cụm lệnh + LLM rewrite 3 nhóm + gợi ý
                           term học thuật + sort mới-first (LRU 256)
    bibtex_service.py      Xuất BibTeX + RIS từ Confirmed Corpus
  observability.py         (src/) Prometheus /metrics + 4 chỉ số LLM/rate-limit + OTel → Jaeger (OTEL_ENABLED)
  agents/
    graph.py               LangGraph ReAct: entry→guardrail→reason→act→(HITL)→finalize
    state.py               AgentState — THÊM NODE PHẢI SỬA STATE (CLAUDE.md)
    nodes/                 reason/act/assess/finalize (HITL human_review_node)
    tools/                 TOOL_REGISTRY (10 tools): search_knowledge (corpus thật),
                           calculate, mcp_knowledge_lookup (ủy quyền corpus),
                           send_email (demo HITL) + 5 workflow tools (get_session_status,
                           list_corpus, list_screening_pending, run_screening,
                           generate_synthesis — feedback 05/12)
frontendvip/client/
  lib/api.ts               ĐIỂM DUY NHẤT gọi backend — mọi fetch qua đây
  lib/paper-adapter.ts     Map Paper BE → UI shape
  lib/use-api.ts           React hooks gọi api.ts
  pages/                   Index (dashboard) / ResearchChat / ReviewExport (Draft Editor tích hợp — /draft-editor redirect)
  components/research/     Tab AcademicSearch/SmartScreening/QaView (1 chat)/CompareView (Summary+Matrix)/ReviewExport + workspace hooks
  i18n/                    VI/EN — thêm key cả 2 locale
```

## 2. Invariants — 7 quy tắc không được phá (đọc CLAUDE.md đầy đủ)

1. **CODE WINS** — code là source of truth, .md chỉ tóm tắt.
2. **Fail loudly** — except → log FAILED + raise; CẤM silent fallback.
3. **Ranking ≠ Screening** — ranking sắp xếp (deterministic); screening phân loại
   (LLM); quyết định cuối thuộc người. Không hiển thị điểm ranking như độ tin cậy.
4. **Lỗi kỹ thuật ≠ nhãn nghiệp vụ** — lỗi → `failed/timeout`, không gán nhãn giả.
5. **Judge ≠ generate** — `get_llm("judge")` raise nếu trùng model.
6. **Không suy diễn** — thiếu → "Not available"/abstain; evidence nguyên văn;
   claim unsupported chặn approve (FR-APR-09).
7. **API contract FE↔BE** — đổi route BE → chạy `python scripts/check_api_match.py`
   và sửa `api.ts` cùng PR.

## 3. Task hằng ngày — lệnh bắt buộc trước khi push

```powershell
ruff check src/ tests/        # CI dùng ruff MỚI HƠN local — nếu local pass mà
                              # CI fail I001: chạy `ruff --fix` rồi xem lại
pytest tests/ -q              # 339 test, không cần API key
cd frontendvip; npx tsc --noEmit; npx vitest --run   # FE
```

Commit message: **Conventional Commits** (`feat:`, `fix:`, `docs:`…) + tiếng
Việt — đã có lần CI fail vì import sort (ruff version chênh), đừng lặp lại.

## 4. Việc tiếp theo đã biết — nhận bàn giao là làm ngay

> Cập nhật 04/12: Deploy production ✅ (FE https://litreview-107.vercel.app · BE
> https://pjcodeedu09-production-c28315b6.up.railway.app) và Pilot 15 feedback ✅
> — 2 việc ưu tiên cao nhất đã xong. Macro-F1 0.805 đạt target.

| Việc | Ở đâu đã ghi | Ưu tiên |
|---|---|---|
| Human annotation F1 lớp Partially (2 annotator người thật — tool `scripts/annotate_labels.py` sẵn sàng) | eval/datasets/screening_labels.jsonl (labeler1/labeler2/adjudicated_by) | Cao |
| Dashboard vận hành (query DB → 1 trang admin) | tradeoffs_and_operations.md mục 3 (metric + ngưỡng định nghĩa xong) | Trung |
| Slides Demo Day (từ outline sẵn) | pitch_and_qa.md Phần 1 | Trước Demo Day |
| Full-text PDF + đa nguồn (US-08) | PRD P2; điểm mở: source_type/chroma config | Dài hạn |
| Role-based quyền Reviewer | PRD mục roles; ownership đã ở tầng route | Dài hạn |
| Dọn dead code FE (research-papers/service/data mock fixtures ~768 dòng) | ui_ux_report.md mục 4 | Nhẹ — không gấp |

## 5. Debug nhanh — lỗi hay gặp

| Triệu chứng | Nguyên nhân | Xử lý |
|---|---|---|
| `429` / `failed` screening | Hết quota LLM 50 req/ngày (OpenRouter/Gemini free) | Key rotation CSV tự chuyển key; nếu vẫn 429 chờ reset 00:00 UTC; KHÔNG "fix" bằng silent fallback |
| `403` lẻ tẻ khi screening | Gemini capacity tạm thời (transient) | classify_paper tự retry transient 3 attempts backoff (05/12); vẫn failed → chạy lại qua `eval_screening_f1.py --resume` |
| `400 Request path cannot be relayed` | Sự cố OpenRouter platform | Test curl trực tiếp; chờ |
| Gemini 503 capacity | model lớn quá tải | Smart defaults `":free"` → flash-lite; hoặc chờ |
| `/rank` 404 "Paper không trong Working Set" | Paper chưa add vào session | POST /sessions/papers trước |
| FE trắng trang khi thêm paper | (đã fix BUG-B) paper thiếu trường | Đảm bảo mapApiPaper nhận đủ trường |
| CI fail I001 import sort | ruff version chênh local vs runner | `ruff --fix` + commit |
| SQLite `database is locked` | (đã fix) WAL + busy_timeout 30s | Không mở nhiều process ghi cùng lúc |

## 6. Tài liệu liên quan (đọc theo nhu cầu)

| Cần hiểu | Đọc |
|---|---|
| Kiến trúc 2 đường xử lý | docs/architecture_diagram.md |
| Guardrails 4 tầng | docs/guardrails.md |
| PRD + user story + AC | docs/prd.md |
| Eval metrics + cách chấm | eval/results/ + docs/eval-dataset.md |
| Số liệu giá trị + ROI | docs/value_quantification.md |
| Tradeoff kỹ thuật + vận hành | docs/tradeoffs_and_operations.md |
| Pitch + Q&A phản biện | docs/pitch_and_qa.md |
| Test + hướng dẫn giám khảo | docs/test_report.md |
| Phản hồi → thay đổi (liệu sản phẩm có "nghe" không) | docs/feedback_to_changes.md |
| Trạng thái Gate nộp bài | docs/gate-1.md / gate-2.md / gate-3.md |
| UI/UX hiện trạng + checklist responsive | docs/ui_ux_report.md |
