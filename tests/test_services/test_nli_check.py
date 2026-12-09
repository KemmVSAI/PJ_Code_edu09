"""NLI check tests — LLM-judge song song hạ grade claim (FB-10)."""

from __future__ import annotations

import asyncio

from src.services.generator_service import nli_check_claims


def _claim(text="X improves Y", status="supported", snippets=None):
    return {
        "claim_text": text,
        "claim_type": "factual",
        "paper_ids": ["W1"],
        "evidence_snippets": snippets or ["The study reports X improves Y."],
        "support_status": status,
    }


class _FakeResp:
    def __init__(self, content):
        self.content = content


def _patch_judge(monkeypatch, verdict):
    class FakeLLM:
        async def ainvoke(self, prompt):
            return _FakeResp(f'{{"verdict": "{verdict}", "reason": "test"}}')

    import src.services.generator_service as gs

    monkeypatch.setattr(gs, "get_llm", lambda _t: FakeLLM())

    async def fake_limited(llm, prompt):
        return await llm.ainvoke(prompt)

    monkeypatch.setattr(gs, "limited_ainvoke", fake_limited)


def test_supported_kept(monkeypatch):
    _patch_judge(monkeypatch, "supported")
    claims = [_claim()]
    out = asyncio.run(nli_check_claims(claims))
    assert out[0]["support_status"] == "supported"
    assert "nli_note" not in out[0]


def test_weak_downgraded(monkeypatch):
    _patch_judge(monkeypatch, "weak")
    claims = [_claim()]
    out = asyncio.run(nli_check_claims(claims))
    assert out[0]["support_status"] == "partially_supported"
    assert "nli_note" in out[0]


def test_contradicted_to_unsupported(monkeypatch):
    _patch_judge(monkeypatch, "contradicted")
    claims = [_claim()]
    out = asyncio.run(nli_check_claims(claims))
    assert out[0]["support_status"] == "unsupported"


def test_unsupported_claim_skipped(monkeypatch):
    """Claim đã unsupported không tốn judge call."""
    calls = []

    class CountingLLM:
        async def ainvoke(self, prompt):
            calls.append(1)
            return _FakeResp('{"verdict": "supported"}')

    import src.services.generator_service as gs

    monkeypatch.setattr(gs, "get_llm", lambda _t: CountingLLM())

    async def fake_limited(llm, prompt):
        return await llm.ainvoke(prompt)

    monkeypatch.setattr(gs, "limited_ainvoke", fake_limited)
    claims = [_claim(status="unsupported")]
    out = asyncio.run(nli_check_claims(claims))
    assert calls == []  # không gọi judge
    assert out[0]["support_status"] == "unsupported"


def test_judge_error_fail_safe(monkeypatch):
    """Judge lỗi → giữ nguyên grade (fail-safe, không crash generate)."""
    import src.services.generator_service as gs

    class BrokenLLM:
        async def ainvoke(self, prompt):
            raise RuntimeError("judge down")

    monkeypatch.setattr(gs, "get_llm", lambda _t: BrokenLLM())

    async def fake_limited(llm, prompt):
        return await llm.ainvoke(prompt)

    monkeypatch.setattr(gs, "limited_ainvoke", fake_limited)
    claims = [_claim()]
    out = asyncio.run(nli_check_claims(claims))
    assert out[0]["support_status"] == "supported"  # giữ nguyên


def test_no_evidence_skipped(monkeypatch):
    """Claim không có evidence → không judge."""
    import src.services.generator_service as gs

    monkeypatch.setattr(gs, "get_llm", lambda _t: (_ for _ in ()).throw(AssertionError("should not call")))
    claims = [_claim(snippets=[])]
    out = asyncio.run(nli_check_claims(claims))
    assert out[0]["support_status"] == "supported"
