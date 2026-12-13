from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal


@dataclass(frozen=True)
class OutboundMessage:
    """Outbound message payload for a Lead on a specific channel and step."""

    lead_id: str | int
    channel: str
    stage_or_step: str
    body: str
    is_dnc: bool = False

    @property
    def idempotency_key(self) -> str:
        """Return the unique idempotency key for lead, channel, and step."""
        return f"{self.lead_id}:{self.channel}:{self.stage_or_step}"


@dataclass(frozen=True)
class DispatchResult:
    """Outcome of an Outbox dispatch attempt."""

    status: Literal["sent", "skipped", "rejected"]
    idempotency_key: str
    reason: str | None = None


class OutboxDispatcher:
    """Centralized outbound message dispatcher with DNC, rate-limit, and idempotency guards."""

    def __init__(
        self,
        transport: Callable[[OutboundMessage], Any] | None = None,
        daily_limit: int | None = None,
    ) -> None:
        self._transport = transport
        self._daily_limit = daily_limit
        self._sent_keys: set[str] = set()
        self._sent_count: int = 0

    def dispatch(self, message: OutboundMessage) -> DispatchResult:
        """Validate, guard, and dispatch an outbound message."""
        if not message.body or not message.body.strip():
            raise ValueError("Message body must not be empty")

        key = message.idempotency_key

        if message.is_dnc:
            return DispatchResult(
                status="rejected",
                idempotency_key=key,
                reason="do_not_contact",
            )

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

        if self._transport is not None:
            self._transport(message)

        self._sent_keys.add(key)
        self._sent_count += 1
        return DispatchResult(status="sent", idempotency_key=key)
