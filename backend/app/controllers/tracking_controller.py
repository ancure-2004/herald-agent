import os
from typing import Any, Dict, Optional, Set

from fastapi import Request
from sqlalchemy.orm import Session

from app.models.entities import Lead
from app.schemas.tracking import TrackingEventCreate
from app.services import ClinicPackageService, TrackingService

_LOOPBACK_HOSTS: Set[str] = {"localhost", "127.0.0.1", "::1"}
_SENT_STAGE_SLUGS: Set[str] = {"contacted", "viewed_demo", "replied", "interested", "won", "booked"}


def _parse_csv_env(name: str) -> Set[str]:
    raw = os.getenv(name, "")
    return {item.strip().lower() for item in raw.split(",") if item.strip()}


def _extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip().lower()
    if request.client and request.client.host:
        return request.client.host.strip().lower()
    return ""


def _extract_fingerprint(request: Request) -> str:
    return (
        request.headers.get("x-device-fingerprint")
        or request.headers.get("x-fingerprint")
        or request.query_params.get("fingerprint")
        or ""
    ).strip().lower()


def _ignored_response(payload: TrackingEventCreate, reason: str, lead_id: Optional[int] = None) -> Dict[str, Any]:
    return {
        "status": "ignored",
        "reason": reason,
        "is_bot": False,
        "lead_id": lead_id if lead_id is not None else payload.lead_id,
        "event_type": payload.event_type,
    }


class TrackingController:
    @staticmethod
    def get_public_demo(db: Session, slug: str) -> Dict[str, Any]:
        return ClinicPackageService.get_public_demo(db, slug)

    @staticmethod
    def get_public_clinic_package(db: Session, slug: str) -> Dict[str, Any]:
        return ClinicPackageService.get_public_clinic_package(db, slug)

    @staticmethod
    def track_demo_event(
        db: Session,
        payload: TrackingEventCreate,
        request: Optional[Request] = None,
    ) -> Dict[str, Any]:
        if request is not None:
            if request.query_params.get("preview") == "1":
                return _ignored_response(payload, "preview_param")

            client_ip = _extract_client_ip(request)
            if client_ip in _LOOPBACK_HOSTS:
                return _ignored_response(payload, "loopback_ip")

            if client_ip and client_ip in _parse_csv_env("TRACKING_EXCLUDED_IPS"):
                return _ignored_response(payload, "excluded_ip")

            fingerprint = _extract_fingerprint(request)
            if fingerprint and fingerprint in _parse_csv_env("TRACKING_EXCLUDED_FINGERPRINTS"):
                return _ignored_response(payload, "excluded_fingerprint")

        lead = None
        if payload.lead_id:
            lead = db.query(Lead).filter(Lead.id == payload.lead_id).first()
        elif payload.lead_slug:
            lead = db.query(Lead).filter(Lead.slug == payload.lead_slug).first()

        if lead and lead.stage_rel and lead.stage_rel.slug not in _SENT_STAGE_SLUGS:
            return _ignored_response(payload, "unsent_lead", lead_id=lead.id)

        return TrackingService.track_demo_event(db, payload)
