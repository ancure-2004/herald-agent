"""Deep DemoBuilder module with Hustle-ready adapter seams."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Optional, Protocol, runtime_checkable

from sqlalchemy.orm import Session

from app.autopilot.build.self_check import run_self_check_gate
from app.autopilot.recording.video_verifier import (
    VideoVerificationResult,
    verify_walkthrough_video,
)
from app.models.entities import Lead, Package
from app.playbooks import Playbook, PlaybookError, load_playbook

SUPPORTED_DEMO_TEMPLATES: tuple[str, ...] = ("dental", "generic-local")
DEFAULT_DEMO_TEMPLATE = "dental"


def resolve_demo_template(
    *,
    playbook_path: Optional[str | Path] = None,
    template_override: Optional[str] = None,
) -> tuple[str, Optional[str], Optional[Playbook]]:
    """Resolve demo template ID and accent color from override -> Playbook -> default.

    Raises PlaybookError if the Playbook cannot be loaded or the template ID is unknown.
    """
    playbook: Optional[Playbook] = None
    if playbook_path is not None:
        playbook = load_playbook(playbook_path)
    raw_template = (
        template_override
        if template_override is not None and template_override.strip()
        else (playbook.demo.engine if playbook is not None else DEFAULT_DEMO_TEMPLATE)
    )
    template_id = raw_template.strip()
    if template_id not in SUPPORTED_DEMO_TEMPLATES:
        supported = ", ".join(SUPPORTED_DEMO_TEMPLATES)
        raise PlaybookError(
            f"Unknown demo template '{template_id}'. Supported templates: {supported}",
            code="invalid_template",
        )
    accent_color = playbook.demo.accent_color if playbook is not None else None
    return template_id, accent_color, playbook

SelfCheckFn = Callable[[dict[str, Any], Optional[list[str]]], tuple[bool, dict[str, Any]]]
VideoVerifierFn = Callable[[str], VideoVerificationResult]


@runtime_checkable
class DemoEngineAdapter(Protocol):
    """Adapter protocol for generating demo preview URLs and payloads for a lead."""

    def generate_demo(self, lead: Lead, *, hustle: Optional[Any] = None) -> dict[str, Any]:
        """Generate demo assets and return dict with preview_urls, payload, and verified_sources."""
        ...


@runtime_checkable
class LinkVerifierAdapter(Protocol):
    """Adapter protocol for verifying live preview URLs."""

    def verify_links(self, preview_urls: dict[str, str]) -> tuple[bool, list[str]]:
        """Verify live preview URLs and return (all_ok, failed_urls)."""
        ...


@runtime_checkable
class WalkthroughRecorderAdapter(Protocol):
    """Adapter protocol for recording a mobile walkthrough video."""

    def record_walkthrough(
        self, lead: Lead, preview_urls: dict[str, str]
    ) -> Optional[str]:
        """Record a walkthrough video and return its file path, or None on failure."""
        ...


@dataclass
class DemoBuildResult:
    """Outcome of building a Demo Build for a single Lead."""

    lead_id: int
    status: str
    preview_urls: dict[str, str] = field(default_factory=dict)
    video_path: Optional[str] = None
    package_id: Optional[int] = None
    self_check_report: dict[str, Any] = field(default_factory=dict)
    failure_reason: str = ""


class DemoBuilder:
    """
    Adapter-injected DemoBuilder unifying:
    generate demo -> self-check -> persist dossier -> verify live preview URLs -> record walkthrough.
    """

    def __init__(
        self,
        demo_engine: DemoEngineAdapter,
        link_verifier: LinkVerifierAdapter,
        walkthrough_recorder: WalkthroughRecorderAdapter,
        *,
        self_check_fn: SelfCheckFn = run_self_check_gate,
        video_verifier: VideoVerifierFn = verify_walkthrough_video,
    ) -> None:
        self.demo_engine = demo_engine
        self.link_verifier = link_verifier
        self.walkthrough_recorder = walkthrough_recorder
        self.self_check_fn = self_check_fn
        self.video_verifier = video_verifier

    def build_for_lead(
        self,
        db: Session,
        lead: Lead,
        *,
        hustle: Optional[Any] = None,
        template: Optional[str] = None,
        accent_color: Optional[str] = None,
    ) -> DemoBuildResult:
        """Run the full Demo Build pipeline for a single Lead."""
        generated = self.demo_engine.generate_demo(lead, hustle=hustle)
        preview_urls = dict(generated.get("preview_urls") or {})
        payload = dict(generated.get("payload") or {})
        if template is not None:
            payload["template"] = template
        if accent_color is not None:
            payload["accent_color"] = accent_color
        verified_sources = list(generated.get("verified_sources") or [])

        passed, report = self.self_check_fn(payload, verified_sources)
        if not passed:
            pkg = Package(
                lead_id=lead.id,
                version=self._next_package_version(db, lead.id),
                asset_links={},
                video_file_path="",
                video_size_mb=0.0,
                clinic_payload=payload,
                self_check_passed=False,
                self_check_report=report,
                status="self_check_failed",
                last_verified_at=datetime.now(timezone.utc),
            )
            db.add(pkg)
            lead.status = "BUILD_FAILED"
            db.commit()
            db.refresh(pkg)
            return DemoBuildResult(
                lead_id=lead.id,
                status="self_check_failed",
                preview_urls={},
                package_id=pkg.id,
                self_check_report=report,
                failure_reason="self_check_failed",
            )

        pkg = Package(
            lead_id=lead.id,
            version=self._next_package_version(db, lead.id),
            asset_links=dict(preview_urls),
            video_file_path="",
            video_size_mb=0.0,
            clinic_payload=payload,
            self_check_passed=True,
            self_check_report=report,
            status="preview_pending",
            last_verified_at=datetime.now(timezone.utc),
        )
        db.add(pkg)
        db.flush()

        links_ok, failed_urls = self.link_verifier.verify_links(dict(preview_urls))
        if not links_ok:
            reason = f"link_verification_failed: {', '.join(failed_urls)}"
            pkg.status = "link_verification_failed"
            lead.status = "BUILD_FAILED"
            db.commit()
            db.refresh(pkg)
            return DemoBuildResult(
                lead_id=lead.id,
                status="link_verification_failed",
                preview_urls=dict(preview_urls),
                package_id=pkg.id,
                self_check_report=report,
                failure_reason=reason,
            )

        try:
            video_path = self.walkthrough_recorder.record_walkthrough(
                lead, dict(preview_urls)
            )
        except Exception as exc:
            return self._mark_video_failed(
                db=db,
                lead=lead,
                pkg=pkg,
                preview_urls=preview_urls,
                report=report,
                reason=f"walkthrough_recording_failed: {exc}",
            )

        if not video_path:
            return self._mark_video_failed(
                db=db,
                lead=lead,
                pkg=pkg,
                preview_urls=preview_urls,
                report=report,
                reason="walkthrough_recording_failed: empty video path",
            )

        verification = self.video_verifier(video_path)
        if not verification.ok:
            return self._mark_video_failed(
                db=db,
                lead=lead,
                pkg=pkg,
                preview_urls=preview_urls,
                report=report,
                reason=f"video_verification_failed: {verification.reason}",
            )

        pkg.asset_links = dict(preview_urls)
        pkg.video_file_path = video_path
        if verification.size_bytes > 0:
            pkg.video_size_mb = round(verification.size_bytes / (1024 * 1024), 4)
        pkg.status = "DEMO_READY"
        pkg.last_verified_at = datetime.now(timezone.utc)
        lead.status = "DEMO_READY"
        db.commit()
        db.refresh(pkg)
        return DemoBuildResult(
            lead_id=lead.id,
            status="DEMO_READY",
            preview_urls=dict(preview_urls),
            video_path=video_path,
            package_id=pkg.id,
            self_check_report=report,
        )

    @staticmethod
    def _next_package_version(db: Session, lead_id: int) -> int:
        latest = (
            db.query(Package)
            .filter(Package.lead_id == lead_id)
            .order_by(Package.version.desc())
            .first()
        )
        return (latest.version + 1) if latest and latest.version else 1

    @staticmethod
    def _mark_video_failed(
        db: Session,
        lead: Lead,
        pkg: Package,
        preview_urls: dict[str, str],
        report: dict[str, Any],
        reason: str,
    ) -> DemoBuildResult:
        pkg.asset_links = dict(preview_urls)
        pkg.video_file_path = ""
        pkg.status = "preview_ready_video_failed"
        pkg.last_verified_at = datetime.now(timezone.utc)
        lead.status = "preview_ready_video_failed"
        db.commit()
        db.refresh(pkg)
        return DemoBuildResult(
            lead_id=lead.id,
            status="preview_ready_video_failed",
            preview_urls=dict(preview_urls),
            video_path=None,
            package_id=pkg.id,
            self_check_report=report,
            failure_reason=reason,
        )
