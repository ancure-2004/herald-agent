"""Seam tests for Playbook template selection in `DemoBuilder` and `herald demo build`."""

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

from app.autopilot.build import DemoBuilder
from app.autopilot.recording.video_verifier import VideoVerificationResult
from app.db.session import Base
from app.models.entities import Hustle, Lead, Package, Stage

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"


def _write_gym_playbook(tmp_path: Path) -> Path:
    path = tmp_path / "gym.yaml"
    content = """\
name: gym-mumbai
description: Fitness gyms in Mumbai without websites.
discovery:
  query: "gym"
  query_template: "{query} in {locality}, {city}, {country}"
  city: "Mumbai"
  country: "India"
  localities:
    - "Bandra West"
  filters:
    require_no_website: true
demo:
  engine: generic-local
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


def _setup_isolated_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[Any, Path]:
    db_path = tmp_path / "demo_playbook_template.db"
    test_engine = create_engine(f"sqlite:///{db_path}", future=True)
    Base.metadata.create_all(bind=test_engine)
    TestSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False, future=True)

    import app.cli_runs as cli_runs

    monkeypatch.setattr(cli_runs, "engine", test_engine)
    monkeypatch.setattr(cli_runs, "SessionLocal", TestSession)
    return TestSession, db_path


def _seed_lead(TestSession: Any, name: str = "Iron Works Gym") -> int:
    db = TestSession()
    try:
        hustle = Hustle(slug="gym-test", name="Gym Test")
        db.add(hustle)
        db.flush()
        stage = Stage(hustle_id=hustle.id, slug="verified_ready", name="Verified Ready")
        db.add(stage)
        db.flush()
        lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug="iron-works-gym",
            name=name,
            city="Mumbai",
            primary_phone="+919876543210",
            status="VERIFIED_READY",
        )
        db.add(lead)
        db.commit()
        db.refresh(lead)
        return int(lead.id)
    finally:
        db.close()


class _StubDemoEngine:
    def generate_demo(self, lead: Lead, *, hustle: Any = None) -> dict[str, Any]:
        _ = hustle
        return {
            "preview_urls": {"modern": f"https://example.test/{lead.id}"},
            "payload": {"name": lead.name, "city": lead.city},
            "verified_sources": ["google_maps"],
        }


class _StubLinkVerifier:
    def verify_links(self, preview_urls: dict[str, str]) -> tuple[bool, list[str]]:
        _ = preview_urls
        return True, []


class _StubWalkthroughRecorder:
    def record_walkthrough(self, lead: Lead, preview_urls: dict[str, str]) -> str:
        _ = (lead, preview_urls)
        return "/tmp/fake-walkthrough.mp4"


def _make_stub_builder() -> DemoBuilder:
    return DemoBuilder(
        demo_engine=_StubDemoEngine(),
        link_verifier=_StubLinkVerifier(),
        walkthrough_recorder=_StubWalkthroughRecorder(),
        self_check_fn=lambda payload, sources: (True, {"ok": True}),
        video_verifier=lambda path: VideoVerificationResult(ok=True, size_bytes=1024, reason="ok"),
    )


def test_demo_build_records_playbook_template_and_accent_color(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    TestSession, _ = _setup_isolated_db(tmp_path, monkeypatch)
    lead_id = _seed_lead(TestSession)
    gym_yaml = _write_gym_playbook(tmp_path)

    import app.cli as cli
    import app.cli_runs as cli_runs

    monkeypatch.setattr(cli_runs, "_build_demo_builder", _make_stub_builder)

    exit_code = cli.main(
        [
            "demo",
            "build",
            "--lead-id",
            str(lead_id),
            "--playbook",
            str(gym_yaml),
            "--json",
        ]
    )
    assert exit_code == 0

    payload = json.loads(capsys.readouterr().out.strip())
    assert payload["ok"] is True
    assert payload["template"] == "generic-local"
    assert payload["accent_color"] == "#DC2626"

    db = TestSession()
    try:
        pkg = db.query(Package).filter(Package.lead_id == lead_id).first()
        assert pkg is not None
        assert pkg.clinic_payload["template"] == "generic-local"
        assert pkg.clinic_payload["accent_color"] == "#DC2626"
    finally:
        db.close()


def test_demo_build_invalid_template_exits_nonzero_without_dossier(tmp_path: Path) -> None:
    db_path = tmp_path / "invalid_template.db"
    test_engine = create_engine(f"sqlite:///{db_path}", future=True)
    Base.metadata.create_all(bind=test_engine)
    TestSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False, future=True)
    lead_id = _seed_lead(TestSession)
    gym_yaml = _write_gym_playbook(tmp_path)

    proc = _run_cli(
        [
            "demo",
            "build",
            "--lead-id",
            str(lead_id),
            "--playbook",
            str(gym_yaml),
            "--template",
            "bogus-invalid",
            "--json",
        ],
        db_path,
    )

    assert proc.returncode != 0
    payload = json.loads(proc.stdout.strip())
    assert payload["ok"] is False
    assert payload["code"] == "invalid_template"

    db = TestSession()
    try:
        assert db.query(Package).count() == 0
    finally:
        db.close()
