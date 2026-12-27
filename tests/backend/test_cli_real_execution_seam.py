"""Seam tests for synchronous real execution of `herald discover run` and `herald demo build`."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.autopilot.build import DemoBuildResult
from app.autopilot.discovery import DiscoveryRunResult
from app.db.session import Base
from app.models.entities import Hustle, Lead, Package, RunLog, Stage

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"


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


def _setup_isolated_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[Any, Any]:
    db_path = tmp_path / "cli_real_exec.db"
    test_engine = create_engine(f"sqlite:///{db_path}", future=True)
    Base.metadata.create_all(bind=test_engine)
    TestSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False, future=True)

    import app.cli_runs as cli_runs

    monkeypatch.setattr(cli_runs, "engine", test_engine)
    monkeypatch.setattr(cli_runs, "SessionLocal", TestSession)
    return test_engine, TestSession


def _seed_lead(session_factory: Any) -> int:
    db = session_factory()
    try:
        hustle = Hustle(slug="dental-test", name="Dental Test")
        db.add(hustle)
        db.flush()
        stage = Stage(hustle_id=hustle.id, slug="verified", name="Verified", order=0)
        db.add(stage)
        db.flush()
        lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug="smile-clinic-south-delhi",
            name="Smile Clinic",
            primary_phone="+919811111111",
            phones=["+919811111111"],
            locality="South Delhi",
            city="Delhi NCR",
            status="verified_ready",
        )
        db.add(lead)
        db.commit()
        db.refresh(lead)
        return lead.id
    finally:
        db.close()


class _StubDiscoveryEngine:
    def __init__(self) -> None:
        self.called = False

    def run(self, locality: str, category: str, target_count: int) -> DiscoveryRunResult:
        self.called = True
        return DiscoveryRunResult(
            verified_leads=[{"name": "Stub Clinic", "locality": locality, "category": category}],
            rejected_count=1,
            outdated_count=0,
            ai_calls=0,
            pages_fetched=1,
            stopped_reason="target_reached",
        )


class _StubDemoBuilder:
    def __init__(self) -> None:
        self.called = False

    def build_for_lead(
        self,
        db: Any,
        lead: Lead,
        *,
        hustle: Any = None,
        template: str | None = None,
        accent_color: str | None = None,
    ) -> DemoBuildResult:
        self.called = True
        pkg = Package(
            lead_id=lead.id,
            version=1,
            asset_links={"preview": "https://example.test/demo"},
            video_file_path="/tmp/stub.mp4",
            video_size_mb=1.2,
            self_check_passed=True,
            status="ready",
        )
        db.add(pkg)
        lead.status = "DEMO_READY"
        db.commit()
        db.refresh(pkg)
        return DemoBuildResult(
            lead_id=lead.id,
            status="ready",
            preview_urls={"preview": "https://example.test/demo"},
            video_path="/tmp/stub.mp4",
            package_id=pkg.id,
            self_check_report={"ok": True},
        )


def test_discover_run_executes_synchronously_to_terminal_status(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _engine, session_factory = _setup_isolated_db(tmp_path, monkeypatch)
    import app.cli_runs as cli_runs

    stub_engine = _StubDiscoveryEngine()
    monkeypatch.setattr(cli_runs, "_build_discovery_engine", lambda _db: stub_engine)

    args = argparse.Namespace(query="dental clinic south delhi", json=True)
    result = cli_runs._handle_discover_run(args)

    assert stub_engine.called is True
    assert result["ok"] is True
    assert result["run"]["status"] == "completed"
    assert result["run"]["status"] != "queued"
    assert result["run"]["count_found"] == 2
    assert result["run"]["count_passed"] == 1
    assert result["run"]["count_dropped"] == 1
    assert result["dry_mode"] is True

    db = session_factory()
    try:
        saved = db.query(RunLog).filter(RunLog.id == result["run"]["id"]).first()
        assert saved is not None
        assert saved.status == "completed"
        assert saved.finished_at is not None
    finally:
        db.close()


def test_demo_build_executes_synchronously_to_terminal_status(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _engine, session_factory = _setup_isolated_db(tmp_path, monkeypatch)
    lead_id = _seed_lead(session_factory)
    import app.cli_runs as cli_runs

    stub_builder = _StubDemoBuilder()
    monkeypatch.setattr(cli_runs, "_build_demo_builder", lambda: stub_builder)

    args = argparse.Namespace(lead_id=lead_id, lead_id_flag=None, json=True)
    result = cli_runs._handle_demo_build(args)

    assert stub_builder.called is True
    assert result["ok"] is True
    assert result["lead_id"] == lead_id
    assert result["package"]["status"] == "ready"
    assert result["package"]["status"] != "queued"
    assert result["dry_mode"] is True

    db = session_factory()
    try:
        pkg = db.query(Package).filter(Package.id == result["package"]["id"]).first()
        assert pkg is not None
        assert pkg.status == "ready"
    finally:
        db.close()


def test_discover_run_conflict_when_already_running(tmp_path: Path) -> None:
    db_path = tmp_path / "conflict.db"
    test_engine = create_engine(f"sqlite:///{db_path}", future=True)
    Base.metadata.create_all(bind=test_engine)
    TestSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False, future=True)

    db = TestSession()
    try:
        db.add(RunLog(job_type="discover", status="running"))
        db.commit()
    finally:
        db.close()

    proc = _run_cli(["discover", "run", "--json"], db_path)
    assert proc.returncode == 1, proc.stderr or proc.stdout
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is False
    assert payload["code"] == "conflict"
