import csv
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


def test_leads_add_and_show_with_and_without_pre_verified(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"

    add_default = run_cli(
        "leads", "add", "--name", "Clinic Default", "--phone", "9876543210", "--json", db_path=db_path
    )
    assert add_default.returncode == 0, add_default.stderr
    default_lead = json.loads(add_default.stdout)["lead"]
    assert default_lead["status"] != "verified_ready"

    add_verified = run_cli(
        "leads",
        "add",
        "--name",
        "Clinic Verified",
        "--phone",
        "9876543211",
        "--pre-verified",
        "--json",
        db_path=db_path,
    )
    assert add_verified.returncode == 0, add_verified.stderr
    verified_lead = json.loads(add_verified.stdout)["lead"]
    assert verified_lead["status"] == "verified_ready"

    show_proc = run_cli("leads", "show", str(verified_lead["id"]), "--json", db_path=db_path)
    assert show_proc.returncode == 0, show_proc.stderr
    shown = json.loads(show_proc.stdout)["lead"]
    assert shown["id"] == verified_lead["id"]
    assert shown["status"] == "verified_ready"

    list_proc = run_cli("leads", "list", "--status", "verified_ready", "--json", db_path=db_path)
    assert list_proc.returncode == 0, list_proc.stderr
    listed = json.loads(list_proc.stdout)["leads"]
    assert [row["id"] for row in listed] == [verified_lead["id"]]


def test_leads_import_csv_partial_success_pre_verified(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"

    # Seed one DNC phone and one existing lead phone
    dnc_proc = run_cli("leads", "dnc", "9876500001", "--json", db_path=db_path)
    assert dnc_proc.returncode == 0, dnc_proc.stderr

    existing_proc = run_cli(
        "leads", "add", "--name", "Existing Clinic", "--phone", "9876500002", "--json", db_path=db_path
    )
    assert existing_proc.returncode == 0, existing_proc.stderr

    csv_path = tmp_path / "leads.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=["name", "phone"])
        writer.writeheader()
        writer.writerow({"name": "Valid Clinic One", "phone": "9876500003"})
        writer.writerow({"name": "Duplicate In DB", "phone": "9876500002"})
        writer.writerow({"name": "Duplicate In File", "phone": "9876500003"})
        writer.writerow({"name": "DNC Clinic", "phone": "9876500001"})
        writer.writerow({"name": "Missing Phone", "phone": ""})

    imp_proc = run_cli("leads", "import", str(csv_path), "--pre-verified", "--json", db_path=db_path)
    assert imp_proc.returncode == 0, imp_proc.stderr
    summary = json.loads(imp_proc.stdout)
    assert summary["ok"] is True
    assert summary["imported"] == 1
    assert summary["skipped_duplicate"] == 2
    assert summary["skipped_dnc"] == 1
    assert summary["skipped_invalid"] == 1
    assert len(summary["skipped_reasons"]) == 4

    list_proc = run_cli("leads", "list", "--status", "verified_ready", "--json", db_path=db_path)
    assert list_proc.returncode == 0, list_proc.stderr
    verified = json.loads(list_proc.stdout)["leads"]
    assert len(verified) == 1
    assert verified[0]["name"] == "Valid Clinic One"


def test_leads_import_json_without_pre_verified(tmp_path: Path) -> None:
    db_path = tmp_path / "herald_leads.db"
    json_path = tmp_path / "leads.json"
    json_path.write_text(
        json.dumps([{"name": "Json Clinic", "phone": "9876511111"}]),
        encoding="utf-8",
    )

    imp_proc = run_cli("leads", "import", str(json_path), "--json", db_path=db_path)
    assert imp_proc.returncode == 0, imp_proc.stderr
    summary = json.loads(imp_proc.stdout)
    assert summary["imported"] == 1

    verified_proc = run_cli("leads", "list", "--status", "verified_ready", "--json", db_path=db_path)
    assert verified_proc.returncode == 0, verified_proc.stderr
    assert json.loads(verified_proc.stdout)["leads"] == []
