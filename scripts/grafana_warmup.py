"""Tạo traffic production thật → Grafana Cloud panels hết "No data".

Mục tiêu (08/12 — sau khi import dashboard lên Grafana Cloud):
1. `rate_limit_hits_total`   — bắn login sai >10 lần trong 60s → 429 (bucket auth)
2. `llm_calls_total` (ok)    — register → tạo session → search → add papers → screen
3. `llm_errors_total`        — chủ động screen 1 lần nữa (free-tier quota có thể 429
                               upstream → classify/error; nếu ok cũng không sao —
                               llm_calls_total vẫn tăng)

Cách dùng:
    python scripts/grafana_warmup.py [--base https://...railway.app] [--email you@x.com]

An toàn: chỉ dùng 1 email test, vài LLM call (~4-5, nằm trong quota free 50/ngày),
429 là hành vi thiết kế (Retry-After) — không crash gì.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
import uuid

BASE = "https://pjcodeedu09-production-c28315b6.up.railway.app"
API = f"{BASE}/api/v1"


def req(
    method: str,
    path: str,
    body: dict | None = None,
    token: str | None = None,
    timeout: float = 60.0,
    api: str = API,
) -> tuple[int, dict | list | str]:
    url = path if path.startswith("http") else f"{api}{path}"
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if token:
        r.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace")
            try:
                return resp.status, (json.loads(raw) if raw else {})
            except json.JSONDecodeError:
                return resp.status, raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        try:
            return e.code, (json.loads(raw) if raw else {})
        except json.JSONDecodeError:
            return e.code, raw


def step(msg: str) -> None:
    print(f"\n=== {msg}", flush=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=BASE)
    ap.add_argument("--email", default=None)
    ap.add_argument("--password", default="Warmup-2026-Prod")
    args = ap.parse_args()

    api = f"{args.base.rstrip('/')}/api/v1"

    email = args.email or f"grafana-warmup-{uuid.uuid4().hex[:8]}@test.local"

    # ------------------------------------------------------------------
    step("1) Rate-limit 429 — bucket auth (login sai liên tiếp >10/60s)")
    seen_429 = 0
    for i in range(14):
        code, _body = req("POST", "/auth/login", {"email": email, "password": "sai-mat-khau"}, api=api)
        mark = ""
        if code == 429:
            seen_429 += 1
            mark = " ← 429 (rate-limit hit)"
        print(f"  login #{i + 1}: {code}{mark}", flush=True)
        if seen_429 >= 3:
            break
    ll = f"ĐÃ TĂNG (+{seen_429})" if seen_429 else "chưa hit"
    print(f"  → rate_limit_hits_total bucket=auth: {ll}")

    # ------------------------------------------------------------------
    step("2) Register user test + tạo session + search + add papers")
    code, reg = req("POST", "/auth/register", {"email": email, "display_name": "Grafana Warmup", "password": args.password}, api=api)
    if code in (200, 201):
        token = reg["token"]
        print(f"  register: {code} (user mới)")
    else:
        # email trùng từ lần chạy trước → login
        code, reg = req("POST", "/auth/login", {"email": email, "password": args.password}, api=api)
        token = reg.get("token") if isinstance(reg, dict) else None
        if code != 200 or not token:
            print(f"  KHÔNG lấy được token (register {code}, login {code}): {reg}")
            return 1
        print(f"  register trùng → login: {code}")

    code, sess = req("POST", "/sessions", {"message": "Retrieval-augmented generation for evidence-based education research", "session_id": uuid.uuid4().hex}, token=token, api=api)
    if code != 201:
        print(f"  tạo session FAIL {code}: {sess}")
        return 1
    session_id = sess["session_id"]
    print(f"  session: {code} id={session_id[:12]}…")

    code, sr = req("POST", "/search", {"session_id": session_id, "query": "retrieval augmented generation education", "max_results": 5}, token=token, timeout=90, api=api)
    if code != 200:
        print(f"  search FAIL {code}: {sr}")
        return 1
    papers = [p["paper_id"] for p in sr.get("results", [])]
    print(f"  search: {code} → {len(papers)} paper ({sr.get('total_results', 0)} total)")
    if not papers:
        print("  Không có paper để screen — dừng ở đây (429 đã xong).")
        return 0

    code, ar = req("POST", "/sessions/papers", {"session_id": session_id, "paper_ids": papers[:5]}, token=token, timeout=90, api=api)
    print(f"  add papers: {code} added={ar.get('added')} skipped={ar.get('skipped_duplicates')}")

    # ------------------------------------------------------------------
    step("2b) Rate-limit 429 — bucket rag theo user (/rag 12/60s, bắn 15)")
    # Bucket auth theo IP — sau Railway proxy mỗi request IP khác nhau nên
    # login-sai không gộp key. Bucket rag key theo user_id (token hợp lệ)
    # → 15 request cùng user chắc chắn vượt 12 → 429. Corpus rỗng → trả
    # no_matching_evidence nhanh, KHÔNG tốn LLM.
    seen_429_rag = 0
    for i in range(15):
        code, _body = req(
            "POST", "/rag",
            {"session_id": session_id, "question": "warmup metric probe"},
            token=token, timeout=30, api=api,
        )
        mark = " ← 429 (rate-limit hit)" if code == 429 else ""
        if code == 429:
            seen_429_rag += 1
        if i < 3 or code == 429:
            print(f"  rag #{i + 1}: {code}{mark}", flush=True)
    print(f"  (tổng: 15 request, {seen_429_rag} bị 429)")
    print(f"  → rate_limit_hits_total bucket=rag: {'ĐÃ TĂNG (+' + str(seen_429_rag) + ')' if seen_429_rag else 'chưa hit'}")

    # ------------------------------------------------------------------
    step("3) Screen 5 paper — LLM calls (classify) thật")
    code, scr = req("POST", "/screen", {"session_id": session_id}, token=token, timeout=180, api=api)
    if code != 200:
        print(f"  screen FAIL {code}: {scr}")
        return 1
    statuses = {}
    for item in scr.get("results", []):
        s = item.get("classification_status")
        statuses[s] = statuses.get(s, 0) + 1
    print(f"  screen: {code} → classification_status: {statuses}")
    print("  (failed/timeout ở đây = llm_errors_total tăng — đúng thiết kế fail-loudly)")

    # ------------------------------------------------------------------
    step("Xong — đợi Grafana Cloud scrape chu kỳ tiếp theo (30s) rồi query lại panels")
    print(f"""
Trong Grafana Cloud Explore → Prometheus (job của bạn, ví dụ scrape_job="litreview-railway-prod"):
  rate_limit_hits_total   → 429 bucket auth (+{seen_429})
  llm_calls_total         → classify ok/error (mới +{len(papers[:5])})
  llm_errors_total        → nếu có classify error
  http_requests_total     → status 4xx/429 mới ở /api/v1/auth/login, /screen…""")
    return 0


if __name__ == "__main__":
    sys.exit(main())
