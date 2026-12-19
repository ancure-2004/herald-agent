"""Seam tests for `herald notify listen` CLI and FastAPI lifespan Slack auto-start."""

from __future__ import annotations

import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[2] / "backend"


def _run_cli(args: list[str], env_overrides: dict[str, str | None]) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    for key in ("SLACK_APP_TOKEN", "SLACK_BOT_TOKEN", "SLACK_CHANNEL_ID"):
        env.pop(key, None)
    for key, val in env_overrides.items():
        if val is None:
            env.pop(key, None)
        else:
            env[key] = val
    return subprocess.run(
        [sys.executable, "-m", "app.cli", *args],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def test_notify_listen_dry_check_noop_when_tokens_unset() -> None:
    proc = _run_cli(["notify", "listen", "--dry-check", "--json"], {})
    assert proc.returncode == 0, proc.stderr or proc.stdout
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is True
    assert payload["mode"] == "noop"


def test_notify_listen_dry_check_slack_when_both_tokens_set() -> None:
    proc = _run_cli(
        ["notify", "listen", "--dry-check", "--json"],
        {"SLACK_APP_TOKEN": "xapp-test", "SLACK_BOT_TOKEN": "xoxb-test"},
    )
    assert proc.returncode == 0, proc.stderr or proc.stdout
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is True
    assert payload["mode"] == "slack"


@pytest.mark.parametrize(
    "env_overrides",
    [
        {"SLACK_APP_TOKEN": "xapp-only"},
        {"SLACK_BOT_TOKEN": "xoxb-only"},
    ],
)
def test_notify_listen_dry_check_fails_when_only_one_token_set(
    env_overrides: dict[str, str],
) -> None:
    proc = _run_cli(["notify", "listen", "--dry-check", "--json"], env_overrides)
    assert proc.returncode != 0
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is False
    assert payload["code"] == "config_error"
    assert "SLACK_APP_TOKEN" in payload["error"]
    assert "SLACK_BOT_TOKEN" in payload["error"]


def test_lifespan_starts_and_stops_slack_only_when_both_tokens_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.main import create_app, lifespan

    async def _run() -> None:
        app = create_app(database_url="sqlite:///:memory:")

        # Neither token set -> should not instantiate or start SlackNotificationChannel
        monkeypatch.delenv("SLACK_APP_TOKEN", raising=False)
        monkeypatch.delenv("SLACK_BOT_TOKEN", raising=False)
        with patch("app.notifications.SlackNotificationChannel") as mock_cls:
            async with lifespan(app):
                pass
            mock_cls.assert_not_called()

        # Only one token set -> should not instantiate or start SlackNotificationChannel
        monkeypatch.setenv("SLACK_APP_TOKEN", "xapp-only")
        monkeypatch.delenv("SLACK_BOT_TOKEN", raising=False)
        with patch("app.notifications.SlackNotificationChannel") as mock_cls:
            async with lifespan(app):
                pass
            mock_cls.assert_not_called()

        # Both tokens set -> should instantiate, start on enter, stop on exit
        monkeypatch.setenv("SLACK_APP_TOKEN", "xapp-test")
        monkeypatch.setenv("SLACK_BOT_TOKEN", "xoxb-test")
        mock_instance = MagicMock()
        with patch("app.notifications.SlackNotificationChannel", return_value=mock_instance) as mock_cls:
            async with lifespan(app):
                mock_cls.assert_called_once()
                mock_instance.start.assert_called_once()
                mock_instance.stop.assert_not_called()
            mock_instance.stop.assert_called_once()

    asyncio.run(_run())
