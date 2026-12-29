"""Seam tests for backend/app/services/workflow_runner.py using a temp SQLite DB."""

from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.autopilot.runs.run_events import list_run_events
from app.db.session import Base
from app.models.ops_entities import RunLog
from app.services import WorkflowConflictError, run_workflow


def _make_sqlite_session(db_path: Path):
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return engine, SessionLocal


def test_run_workflow_creates_runlog_and_emits_events(tmp_path: Path):
    db_path = tmp_path / "workflow_test.db"
    events_db_path = tmp_path / "run_events_test.db"
    engine, SessionLocal = _make_sqlite_session(db_path)

    try:
        with SessionLocal() as db:
            result = run_workflow(
                db,
                job_type="discover",
                fn=lambda: {"found": 3},
                events_db_path=str(events_db_path),
            )

            assert result == {"found": 3}

            runs = db.query(RunLog).filter(RunLog.job_type == "discover").all()
            assert len(runs) == 1
            run = runs[0]
            assert run.status == "completed"
            assert run.started_at is not None
            assert run.finished_at is not None

            events = list_run_events(run_id=str(run.id), db_path=str(events_db_path))
            statuses = [e["status"] for e in events]
            assert statuses == ["started", "completed"]
            assert all(e["event_type"] == "discover" for e in events)
    finally:
        engine.dispose()


def test_run_workflow_conflict_when_same_job_type_running(tmp_path: Path):
    db_path = tmp_path / "workflow_conflict.db"
    events_db_path = tmp_path / "run_events_conflict.db"
    engine, SessionLocal = _make_sqlite_session(db_path)

    try:
        with SessionLocal() as db:
            active = RunLog(job_type="demo", status="running")
            db.add(active)
            db.commit()
            db.refresh(active)

            with pytest.raises(WorkflowConflictError) as exc_info:
                run_workflow(
                    db,
                    job_type="demo",
                    fn=lambda: "should_not_run",
                    events_db_path=str(events_db_path),
                )

            assert exc_info.value.job_type == "demo"
            assert exc_info.value.active_run_id == active.id

            # Only the pre-existing running row should exist
            assert db.query(RunLog).filter(RunLog.job_type == "demo").count() == 1
    finally:
        engine.dispose()


def test_run_workflow_allows_different_job_type_and_sequential_after_failure(tmp_path: Path):
    db_path = tmp_path / "workflow_seq.db"
    events_db_path = tmp_path / "run_events_seq.db"
    engine, SessionLocal = _make_sqlite_session(db_path)

    try:
        with SessionLocal() as db:
            # One job_type is running
            active = RunLog(job_type="discover", status="running")
            db.add(active)
            db.commit()

            # A different job_type succeeds
            res = run_workflow(
                db,
                job_type="outbox_send",
                fn=lambda: "sent",
                events_db_path=str(events_db_path),
            )
            assert res == "sent"

            # A failing run marks status=failed and releases lock
            def _boom():
                raise RuntimeError("boom")

            with pytest.raises(RuntimeError, match="boom"):
                run_workflow(
                    db,
                    job_type="record",
                    fn=_boom,
                    events_db_path=str(events_db_path),
                )

            failed_run = db.query(RunLog).filter(RunLog.job_type == "record").first()
            assert failed_run is not None
            assert failed_run.status == "failed"
            assert failed_run.finished_at is not None

            failed_events = list_run_events(run_id=str(failed_run.id), db_path=str(events_db_path))
            assert [e["status"] for e in failed_events] == ["started", "failed"]

            # Sequential run of the same job_type succeeds after failure
            recovered = run_workflow(
                db,
                job_type="record",
                fn=lambda: "ok",
                events_db_path=str(events_db_path),
            )
            assert recovered == "ok"
    finally:
        engine.dispose()
