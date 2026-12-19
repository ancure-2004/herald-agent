"""Tests for SlackNotificationChannel (Batch Summary Card, 1-tap buttons & reply alerts)."""

from typing import Any

from app.notifications import (
    BatchApprovalService,
    BatchSummary,
    NotificationChannel,
    SlackNotificationChannel,
)


class FakeSlackClient:
    """Minimal Slack WebClient fake recording posted and updated messages."""

    def __init__(self) -> None:
        self.posted: list[dict[str, Any]] = []
        self.updated: list[dict[str, Any]] = []
        self._seq = 0

    def chat_postMessage(self, **kwargs: Any) -> dict[str, Any]:
        self._seq += 1
        ts = f"1700000000.{self._seq:06d}"
        self.posted.append({**kwargs, "ts": ts})
        return {"ok": True, "ts": ts, "channel": kwargs.get("channel")}

    def chat_update(self, **kwargs: Any) -> dict[str, Any]:
        self.updated.append(dict(kwargs))
        return {"ok": True, "ts": kwargs.get("ts"), "channel": kwargs.get("channel")}


def _block_action_payload(action_id: str, value: str, user_id: str = "U123") -> dict[str, Any]:
    return {
        "type": "block_actions",
        "user": {"id": user_id},
        "actions": [{"action_id": action_id, "value": value}],
    }


def _find_action_buttons(blocks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    buttons: list[dict[str, Any]] = []
    for block in blocks:
        if block.get("type") == "actions":
            buttons.extend(block.get("elements", []))
    return buttons


def test_slack_channel_implements_notification_channel():
    client = FakeSlackClient()
    channel = SlackNotificationChannel(
        channel_id="C_APPROVALS",
        client=client,
        ui_url="http://localhost:5173/outbox",
    )
    assert isinstance(channel, NotificationChannel)


def test_send_batch_summary_includes_count_previews_ui_link_and_buttons():
    client = FakeSlackClient()
    channel = SlackNotificationChannel(
        channel_id="C_APPROVALS",
        client=client,
        ui_url="http://localhost:5173/outbox",
    )
    summary = BatchSummary(
        batch_id="batch-1",
        count=5,
        status="staged",
        item_ids=("lead-1", "lead-2", "lead-3", "lead-4", "lead-5"),
        summary_text="Batch batch-1: 5 verified_ready items (3 WA, 2 Email)",
    )

    ts = channel.send_batch_summary(summary)

    assert ts == "1700000000.000001"
    assert len(client.posted) == 1
    msg = client.posted[0]
    assert msg["channel"] == "C_APPROVALS"

    blocks_text = str(msg["blocks"])
    assert "5" in blocks_text
    assert "lead-1" in blocks_text
    assert "lead-2" in blocks_text
    assert "lead-3" in blocks_text
    assert "http://localhost:5173/outbox" in blocks_text

    buttons = _find_action_buttons(msg["blocks"])
    action_ids = [b["action_id"] for b in buttons]
    button_texts = [b["text"]["text"] for b in buttons]
    assert "approve_batch" in action_ids
    assert "hold_batch" in action_ids
    assert "Approve & Send Batch" in button_texts
    assert "Hold Batch" in button_texts


def test_approve_batch_dispatches_sequentially_respects_dnc_and_is_idempotent():
    client = FakeSlackClient()
    dispatched: list[tuple[str | int, bool]] = []
    dnc_ids = {"lead-2"}

    channel = SlackNotificationChannel(
        channel_id="C_APPROVALS",
        client=client,
        ui_url="http://localhost:5173/outbox",
        dry_mode=True,
        is_dnc=lambda item_id: item_id in dnc_ids,
        dispatch_item=lambda item_id, dry_mode: dispatched.append((item_id, dry_mode)),
    )
    service = BatchApprovalService(channel=channel)
    channel.attach_batch_service(service)

    leads = [{"id": f"lead-{i}", "status": "verified_ready"} for i in range(1, 4)]
    summary = service.stage_batch(leads, batch_id="batch-42")
    assert summary.channel_ref is not None

    first = channel.handle_interaction(_block_action_payload("approve_batch", "batch-42"))
    second = channel.handle_interaction(_block_action_payload("approve_batch", "batch-42"))

    assert first is not None
    assert first.status == "approved"
    assert first.already_approved is False

    assert second is not None
    assert second.already_approved is True

    # lead-2 was DNC and must be skipped; double-click must not re-dispatch
    assert dispatched == [("lead-1", True), ("lead-3", True)]
    assert len(client.updated) == 1
    assert client.updated[0]["ts"] == summary.channel_ref
    assert "approved" in str(client.updated[0]["blocks"]).lower()

    # Initial card + completion summary
    assert len(client.posted) == 2
    assert "batch-42" in client.posted[1]["text"]


def test_hold_batch_updates_card_and_dispatches_nothing():
    client = FakeSlackClient()
    dispatched: list[str | int] = []

    channel = SlackNotificationChannel(
        channel_id="C_APPROVALS",
        client=client,
        dispatch_item=lambda item_id, dry_mode: dispatched.append(item_id),
    )
    service = BatchApprovalService(channel=channel)
    channel.attach_batch_service(service)

    leads = [{"id": "lead-1", "status": "verified_ready"}]
    summary = service.stage_batch(leads, batch_id="batch-99")

    result = channel.handle_interaction(_block_action_payload("hold_batch", "batch-99"))

    assert result is not None
    assert result.status == "held"
    assert result.dispatched == 0
    assert dispatched == []
    assert len(client.updated) == 1
    assert client.updated[0]["ts"] == summary.channel_ref
    assert "held" in str(client.updated[0]["blocks"]).lower()


def test_send_item_approval_and_reply_alert_and_item_actions():
    client = FakeSlackClient()
    item_actions: list[tuple[str, str, str | None]] = []

    channel = SlackNotificationChannel(
        channel_id="C_APPROVALS",
        client=client,
        on_item_action=lambda item_id, action, actor: item_actions.append((item_id, action, actor)),
    )

    ts_item = channel.send_item_approval("item-7", {"lead_name": "Acme Cafe", "preview": "Hi!"})
    assert ts_item is not None
    item_buttons = _find_action_buttons(client.posted[0]["blocks"])
    assert [b["action_id"] for b in item_buttons] == ["approve_item", "skip_item"]

    channel.handle_interaction(_block_action_payload("approve_item", "item-7", user_id="U9"))
    channel.handle_interaction(_block_action_payload("skip_item", "item-8", user_id="U9"))
    assert item_actions == [("item-7", "approve", "U9"), ("item-8", "skip", "U9")]

    ts_reply = channel.send_reply_alert("lead-1", "Sounds good, let's talk!")
    assert ts_reply is not None
    assert "lead-1" in client.posted[1]["text"]
    assert "Sounds good, let's talk!" in client.posted[1]["text"]
