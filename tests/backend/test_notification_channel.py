"""Tests for NotificationChannel, NoOpNotificationChannel, and BatchApprovalService."""

from app.notifications import (
    ApprovalAction,
    BatchApprovalService,
    BatchSummary,
    NoOpNotificationChannel,
    NotificationChannel,
)


def _make_leads(count: int, status: str = "verified_ready") -> list[dict]:
    return [{"id": f"lead-{i}", "status": status} for i in range(count)]


def test_noop_notification_channel_requires_no_tokens():
    channel = NoOpNotificationChannel()
    assert isinstance(channel, NotificationChannel)

    channel.start()
    summary = BatchSummary(batch_id="batch-1", count=2, status="staged", item_ids=("l1", "l2"))
    assert channel.send_batch_summary(summary) is None
    assert channel.update_batch_summary(summary) is None
    assert channel.send_item_approval("l1", {"name": "Test"}) is None
    assert channel.send_reply_alert("l1", "Interested!") is None
    channel.stop()


def test_stage_batch_selects_up_to_25_verified_ready_leads():
    service = BatchApprovalService(channel=NoOpNotificationChannel())
    leads = _make_leads(30, status="verified_ready") + _make_leads(5, status="rejected")

    summary = service.stage_batch(leads, limit=25)

    assert isinstance(summary, BatchSummary)
    assert summary.status == "staged"
    assert summary.count == 25
    assert len(summary.item_ids) == 25
    assert all(item_id.startswith("lead-") for item_id in summary.item_ids)


def test_approve_batch_is_idempotent():
    dispatched: list[BatchSummary] = []
    service = BatchApprovalService(
        channel=NoOpNotificationChannel(),
        on_approve=dispatched.append,
    )
    summary = service.stage_batch(_make_leads(3))

    first = service.approve_batch(summary.batch_id, actor="operator")
    second = service.approve_batch(summary.batch_id, actor="operator")

    assert isinstance(first, ApprovalAction)
    assert first.status == "approved"
    assert first.already_approved is False
    assert first.dispatched == 3

    assert second.status == "approved"
    assert second.already_approved is True
    assert second.dispatched == 0
    assert len(dispatched) == 1
    assert service.get_batch(summary.batch_id).status == "approved"


def test_hold_batch_transitions_to_held_with_zero_dispatch():
    dispatched: list[BatchSummary] = []
    service = BatchApprovalService(
        channel=NoOpNotificationChannel(),
        on_approve=dispatched.append,
    )
    summary = service.stage_batch(_make_leads(4))

    result = service.hold_batch(summary.batch_id, actor="operator")

    assert result.status == "held"
    assert result.action == "hold"
    assert result.dispatched == 0
    assert result.already_approved is False
    assert len(dispatched) == 0
    assert service.get_batch(summary.batch_id).status == "held"
