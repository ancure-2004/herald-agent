import json
import os
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2] / "backend"


def run_cli(*args: str, db_path: Path) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{db_path}"
    env["PYTHONUNBUFFERED"] = "1"
    return subprocess.run(
        [sys.executable, "-m", "app.cli", *args],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
    )


def _seed_lead_and_outbox(db_path: Path) -> tuple[int, int]:
    """Insert a minimal hustle, stage, lead, and outbox item directly into the temp DB."""
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{db_path}"
    code = """
import json
from app.db.session import Base, SessionLocal, engine
from app.models.entities import Hustle, Lead, OutboxItem, Stage

Base.metadata.create_all(bind=engine)
db = SessionLocal()
try:
    hustle = Hustle(slug="test-hustle", name="Test Hustle")
    db.add(hustle)
    db.flush()
    stage = Stage(hustle_id=hustle.id, slug="new", name="New", order=0)
    db.add(stage)
    db.flush()
    lead = Lead(hustle_id=hustle.id, stage_id=stage.id, slug="clinic-one", name="Clinic One")
    db.add(lead)
    db.flush()
    item = OutboxItem(
        lead_id=lead.id,
        hustle_id=hustle.id,
        channel="whatsapp",
        text="Hello Clinic One",
        unique_key=f"{lead.id}:whatsapp:intro",
        status="pending_approval",
    )
    db.add(item)
    db.commit()
    print(json.dumps({"lead_id": lead.id, "outbox_id": item.id}))
finally:
    db.close()
"""
    proc = subprocess.run(
        [sys.executable, "-c", code],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    data = json.loads(proc.stdout.strip())
    return data["lead_id"], data["outbox_id"]


def test_discover_status_json(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_test.db"
    proc = run_cli("discover", "status", "--json", db_path=db_path)
    assert proc.returncode == 0, proc.stderr
    assert "Traceback" not in proc.stdout
    assert "Traceback" not in proc.stderr
    payload = json.loads(proc.stdout)
    assert payload["ok"] is True
    assert "runs" in payload
    assert isinstance(payload["runs"], list)


def test_outbox_list_json(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_test.db"
    proc = run_cli("outbox", "list", "--json", db_path=db_path)
    assert proc.returncode == 0, proc.stderr
    payload = json.loads(proc.stdout)
    assert payload["ok"] is True
    assert payload["items"] == []


def test_demo_status_missing_lead_returns_json_error(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_test.db"
    proc = run_cli("demo", "status", "9999", "--json", db_path=db_path)
    assert proc.returncode != 0
    assert "Traceback" not in proc.stdout
    assert "Traceback" not in proc.stderr
    payload = json.loads(proc.stdout)
    assert "error" in payload
    assert payload["code"] == "not_found"


def test_outbox_approve_missing_id_returns_json_error(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_test.db"
    proc = run_cli("outbox", "approve", "9999", "--json", db_path=db_path)
    assert proc.returncode != 0
    assert "Traceback" not in proc.stdout
    payload = json.loads(proc.stdout)
    assert "error" in payload
    assert payload["code"] == "not_found"


def test_invalid_subcommand_returns_json_error(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_test.db"
    proc = run_cli("nonexistent", "--json", db_path=db_path)
    assert proc.returncode != 0
    assert "Traceback" not in proc.stdout
    payload = json.loads(proc.stdout)
    assert "error" in payload


def test_demo_and_outbox_lifecycle_with_seeded_records(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_test.db"
    lead_id, outbox_id = _seed_lead_and_outbox(db_path)

    demo_proc = run_cli("demo", "status", str(lead_id), "--json", db_path=db_path)
    assert demo_proc.returncode == 0, demo_proc.stderr
    demo_payload = json.loads(demo_proc.stdout)
    assert demo_payload["lead_id"] == lead_id
    assert demo_payload["packages"] == []

    approve_proc = run_cli("outbox", "approve", str(outbox_id), "--json", db_path=db_path)
    assert approve_proc.returncode == 0, approve_proc.stderr
    approve_payload = json.loads(approve_proc.stdout)
    assert approve_payload["id"] == outbox_id
    assert approve_payload["status"] == "approved"

    skip_proc = run_cli("outbox", "skip", str(outbox_id), "--json", db_path=db_path)
    assert skip_proc.returncode == 0, skip_proc.stderr
    skip_payload = json.loads(skip_proc.stdout)
    assert skip_payload["id"] == outbox_id
    assert skip_payload["status"] == "skipped"
