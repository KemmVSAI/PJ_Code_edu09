"""Human annotation tool — gán nhãn 2 người độc lập cho screening eval
(PRD 15.2: hai annotator + adjudication khi bất đồng).

Cách dùng (2 người chạy riêng, không nhìn nhãn của nhau):
    python scripts/annotate_labels.py --labeler vieti
    python scripts/annotate_labels.py --labeler teammate

Mỗi paper hiện abstract + title + heuristic_label (chỉ tham khảo — KHÔNG bắt
buộc theo). Gõ nhãn: r / p / n / i (Relevant / Partially / Not / Insufficient),
s = skip (để sau), q = thoát. Ghi vào labeler1/labeler2 field tương ứng trong
eval/datasets/screening_labels.jsonl — KHÔNG ghi đè nhãn người kia.

Sau khi cả 2 annotate: chạy --adjudicate để liệt kê bất đồng → chọn final.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

LABELS_PATH = Path("eval/datasets/screening_labels.jsonl")

LABEL_MAP = {
    "r": "Relevant",
    "p": "Partially Relevant",
    "n": "Not Relevant",
    "i": "Insufficient Evidence",
}


def load() -> list[dict]:
    return [json.loads(l) for l in LABELS_PATH.read_text(encoding="utf-8").splitlines() if l.strip()]


def save(items: list[dict]) -> None:
    LABELS_PATH.write_text(
        "\n".join(json.dumps(x, ensure_ascii=False) for x in items) + "\n", encoding="utf-8"
    )


def annotate(labeler: str) -> None:
    items = load()
    done = sum(1 for x in items if x.get(labeler))
    print(f"[{labeler}] đã gán {done}/{len(items)} — tiếp tục các paper chưa gán.\n")
    for item in items:
        if item.get(labeler):
            continue
        print("=" * 70)
        print(f"[{item['paper_id']}] {item['title']}")
        abstract = (item.get("heuristic_reason") or "")[:200]
        corpus_entry = next(
            (c for c in load() if c["paper_id"] == item["paper_id"]), None
        )
        print(f"Heuristic (tham khảo): {item['heuristic_label']} — {item['heuristic_reason']}")
        print("Nhãn: r = Relevant | p = Partially | n = Not | i = Insufficient | s = skip | q = quit")
        while True:
            choice = input("> ").strip().lower()
            if choice == "q":
                save(items)
                print("Đã lưu — chạy lại lệnh này để tiếp tục.")
                return
            if choice == "s":
                break
            if choice in LABEL_MAP:
                item[labeler] = LABEL_MAP[choice]
                print(f"  → {labeler} = {LABEL_MAP[choice]}\n")
                break
            print("  Không hợp lệ — r/p/n/i/s/q")
    save(items)
    total = sum(1 for x in items if x.get(labeler))
    print(f"[{labeler}] hoàn thành {total}/{len(items)}")


def adjudicate() -> None:
    items = load()
    disagreements = [x for x in items if x.get("labeler1") and x.get("labeler2") and x["labeler1"] != x["labeler2"]]
    if not disagreements:
        print("Không có bất đồng — cả 2 annotator đồng ý trên các paper đã gán đủ.")
        return
    print(f"{len(disagreements)} bất đồng cần adjudication:\n")
    for item in disagreements:
        print("=" * 70)
        print(f"[{item['paper_id']}] {item['title']}")
        print(f"  labeler1: {item['labeler1']} | labeler2: {item['labeler2']}")
        print(f"  Heuristic: {item['heuristic_label']} — {item['heuristic_reason']}")
        print("Chọn final: r/p/n/i (hoặc Enter = giữ heuristic)")
        while True:
            choice = input("> ").strip().lower()
            if choice == "":
                item["final_reference"] = item["heuristic_label"]
                item["adjudicated_by"] = "heuristic-fallback"
                break
            if choice in LABEL_MAP:
                item["final_reference"] = LABEL_MAP[choice]
                item["adjudicated_by"] = "human-adjudication"
                break
            print("  r/p/n/i hoặc Enter")
    save(items)
    done = sum(1 for x in items if x.get("labeler1") and x.get("labeler2"))
    print(f"\nHoàn thành adjudication — {done} paper có đủ 2 nhãn.")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--labeler", help="tên annotator (vieti / teammate) — gán nhãn")
    ap.add_argument("--adjudicate", action="store_true", help="giải quyết bất đồng")
    args = ap.parse_args()
    if args.adjudicate:
        adjudicate()
    elif args.labeler:
        annotate(args.labeler)
    else:
        ap.print_help()


if __name__ == "__main__":
    main()
