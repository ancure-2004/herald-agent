"""Seam tests verifying backend baseline tests stay isolated from backend/.env."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND_ENV = ROOT / "backend" / ".env"


def test_notify_listen_isolated_from_backend_dotenv_slack_tokens() -> None:
    existed = BACKEND_ENV.exists()
    original_content = BACKEND_ENV.read_text(encoding="utf-8") if existed else None

    try:
        BACKEND_ENV.write_text(
            "SLACK_APP_TOKEN=xapp-dotenv-leak\n"
            "SLACK_BOT_TOKEN=xoxb-dotenv-leak\n"
            "SLACK_CHANNEL_ID=C0123456789\n",
            encoding="utf-8",
        )
        env = os.environ.copy()
        for key in ("SLACK_APP_TOKEN", "SLACK_BOT_TOKEN", "SLACK_CHANNEL_ID"):
            env.pop(key, None)

        proc = subprocess.run(
            [sys.executable, "-m", "pytest", "tests/backend/test_notify_listen.py", "-v"],
            cwd=str(ROOT),
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert proc.returncode == 0, f"test_notify_listen.py leaked backend/.env:\n{proc.stdout}\n{proc.stderr}"
    finally:
        if existed and original_content is not None:
            BACKEND_ENV.write_text(original_content, encoding="utf-8")
        elif BACKEND_ENV.exists():
            BACKEND_ENV.unlink()
