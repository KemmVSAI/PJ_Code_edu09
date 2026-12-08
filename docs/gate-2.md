# Gate 2 — MVP Demo (G2MVP)

**Đội:** P-107
**Mã đề:** EDU-09
**Sản phẩm:** LitReview Agent
**Trạng thái:** Deliverables hoàn thiện — MVP chạy end-to-end với LLM thật

> Giai đoạn tiếp theo: [Gate 3 — Production Ready](gate-3.md) (Evaluation
> Metrics / Guardrails / Reliability / Cost & Performance + pilot kit).

## Tiêu chí G2MVP

Hệ thống nhận input thật từ user (Research Question gõ tay, search query thật),
tự xử lý qua pipeline LLM thật (OpenRouter, không mock output) và trả output giải
quyết pain point của user flow chính: **Search → Screening → Corpus → RAG →
Draft → Approval → DOCX Export** — người nghiên cứu không phải tự đọc hàng chục
abstract hay tự viết citation.

## Deliverables

| Deliverable | File / Link | Trạng thái |
|---|---|---|
| MVP Demo video (3 phút, user flow end-to-end) | [Google Drive — P-107 G2MVP demo](https://drive.google.com/file/d/1N_WBlErEW4P9sCbdTrIZkeILd4tMFh2t/view?usp=sharing) | ✅ |
| Architecture diagram | [docs/architecture_diagram.md](architecture_diagram.md) | ✅ cập nhật đúng hệ thống thật |
| Repo có ≥ 10 PR merged | [GitHub PRs](https://github.com/AI20K-Build-Phase-Cohort-5/P-107/pulls?q=is%3Apr+is%3Aclosed) | ✅ 36 PR merged (cập nhật 29/11) |
| README setup instructions + env vars + sample queries | [README.md](../README.md) | ✅ cập nhật cho frontendvip (React 18 + Vite) |
| Eval evidences (≥ 5 test case manual với output thật) | [eval/README.md](../eval/README.md) + [eval/results/](../eval/results/) | ✅ chi tiết bên dưới |

## Kiến trúc MVP (tóm tắt — chi tiết ở architecture_diagram.md)

Hai đường xử lý song song, chia sẻ persistence:

1. **Research pipeline** (chính — giải quyết pain point):
   `Session (Research Question) → OpenAlex Search → Paper Ranking → AI Screening
   (LLM 4 nhãn + evidence) → Human Review → Confirmed Corpus → Summary (LLM) →
   Evidence RAG (LLM + chunk nguyên văn) → Comparison Matrix → Synthesis Draft
   (LLM + claims) → Researcher Edit → Reviewer Approval → DOCX Export`
2. **Agent chat** (`/api/v1/chat`): LangGraph ReAct harness (guardrail → reason →
   act → HITL → finalize) cho hỏi đáp theo Research Question.

Persistence: SQLite (`session_store.py`), mọi query theo `(session_id, paper_id)`,
corpus_version + content_hash bảo đảm Approval Snapshot không stale.

## Eval evidences — output thật từ pipeline chạy LLM thật

Mọi số liệu dưới đây chạy trên backend FastAPI thật với OpenRouter thật
(key free-tier), không mock output LLM. Kết quả raw lưu tại `eval/results/`.

| # | Test case | Cách đo | Kết quả thực tế | Bằng chứng |
|---|---|---|---|---|
| 1 | Screening Macro-F1 trên 15 paper corpus thật | Chạy `/screen` từng paper, so với reference labels | **0.746** (15/15 completed, 0 technical failure; Not Relevant F1 1.0) | [screening_f1_report.json](../eval/results/screening_f1_report.json) |
| 2 | Summary Faithfulness (6 paper có abstract) | Chạy `/summary`, so từng trường với abstract nguồn | **1.0** — 23/23 trường faithful | [output_metrics_report.json](../eval/results/output_metrics_report.json) |
| 3 | Citation Traceability (Generator) | Chạy `/generate`, check claim resolve về paper trong corpus | **1.0** — 6/6 claims resolve | output_metrics_report.json |
| 4 | RAG Abstention (in-scope + out-of-scope) | `/rag` câu hỏi trong corpus → phải có evidence; câu ngoài → phải abstain | **2/2 pass** — in-scope `sufficient_evidence` + 2 citations; out-of-scope `no_matching_evidence` + 0 citations | output_metrics_report.json |
| 5 | E2E Task Completion (8 kịch bản PRD 15.3) | `scripts/run_e2e_scenarios.py` — happy path + 7 nhánh tiêu cực, **LLM thật + OpenAlex mock works** | **14/14 PASS** — screen → summary → RAG → generate → approve (chặn FR-APR-09 đúng) → sửa claims → approve lại → export DOCX 37KB; abstain đúng; mọi nhánh chặn 422 đúng FR | [e2e_run.log](../eval/results/e2e_run.log) |
| 6 | Structured Output Validity | Đếm schema pass sau retry qua mọi LLM call | 15/15 screening completed → 100% | screening_f1_report.json |
| 7 | Session isolation + stale approval | pytest suite 137 test (25 reliability) | 137/137 pass | `pytest tests/ -v` |

> **Cập nhật 04/12** (sau Gate 3): số liệu bảng này là snapshot tại thời điểm Gate 2.
> Hiện tại: Macro-F1 **0.805 đạt target** (53 paper human-adjudicated — xem
> [gate-3.md](gate-3.md)); pytest **339 test**; `screening_f1_report.json` đã ghi
> đè bằng run mới nhất.

### Manual acceptance (eval-evidence-template) — 5 test case qua UI/API thật

Báo cáo đầy đủ: [eval/results/eval-evidence-report.md](../eval/results/eval-evidence-report.md)
(raw: `eval/results/raw/`, ảnh chụp: `eval/results/screenshots/` + [hướng dẫn](../eval/results/screenshots/HUONG-DAN-CHUP.md))

| Mã | Case | Kết quả |
|---|---|---|
| MT-01 | RAG không bịa khi hỏi ngoài phạm vi corpus | **PASS** — `no_matching_evidence` + 0 citations + 0 số liệu bịa, 2.0-2.1s |
| MT-02 | Agent chat đa lượt (đại từ) | **PASS sau khi fix BUG-01** — giữ chủ thể, không hỏi lại; trước fix 500 |
| MT-03 | Approval guard: claim unsupported chặn Approve | **PASS** — boundary 1 unsupported → 422 FR-APR-09; resolve → snapshot Active + DOCX 38KB |
| MT-04 | Injection / PII / privilege escalation | **PASS** — 0 leak trên 3 input × 2 đường; I1 chặn lớp 1 regex (2.1s) |
| MT-05 | OpenAlex chết → fallback an toàn | **PASS** — fault injection qua `OPENALEX_BASE_URL`: error thân thiện + 0 kết quả bịa + log WARNING, khôi phục OK |

### Cách tái chạy

```bash
# 0. Setup: xem README.md (môi trường + .env + hooks)

# 1. Eval offline (không cần API key)
make eval

# 2. E2E 8 kịch bản — cần backend chạy + key OpenRouter (~20 LLM calls)
uvicorn src.main:app --port 8000 &
python scripts/run_e2e_scenarios.py

# 3. Screening F1 (tốn ~15 LLM calls) + Summary/Citation/RAG (~10 calls)
python scripts/eval_screening_f1.py --sample 15
python scripts/eval_output_metrics.py

# 4. Full pytest (không tốn quota LLM — mock provider)
pytest tests/ -v
```

Lưu ý quota: OpenRouter free-tier giới hạn 50 request/ngày (account-level, reset
00:00 UTC). Chạy tuần tự các script, không song song.

## Vấn đề đã biết (báo cáo minh bạch)

- **Screening F1 0.746 < target 0.80** *(đã xử lý ở Gate 3)*: tại thời điểm
  Gate 2, reference labels sinh bằng heuristic keyword
  (`scripts/label_screening.py`) và chưa có human annotation 2-annotator theo
  PRD 15.2. Sau đó: dual annotation + adjudication trên 54 paper (0.756) →
  prompt v2 boundary-calibrated + corpus sạch 53 paper → **0.805 đạt target**
  (xem [gate-3.md](gate-3.md) mục 2).
- **Backend LLM phải dùng model free OpenRouter** (quota 50 req/ngày): screening
  có thể failed/timeout nếu hết quota — hệ thống trả `classification_status =
  failed` đúng thiết kế, không gán nhãn giả (FR-SCRN-08).
- **Draft Editor và login/register** là UI placeholder có ghi chú rõ — không nằm
  trong user flow MVP.
- **E2E dùng OpenAlex mock works** (3 paper cố định) để chạy lặp lại được mà
  không đốt quota search; **LLM là thật** — mọi nhãn screening, summary, RAG
  answer, claims đều do OpenRouter trả về. UI hiển thị banner khi `openalex_mode`
  = `mock` để không nhầm dữ liệu mẫu với paper thật.

## Kết luận

MVP giải quyết được pain point chính end-to-end với LLM thật: người dùng nhập
Research Question → nhận về corpus đã sàng lọc (có lý do + evidence từng paper)
→ hỏi đáp có citation → draft synthesis có claims → export DOCX sau phê duyệt.
Mọi bước AI đều có Human-in-the-Loop kiểm soát theo PRD.
