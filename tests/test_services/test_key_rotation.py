"""Key rotation tests — hết free request key này → chuyển key khác (feedback 02/12).

Chạy không cần LLM thật: test rotator logic + _rekey + limited_ainvoke với
fake LLM raise 429.
"""
from __future__ import annotations

import pytest

from src.services import llm as llm_mod
from src.services.llm import (
    _KeyRotator,
    _rekey_llm_client,
    get_api_key_for_call,
    limited_ainvoke,
    note_llm_quota_error,
)


@pytest.fixture(autouse=True)
def _fresh_rotator(monkeypatch):
    """Rotator sạch cho từng test + settings key giả 3 phần tử.

    Patch _resolve_keys của rotator instance — Settings là pydantic BaseSettings,
    monkeypatch property trên class không được."""
    monkeypatch.setattr(llm_mod, "_rotator", _KeyRotator())
    monkeypatch.setattr(
        llm_mod._rotator, "_resolve_keys", lambda: ["k1", "k2", "k3"]
    )
    yield


class TestKeyRotator:
    def test_pick_round_robin(self):
        seq = [get_api_key_for_call() for _ in range(6)]
        # 3 key quay vòng: k1,k2,k3,k1,k2,k3 (theo thứ tự lần đầu pick)
        assert seq == ["k1", "k2", "k3", "k1", "k2", "k3"]

    def test_quota_error_puts_key_on_cooldown(self):
        assert get_api_key_for_call() == "k1"
        noted = note_llm_quota_error("k1", 'Error code: 429 - Rate limit exceeded')
        assert noted is True
        # k1 cooldown → pick bỏ qua k1
        assert get_api_key_for_call() == "k2"
        assert get_api_key_for_call() == "k3"
        assert get_api_key_for_call() == "k2"  # quay vòng trong keys còn lại

    def test_402_also_cooldowns(self):
        assert get_api_key_for_call() == "k1"
        assert note_llm_quota_error("k1", "Error code: 402 - insufficient credits") is True
        assert get_api_key_for_call() != "k1"

    def test_non_quota_error_not_cooldown(self):
        assert get_api_key_for_call() == "k1"
        assert note_llm_quota_error("k1", "Error code: 400 - bad request") is False
        # k1 vẫn được pick (không cooldown)
        assert get_api_key_for_call() == "k2"
        assert get_api_key_for_call() == "k3"
        assert get_api_key_for_call() == "k1"

    def test_all_keys_cooled_returns_one_anyway(self):
        # Cạn cả 3
        for k in ("k1", "k2", "k3"):
            note_llm_quota_error(k, "Error code: 429")
        # Không crash — trả 1 key (client sẽ 429 lại → fail loudly ở caller)
        key = get_api_key_for_call()
        assert key in ("k1", "k2", "k3")

    def test_report_no_leak(self):
        note_llm_quota_error("k1", "Error code: 429")
        report = llm_mod.llm_keys_status()
        assert report["total"] == 3
        assert report["cooling_down"] == 1
        assert "k1" not in str(report)  # không lộ key

    def test_single_legacy_key_backward_compat(self, monkeypatch):
        """OPENROUTER_API_KEY đơn (không có list) → vẫn hoạt động."""
        rotator = _KeyRotator()
        monkeypatch.setattr(llm_mod, "_rotator", rotator)
        # _resolve_keys thật đọc settings: list rỗng + openrouter_api_key set
        monkeypatch.setattr(rotator, "_resolve_keys", lambda: ["legacy-key"])
        assert get_api_key_for_call() == "legacy-key"


class FakeLLM:
    """LLM giả — raise 429 cho key chỉ định, OK cho key khác."""

    def __init__(self, bad_keys: set[str]):
        self.openai_api_key = ""
        self._bad = bad_keys
        self.calls: list[str] = []

    async def ainvoke(self, prompt: str):
        self.calls.append(self.openai_api_key)
        if self.openai_api_key in self._bad:
            raise RuntimeError(f"Error code: 429 - Rate limit exceeded for {self.openai_api_key}")
        return "OK"


class TestLimitedAinvokeRotation:
    async def test_rotates_to_next_key_on_429(self):
        llm = FakeLLM(bad_keys={"k1"})
        llm.openai_api_key = get_api_key_for_call()  # k1
        result = await limited_ainvoke(llm, "q")
        assert result == "OK"
        # Call 1 với k1 (429) → cooldown k1 → call 2 với key khác
        assert llm.calls == ["k1", "k2"] or llm.calls == ["k1", "k3"]
        assert llm.calls[1] != "k1"

    async def test_raises_when_all_keys_exhausted(self):
        llm = FakeLLM(bad_keys={"k1", "k2", "k3"})
        llm.openai_api_key = get_api_key_for_call()
        with pytest.raises(RuntimeError, match="429"):
            await limited_ainvoke(llm, "q")
        # Đã thử cả 3 key (fallback pick lại k1 khi hết → tối đa 4 attempts)
        assert set(llm.calls) == {"k1", "k2", "k3"}
        assert len(llm.calls) <= 4

    async def test_non_quota_error_raises_immediately(self):
        llm = FakeLLM(bad_keys=set())

        async def bad_network(prompt: str):
            llm.calls.append(llm.openai_api_key)
            raise RuntimeError("Error code: 500 - internal error")

        llm.ainvoke = bad_network
        llm.openai_api_key = "k1"
        with pytest.raises(RuntimeError, match="500"):
            await limited_ainvoke(llm, "q")
        assert len(llm.calls) == 1  # không rotate cho lỗi non-quota


class TestRekeyClient:
    def test_rekey_sets_api_key_and_invalidates_clients(self):
        llm = FakeLLM(bad_keys=set())
        llm.root_client = object()  # giả lập client cache
        _rekey_llm_client(llm, "new-key")
        assert llm.openai_api_key == "new-key"
        assert llm.root_client is None


class TestInvokeWithKeyRotation:
    """Agent nodes (reason/finalize) dùng invoke_with_key_rotation — không
    semaphore, rotate 429/402."""

    async def test_rotates_on_quota_error(self, monkeypatch):
        monkeypatch.setattr(llm_mod, "_rotator", _KeyRotator())
        monkeypatch.setattr(llm_mod._rotator, "_resolve_keys", lambda: ["k1", "k2"])

        class FakeLLM:
            def __init__(self):
                self.openai_api_key = "k1"
                self.calls = []
                self.bad = {"k1"}

            async def ainvoke(self, prompt):
                self.calls.append(self.openai_api_key)
                if self.openai_api_key in self.bad:
                    raise RuntimeError("Error code: 429 - rate limited")
                return "OK"

        llm = FakeLLM()
        result = await llm_mod.invoke_with_key_rotation(llm, "q")
        assert result == "OK"
        assert llm.calls == ["k1", "k2"]

    async def test_non_quota_raises_immediately(self, monkeypatch):
        monkeypatch.setattr(llm_mod, "_rotator", _KeyRotator())

        class FakeLLM:
            openai_api_key = "k1"

            async def ainvoke(self, prompt):
                raise RuntimeError("Error code: 500 - internal")

        with pytest.raises(RuntimeError, match="500"):
            await llm_mod.invoke_with_key_rotation(FakeLLM(), "q")

    async def test_all_exhausted_raises_message(self, monkeypatch):
        monkeypatch.setattr(llm_mod, "_rotator", _KeyRotator())
        monkeypatch.setattr(llm_mod._rotator, "_resolve_keys", lambda: ["k1"])

        class FakeLLM:
            openai_api_key = "k1"

            async def ainvoke(self, prompt):
                raise RuntimeError("Error code: 429")

        with pytest.raises(RuntimeError, match="429"):
            await llm_mod.invoke_with_key_rotation(FakeLLM(), "q")
