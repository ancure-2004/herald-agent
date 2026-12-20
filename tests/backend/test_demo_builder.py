"""Seam tests for DemoBuilder with Hustle-ready adapters."""

from __future__ import annotations

from typing import Any, Optional

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.autopilot.build import (
    DemoBuilder,
    DemoBuildResult,
    DemoEngineAdapter,
    LinkVerifierAdapter,
    WalkthroughRecorderAdapter,
)
from app.autopilot.recording.video_verifier import VideoVerificationResult
from app.db.session import Base
from app.models.entities import Hustle, Lead, Package, Stage


class FakeDemoEngine:
    def __init__(
        self,
        preview_urls: dict[str, str] | None = None,
        payload: dict[str, Any] | None = None,
        verified_sources: list[str] | None = None,
    ) -> None:
        self.preview_urls = preview_urls or {
            "choice_page": "http://localhost:3000/demo/smile-care",
            "modern": "http://localhost:3000/modern/smile-care",
            "premium": "http://localhost:3000/premium/smile-care",
            "warm": "http://localhost:3000/warm/smile-care",
        }
        self.payload = payload or {
            "clinic": {
                "clinicName": "Smile Care Dental",
                "slug": "smile-care",
                "locality": "South Extension",
                "area": "South Extension, Delhi",
                "address": "Block A, South Extension, Delhi",
                "phone": "+919876543210",
                "mapEmbedUrl": "https://maps.google.com/maps?q=smile+care",
                "doctor": {"name": "Dr. Anita Sharma"},
                "hours": {"notes": "Mon-Sat 10am-7pm", "schedule": []},
            },
            "services": {"services": [{"name": f"Service {i}"} for i in range(6)]},
            "faqs": {"faqs": [{"q": f"Q{i}", "a": f"A{i}"} for i in range(6)]},
            "claims": {"claims": []},
        }
        self.verified_sources = verified_sources or []
        self.calls: list[int] = []

    def generate_demo(self, lead: Lead, *, hustle: Any = None) -> dict[str, Any]:
        self.calls.append(lead.id)
        return {
            "preview_urls": dict(self.preview_urls),
            "payload": dict(self.payload),
            "verified_sources": list(self.verified_sources),
        }


class FakeLinkVerifier:
    def __init__(self, ok: bool = True, failed_urls: list[str] | None = None) -> None:
        self.ok = ok
        self.failed_urls = failed_urls or []
        self.calls: list[dict[str, str]] = []

    def verify_links(self, preview_urls: dict[str, str]) -> tuple[bool, list[str]]:
        self.calls.append(dict(preview_urls))
        return self.ok, list(self.failed_urls)


class FakeWalkthroughRecorder:
    def __init__(
        self,
        video_path: Optional[str] = "/tmp/walkthroughs/smile-care.mp4",
        error: Exception | None = None,
    ) -> None:
        self.video_path = video_path
        self.error = error
        self.calls: list[int] = []

    def record_walkthrough(
        self, lead: Lead, preview_urls: dict[str, str]
    ) -> Optional[str]:
        self.calls.append(lead.id)
        if self.error is not None:
            raise self.error
        return self.video_path


@pytest.fixture()
def db_session():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine)
    session = session_factory()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def _seed_lead(db_session) -> tuple[Hustle, Lead]:
    hustle = Hustle(slug="dental-clinics", name="Dental Clinics")
    db_session.add(hustle)
    db_session.flush()

    stage = Stage(hustle_id=hustle.id, slug="verified_ready", name="Verified Ready", order=1)
    db_session.add(stage)
    db_session.flush()

    lead = Lead(
        hustle_id=hustle.id,
        stage_id=stage.id,
        slug="smile-care",
        name="Smile Care Dental",
        locality="South Extension",
        city="Delhi NCR",
        primary_phone="+919876543210",
        status="VERIFIED_READY",
    )
    db_session.add(lead)
    db_session.commit()
    db_session.refresh(lead)
    return hustle, lead


def test_fake_adapters_conform_to_protocols() -> None:
    assert isinstance(FakeDemoEngine(), DemoEngineAdapter)
    assert isinstance(FakeLinkVerifier(), LinkVerifierAdapter)
    assert isinstance(FakeWalkthroughRecorder(), WalkthroughRecorderAdapter)


def test_build_for_lead_happy_path_reaches_demo_ready(db_session) -> None:
    hustle, lead = _seed_lead(db_session)
    engine = FakeDemoEngine()
    verifier = FakeLinkVerifier(ok=True)
    recorder = FakeWalkthroughRecorder(video_path="/tmp/walkthroughs/smile-care.mp4")

    builder = DemoBuilder(
        demo_engine=engine,
        link_verifier=verifier,
        walkthrough_recorder=recorder,
        video_verifier=lambda _path: VideoVerificationResult(
            ok=True,
            codec="h264",
            width=720,
            height=1280,
            duration_seconds=12.0,
            size_bytes=1024 * 1024,
        ),
    )
    result = builder.build_for_lead(db_session, lead, hustle=hustle)

    assert isinstance(result, DemoBuildResult)
    assert result.status == "DEMO_READY"
    assert result.lead_id == lead.id
    assert result.video_path == "/tmp/walkthroughs/smile-care.mp4"
    assert result.preview_urls == engine.preview_urls
    assert result.failure_reason == ""

    db_session.refresh(lead)
    assert lead.status == "DEMO_READY"

    pkg = db_session.query(Package).filter(Package.id == result.package_id).one()
    assert pkg.status == "DEMO_READY"
    assert pkg.asset_links == engine.preview_urls
    assert pkg.video_file_path == "/tmp/walkthroughs/smile-care.mp4"
    assert pkg.self_check_passed is True


def test_recording_exception_preserves_preview_urls(db_session) -> None:
    hustle, lead = _seed_lead(db_session)
    engine = FakeDemoEngine()
    verifier = FakeLinkVerifier(ok=True)
    recorder = FakeWalkthroughRecorder(error=RuntimeError("playwright crashed"))

    builder = DemoBuilder(
        demo_engine=engine,
        link_verifier=verifier,
        walkthrough_recorder=recorder,
        video_verifier=lambda _path: VideoVerificationResult(
            ok=True,
            codec="h264",
            width=720,
            height=1280,
            duration_seconds=12.0,
            size_bytes=1024 * 1024,
        ),
    )
    result = builder.build_for_lead(db_session, lead, hustle=hustle)

    assert result.status == "preview_ready_video_failed"
    assert result.preview_urls == engine.preview_urls
    assert result.video_path is None
    assert "playwright crashed" in result.failure_reason

    db_session.refresh(lead)
    assert lead.status == "preview_ready_video_failed"

    pkg = db_session.query(Package).filter(Package.id == result.package_id).one()
    assert pkg.status == "preview_ready_video_failed"
    assert pkg.asset_links == engine.preview_urls
    assert pkg.video_file_path == ""


def test_recording_empty_path_preserves_preview_urls(db_session) -> None:
    hustle, lead = _seed_lead(db_session)
    engine = FakeDemoEngine()
    verifier = FakeLinkVerifier(ok=True)
    recorder = FakeWalkthroughRecorder(video_path=None)

    builder = DemoBuilder(
        demo_engine=engine,
        link_verifier=verifier,
        walkthrough_recorder=recorder,
        video_verifier=lambda _path: VideoVerificationResult(
            ok=True,
            codec="h264",
            width=720,
            height=1280,
            duration_seconds=12.0,
            size_bytes=1024 * 1024,
        ),
    )
    result = builder.build_for_lead(db_session, lead, hustle=hustle)

    assert result.status == "preview_ready_video_failed"
    assert result.preview_urls == engine.preview_urls
    assert result.video_path is None

    pkg = db_session.query(Package).filter(Package.id == result.package_id).one()
    assert pkg.status == "preview_ready_video_failed"
    assert pkg.asset_links == engine.preview_urls


def test_failed_self_check_never_marks_demo_ready(db_session) -> None:
    hustle, lead = _seed_lead(db_session)
    bad_payload = {
        "clinic": {
            "clinicName": "Smile Care Dental",
            "slug": "test-bad-slug",
            "locality": "110049",
            "area": "110049, Delhi",
            "address": "110049",
            "phone": "+919876543210",
            "mapEmbedUrl": "",
            "doctor": {"name": "Lead Doctor"},
            "hours": {"notes": "needs_client_input", "schedule": []},
        },
        "services": {"services": []},
        "faqs": {"faqs": []},
        "claims": {"claims": []},
    }
    engine = FakeDemoEngine(payload=bad_payload)
    verifier = FakeLinkVerifier(ok=True)
    recorder = FakeWalkthroughRecorder()

    builder = DemoBuilder(
        demo_engine=engine,
        link_verifier=verifier,
        walkthrough_recorder=recorder,
        video_verifier=lambda _path: VideoVerificationResult(
            ok=True,
            codec="h264",
            width=720,
            height=1280,
            duration_seconds=12.0,
            size_bytes=1024 * 1024,
        ),
    )
    result = builder.build_for_lead(db_session, lead, hustle=hustle)

    assert result.status == "self_check_failed"
    assert result.status != "DEMO_READY"
    assert verifier.calls == []
    assert recorder.calls == []

    db_session.refresh(lead)
    assert lead.status != "DEMO_READY"

    pkg = db_session.query(Package).filter(Package.id == result.package_id).one()
    assert pkg.self_check_passed is False
    assert pkg.status == "self_check_failed"


def test_failed_link_verification_never_marks_demo_ready(db_session) -> None:
    hustle, lead = _seed_lead(db_session)
    engine = FakeDemoEngine()
    verifier = FakeLinkVerifier(
        ok=False,
        failed_urls=["http://localhost:3000/modern/smile-care"],
    )
    recorder = FakeWalkthroughRecorder()

    builder = DemoBuilder(
        demo_engine=engine,
        link_verifier=verifier,
        walkthrough_recorder=recorder,
        video_verifier=lambda _path: VideoVerificationResult(
            ok=True,
            codec="h264",
            width=720,
            height=1280,
            duration_seconds=12.0,
            size_bytes=1024 * 1024,
        ),
    )
    result = builder.build_for_lead(db_session, lead, hustle=hustle)

    assert result.status == "link_verification_failed"
    assert result.status != "DEMO_READY"
    assert recorder.calls == []
    assert "modern/smile-care" in result.failure_reason

    db_session.refresh(lead)
    assert lead.status != "DEMO_READY"

    pkg = db_session.query(Package).filter(Package.id == result.package_id).one()
    assert pkg.status == "link_verification_failed"
