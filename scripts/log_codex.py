#!/usr/bin/env python3
"""Recover Codex user prompts from local rollout files before a git push.

Project hooks can be disabled or awaiting trust. The rollout is an independent
source of user messages, so the pre-push hook can still submit missing prompts.
Only sessions whose cwd is this repository are scanned. Image data is ignored.
"""

import argparse
import json
import os
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

VN_TZ = timezone(timedelta(hours=7))


def git(*args: str) -> str:
    try:
        return subprocess.check_output(["git", *args], text=True, stderr=subprocess.DEVNULL).strip()
    except (OSError, subprocess.CalledProcessError):
        return ""


def same_directory(left: str, right: Path) -> bool:
    return os.path.normcase(os.path.abspath(left)) == os.path.normcase(os.path.abspath(right))


def read_entries(path: Path):
    try:
        with path.open(encoding="utf-8") as stream:
            for line in stream:
                try:
                    yield json.loads(line)
                except json.JSONDecodeError:
                    # The active rollout may end in a partially written line.
                    continue
    except OSError:
        return


def prompt_time(value: object) -> str:
    if isinstance(value, (int, float)):
        try:
            return datetime.fromtimestamp(value, VN_TZ).isoformat()
        except (OverflowError, OSError, ValueError):
            pass
    return datetime.now(VN_TZ).isoformat()


def existing_prompts(log_dir: Path) -> tuple[set[str], set[tuple[str, str]]]:
    entry_ids: set[str] = set()
    turns: set[tuple[str, str]] = set()
    paths = [log_dir / "session.jsonl", *sorted((log_dir / "archive").glob("*.jsonl"))]
    paths.extend(log_dir.glob("session.pending.*.jsonl"))
    for path in paths:
        for entry in read_entries(path):
            if not isinstance(entry, dict) or entry.get("tool") != "codex":
                continue
            if entry.get("event") != "UserPromptSubmit":
                continue
            if entry.get("entry_id"):
                entry_ids.add(str(entry["entry_id"]))
            if entry.get("session_id") and entry.get("turn_id"):
                turns.add((str(entry["session_id"]), str(entry["turn_id"])))
    return entry_ids, turns


def collect_missing(
    sessions_dir: Path, log_dir: Path, repo_root: Path, context: dict[str, str]
) -> list[dict[str, str]]:
    entry_ids, existing_turns = existing_prompts(log_dir)
    missing = []
    for path in sorted(sessions_dir.rglob("rollout-*.jsonl")):
        entries = read_entries(path)
        meta = next(entries, None)
        if not isinstance(meta, dict) or meta.get("type") != "session_meta":
            continue
        session = meta.get("payload") or {}
        cwd = session.get("cwd")
        if not isinstance(cwd, str) or not same_directory(cwd, repo_root):
            continue
        session_id = str(session.get("id") or session.get("session_id") or "")
        if not session_id:
            continue

        for row in entries:
            if not isinstance(row, dict) or row.get("type") != "response_item":
                continue
            message = row.get("payload") or {}
            if message.get("type") != "message" or message.get("role") != "user":
                continue
            content = message.get("content") or []
            prompt = "\n".join(
                block.get("text", "")
                for block in content
                if isinstance(block, dict)
                and block.get("type") == "input_text"
                and isinstance(block.get("text"), str)
            ).strip()
            if not prompt:
                continue
            message_id = str(message.get("id") or "")
            if not message_id:
                continue
            metadata = message.get("internal_chat_message_metadata_passthrough") or {}
            turn_id = str(metadata.get("turn_id") or "")
            entry_id = f"codex-{session_id}-{message_id}"
            turn_key = (session_id, turn_id)
            # A rollout can contain several distinct user messages in one turn.
            # Only a previously logged hook event may cover that whole turn.
            if entry_id in entry_ids or (turn_id and turn_key in existing_turns):
                continue
            entry_ids.add(entry_id)
            missing.append(
                {
                    "ts": prompt_time(metadata.get("create_time")),
                    "tool": "codex",
                    "event": "UserPromptSubmit",
                    "entry_id": entry_id,
                    "session_id": session_id,
                    "turn_id": turn_id,
                    "model": "",
                    "prompt": prompt[:1000],
                    **context,
                }
            )
    return missing


def main() -> None:
    parser = argparse.ArgumentParser(description="Recover missing Codex prompts for this repository")
    parser.add_argument("--dry-run", action="store_true", help="Count missing prompts without writing them")
    args = parser.parse_args()

    repo_root = git("rev-parse", "--show-toplevel")
    origin = git("remote", "get-url", "origin")
    if not repo_root or not origin:
        print("[codex-log] No git repository or origin; skipped.")
        return
    repo = origin.rstrip("/").split("/")[-1].removesuffix(".git")
    sessions_dir = Path(
        os.environ.get("CODEX_SESSIONS_DIR")
        or Path(os.environ.get("CODEX_HOME", Path.home() / ".codex")) / "sessions"
    )
    if not sessions_dir.is_dir():
        print("[codex-log] No Codex rollout directory; skipped.")
        return
    log_dir = Path(os.environ.get("AI_LOG_DIR", ".ai-log"))
    context = {
        "repo": repo,
        "branch": git("rev-parse", "--abbrev-ref", "HEAD"),
        "commit": git("rev-parse", "--short", "HEAD"),
        "student": git("config", "user.email"),
    }
    missing = collect_missing(sessions_dir, log_dir, Path(repo_root), context)
    if args.dry_run:
        print(f"[codex-log] {len(missing)} missing prompts (dry run).")
        return
    if not missing:
        print("[codex-log] No new prompts.")
        return
    log_dir.mkdir(parents=True, exist_ok=True)
    with (log_dir / "session.jsonl").open("a", encoding="utf-8") as stream:
        for entry in missing:
            stream.write(json.dumps(entry, ensure_ascii=False) + "\n")
    print(f"[codex-log] Added {len(missing)} prompts from Codex rollouts.")


if __name__ == "__main__":
    main()
