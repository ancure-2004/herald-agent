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


def _add_lead(db_path: Path, name: str = "Clinic One", phone: str = "9876543210") -> dict:
    proc = run_cli("leads", "add", "--name", name, "--phone", phone, "--json", db_path=db_path)
    assert proc.returncode == 0, proc.stderr
    return json.loads(proc.stdout)["lead"]


def test_leads_update_status_and_fields(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"
    lead = _add_lead(db_path)

    update_proc = run_cli(
        "leads",
        "update",
        str(lead["id"]),
        "--status",
        "contacted",
        "--email",
        "updated@clinic.example",
        "--locality",
        "Indiranagar",
        "--city",
        "Bengaluru",
        "--json",
        db_path=db_path,
    )
    assert update_proc.returncode == 0, update_proc.stderr
    updated = json.loads(update_proc.stdout)["lead"]
    assert updated["id"] == lead["id"]
    assert updated["status"] == "contacted"
    assert updated["email"] == "updated@clinic.example"
    assert updated["locality"] == "Indiranagar"
    assert updated["city"] == "Bengaluru"

    show_proc = run_cli("leads", "show", str(lead["id"]), "--json", db_path=db_path)
    assert show_proc.returncode == 0, show_proc.stderr
    shown = json.loads(show_proc.stdout)["lead"]
    assert shown["status"] == "contacted"
    assert shown["email"] == "updated@clinic.example"
    assert shown["locality"] == "Indiranagar"
    assert shown["city"] == "Bengaluru"


def test_leads_delete_requires_yes_flag(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"
    lead = _add_lead(db_path)

    denied = run_cli("leads", "delete", str(lead["id"]), "--json", db_path=db_path)
    assert denied.returncode != 0
    err = json.loads(denied.stdout or denied.stderr)
    assert err["ok"] is False

    show_still_there = run_cli("leads", "show", str(lead["id"]), "--json", db_path=db_path)
    assert show_still_there.returncode == 0, show_still_there.stderr
    assert json.loads(show_still_there.stdout)["lead"]["id"] == lead["id"]


def test_leads_delete_with_yes_removes_lead(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"
    lead = _add_lead(db_path)

    deleted = run_cli("leads", "delete", str(lead["id"]), "--yes", "--json", db_path=db_path)
    assert deleted.returncode == 0, deleted.stderr
    payload = json.loads(deleted.stdout)
    assert payload["ok"] is True
    assert payload["deleted_id"] == lead["id"]

    show_after = run_cli("leads", "show", str(lead["id"]), "--json", db_path=db_path)
    assert show_after.returncode != 0
    err = json.loads(show_after.stdout or show_after.stderr)
    assert err["ok"] is False


def test_leads_update_and_delete_nonexistent_return_json_error(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"

    upd = run_cli("leads", "update", "99999", "--status", "contacted", "--json", db_path=db_path)
    assert upd.returncode != 0
    upd_err = json.loads(upd.stdout or upd.stderr)
    assert upd_err["ok"] is False

    dele = run_cli("leads", "delete", "99999", "--yes", "--json", db_path=db_path)
    assert dele.returncode != 0
    del_err = json.loads(dele.stdout or dele.stderr)
    assert del_err["ok"] is False


def test_leads_update_rejects_archived_lead(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"
    lead = _add_lead(db_path)

    deleted = run_cli("leads", "delete", str(lead["id"]), "--yes", "--json", db_path=db_path)
    assert deleted.returncode == 0, deleted.stderr

    upd = run_cli(
        "leads", "update", str(lead["id"]), "--name", "Mutated Name", "--json", db_path=db_path
    )
    assert upd.returncode != 0
    err = json.loads(upd.stdout or upd.stderr)
    assert err["ok"] is False
