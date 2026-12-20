"""Seam tests for injectable ffprobe video verifier wired into DemoBuilder."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.autopilot.build import DemoBuilder
from app.autopilot.recording.video_verifier import (
    MAX_VIDEO_SIZE_BYTES,
    VideoVerificationResult,
    verify_walkthrough_video,
)
from app.db.session import Base
from app.models.entities import Hustle, Lead, Package, Stage


def _valid_ffprobe(_path: str) -> dict[str, Any]:
    return {
        "streams": [{"codec_name": "h264", "width": 720, "height": 1280}],
        "format": {"duration": "12.5"},
    }


def _make_video(tmp_path: Path, name: str = "walkthrough.mp4", size: int = 1024) -> Path:
    video = tmp_path / name
    video.write_bytes(b"\x00" * size)
    return video


def test_valid_portrait_h264_mp4_passes(tmp_path: Path) -> None:
    video = _make_video(tmp_path)
    result = verify_walkthrough_video(str(video), ffprobe_runner=_valid_ffprobe)

    assert isinstance(result, VideoVerificationResult)
    assert result.ok is True
    assert result.reason == ""
    assert result.codec == "h264"
    assert result.width == 720
    assert result.height == 1280
    assert result.duration_seconds == 12.5
    assert result.size_bytes == 1024


def test_landscape_video_fails(tmp_path: Path) -> None:
    video = _make_video(tmp_path)
    result = verify_walkthrough_video(
        str(video),
        ffprobe_runner=lambda _p: {
            "streams": [{"codec_name": "h264", "width": 1280, "height": 720}],
            "format": {"duration": "12.0"},
        },
    )
    assert result.ok is False
    assert "not_portrait" in result.reason


def test_oversized_video_fails(tmp_path: Path) -> None:
    video = _make_video(tmp_path, size=MAX_VIDEO_SIZE_BYTES)
    result = verify_walkthrough_video(str(video), ffprobe_runner=_valid_ffprobe)
    assert result.ok is False
    assert "file_too_large" in result.reason


def test_non_h264_codec_fails(tmp_path: Path) -> None:
    video = _make_video(tmp_path)
    result = verify_walkthrough_video(
        str(video),
        ffprobe_runner=lambda _p: {
            "streams": [{"codec_name": "vp9", "width": 720, "height": 1280}],
            "format": {"duration": "12.0"},
        },
    )
    assert result.ok is False
    assert "invalid_codec" in result.reason


@pytest.mark.parametrize("duration", ["5.0", "25.0"])
def test_out_of_range_duration_fails(tmp_path: Path, duration: str) -> None:
    video = _make_video(tmp_path)
    result = verify_walkthrough_video(
        str(video),
        ffprobe_runner=lambda _p: {
            "streams": [{"codec_name": "h264", "width": 720, "height": 1280}],
            "format": {"duration": duration},
        },
    )
    assert result.ok is False
    assert "duration_out_of_range" in result.reason


def test_empty_file_fails(tmp_path: Path) -> None:
    video = _make_video(tmp_path, size=0)
    result = verify_walkthrough_video(str(video), ffprobe_runner=_valid_ffprobe)
    assert result.ok is False
    assert "empty_file" in result.reason


def test_missing_ffprobe_fails_with_clear_reason(tmp_path: Path) -> None:
    video = _make_video(tmp_path)

    def _missing(_p: str) -> dict[str, Any]:
        raise FileNotFoundError("ffprobe not found")

    result = verify_walkthrough_video(str(video), ffprobe_runner=_missing)
    assert result.ok is False
    assert "ffprobe_missing" in result.reason


class _FakeDemoEngine:
    preview_urls = {
        "choice_page": "http://localhost:3000/demo/smile-care",
        "modern": "http://localhost:3000/modern/smile-care",
    }

    def generate_demo(self, lead: Lead, *, hustle: Any = None) -> dict[str, Any]:
        return {
            "preview_urls": dict(self.preview_urls),
            "payload": {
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
            },
            "verified_sources": [],
        }


class _FakeLinkVerifier:
    def verify_links(self, preview_urls: dict[str, str]) -> tuple[bool, list[str]]:
        return True, []


class _FakeRecorder:
    def __init__(self, video_path: Optional[str]) -> None:
        self.video_path = video_path

    def record_walkthrough(
        self, lead: Lead, preview_urls: dict[str, str]
    ) -> Optional[str]:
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


def test_demo_builder_defaults_to_verify_walkthrough_video() -> None:
    builder = DemoBuilder(
        demo_engine=_FakeDemoEngine(),
        link_verifier=_FakeLinkVerifier(),
        walkthrough_recorder=_FakeRecorder(None),
    )
    assert builder.video_verifier is verify_walkthrough_video


def test_demo_builder_marks_video_failed_preserving_preview_urls(
    db_session, tmp_path: Path
) -> None:
    hustle, lead = _seed_lead(db_session)
    video = _make_video(tmp_path)
    engine = _FakeDemoEngine()

    builder = DemoBuilder(
        demo_engine=engine,
        link_verifier=_FakeLinkVerifier(),
        walkthrough_recorder=_FakeRecorder(str(video)),
        video_verifier=lambda p: verify_walkthrough_video(
            p,
            ffprobe_runner=lambda _p: {
                "streams": [{"codec_name": "h264", "width": 1280, "height": 720}],
                "format": {"duration": "12.0"},
            },
        ),
    )
    result = builder.build_for_lead(db_session, lead, hustle=hustle)

    assert result.status == "preview_ready_video_failed"
    assert result.preview_urls == engine.preview_urls
    assert result.video_path is None
    assert "video_verification_failed" in result.failure_reason
    assert "not_portrait" in result.failure_reason

    db_session.refresh(lead)
    assert lead.status == "preview_ready_video_failed"

    pkg = db_session.query(Package).filter(Package.id == result.package_id).one()
    assert pkg.status == "preview_ready_video_failed"
    assert pkg.asset_links == engine.preview_urls
    assert pkg.video_file_path == ""
