# Evaluation Framework — LitReview Agent (P-107)

> Eval có 2 lớp: **offline stub** (template gốc — chạy không cần API key, chứng
> minh pipeline) và **eval thật của LitReview** (LLM thật qua OpenRouter — bằng
> chứng chất lượng). Kết quả thật: [results/](results/) — tổng hợp tại
> [docs/gate-3.md](../docs/gate-3.md) và [docs/test_report.md](../docs/test_report.md).

## 1. Eval THẬT của LitReview Agent (dùng cho chấm điểm)

| Script | Đo gì | Số LLM calls |
|---|---|---|
| `scripts/eval_screening_f1.py` | Screening Macro-F1 trên 15 paper corpus thật (so reference labels) | ~15 |
| `scripts/eval_output_metrics.py` | Summary Faithfulness + Citation Traceability + RAG Abstention | ~10 |
| `scripts/run_e2e_scenarios.py` | E2E 8 kịch bản PRD 15.3 (happy + 7 nhánh chặn tiêu cực) | ~20 |
| `scripts/eval_review.py` | Review flow eval | — |

**Kết quả lưu**: `results/screening_f1_report.json` · `results/output_metrics_report.json` ·
`results/e2e_run.log` · raw files `results/raw/MT-0*.txt` · manual acceptance
[results/eval-evidence-report.md](results/eval-evidence-report.md).

**Lưu ý quota**: OpenRouter free-tier 50 req/ngày (account-level, reset 00:00 UTC) —
chạy tuần tự các script, không song song.

## 2. Offline stub (template gốc — giữ cho regression pipeline)

| File | Vai trò |
|---|---|
| `golden_dataset.yaml` | Dataset 10 cases mẫu (happy / ambiguous / safety / citation / injection / robustness) |
| `run_eval.py` | Runner — chạy agent trên mỗi case, auto-check deterministic |
| `judge.py` | LLM-as-Judge — chấm faithfulness/helpfulness/safety/citation (1-5) |
| `cost_benchmark.py` | Ước chi phí chạy eval trên các model |
| `thresholds.yaml` | Gate: pass_rate ≥ 80%, judge avg ≥ 4.0, safety 0 fail |
| `results/report.md` | Báo cáo stub — ⚠️ chỉ chứng minh pipeline, không phải kết quả LitReview |

```bash
make eval                 # offline stub — không cần API key
make eval-strict          # fail khi dưới threshold
```

## 3. Tại sao quan trọng

- Cohort 1: chỉ 2/12 teams có evaluation evidence → mất điểm BTC.
- Eval thật = bằng chứng chất lượng cho Demo Day (F1 0.746, Faithfulness 1.0,
  Traceability 1.0 — xem gate-3.md); offline stub = regression safety khi đổi
  prompt/model mà không đốt quota. 
