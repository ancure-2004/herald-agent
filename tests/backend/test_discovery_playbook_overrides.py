"""Seam tests for Playbook loading and one-run discovery overrides on `herald discover run`."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.autopilot.discovery import DiscoveryRunResult
from app.db.session import Base
from app.models.entities import RunLog

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"


def _write_gym_playbook(tmp_path: Path) -> Path:
    path = tmp_path / "gym-mumbai.yaml"
    content = """\
name: gym-mumbai
description: Fitness gyms in Mumbai without websites.
discovery:
  query: "gym"
  query_template: "{query} in {locality}, {city}, {country}"
  city: "Thane"
  country: "India"
  localities:
    - "Bandra West"
  filters:
    require_no_website: true
demo:
  engine: gym
  accent_color: "#DC2626"
outreach:
  default_channel: whatsapp
  allowed_channels:
    - whatsapp
safety:
  dry_mode: true
  daily_caps:
    whatsapp: 10
  respect_dnc: true
"""
    path.write_text(content, encoding="utf-8")
    return path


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


def _setup_isolated_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Any:
    db_path = tmp_path / "playbook_overrides.db"
    test_engine = create_engine(f"sqlite:///{db_path}", future=True)
    Base.metadata.create_all(bind=test_engine)
    TestSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False, future=True)

    import app.cli_runs as cli_runs

    monkeypatch.setattr(cli_runs, "engine", test_engine)
    monkeypatch.setattr(cli_runs, "SessionLocal", TestSession)
    return TestSession


class _RecordingDiscoveryEngine:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    def run(self, locality: str, category: str, target_count: int) -> DiscoveryRunResult:
        self.calls.append(
            {"locality": locality, "category": category, "target_count": target_count}
        )
        return DiscoveryRunResult(
            verified_leads=[],
            rejected_count=0,
            outdated_count=0,
            ai_calls=0,
            pages_fetched=1,
            stopped_reason="exhausted",
        )


def test_discover_run_playbook_and_cli_overrides_do_not_mutate_yaml(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    _setup_isolated_db(tmp_path, monkeypatch)
    gym_yaml = _write_gym_playbook(tmp_path)
    original_bytes = gym_yaml.read_bytes()

    import app.cli as cli
    import app.cli_runs as cli_runs

    stub_engine = _RecordingDiscoveryEngine()
    monkeypatch.setattr(cli_runs, "_build_discovery_engine", lambda _db: stub_engine)

    exit_code = cli.main(
        [
            "discover",
            "run",
            "--playbook",
            str(gym_yaml),
            "--city",
            "Mumbai",
            "--query",
            "fitness gym",
            "--json",
        ]
    )
    assert exit_code == 0

    payload = json.loads(capsys.readouterr().out.strip())
    assert payload["ok"] is True
    assert payload["playbook"] == "gym-mumbai"
    assert payload["query"] == "fitness gym"
    assert payload["city"] == "Mumbai"

    assert len(stub_engine.calls) == 1
    assert stub_engine.calls[0]["locality"] == "Mumbai"
    assert stub_engine.calls[0]["category"] == "fitness gym"
    assert gym_yaml.read_bytes() == original_bytes


def test_discover_run_nonexistent_playbook_exits_nonzero_without_run_log(tmp_path: Path) -> None:
    db_path = tmp_path / "missing_pb.db"
    test_engine = create_engine(f"sqlite:///{db_path}", future=True)
    Base.metadata.create_all(bind=test_engine)
    TestSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False, future=True)

    missing_yaml = tmp_path / "nonexistent.yaml"
    proc = _run_cli(["discover", "run", "--playbook", str(missing_yaml), "--json"], db_path)

    assert proc.returncode != 0
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is False
    assert payload["code"] == "not_found"

    db = TestSession()
    try:
        assert db.query(RunLog).count() == 0
    finally:
        db.close()


def test_runner_resolves_query_and_city_from_override_playbook_then_default(
    tmp_path: Path,
) -> None:
    from app.autopilot.runs.runner import format_discovery_query, resolve_discovery_params

    gym_yaml = _write_gym_playbook(tmp_path)

    # 1. Playbook defaults (no CLI overrides)
    pb, query, city = resolve_discovery_params(playbook_path=gym_yaml)
    assert pb.name == "gym-mumbai"
    assert query == "gym"
    assert city == "Thane"
    formatted = format_discovery_query(pb, query, "Bandra West", city)
    assert formatted == "gym in Bandra West, Thane, India"
    assert "dental" not in formatted.lower()

    # 2. CLI overrides win over Playbook
    pb2, query2, city2 = resolve_discovery_params(
        playbook_path=gym_yaml,
        query_override="fitness gym",
        city_override="Mumbai",
    )
    assert query2 == "fitness gym"
    assert city2 == "Mumbai"
    assert format_discovery_query(pb2, query2, "Bandra West", city2) == (
        "fitness gym in Bandra West, Mumbai, India"
    )

    # 3. Default falls back to dental-ncr.yaml
    pb_default, default_query, default_city = resolve_discovery_params()
    assert pb_default.name == "dental-ncr"
    assert default_query == "dental clinic"
    assert default_city == "Delhi NCR"
