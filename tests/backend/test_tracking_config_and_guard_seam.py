import pytest
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.entities import Hustle, Lead, Stage
from app.schemas.tracking import TrackingEventCreate
from app.services import TrackingService


def _make_lead(db: Session, slug: str, stage_slug: str) -> Lead:
    hustle = db.query(Hustle).filter(Hustle.slug == "dental-clinics").first()
    if not hustle:
        hustle = Hustle(name="Dental Clinics", slug="dental-clinics")
        db.add(hustle)
        db.flush()

    stage = db.query(Stage).filter(Stage.hustle_id == hustle.id, Stage.slug == stage_slug).first()
    if not stage:
        stage = Stage(
            hustle_id=hustle.id,
            name=stage_slug.replace("_", " ").title(),
            slug=stage_slug,
            order=1,
        )
        db.add(stage)
        db.flush()

    viewed_stage = db.query(Stage).filter(Stage.hustle_id == hustle.id, Stage.slug == "viewed_demo").first()
    if not viewed_stage:
        viewed_stage = Stage(hustle_id=hustle.id, name="Viewed Demo", slug="viewed_demo", order=5)
        db.add(viewed_stage)
        db.flush()

    lead = Lead(
        hustle_id=hustle.id,
        stage_id=stage.id,
        name=f"Clinic {slug}",
        slug=slug,
        status=stage_slug,
        locality="Indiranagar",
        city="Bengaluru",
        primary_phone="+919876543210",
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return lead


@pytest.mark.parametrize("stage_slug", ["package_ready", "queued"])
def test_track_demo_event_does_not_promote_unsent_lead(client, stage_slug):
    with client.get_db_session() as db:
        lead = _make_lead(db, f"unsent-{stage_slug}", stage_slug)
        payload = TrackingEventCreate(
            lead_id=lead.id,
            event_type="page_view",
            user_agent="Mozilla/5.0",
        )
        TrackingService.track_demo_event(db, payload)
        db.refresh(lead)
        assert lead.stage_rel.slug == stage_slug
        assert lead.status == stage_slug


def test_track_demo_event_promotes_contacted_lead_to_viewed_demo(client):
    with client.get_db_session() as db:
        lead = _make_lead(db, "contacted-promote", "contacted")
        payload = TrackingEventCreate(
            lead_id=lead.id,
            event_type="page_view",
            user_agent="Mozilla/5.0",
        )
        TrackingService.track_demo_event(db, payload)
        db.refresh(lead)
        assert lead.stage_rel.slug == "viewed_demo"
        assert lead.status == "INTERESTED"


def test_settings_declares_tracking_excluded_fields(monkeypatch):
    default_settings = Settings(_env_file=None)
    assert hasattr(default_settings, "TRACKING_EXCLUDED_IPS")
    assert hasattr(default_settings, "TRACKING_EXCLUDED_FINGERPRINTS")
    assert default_settings.TRACKING_EXCLUDED_IPS == ""
    assert default_settings.TRACKING_EXCLUDED_FINGERPRINTS == ""

    monkeypatch.setenv("TRACKING_EXCLUDED_IPS", "198.51.100.42,203.0.113.99")
    monkeypatch.setenv("TRACKING_EXCLUDED_FINGERPRINTS", "fp-laptop,fp-phone")
    overridden = Settings(_env_file=None)
    assert overridden.TRACKING_EXCLUDED_IPS == "198.51.100.42,203.0.113.99"
    assert overridden.TRACKING_EXCLUDED_FINGERPRINTS == "fp-laptop,fp-phone"
