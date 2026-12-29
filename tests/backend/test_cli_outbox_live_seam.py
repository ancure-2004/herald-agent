"""Seam tests for `herald outbox send` Dry Mode default and `--live` opt-in."""

from __future__ import annotations

import json
from typing import Any

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import cli
from app.db.session import Base
from app.models.entities import Hustle, Lead, OutboxItem, Stage
from app.outbox import OutboundMessage, TransportNotConfiguredError


class _FakeTransport:
    def __init__(self, channel: str = "whatsapp") -> None:
        self.channel = channel
        self.sent: list[tuple[OutboundMessage, str | None]] = []

    def send(self, message: OutboundMessage, *, recipient: str | None = None) -> dict[str, Any]:
        self.sent.append((message, recipient))
        return {"status": "sent", "recipient": recipient}


@pytest.fixture()
def seeded_outbox(tmp_path, monkeypatch):
    db_path = tmp_path / "outbox_live_seam.db"
    tmp_engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    tmp_session_factory = sessionmaker(autocommit=False, autoflush=False, bind=tmp_engine)
    Base.metadata.create_all(bind=tmp_engine)

    monkeypatch.setattr(cli, "engine", tmp_engine)
    monkeypatch.setattr(cli, "SessionLocal", tmp_session_factory)

    db = tmp_session_factory()
    try:
        hustle = Hustle(name="Plumbing", slug="plumbing-live-seam")
        db.add(hustle)
        db.flush()

        stage = Stage(hustle_id=hustle.id, slug="new", name="New", order=0)
        db.add(stage)
        db.flush()

        ok_lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug="good-plumber-live-seam",
            name="Good Plumber",
            primary_phone="+15550001111",
            do_not_contact=False,
        )
        dnc_lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug="opted-out-plumber-live-seam",
            name="Opted Out Plumber",
            primary_phone="+15550002222",
            do_not_contact=True,
        )
        db.add_all([ok_lead, dnc_lead])
        db.flush()

        ok_item = OutboxItem(
            lead_id=ok_lead.id,
            hustle_id=hustle.id,
            channel="whatsapp",
            text="Hi Good Plumber, we built a quick website preview for your shop.",
            unique_key=f"lead-{ok_lead.id}-wa-1",
            status="approved",
        )
        dnc_item = OutboxItem(
            lead_id=dnc_lead.id,
            hustle_id=hustle.id,
            channel="whatsapp",
            text="Hi Opted Out Plumber, we built a quick website preview for your shop.",
            unique_key=f"lead-{dnc_lead.id}-wa-1",
            status="approved",
        )
        db.add_all([ok_item, dnc_item])
        db.commit()
        yield tmp_session_factory, ok_item.id, dnc_item.id
    finally:
        db.close()
        tmp_engine.dispose()


def _parse_stdout(capsys) -> dict[str, Any]:
    out = capsys.readouterr().out.strip()
    return json.loads(out.splitlines()[-1])


def test_outbox_send_defaults_to_dry_mode_without_calling_transport(
    seeded_outbox, monkeypatch, capsys
) -> None:
    fake = _FakeTransport("whatsapp")
    events: list[dict[str, Any]] = []
    monkeypatch.setattr(cli, "resolve_transport", lambda channel: fake)
    monkeypatch.setattr(
        cli,
        "emit_run_event",
        lambda event_type, status, **kwargs: events.append(
            {"event_type": event_type, "status": status, **kwargs}
        ),
    )

    code = cli.main(["outbox", "send", "--channel", "whatsapp", "--json"])
    assert code == 0
    payload = _parse_stdout(capsys)
    assert payload["ok"] is True
    assert payload["dry_mode"] is True
    assert len(fake.sent) == 0

    statuses = [e["status"] for e in events if e["event_type"] == "outbox.send"]
    assert "started" in statuses
    assert "completed" in statuses


def test_outbox_send_live_dispatches_approved_and_skips_dnc(
    seeded_outbox, monkeypatch, capsys
) -> None:
    tmp_session_factory, ok_id, dnc_id = seeded_outbox
    fake = _FakeTransport("whatsapp")
    events: list[dict[str, Any]] = []
    monkeypatch.setattr(cli, "resolve_transport", lambda channel: fake)
    monkeypatch.setattr(
        cli,
        "emit_run_event",
        lambda event_type, status, **kwargs: events.append(
            {"event_type": event_type, "status": status, **kwargs}
        ),
    )

    code = cli.main(["outbox", "send", "--live", "--channel", "whatsapp", "--json"])
    assert code == 0
    payload = _parse_stdout(capsys)
    assert payload["ok"] is True
    assert payload["dry_mode"] is False
    assert len(fake.sent) == 1
    sent_msg, sent_recipient = fake.sent[0]
    assert sent_recipient == "+15550001111"
    assert "Good Plumber" in sent_msg.body

    db = tmp_session_factory()
    try:
        ok_item = db.query(OutboxItem).filter(OutboxItem.id == ok_id).one()
        dnc_item = db.query(OutboxItem).filter(OutboxItem.id == dnc_id).one()
        assert ok_item.status == "sent"
        assert dnc_item.status == "rejected"
        assert dnc_item.error_message == "do_not_contact"
    finally:
        db.close()

    statuses = [e["status"] for e in events if e["event_type"] == "outbox.send"]
    assert "started" in statuses
    assert "completed" in statuses


def test_outbox_send_live_unconfigured_channel_fails_closed(
    seeded_outbox, monkeypatch, capsys
) -> None:
    def _missing(channel: str):
        raise TransportNotConfiguredError(f"Channel '{channel}' is not configured")

    monkeypatch.setattr(cli, "resolve_transport", _missing)

    code = cli.main(["outbox", "send", "--live", "--channel", "whatsapp", "--json"])
    assert code == 1
    payload = _parse_stdout(capsys)
    assert payload["ok"] is False
    assert "not configured" in payload["error"].lower()
