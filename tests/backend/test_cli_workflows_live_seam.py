"""Seam tests for live CLI workflow execution via cli_proxy and workflow_runner."""

from __future__ import annotations

import argparse
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import cli_runs, cli_workflows
from app.autopilot.runs.run_events import list_run_events
from app.cli import CLIError
from app.db.session import Base
from app.models.entities import Hustle, Lead, RunLog, Stage


def _make_temp_session(tmp_path: Path):
    db_path = tmp_path / "herald_seam.db"
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    return engine, Session


def test_record_run_writes_run_log_and_emits_started_completed_events(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    engine, Session = _make_temp_session(tmp_path)
    events_db = tmp_path / "run_events.db"
    monkeypatch.setenv("HERALD_RUN_EVENTS_DB", str(events_db))
    monkeypatch.setenv("HERALD_API_BASE_URL", "http://127.0.0.1:1")

    monkeypatch.setattr(cli_workflows, "engine", engine)
    monkeypatch.setattr(cli_workflows, "SessionLocal", Session)

    with Session() as db:
        hustle = Hustle(slug="test-hustle", name="Test Hustle")
        db.add(hustle)
        db.flush()
        stage = Stage(hustle_id=hustle.id, slug="new", name="New", order=1)
        db.add(stage)
        db.flush()
        lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug="test-clinic",
            name="Test Clinic",
            city="Delhi",
            primary_phone="+919876543210",
            status="verified",
        )
        db.add(lead)
        db.commit()

    args = argparse.Namespace(lead_id=None, batch=5, dry_run=True, json=True)
    result = cli_workflows._handle_record_run(args)

    assert result["ok"] is True
    assert result["dry_mode"] is True
    assert result["processed"] == 1
    assert result["run"]["job_type"] == "record"
    assert result["run"]["status"] == "completed"

    with Session() as db:
        runs = db.query(RunLog).filter(RunLog.job_type == "record").all()
        assert len(runs) == 1
        assert runs[0].status == "completed"

    events = list_run_events(run_id=str(result["run"]["id"]), db_path=str(events_db))
    workflow_events = [e for e in events if e["event_type"] == "record"]
    statuses = [e["status"] for e in workflow_events]
    assert "started" in statuses
    assert "completed" in statuses


def test_discover_run_exits_with_conflict_when_active_run_exists(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    engine, Session = _make_temp_session(tmp_path)
    events_db = tmp_path / "run_events.db"
    monkeypatch.setenv("HERALD_RUN_EVENTS_DB", str(events_db))
    monkeypatch.setenv("HERALD_API_BASE_URL", "http://127.0.0.1:1")

    monkeypatch.setattr(cli_runs, "engine", engine)
    monkeypatch.setattr(cli_runs, "SessionLocal", Session)

    with Session() as db:
        active = RunLog(job_type="discover", status="running")
        db.add(active)
        db.commit()

    args = argparse.Namespace(playbook=None, query="salon", city="Delhi", json=True)
    with pytest.raises(CLIError) as exc_info:
        cli_runs._handle_discover_run(args)

    assert exc_info.value.code == "conflict"
    assert exc_info.value.exit_code != 0
