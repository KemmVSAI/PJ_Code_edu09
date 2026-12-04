"""Screening Macro-F1 evaluation — chạy system screening thật trên corpus eval.

Quy trình theo docs/eval-dataset.md mục 3 (Bước 2-3) + PRD 15.3:
1. Gán nhãn độc lập "annotator 2" bằng LLM khác heuristic annotator 1
   (dùng model free hiện tại của hệ thống qua API /screen — chính là
   prediction của hệ thống khi evaluation).
2. Adjudication: nhãn hệ thống vs final_reference hiện có (annotator 1);
   mỗi lệch được ghi reason để người review lại (file adjudication.jsonl).
3. Macro-F1 trên 3 lớp chính (Relevant / Partially / Not Relevant) theo
   PRD 15.4 — Insufficient Evidence được tính riêng (abstention).

Chạy: python scripts/eval_screening_f1.py [--sample 15] [--full]
Xuất: eval/results/screening_f1_report.json
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, ".")

BASE = "http://localhost:8000/api/v1"
CORPUS = Path("eval/datasets/corpus_50.jsonl")
LABELS = Path("eval/datasets/screening_labels.jsonl")
OUT = Path("eval/results/screening_f1_report.json")

MAIN_CLASSES = ["Relevant", "Partially Relevant", "Not Relevant"]


_TOKEN = {"value": None}


def _auth_headers() -> dict:
    headers = {"Content-Type": "application/json"}
    if _TOKEN["value"]:
        headers["Authorization"] = f"Bearer {_TOKEN['value']}"
    return headers


def _ensure_auth() -> None:
    """Đăng ký+login user eval riêng (POST /sessions bắt buộc Bearer token)."""
    email = f"eval-{os.urandom(4).hex()}@test.dev"
    try:
        req = urllib.request.Request(
            BASE + "/auth/register",
            data=json.dumps({"email": email, "display_name": "Eval", "password": "evalpass123"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        _TOKEN["value"] = json.loads(urllib.request.urlopen(req, timeout=30).read())["token"]
    except urllib.error.HTTPError:
        req = urllib.request.Request(
            BASE + "/auth/login",
            data=json.dumps({"email": email, "password": "evalpass123"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        _TOKEN["value"] = json.loads(urllib.request.urlopen(req, timeout=30).read())["token"]


def post(path: str, payload: dict, timeout: int = 240) -> dict:
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode(),
        headers=_auth_headers(),
    )
    return json.loads(urllib.request.urlopen(req, timeout=timeout).read())


def get(path: str) -> dict:
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + path, headers=_auth_headers()), timeout=30).read())


def prf(relevant: int, retrieved: int, true_pos: int) -> tuple[float, float, float]:
    precision = true_pos / retrieved if retrieved else 0.0
    recall = true_pos / relevant if relevant else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
    return precision, recall, f1


def macro_f1(labels_true: dict[str, str], labels_pred: dict[str, str]) -> dict:
    """Macro-F1 trên 3 lớp chính; abstention + failure ghi riêng (PRD 15.4)."""
    per_class = {}
    f1s = []
    for cls in MAIN_CLASSES:
        relevant = sum(1 for v in labels_true.values() if v == cls)
        retrieved = sum(1 for v in labels_pred.values() if v == cls)
        tp = sum(1 for pid, t in labels_true.items() if t == cls and labels_pred.get(pid) == cls)
        p, r, f = prf(relevant, retrieved, tp)
        per_class[cls] = {"precision": round(p, 4), "recall": round(r, 4), "f1": round(f, 4), "support": relevant}
        f1s.append(f)
    macro = sum(f1s) / len(f1s) if f1s else 0.0
    # Technical failure / abstain: hệ thống trả classification_status != completed
    return {"per_class": per_class, "macro_f1": round(macro, 4)}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", type=int, default=30, help="kích thước mẫu phân tầng")
    ap.add_argument("--full", action="store_true", help="chạy toàn bộ 54 paper")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument(
        "--resume",
        help="file JSON {paper_id: label} từ run trước (tránh đốt lại LLM calls đã completed)",
    )
    args = ap.parse_args()

    labels = [json.loads(line) for line in open(LABELS, encoding="utf-8")]

    if args.full:
        subset = labels
    else:
        import random

        random.seed(args.seed)
        by_label: dict[str, list[dict]] = {}
        for item in labels:
            by_label.setdefault(item["final_reference"], []).append(item)
        subset = []
        for items in by_label.values():
            if args.full:
                subset.extend(items)
                continue
            # Stratified: chia đều sample cho các nhãn (≥2 mỗi nhãn)
            n = max(2, args.sample // len(by_label))
            subset.extend(random.sample(items, min(n, len(items))))

    resume_cache: dict[str, str] = {}
    if args.resume:
        raw = json.loads(Path(args.resume).read_text(encoding="utf-8"))
        resume_cache = {pid: lab for pid, lab in raw.items() if lab in MAIN_CLASSES}
        print(f"[resume] tái sử dụng {len(resume_cache)} nhãn từ run trước")

    _ensure_auth()
    print(f"[eval] screening trên {len(subset)} paper (free model — chậm, mỗi paper ~30-60s)")

    session = post("/sessions", {"message": "Techniques for mitigating hallucination in Retrieval-Augmented Generation (RAG) systems"})["session_id"]
    paper_ids = [x["paper_id"] for x in subset]
    # Thêm papers vào session (corpus eval KHÔNG dùng session demo — chống leakage)
    post("/sessions/papers", {"session_id": session, "paper_ids": paper_ids}, timeout=120)

    labels_true = {x["paper_id"]: x["final_reference"] for x in subset}
    labels_pred: dict[str, str] = {}
    failures: list[dict] = {}
    disagreements: list[dict] = []

    # Nhãn từ cache: KHÔNG call LLM lại (giữ nguyên prediction của run trước)
    for pid, lab in resume_cache.items():
        if pid in labels_true:
            labels_pred[pid] = lab
    to_run = [pid for pid in paper_ids if pid not in labels_pred]

    # Screen TỪNG paper (batch=1) + chờ giữa 2 call — model free giới hạn
    # req/phút (free-models-per-min); burst 4 song song gây 429 hàng loạt.
    for idx, pid in enumerate(to_run):
        try:
            resp = post("/screen", {"session_id": session, "paper_ids": [pid]}, timeout=600)
            # Map theo paper_id (robust) thay vì giả định thứ tự results[0]
            by_id = {r["paper_id"]: r for r in resp["results"]}
            r = by_id.get(pid)
            if r is None:
                failures[pid] = "response không chứa kết quả của paper yêu cầu"
            elif r["classification_status"] == "completed" and r["ai_classification"]:
                labels_pred[pid] = r["ai_classification"]
            elif r is not None:
                failures[pid] = r.get("classification_error", "")[:120]
            if (
                r is not None
                and pid in labels_true
                and labels_pred.get(pid)
                and labels_pred[pid] != labels_true[pid]
            ):
                disagreements.append(
                    {
                        "paper_id": pid,
                        "reference": labels_true[pid],
                        "system": labels_pred[pid],
                        "reason_system": (r.get("reason") or "")[:200],
                    }
                )
        except (urllib.error.URLError, TimeoutError) as exc:
            failures[pid] = f"request error: {exc}"
        print(
            f"  {idx + 1}/{len(to_run)}: {len(labels_pred)} completed, {len(failures)} failed"
        )
        time.sleep(25)

    scores = macro_f1(labels_true, labels_pred)
    evaluated = {pid: v for pid, v in labels_pred.items() if pid in labels_true}
    report = {
        "built_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "n_total": len(subset),
        "n_completed": len(evaluated),
        "n_failed": len(failures),
        "failures": failures,
        "labels_true": labels_true,
        "labels_pred": labels_pred,
        "disagreements": disagreements,
        "adjudication_needed": len(disagreements),
        **scores,
        "threshold_prd": 0.80,
        "pass": scores["macro_f1"] >= 0.80,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(f"\n[Macro-F1 trên 3 lớp chính]: {scores['macro_f1']} (PRD target ≥ 0.80 → {'PASS' if report['pass'] else 'FAIL'})")
    for cls, m in scores["per_class"].items():
        print(f"  {cls}: P={m['precision']} R={m['recall']} F1={m['f1']} (support {m['support']})")
    print(f"  technical failures: {len(failures)}")
    print(f"  disagreements cần adjudication: {len(disagreements)}")
    print(f"\n→ {OUT}")


if __name__ == "__main__":
    main()
