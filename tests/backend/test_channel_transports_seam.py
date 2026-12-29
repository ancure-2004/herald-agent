from __future__ import annotations

import json

import pytest

from app.outbox import (
    ChannelTransport,
    CommandWebhookTransport,
    OutboundMessage,
    TransportNotConfiguredError,
    WhatsAppWebTransport,
    resolve_transport,
)


def _sample_message(channel: str = "email", body: str = "Hello from Herald") -> OutboundMessage:
    return OutboundMessage(
        lead_id="lead-42",
        channel=channel,
        stage_or_step="initial_outreach",
        body=body,
        preview_url="https://example.com/demo/42",
    )


def test_resolve_transport_fails_closed_for_unconfigured_channels(monkeypatch: pytest.MonkeyPatch) -> None:
    for var in (
        "HERALD_EMAIL_WEBHOOK_URL",
        "HERALD_EMAIL_COMMAND",
        "HERALD_INSTAGRAM_WEBHOOK_URL",
        "HERALD_INSTAGRAM_COMMAND",
    ):
        monkeypatch.delenv(var, raising=False)

    with pytest.raises(TransportNotConfiguredError, match="email"):
        resolve_transport("email")

    with pytest.raises(TransportNotConfiguredError, match="instagram"):
        resolve_transport("instagram")


def test_command_webhook_transport_delivers_json_via_http_sender() -> None:
    captured: list[tuple[str, dict[str, object]]] = []

    def fake_http_sender(url: str, payload: dict[str, object]) -> dict[str, object]:
        captured.append((url, payload))
        return {"ok": True}

    transport: ChannelTransport = CommandWebhookTransport(
        channel="email",
        webhook_url="https://hooks.example.test/email",
        http_sender=fake_http_sender,
    )
    message = _sample_message(channel="email")
    result = transport.send(message, recipient="owner@example.com")

    assert result["status"] == "sent"
    assert result["channel"] == "email"
    assert result["mode"] == "webhook"
    assert len(captured) == 1
    url, payload = captured[0]
    assert url == "https://hooks.example.test/email"
    assert payload["lead_id"] == "lead-42"
    assert payload["channel"] == "email"
    assert payload["body"] == "Hello from Herald"
    assert payload["recipient"] == "owner@example.com"
    assert payload["idempotency_key"] == "lead-42:email:initial_outreach"
    assert payload["preview_url"] == "https://example.com/demo/42"


def test_command_webhook_transport_delivers_json_via_command_runner() -> None:
    captured: list[tuple[list[str], str]] = []

    def fake_runner(command: list[str], raw_payload: str) -> str:
        captured.append((command, raw_payload))
        return "ok"

    transport = CommandWebhookTransport(
        channel="instagram",
        command=["herald-ig-send", "--stdin"],
        command_runner=fake_runner,
    )
    message = _sample_message(channel="instagram")
    result = transport.send(message, recipient="@localbiz")

    assert result["status"] == "sent"
    assert result["mode"] == "command"
    assert len(captured) == 1
    cmd, raw = captured[0]
    assert cmd == ["herald-ig-send", "--stdin"]
    parsed = json.loads(raw)
    assert parsed["recipient"] == "@localbiz"
    assert parsed["channel"] == "instagram"


def test_resolve_transport_uses_env_webhook_or_command(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HERALD_EMAIL_WEBHOOK_URL", "https://hooks.example.test/email")
    monkeypatch.delenv("HERALD_EMAIL_COMMAND", raising=False)
    email_transport = resolve_transport("email")
    assert isinstance(email_transport, CommandWebhookTransport)
    assert email_transport.channel == "email"

    monkeypatch.delenv("HERALD_INSTAGRAM_WEBHOOK_URL", raising=False)
    monkeypatch.setenv("HERALD_INSTAGRAM_COMMAND", "send-ig --json")
    ig_transport = resolve_transport("instagram")
    assert isinstance(ig_transport, CommandWebhookTransport)
    assert ig_transport.channel == "instagram"


def test_whatsapp_web_transport_validates_before_browser_launch() -> None:
    transport = WhatsAppWebTransport(profile_dir="/tmp/herald-wa-test")

    with pytest.raises(ValueError, match="body"):
        transport.send(_sample_message(channel="whatsapp", body="   "), recipient="+919876543210")

    with pytest.raises(ValueError, match="recipient"):
        transport.send(_sample_message(channel="whatsapp", body="Hi!"), recipient="invalid")


def test_resolve_transport_returns_whatsapp_web_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("HERALD_WHATSAPP_WEBHOOK_URL", raising=False)
    monkeypatch.delenv("HERALD_WHATSAPP_COMMAND", raising=False)
    transport = resolve_transport("whatsapp")
    assert isinstance(transport, WhatsAppWebTransport)
    assert transport.channel == "whatsapp"
