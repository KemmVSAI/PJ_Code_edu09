"""Retry screening cho các paper failed trong F1 report — cập nhật report."""
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, ".")

BASE = "http://localhost:8000/api/v1"
REPORT = Path("eval/results/screening_f1_report.json")


def post(path: str, payload: dict, timeout: int = 240) -> dict:
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    return json.loads(urllib.request.urlopen(req, timeout=timeout).read())


def prf(relevant: int, retrieved: int, true_pos: int):
    precision = true_pos / retrieved if retrieved else 0.0
    recall = true_pos / relevant if relevant else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
    return precision, recall, f1


def macro_f1(labels_true: dict[str, str], labels_pred: dict[str, str]) -> dict:
    per_class = {}
    f1s = []
    for cls in ["Relevant", "Partially Relevant", "Not Relevant"]:
        relevant = sum(1 for v in labels_true.values() if v == cls)
        retrieved = sum(1 for v in labels_pred.values() if v == cls)
        tp = sum(1 for pid, t in labels_true.items() if t == cls and labels_pred.get(pid) == cls)
        p, r, f = prf(relevant, retrieved, tp)
        per_class[cls] = {"precision": round(p, 4), "recall": round(r, 4), "f1": round(f, 4), "support": relevant}
        f1s.append(f)
    return {"per_class": per_class, "macro_f1": round(sum(f1s) / len(f1s), 4) if f1s else 0.0}


def main() -> None:
    report = json.load(open(REPORT, encoding="utf-8"))
    session = None
    # tìm session eval vừa tạo (message "Evaluation corpus")
    sessions = json.loads(urllib.request.urlopen(BASE + "/sessions?limit=20", timeout=30).read())
    for s in sessions:
        if s["research_question"].startswith("Evaluation corpus"):
            session = s["session_id"]
            break
    if not session:
        print("không tìm thấy session eval")
        return

    failed = list(report["failures"].keys())
    print(f"retry {len(failed)} paper: {failed}")
    still_failed = {}
    for pid in failed:
        try:
            resp = post("/screen", {"session_id": session, "paper_ids": [pid]}, timeout=300)
            r = resp["results"][0]
            if r["classification_status"] == "completed" and r["ai_classification"]:
                report["labels_pred"][pid] = r["ai_classification"]
                del report["failures"][pid]
                if r["ai_classification"] != report["labels_true"][pid]:
                    report["disagreements"].append(
                        {
                            "paper_id": pid,
                            "reference": report["labels_true"][pid],
                            "system": r["ai_classification"],
                            "reason_system": (r.get("reason") or "")[:200],
                        }
                    )
                print(f"  {pid}: {r['ai_classification']}")
            else:
                still_failed[pid] = r.get("classification_error", "")[:120]
                print(f"  {pid}: FAILED again")
        except (urllib.error.URLError, TimeoutError) as exc:
            still_failed[pid] = str(exc)[:120]
            print(f"  {pid}: error {exc}")
        time.sleep(5)

    report["failures"] = still_failed
    report["n_failed"] = len(still_failed)
    labels_true = report["labels_true"]
    labels_pred = {k: v for k, v in report["labels_pred"].items() if k in labels_true}
    scores = macro_f1(labels_true, labels_pred)
    report.update(scores)
    report["pass"] = scores["macro_f1"] >= 0.80
    # unique disagreements
    seen = set()
    uniq = []
    for x in report["disagreements"]:
        key = (x["paper_id"], x["reference"], x["system"])
        if key not in seen:
            seen.add(key)
            uniq.append(x)
    report["disagreements"] = uniq
    report["adjudication_needed"] = len(uniq)

    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(f"\n[Macro-F1 sau retry]: {scores['macro_f1']} ({'PASS' if report['pass'] else 'FAIL'})")
    for cls, m in scores["per_class"].items():
        print(f"  {cls}: P={m['precision']} R={m['recall']} F1={m['f1']}")
    print(f"  failures còn lại: {len(still_failed)} | disagreements: {len(uniq)}")


if __name__ == "__main__":
    main()
