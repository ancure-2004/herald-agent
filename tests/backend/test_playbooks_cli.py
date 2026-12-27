"""Seam tests for Playbook YAML loader and `herald playbook` CLI."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
DENTAL_PLAYBOOK = REPO_ROOT / "playbooks" / "dental-ncr.yaml"


def _run_cli(*args: str) -> tuple[int, dict[str, Any]]:
    proc = subprocess.run(
        [sys.executable, "-m", "app.cli", *args],
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.stdout.strip(), f"Expected JSON stdout, got empty (stderr={proc.stderr!r})"
    return proc.returncode, json.loads(proc.stdout.strip())


def test_playbook_list_includes_dental_ncr() -> None:
    rc, payload = _run_cli("playbook", "list", "--json")
    assert rc == 0
    assert payload["ok"] is True
    names = [p["name"] for p in payload["playbooks"]]
    assert "dental-ncr" in names


def test_playbook_show_dental_ncr() -> None:
    rc, payload = _run_cli("playbook", "show", "dental-ncr", "--json")
    assert rc == 0
    assert payload["ok"] is True
    pb = payload["playbook"]
    assert pb["name"] == "dental-ncr"
    for section in ("discovery", "demo", "outreach", "safety"):
        assert section in pb
    assert pb["safety"]["dry_mode"] is True


def test_playbook_validate_valid_dental_ncr() -> None:
    rc, payload = _run_cli("playbook", "validate", str(DENTAL_PLAYBOOK), "--json")
    assert rc == 0
    assert payload["ok"] is True
    assert payload["playbook"]["name"] == "dental-ncr"
    assert payload["playbook"]["safety"]["dry_mode"] is True


def test_playbook_validate_defaults_dry_mode_true(tmp_path: Path) -> None:
    pb_file = tmp_path / "minimal.yaml"
    pb_file.write_text(
        "\n".join(
            [
                "name: minimal-test",
                "discovery:",
                "  query: salon",
                "  query_template: '{query} in {locality}'",
                "  city: Delhi NCR",
                "  country: India",
                "  localities: ['South Delhi']",
                "demo:",
                "  engine: salon",
                "  accent_color: '#111111'",
                "outreach:",
                "  default_channel: whatsapp",
                "  allowed_channels: ['whatsapp']",
                "safety: {}",
            ]
        ),
        encoding="utf-8",
    )
    rc, payload = _run_cli("playbook", "validate", str(pb_file), "--json")
    assert rc == 0
    assert payload["ok"] is True
    assert payload["playbook"]["safety"]["dry_mode"] is True


def test_playbook_validate_missing_safety_fails(tmp_path: Path) -> None:
    pb_file = tmp_path / "no-safety.yaml"
    pb_file.write_text(
        "\n".join(
            [
                "name: no-safety",
                "discovery:",
                "  query: dental clinic",
                "  query_template: '{query} in {locality}'",
                "  city: Delhi NCR",
                "  country: India",
                "  localities: ['Noida']",
                "demo:",
                "  engine: dental",
                "  accent_color: '#0F766E'",
                "outreach:",
                "  default_channel: whatsapp",
                "  allowed_channels: ['whatsapp']",
            ]
        ),
        encoding="utf-8",
    )
    rc, payload = _run_cli("playbook", "validate", str(pb_file), "--json")
    assert rc != 0
    assert payload["ok"] is False
    assert payload["code"] == "validation_error"
    assert "safety" in payload["error"]


def test_playbook_validate_malformed_yaml_fails(tmp_path: Path) -> None:
    pb_file = tmp_path / "broken.yaml"
    pb_file.write_text("name: [unclosed\n  bad: : yaml", encoding="utf-8")
    rc, payload = _run_cli("playbook", "validate", str(pb_file), "--json")
    assert rc != 0
    assert payload["ok"] is False
    assert payload["code"] == "invalid_yaml"
    assert payload["error"]
