"""Chèn / gỡ 1 claim unsupported vào draft mới nhất của session — CHỈ để chụp ảnh
bằng chứng guardrail FR-APR-09 (docs/guardrails-safety-report.md, ảnh GS-03).

Giống bước B1 của MT-03: draft sinh thật thường 0 unsupported nên phải inject
1 claim để thấy UI chặn Approve. Ghi thẳng DB qua session_store (điểm duy nhất
chạm DB) — backend đang chạy đọc được ngay, không cần restart.

    python scripts/inject_unsupported_claim.py <session_id>           # chèn
    python scripts/inject_unsupported_claim.py <session_id> --remove  # gỡ lại

Claim chèn vào có tiền tố [GUARDRAIL-TEST] để không lẫn với claim thật.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.stdout.reconfigure(encoding="utf-8")

from src.services import session_store  # noqa: E402

MARK = "[GUARDRAIL-TEST]"


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    session_id = sys.argv[1]
    remove = "--remove" in sys.argv[2:]
    draft = session_store.get_latest_draft(session_id)
    if draft is None or "draft_id" not in draft:
        print(f"FAILED: session {session_id} chưa có draft — Generate trước.")
        return 1
    claims = [c for c in draft["claims"] if not str(c.get("claim_text", "")).startswith(MARK)]
    if not remove:
        claims.append(
            {
                "claim_text": f"{MARK} RAG eliminates 100% of hallucinations in every domain.",
                "claim_type": "factual",
                "paper_ids": [],
                "support_status": "unsupported",
            }
        )
    updated = session_store.update_draft_claims(session_id, draft["draft_id"], claims)
    print(f"draft_id={updated['draft_id']} unsupported_count={updated['unsupported_count']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
