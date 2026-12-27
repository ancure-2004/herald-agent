"""Seam tests for `herald record`, `runs`, `tracking`, and `outbox --channel` CLI commands."""

from __future__ import annotations

import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"


def _run_cli(tmp_path: Path, *args: str) -> subprocess.CompletedProcess[str]:
    db_path = tmp_path / "test_herald.db"
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{db_path}"
    env["HERALD_RUN_EVENTS_DB"] = str(db_path)
    env["PYTHONPATH"] = str(BACKEND_DIR)
    return subprocess.run(
        [sys.executable, "-m", "app.cli", *args],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def _seed_db(tmp_path: Path) -> Path:
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    from app.db.session import Base
    from app.models.entities import Hustle, Lead, OutboxItem, Stage

    db_path = tmp_path / "test_herald.db"
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(bind=engine)
    db = session_factory()
    try:
        hustle = Hustle(slug="bakeries", name="Bakeries")
        db.add(hustle)
        db.flush()

        stage = Stage(hustle_id=hustle.id, slug="new", name="New", order=0)
        db.add(stage)
        db.flush()

        lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug="test-bakery",
            name="Test Bakery",
            city="Bengaluru",
            do_not_contact=False,
        )
        db.add(lead)
        db.flush()

        db.add(
            OutboxItem(
                lead_id=lead.id,
                hustle_id=hustle.id,
                channel="email",
                text="Hello from Herald email",
                unique_key=f"lead-{lead.id}:email:intro",
                status="draft",
            )
        )
        db.add(
            OutboxItem(
                lead_id=lead.id,
                hustle_id=hustle.id,
                channel="whatsapp",
                text="Hello from Herald whatsapp",
                unique_key=f"lead-{lead.id}:whatsapp:intro",
                status="approved",
            )
        )
        db.commit()
    finally:
        db.close()
        engine.dispose()
    return db_path


def _count_run_events(db_path: Path) -> int:
    conn = sqlite3.connect(str(db_path))
    try:
        row = conn.execute("SELECT COUNT(*) FROM run_events").fetchone()
        return int(row[0]) if row else 0
    finally:
        conn.close()


def test_record_run_and_status_emit_run_events(tmp_path: Path) -> None:
    db_path = _seed_db(tmp_path)

    proc = _run_cli(tmp_path, "record", "run", "--dry-run", "--json")
    assert proc.returncode == 0, proc.stderr or proc.stdout
    data = json.loads(proc.stdout)
    assert data["ok"] is True
    assert data["dry_mode"] is True
    assert "run" in data

    status_proc = _run_cli(tmp_path, "record", "status", "--json")
    assert status_proc.returncode == 0, status_proc.stderr or status_proc.stdout
    status_data = json.loads(status_proc.stdout)
    assert status_data["ok"] is True
    assert len(status_data["runs"]) >= 1

    assert _count_run_events(db_path) >= 2


def test_runs_list_watch_cancel(tmp_path: Path) -> None:
    _seed_db(tmp_path)

    rec = _run_cli(tmp_path, "record", "run", "--dry-run", "--json")
    assert rec.returncode == 0, rec.stderr or rec.stdout
    run_id = json.loads(rec.stdout)["run"]["id"]

    listed = _run_cli(tmp_path, "runs", "list", "--json")
    assert listed.returncode == 0, listed.stderr or listed.stdout
    listed_data = json.loads(listed.stdout)
    assert listed_data["ok"] is True
    assert any(r["id"] == run_id for r in listed_data["runs"])

    watched = _run_cli(tmp_path, "runs", "watch", "--json")
    assert watched.returncode == 0, watched.stderr or watched.stdout
    watched_data = json.loads(watched.stdout)
    assert watched_data["ok"] is True
    assert watched_data["count"] >= 1

    cancelled = _run_cli(tmp_path, "runs", "cancel", str(run_id), "--json")
    assert cancelled.returncode == 0, cancelled.stderr or cancelled.stdout
    cancelled_data = json.loads(cancelled.stdout)
    assert cancelled_data["ok"] is True
    assert cancelled_data["run"]["status"] == "cancelled"


def test_tracking_stats_json(tmp_path: Path) -> None:
    _seed_db(tmp_path)

    proc = _run_cli(tmp_path, "tracking", "stats", "--json")
    assert proc.returncode == 0, proc.stderr or proc.stdout
    data = json.loads(proc.stdout)
    assert data["ok"] is True
    assert data["stats"]["leads_total"] == 1
    assert data["stats"]["outbox_total"] == 2


def test_outbox_stage_batch_and_send_with_channel_in_dry_mode(tmp_path: Path) -> None:
    db_path = _seed_db(tmp_path)

    stage_proc = _run_cli(tmp_path, "outbox", "stage-batch", "--channel", "email", "--json")
    assert stage_proc.returncode == 0, stage_proc.stderr or stage_proc.stdout
    stage_data = json.loads(stage_proc.stdout)
    assert stage_data["ok"] is True
    assert stage_data["staged_count"] == 1
    assert stage_data["items"][0]["channel"] == "email"

    send_proc = _run_cli(tmp_path, "outbox", "send", "--channel", "whatsapp", "--json")
    assert send_proc.returncode == 0, send_proc.stderr or send_proc.stdout
    send_data = json.loads(send_proc.stdout)
    assert send_data["ok"] is True
    assert send_data["dry_mode"] is True
    assert len(send_data["dispatched"]) == 1
    assert _count_run_events(db_path) >= 2
