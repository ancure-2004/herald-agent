"""Seam tests verifying discover/demo CLI handlers extracted into cli_runs.py."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
CLI_PATH = BACKEND_DIR / "app" / "cli.py"


def _run_cli(args: list[str], db_path: Path) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{db_path}"
    env["PYTHONPATH"] = str(BACKEND_DIR)
    return subprocess.run(
        [sys.executable, "-m", "app.cli", *args],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def test_discover_status_json_succeeds(tmp_path: Path) -> None:
    proc = _run_cli(["discover", "status", "--json"], tmp_path / "test.db")
    assert proc.returncode == 0, proc.stderr or proc.stdout
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is True
    assert isinstance(payload["runs"], list)


def test_demo_status_missing_lead_returns_not_found(tmp_path: Path) -> None:
    proc = _run_cli(["demo", "status", "999999", "--json"], tmp_path / "test.db")
    assert proc.returncode == 1, proc.stderr or proc.stdout
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is False
    assert payload["code"] == "not_found"


def test_cli_py_under_420_lines_and_exports_handlers() -> None:
    line_count = len(CLI_PATH.read_text(encoding="utf-8").splitlines())
    assert line_count < 420, f"Expected cli.py < 420 lines, got {line_count}"

    import app.cli_runs as cli_runs

    for symbol in (
        "_handle_discover_run",
        "_handle_discover_status",
        "_handle_demo_build",
        "_handle_demo_status",
        "register_runs_subcommands",
    ):
        assert hasattr(cli_runs, symbol), f"cli_runs missing export: {symbol}"
