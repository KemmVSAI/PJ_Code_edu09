import json
from pathlib import Path

from scripts.log_codex import collect_missing


def write_rollout(path: Path, cwd: Path, messages: list[tuple[str, str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    rows = [{"type": "session_meta", "payload": {"id": "session-1", "cwd": str(cwd)}}]
    for message_id, turn_id, prompt in messages:
        rows.append(
            {
                "type": "response_item",
                "payload": {
                    "type": "message",
                    "role": "user",
                    "id": message_id,
                    "content": [
                        {"type": "input_text", "text": prompt},
                        {"type": "input_image", "image_url": "data:image/png;base64,ignored"},
                    ],
                    "internal_chat_message_metadata_passthrough": {
                        "turn_id": turn_id,
                        "create_time": 1796091068.0,
                    },
                },
            }
        )
    path.write_text("\n".join(json.dumps(row) for row in rows) + "\n", encoding="utf-8")


def test_collect_missing_codex_prompts_scopes_repo_and_deduplicates(tmp_path: Path) -> None:
    repo = tmp_path / "project"
    repo.mkdir()
    sessions = tmp_path / "sessions"
    logs = tmp_path / "logs"
    archive = logs / "archive"
    archive.mkdir(parents=True)
    write_rollout(
        sessions / "own" / "rollout-one.jsonl",
        repo,
        [
            ("message-1", "turn-1", "First prompt"),
            ("message-2", "turn-2", "Second prompt"),
            ("message-4", "turn-2", "Another message in the same turn"),
        ],
    )
    write_rollout(
        sessions / "other" / "rollout-two.jsonl",
        tmp_path / "another-project",
        [("message-3", "turn-3", "Do not import")],
    )
    (archive / "sent.jsonl").write_text(
        json.dumps({"tool": "codex", "event": "UserPromptSubmit", "session_id": "session-1", "turn_id": "turn-1"})
        + "\n",
        encoding="utf-8",
    )

    context = {"repo": "project", "branch": "develop", "commit": "abc123", "student": "user@example.test"}
    missing = collect_missing(sessions, logs, repo, context)

    assert len(missing) == 2
    assert [entry["prompt"] for entry in missing] == ["Second prompt", "Another message in the same turn"]
    assert missing[0]["entry_id"] == "codex-session-1-message-2"
    assert missing[0]["repo"] == "project"
    assert missing[0]["ts"].endswith("+07:00")
