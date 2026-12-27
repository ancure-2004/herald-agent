from sqlalchemy.orm import Session

from app.models.entities import Hustle, Lead, Stage, TrackingEvent


def _make_lead(db: Session, slug: str, stage_slug: str) -> Lead:
    hustle = db.query(Hustle).filter(Hustle.slug == "dental-clinics").first()
    if not hustle:
        hustle = Hustle(name="Dental Clinics", slug="dental-clinics")
        db.add(hustle)
        db.flush()

    stage = db.query(Stage).filter(Stage.hustle_id == hustle.id, Stage.slug == stage_slug).first()
    if not stage:
        stage = Stage(hustle_id=hustle.id, name=stage_slug.replace("_", " ").title(), slug=stage_slug, order=1)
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


def test_tracking_ignores_loopback_ips(client):
    with client.get_db_session() as db:
        lead = _make_lead(db, "loopback-clinic", "contacted")
        lead_id = lead.id
        lead_slug = lead.slug

    for ip in ("127.0.0.1", "::1", "localhost"):
        res = client.post(
            "/api/v1/public/track",
            json={"lead_slug": lead_slug, "event_type": "page_view", "user_agent": "Mozilla/5.0"},
            headers={"X-Forwarded-For": ip},
        )
        assert res.status_code == 200
        assert res.json().get("status") == "ignored"

    with client.get_db_session() as db:
        assert db.query(TrackingEvent).filter(TrackingEvent.lead_id == lead_id).count() == 0


def test_tracking_ignores_preview_query_param(client):
    with client.get_db_session() as db:
        lead = _make_lead(db, "preview-clinic", "contacted")
        lead_id = lead.id
        lead_slug = lead.slug

    res = client.post(
        "/api/v1/public/track?preview=1",
        json={"lead_slug": lead_slug, "event_type": "page_view", "user_agent": "Mozilla/5.0"},
        headers={"X-Forwarded-For": "203.0.113.10"},
    )
    assert res.status_code == 200
    assert res.json().get("status") == "ignored"

    with client.get_db_session() as db:
        assert db.query(TrackingEvent).filter(TrackingEvent.lead_id == lead_id).count() == 0


def test_tracking_ignores_excluded_ip_and_fingerprint(client, monkeypatch):
    with client.get_db_session() as db:
        lead = _make_lead(db, "excluded-clinic", "contacted")
        lead_id = lead.id
        lead_slug = lead.slug

    monkeypatch.setenv("TRACKING_EXCLUDED_IPS", "198.51.100.42, 203.0.113.99")
    monkeypatch.setenv("TRACKING_EXCLUDED_FINGERPRINTS", "fp-operator-laptop,fp-operator-phone")

    res_ip = client.post(
        "/api/v1/public/track",
        json={"lead_slug": lead_slug, "event_type": "page_view", "user_agent": "Mozilla/5.0"},
        headers={"X-Forwarded-For": "198.51.100.42"},
    )
    assert res_ip.status_code == 200
    assert res_ip.json().get("status") == "ignored"

    res_fp = client.post(
        "/api/v1/public/track",
        json={"lead_slug": lead_slug, "event_type": "page_view", "user_agent": "Mozilla/5.0"},
        headers={"X-Forwarded-For": "203.0.113.55", "X-Device-Fingerprint": "fp-operator-laptop"},
    )
    assert res_fp.status_code == 200
    assert res_fp.json().get("status") == "ignored"

    with client.get_db_session() as db:
        assert db.query(TrackingEvent).filter(TrackingEvent.lead_id == lead_id).count() == 0


def test_tracking_never_promotes_unsent_lead_to_viewed_demo(client):
    with client.get_db_session() as db:
        lead = _make_lead(db, "unsent-clinic", "package_ready")
        lead_id = lead.id
        lead_slug = lead.slug

    res = client.post(
        "/api/v1/public/track",
        json={"lead_slug": lead_slug, "event_type": "page_view", "user_agent": "Mozilla/5.0"},
        headers={"X-Forwarded-For": "203.0.113.77"},
    )
    assert res.status_code == 200
    assert res.json().get("status") == "ignored"

    with client.get_db_session() as db:
        refreshed = db.query(Lead).filter(Lead.id == lead_id).first()
        assert refreshed.stage_rel.slug != "viewed_demo"
        assert db.query(TrackingEvent).filter(TrackingEvent.lead_id == lead_id).count() == 0


def test_tracking_records_real_external_view_on_sent_lead(client, monkeypatch):
    with client.get_db_session() as db:
        lead = _make_lead(db, "sent-clinic", "contacted")
        lead_id = lead.id
        lead_slug = lead.slug

    monkeypatch.setenv("TRACKING_EXCLUDED_IPS", "198.51.100.42")
    monkeypatch.setenv("TRACKING_EXCLUDED_FINGERPRINTS", "fp-operator-laptop")

    res = client.post(
        "/api/v1/public/track",
        json={"lead_slug": lead_slug, "event_type": "page_view", "user_agent": "Mozilla/5.0"},
        headers={"X-Forwarded-For": "203.0.113.88", "X-Device-Fingerprint": "fp-real-prospect"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body.get("status") == "tracked"
    assert body.get("lead_id") == lead_id

    with client.get_db_session() as db:
        refreshed = db.query(Lead).filter(Lead.id == lead_id).first()
        assert refreshed.stage_rel.slug == "viewed_demo"
        assert db.query(TrackingEvent).filter(TrackingEvent.lead_id == lead_id).count() == 1
