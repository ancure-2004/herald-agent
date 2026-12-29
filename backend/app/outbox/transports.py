from __future__ import annotations

import json
import os
import shlex
import subprocess
import urllib.parse
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Any, Protocol

from app.outbox.dispatcher import OutboundMessage


class TransportNotConfiguredError(RuntimeError):
    """Raised when a Channel Transport is requested without valid configuration."""


class ChannelTransport(Protocol):
    """Protocol for pluggable Outbox delivery adapters."""

    channel: str

    def send(self, message: OutboundMessage, *, recipient: str | None = None) -> dict[str, Any]:
        """Deliver an approved OutboundMessage over this channel."""
        ...


def _build_payload(message: OutboundMessage, recipient: str | None) -> dict[str, Any]:
    return {
        "lead_id": message.lead_id,
        "channel": message.channel,
        "stage_or_step": message.stage_or_step,
        "body": message.body,
        "idempotency_key": message.idempotency_key,
        "preview_url": message.preview_url,
        "recipient": recipient,
    }


def _default_http_sender(url: str, payload: dict[str, Any]) -> Any:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError(f"Webhook URL must use http or https scheme: {url!r}")
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = resp.read().decode("utf-8", errors="replace")
        return {"status_code": resp.status, "body": body}


def _default_command_runner(command: list[str], raw_payload: str) -> Any:
    completed = subprocess.run(
        command,
        input=raw_payload,
        text=True,
        capture_output=True,
        check=True,
    )
    return {
        "returncode": completed.returncode,
        "stdout": completed.stdout,
        "stderr": completed.stderr,
    }


class CommandWebhookTransport:
    """Delivers OutboundMessage payloads via a configured HTTP webhook or local command."""

    def __init__(
        self,
        channel: str,
        *,
        webhook_url: str | None = None,
        command: list[str] | None = None,
        http_sender: Callable[[str, dict[str, Any]], Any] | None = None,
        command_runner: Callable[[list[str], str], Any] | None = None,
    ) -> None:
        self.channel = channel.strip().lower()
        self.webhook_url = webhook_url.strip() if webhook_url else None
        self.command = list(command) if command else None
        self._http_sender = http_sender or _default_http_sender
        self._command_runner = command_runner or _default_command_runner

    def send(self, message: OutboundMessage, *, recipient: str | None = None) -> dict[str, Any]:
        if not message.body or not message.body.strip():
            raise ValueError("Message body must not be empty")

        payload = _build_payload(message, recipient)

        if self.webhook_url:
            response = self._http_sender(self.webhook_url, payload)
            return {
                "status": "sent",
                "channel": self.channel,
                "mode": "webhook",
                "idempotency_key": message.idempotency_key,
                "response": response,
            }

        if self.command:
            raw_payload = json.dumps(payload)
            response = self._command_runner(self.command, raw_payload)
            return {
                "status": "sent",
                "channel": self.channel,
                "mode": "command",
                "idempotency_key": message.idempotency_key,
                "response": response,
            }

        raise TransportNotConfiguredError(
            f"CommandWebhookTransport for channel '{self.channel}' requires webhook_url or command."
        )


def _normalize_phone(recipient: str | None) -> str:
    if not recipient or not recipient.strip():
        raise ValueError("WhatsApp recipient phone number must not be empty")
    digits = "".join(ch for ch in recipient if ch.isdigit())
    if len(digits) < 7:
        raise ValueError(f"Invalid WhatsApp recipient phone number: {recipient!r}")
    return digits


class WhatsAppWebTransport:
    """Playwright persistent-session WhatsApp Web transport (lazy-imports Playwright)."""

    channel: str = "whatsapp"

    def __init__(self, profile_dir: str | None = None, headless: bool = False) -> None:
        default_dir = str(Path.home() / ".herald" / "whatsapp-profile")
        self.profile_dir = profile_dir or os.environ.get("HERALD_WHATSAPP_PROFILE_DIR") or default_dir
        self.headless = headless

    def send(self, message: OutboundMessage, *, recipient: str | None = None) -> dict[str, Any]:
        if not message.body or not message.body.strip():
            raise ValueError("Message body must not be empty")
        phone = _normalize_phone(recipient)

        # Lazy import so unit tests and non-browser environments do not require Playwright.
        from playwright.sync_api import sync_playwright

        encoded_text = urllib.parse.quote(message.body)
        url = f"https://web.whatsapp.com/send?phone={phone}&text={encoded_text}"

        with sync_playwright() as p:
            context = p.chromium.launch_persistent_context(
                self.profile_dir,
                headless=self.headless,
            )
            try:
                page = context.pages[0] if context.pages else context.new_page()
                page.goto(url, wait_until="domcontentloaded")
                send_button = page.locator("button[aria-label='Send']").first
                send_button.wait_for(timeout=30000)
                send_button.click()
            finally:
                context.close()

        return {
            "status": "sent",
            "channel": self.channel,
            "mode": "whatsapp_web",
            "idempotency_key": message.idempotency_key,
            "recipient": phone,
        }


def resolve_transport(channel: str) -> ChannelTransport:
    """Resolve a ChannelTransport for the given channel, failing closed if unconfigured."""
    normalized = channel.strip().lower()
    if not normalized:
        raise TransportNotConfiguredError("Channel name must not be empty")

    upper = normalized.upper()
    webhook_url = os.environ.get(f"HERALD_{upper}_WEBHOOK_URL")
    if webhook_url and webhook_url.strip():
        return CommandWebhookTransport(channel=normalized, webhook_url=webhook_url.strip())

    raw_command = os.environ.get(f"HERALD_{upper}_COMMAND")
    if raw_command and raw_command.strip():
        return CommandWebhookTransport(channel=normalized, command=shlex.split(raw_command))

    if normalized == "whatsapp":
        return WhatsAppWebTransport()

    raise TransportNotConfiguredError(
        f"No transport configured for channel '{normalized}'. "
        f"Set HERALD_{upper}_WEBHOOK_URL or HERALD_{upper}_COMMAND."
    )
