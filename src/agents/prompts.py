"""Prompt loader + SHARED_RULES (C2).

Pattern:
- `load_prompt(name)` đọc file `.md` từ `prompts/`, cache bằng `@lru_cache` để không
  đọc disk nhiều lần (inspire team 003).
- `SHARED_RULES` là constant inject vào nhiều prompt — DRY cho prompt engineering
  (inspire team 002 SHARED_VOICE_RULES).
- `build_system_prompt()` render `{{placeholder}}` — pattern external prompt file
  (inspire team 004).
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

_PROMPTS_DIR = Path(__file__).resolve().parent.parent.parent / "prompts"

# Rules chung inject vào mọi prompt (DRY). Inspire team 002 SHARED_VOICE_RULES.
SHARED_RULES = """- Write the answer in English.
- Be concise and on-topic. Do not repeat ideas.
- When unsure, say "I'm not sure" — never fabricate."""


@lru_cache(maxsize=16)
def load_prompt(name: str) -> str:
    """Đọc prompt file, cache kết quả. Raise FileNotFoundError nếu thiếu."""
    path = _PROMPTS_DIR / name
    if not path.exists():
        raise FileNotFoundError(f"Prompt file không tồn tại: {path}")
    return path.read_text(encoding="utf-8")


def build_system_prompt(language: str = "en") -> str:
    """Render system_prompt.md với placeholder substituted."""
    safeguards = load_prompt("safeguards.md")
    # Bọc citation_rules vào shared block
    try:
        citation = load_prompt("citation_rules.md")
        shared = SHARED_RULES + "\n\n" + citation
    except FileNotFoundError:
        shared = SHARED_RULES

    if language == "vi":
        shared = shared.replace("Write the answer in English.", "Write the answer in Vietnamese.")

    prompt = load_prompt("system_prompt.md").replace("{{shared_rules}}", shared).replace("{{safeguards}}", safeguards)
    if language == "vi":
        prompt = prompt.replace("WRITE THE ANSWER IN ENGLISH.", "WRITE THE ANSWER IN VIETNAMESE.")
        prompt = prompt.replace("the answer in English", "the answer in Vietnamese")
    return prompt
