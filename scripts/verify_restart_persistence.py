"""HTTP smoke test restart thật: uvicorn stop/start trên DB SQLite tạm.

Chạy bằng Python của repo, không cần LLM hay mạng ngoài. Kết quả JSON được
in ra stdout để report dẫn chứng; không ghi vào database phát triển.
"""
from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from pathlib import Path

import psutil
import requests

ROOT = Path(__file__).resolve().parents[1]


def _port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _start(port: int, db_path: Path) -> subprocess.Popen:
    env = os.environ.copy()
    env.update(
        {
            "DATABASE_URL": f"sqlite:///{db_path.as_posix()}",
            "OPENALEX_MOCK": "1",
            "APP_ENV": "test",
            "PYTHONUNBUFFERED": "1",
        }
    )
    process = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "src.main:app", "--host", "127.0.0.1", "--port", str(port)],
        cwd=ROOT,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
    )
    output: list[str] = []
    reader = threading.Thread(target=lambda: output.extend(process.stdout), daemon=True)
    reader.start()
    for _ in range(150):
        if process.poll() is not None:
            raise RuntimeError("Uvicorn exited before readiness: " + "".join(output))
        try:
            if requests.get(f"http://127.0.0.1:{port}/health", timeout=0.5).status_code == 200:
                return process
        except requests.RequestException:
            time.sleep(0.1)
    _stop(process)
    raise RuntimeError("Uvicorn readiness timeout: " + "".join(output))


def _stop(process: subprocess.Popen) -> None:
    """Stop chỉ process vừa tạo; không kill uvicorn của user."""
    if process.poll() is not None:
        return
    parent = psutil.Process(process.pid)
    for child in parent.children(recursive=True):
        child.terminate()
    parent.terminate()
    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        parent.kill()
        process.wait(timeout=5)


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="litreview-restart-") as tmp:
        db_path = Path(tmp) / "restart.db"
        port = _port()
        process = _start(port, db_path)
        base = f"http://127.0.0.1:{port}/api/v1"
        try:
            email = f"restart-{uuid.uuid4().hex}@test.dev"
            registered = requests.post(
                f"{base}/auth/register",
                json={"email": email, "display_name": "Restart audit", "password": "password123"},
                timeout=15,
            )
            registered.raise_for_status()
            token = registered.json()["token"]
            headers = {"Authorization": f"Bearer {token}"}
            created = requests.post(f"{base}/sessions", json={"message": "Restart persistence RQ"}, headers=headers, timeout=15)
            created.raise_for_status()
            sid = created.json()["session_id"]
            found = requests.post(f"{base}/search", json={"session_id": sid, "query": "RAG"}, headers=headers, timeout=15)
            found.raise_for_status()
            paper_id = found.json()["results"][0]["paper_id"]
            added = requests.post(
                f"{base}/sessions/papers", json={"session_id": sid, "paper_ids": [paper_id]}, headers=headers, timeout=15
            )
            added.raise_for_status()
        finally:
            _stop(process)

        process = _start(port, db_path)
        try:
            session = requests.get(f"{base}/sessions/{sid}", headers=headers, timeout=15)
            papers = requests.get(f"{base}/sessions/{sid}/papers", headers=headers, timeout=15)
            me = requests.get(f"{base}/auth/me", headers=headers, timeout=15)
            anonymous = requests.get(f"{base}/sessions", timeout=15)
            assert session.status_code == papers.status_code == me.status_code == 200
            assert papers.json()[0]["paper_id"] == paper_id
            assert session.json()["research_question"] == "Restart persistence RQ"
            assert anonymous.status_code == 401
            print(
                json.dumps(
                    {
                        "scenario": "real_uvicorn_stop_start",
                        "database": "temporary SQLite",
                        "new_pid": process.pid,
                        "session_status": session.status_code,
                        "working_set_status": papers.status_code,
                        "auth_me_status": me.status_code,
                        "anonymous_sessions_status": anonymous.status_code,
                        "restored_paper_id": paper_id,
                        "result": "PASS",
                    },
                    indent=2,
                )
            )
        finally:
            _stop(process)


if __name__ == "__main__":
    main()
