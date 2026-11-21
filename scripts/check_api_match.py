"""Match check chính xác: template literals ${} <-> {param} FastAPI."""
import re

fe = open("frontendvip/client/lib/api.ts", encoding="utf-8").read()
hook = open(
    "frontendvip/client/components/research/use-research-workspace.ts", encoding="utf-8"
).read()

fe_calls = set(re.findall(r"API_BASE\}([^\"`]+)", fe))
fe_calls |= set(re.findall(r"/api/v1[^\"`$]*", hook))

be = open("src/api/routes.py", encoding="utf-8").read()
be_routes = re.findall(r'@router\.(get|post|patch|delete|put)\("([^"]+)"', be)


def norm_fe(p):
    # /sessions/${sessionId}/papers/${paperId}/summary -> /sessions/{}/papers/{}/summary
    p = re.sub(r"\?.*$", "", p)
    p = re.sub(r"\$\{[^}]*\}", "{}", p)
    if p.endswith("/"):
        p += "X"  # bare prefix
    return p


def norm_be(p):
    p = re.sub(r"\{[^}]+\}", "{}", p)
    return p


be_set = {(m, norm_be(r)) for m, r in be_routes}

print("FRONTEND -> BACKEND MATCH:")
misses = 0
for c in sorted(fe_calls):
    n = norm_fe(c.replace("/api/v1", "", 1) if c.startswith("/api/v1") else c)
    # Guess method set (frontend uses these; any method match is enough for path check)
    hit = any(n == be_path for _, be_path in be_set)
    if not hit and n.endswith("{}"):
        hit = any(n + "{}" == be_path or n == be_path for _, be_path in be_set)
    status = "OK " if hit else "MISS"
    if not hit:
        misses += 1
    print(f"   {status} {c}")

print(f"\nTOTAL MISSES: {misses}")
