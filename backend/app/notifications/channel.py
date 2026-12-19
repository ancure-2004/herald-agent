"""Pluggable NotificationChannel interface, NoOp fallback, and BatchApprovalService."""

from abc import ABC, abstractmethod
from collections.abc import Callable, Sequence
from dataclasses import dataclass, replace
from typing import Any, Literal


@dataclass(frozen=True)
class BatchSummary:
    """Summary of a staged outreach approval batch."""

    batch_id: str
    count: int
    status: Literal["staged", "approved", "held"]
    item_ids: tuple[str | int, ...] = ()
    summary_text: str = ""
    channel_ref: str | None = None


@dataclass(frozen=True)
class ApprovalAction:
    """Result of an operator approve or hold action on a batch."""

    batch_id: str
    action: Literal["approve", "hold"]
    status: Literal["approved", "held"]
    already_approved: bool = False
    dispatched: int = 0
    actor: str | None = None


class NotificationChannel(ABC):
    """Abstract interface for operator approval and reply notifications."""

    @abstractmethod
    def send_batch_summary(self, summary: BatchSummary) -> str | None:
        """Send a summary for a newly staged batch and return an optional channel reference."""

    @abstractmethod
    def update_batch_summary(self, summary: BatchSummary) -> None:
        """Update an existing batch summary after an approval or hold transition."""

    @abstractmethod
    def send_item_approval(self, item_id: str | int, payload: dict[str, Any]) -> str | None:
        """Send an individual item approval request."""

    @abstractmethod
    def send_reply_alert(self, lead_id: str | int, message: str) -> str | None:
        """Send an alert when a Lead replies."""

    @abstractmethod
    def start(self) -> None:
        """Start the notification channel listener if applicable."""

    @abstractmethod
    def stop(self) -> None:
        """Stop the notification channel listener if applicable."""


class NoOpNotificationChannel(NotificationChannel):
    """Fallback notification channel used when external tokens are unset."""

    def send_batch_summary(self, summary: BatchSummary) -> str | None:
        return None

    def update_batch_summary(self, summary: BatchSummary) -> None:
        return None

    def send_item_approval(self, item_id: str | int, payload: dict[str, Any]) -> str | None:
        return None

    def send_reply_alert(self, lead_id: str | int, message: str) -> str | None:
        return None

    def start(self) -> None:
        return None

    def stop(self) -> None:
        return None


def _lead_status(lead: Any) -> Any:
    if isinstance(lead, dict):
        return lead.get("status")
    return getattr(lead, "status", None)


def _lead_id(lead: Any, fallback: int) -> str | int:
    if isinstance(lead, dict):
        value = lead.get("id")
    else:
        value = getattr(lead, "id", None)
    return fallback if value is None else value


class BatchApprovalService:
    """Stages daily outreach batches and handles idempotent approve/hold transitions."""

    def __init__(
        self,
        channel: NotificationChannel | None = None,
        on_approve: Callable[[BatchSummary], Any] | None = None,
    ) -> None:
        self._channel: NotificationChannel = channel if channel is not None else NoOpNotificationChannel()
        self._on_approve = on_approve
        self._batches: dict[str, BatchSummary] = {}
        self._seq: int = 0

    def stage_batch(
        self,
        leads: Sequence[Any],
        limit: int = 25,
        batch_id: str | None = None,
    ) -> BatchSummary:
        """Stage up to ``limit`` verified_ready leads into a new approval batch."""
        selected_ids: list[str | int] = []
        for idx, lead in enumerate(leads):
            if _lead_status(lead) != "verified_ready":
                continue
            selected_ids.append(_lead_id(lead, idx))
            if len(selected_ids) >= limit:
                break

        if batch_id is None:
            self._seq += 1
            batch_id = f"batch-{self._seq}"

        summary = BatchSummary(
            batch_id=batch_id,
            count=len(selected_ids),
            status="staged",
            item_ids=tuple(selected_ids),
            summary_text=f"Batch {batch_id}: {len(selected_ids)} verified_ready items staged for approval.",
        )
        channel_ref = self._channel.send_batch_summary(summary)
        if channel_ref is not None:
            summary = replace(summary, channel_ref=channel_ref)

        self._batches[batch_id] = summary
        return summary

    def approve_batch(self, batch_id: str, actor: str | None = None) -> ApprovalAction:
        """Idempotently approve a staged batch and trigger dispatch once."""
        summary = self.get_batch(batch_id)
        if summary.status == "approved":
            return ApprovalAction(
                batch_id=batch_id,
                action="approve",
                status="approved",
                already_approved=True,
                dispatched=0,
                actor=actor,
            )

        updated = replace(summary, status="approved")
        self._batches[batch_id] = updated

        if self._on_approve is not None:
            self._on_approve(updated)

        self._channel.update_batch_summary(updated)
        return ApprovalAction(
            batch_id=batch_id,
            action="approve",
            status="approved",
            already_approved=False,
            dispatched=updated.count,
            actor=actor,
        )

    def hold_batch(self, batch_id: str, actor: str | None = None) -> ApprovalAction:
        """Transition a batch to held with zero dispatch."""
        summary = self.get_batch(batch_id)
        updated = replace(summary, status="held")
        self._batches[batch_id] = updated
        self._channel.update_batch_summary(updated)
        return ApprovalAction(
            batch_id=batch_id,
            action="hold",
            status="held",
            already_approved=False,
            dispatched=0,
            actor=actor,
        )

    def get_batch(self, batch_id: str) -> BatchSummary:
        """Return the BatchSummary for ``batch_id`` or raise KeyError if unknown."""
        if batch_id not in self._batches:
            raise KeyError(f"Unknown batch_id: {batch_id}")
        return self._batches[batch_id]
