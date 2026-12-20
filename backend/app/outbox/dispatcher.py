from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

from app.autopilot.adapters.outreach import audit_outreach_message


@dataclass(frozen=True)
class OutboundMessage:
    """Outbound message payload for a Lead on a specific channel and step."""

    lead_id: str | int
    channel: str
    stage_or_step: str
    body: str
    is_dnc: bool = False
    preview_url: str | None = None
    lead_status: str | None = None

    @property
    def idempotency_key(self) -> str:
        """Return the unique idempotency key for lead, channel, and step."""
        return f"{self.lead_id}:{self.channel}:{self.stage_or_step}"


@dataclass(frozen=True)
class DispatchResult:
    """Outcome of an Outbox dispatch or staging attempt."""

    status: Literal["sent", "staged", "skipped", "rejected"]
    idempotency_key: str
    reason: str | None = None


class OutboxDispatcher:
    """Centralized outbound message dispatcher with DNC, audit, rate-limit, and idempotency guards."""

    def __init__(
        self,
        transport: Callable[[OutboundMessage], Any] | None = None,
        daily_limit: int | None = None,
        url_checker: Callable[[str], bool] | None = None,
        dry_mode: bool = False,
    ) -> None:
        self._transport = transport
        self._daily_limit = daily_limit
        self._url_checker = url_checker
        self._dry_mode = dry_mode
        self._sent_keys: set[str] = set()
        self._staged: dict[str, OutboundMessage] = {}
        self._sent_count: int = 0

    def _check_guards(self, message: OutboundMessage) -> DispatchResult | None:
        """Run fail-closed DNC, lead-status, and outreach audit guards."""
        if not message.body or not message.body.strip():
            raise ValueError("Message body must not be empty")

        key = message.idempotency_key

        if message.is_dnc:
            return DispatchResult(
                status="rejected",
                idempotency_key=key,
                reason="do_not_contact",
            )

        if message.lead_status == "preview_ready_video_failed":
            return DispatchResult(
                status="rejected",
                idempotency_key=key,
                reason="preview_ready_video_failed",
            )

        audit = audit_outreach_message(
            message.body,
            preview_url=message.preview_url,
            url_checker=self._url_checker,
        )
        if not audit.passed:
            return DispatchResult(
                status="rejected",
                idempotency_key=key,
                reason=audit.reasons[0],
            )

        return None

    def stage(self, message: OutboundMessage) -> DispatchResult:
        """Validate and stage an outbound message in the Outbox (fail-closed)."""
        rejection = self._check_guards(message)
        if rejection is not None:
            return rejection

        key = message.idempotency_key

        if key in self._sent_keys:
            return DispatchResult(
                status="skipped",
                idempotency_key=key,
                reason="duplicate_idempotency_key",
            )

        if self._daily_limit is not None and self._sent_count >= self._daily_limit:
            return DispatchResult(
                status="rejected",
                idempotency_key=key,
                reason="daily_limit_exceeded",
            )

        self._staged[key] = message
        return DispatchResult(status="staged", idempotency_key=key)

    def dispatch(self, message: OutboundMessage) -> DispatchResult:
        """Validate, guard, and dispatch an outbound message (respects Dry Mode)."""
        rejection = self._check_guards(message)
        if rejection is not None:
            return rejection

        key = message.idempotency_key

        if key in self._sent_keys:
            return DispatchResult(
                status="skipped",
                idempotency_key=key,
                reason="duplicate_idempotency_key",
            )

        if self._daily_limit is not None and self._sent_count >= self._daily_limit:
            return DispatchResult(
                status="rejected",
                idempotency_key=key,
                reason="daily_limit_exceeded",
            )

        if not self._dry_mode and self._transport is not None:
            self._transport(message)

        self._staged.pop(key, None)
        self._sent_keys.add(key)
        self._sent_count += 1
        return DispatchResult(status="sent", idempotency_key=key)
