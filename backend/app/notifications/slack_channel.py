"""Slack Socket Mode NotificationChannel adapter with Block Kit approval cards."""

from collections.abc import Callable
from typing import Any

from .channel import ApprovalAction, BatchApprovalService, BatchSummary, NotificationChannel

_DEFAULT_UI_URL = "http://localhost:5173/outbox"


def _build_batch_blocks(summary: BatchSummary, ui_url: str) -> list[dict[str, Any]]:
    """Build Block Kit blocks for a Batch Summary Card."""
    header_text = summary.summary_text or f"Batch {summary.batch_id}: {summary.count} items ({summary.status})"
    previews = summary.item_ids[:3]
    preview_lines = "\n".join(f"• {item_id}" for item_id in previews) if previews else "• (no preview items)"

    blocks: list[dict[str, Any]] = [
        {
            "type": "section",
            "text": {
                "type": "mrkdwn",
                "text": (
                    f"*{header_text}*\n"
                    f"*Count:* {summary.count} | *Status:* `{summary.status}`\n"
                    f"*Sample previews:*\n{preview_lines}\n"
                    f"<{ui_url}|Open Outbox in Herald>"
                ),
            },
        },
    ]

    if summary.status == "staged":
        blocks.append(
            {
                "type": "actions",
                "elements": [
                    {
                        "type": "button",
                        "text": {"type": "plain_text", "text": "Approve & Send Batch"},
                        "style": "primary",
                        "action_id": "approve_batch",
                        "value": summary.batch_id,
                    },
                    {
                        "type": "button",
                        "text": {"type": "plain_text", "text": "Hold Batch"},
                        "style": "danger",
                        "action_id": "hold_batch",
                        "value": summary.batch_id,
                    },
                ],
            }
        )
    else:
        blocks.append(
            {
                "type": "context",
                "elements": [
                    {
                        "type": "mrkdwn",
                        "text": f"Batch `{summary.batch_id}` status: *{summary.status}*",
                    }
                ],
            }
        )

    return blocks


def _build_item_approval_blocks(item_id: str | int, payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Build Block Kit blocks for a single-item Approve / Skip request."""
    lead_name = payload.get("lead_name") or str(item_id)
    preview = payload.get("preview") or ""
    body = f"*Approval needed:* {lead_name}"
    if preview:
        body = f"{body}\n>{preview}"

    return [
        {"type": "section", "text": {"type": "mrkdwn", "text": body}},
        {
            "type": "actions",
            "elements": [
                {
                    "type": "button",
                    "text": {"type": "plain_text", "text": "Approve"},
                    "style": "primary",
                    "action_id": "approve_item",
                    "value": str(item_id),
                },
                {
                    "type": "button",
                    "text": {"type": "plain_text", "text": "Skip"},
                    "action_id": "skip_item",
                    "value": str(item_id),
                },
            ],
        },
    ]


class SlackNotificationChannel(NotificationChannel):
    """NotificationChannel implementation using Slack Socket Mode (no public webhooks)."""

    def __init__(
        self,
        channel_id: str,
        client: Any | None = None,
        socket_client: Any | None = None,
        batch_service: BatchApprovalService | None = None,
        ui_url: str = _DEFAULT_UI_URL,
        dry_mode: bool = False,
        is_dnc: Callable[[str | int], bool] | None = None,
        dispatch_item: Callable[[str | int, bool], Any] | None = None,
        on_item_action: Callable[[str, str, str | None], Any] | None = None,
    ) -> None:
        self._channel_id = channel_id
        self._client = client
        self._socket_client = socket_client
        self._batch_service = batch_service
        self._ui_url = ui_url
        self._dry_mode = dry_mode
        self._is_dnc = is_dnc
        self._dispatch_item = dispatch_item
        self._on_item_action = on_item_action

    def attach_batch_service(self, batch_service: BatchApprovalService) -> None:
        """Attach the BatchApprovalService used to handle button interactions."""
        self._batch_service = batch_service

    def send_batch_summary(self, summary: BatchSummary) -> str | None:
        if self._client is None:
            return None
        blocks = _build_batch_blocks(summary, self._ui_url)
        text = summary.summary_text or f"Batch {summary.batch_id}: {summary.count} items staged."
        response = self._client.chat_postMessage(
            channel=self._channel_id,
            text=text,
            blocks=blocks,
        )
        return response.get("ts") if isinstance(response, dict) else getattr(response, "data", {}).get("ts")

    def update_batch_summary(self, summary: BatchSummary) -> None:
        if self._client is None or summary.channel_ref is None:
            return
        blocks = _build_batch_blocks(summary, self._ui_url)
        text = f"Batch {summary.batch_id}: {summary.status}"
        self._client.chat_update(
            channel=self._channel_id,
            ts=summary.channel_ref,
            text=text,
            blocks=blocks,
        )

    def send_item_approval(self, item_id: str | int, payload: dict[str, Any]) -> str | None:
        if self._client is None:
            return None
        blocks = _build_item_approval_blocks(item_id, payload)
        response = self._client.chat_postMessage(
            channel=self._channel_id,
            text=f"Approval needed for {item_id}",
            blocks=blocks,
        )
        return response.get("ts") if isinstance(response, dict) else getattr(response, "data", {}).get("ts")

    def send_reply_alert(self, lead_id: str | int, message: str) -> str | None:
        if self._client is None:
            return None
        text = f"Reply from {lead_id}: {message}"
        response = self._client.chat_postMessage(
            channel=self._channel_id,
            text=text,
        )
        return response.get("ts") if isinstance(response, dict) else getattr(response, "data", {}).get("ts")

    def handle_interaction(self, payload: dict[str, Any]) -> ApprovalAction | None:
        """Handle a Slack Block Kit interactive payload."""
        actions = payload.get("actions") or []
        if not actions:
            return None
        action = actions[0]
        action_id = action.get("action_id")
        value = str(action.get("value", ""))
        user = payload.get("user") or {}
        actor = user.get("id")

        if action_id == "approve_batch" and self._batch_service is not None:
            return self._handle_approve_batch(value, actor)

        if action_id == "hold_batch" and self._batch_service is not None:
            return self._batch_service.hold_batch(value, actor=actor)

        if action_id in ("approve_item", "skip_item") and self._on_item_action is not None:
            verb = "approve" if action_id == "approve_item" else "skip"
            self._on_item_action(value, verb, actor)

        return None

    def _handle_approve_batch(self, batch_id: str, actor: str | None) -> ApprovalAction:
        assert self._batch_service is not None
        result = self._batch_service.approve_batch(batch_id, actor=actor)
        if result.already_approved:
            return result

        summary = self._batch_service.get_batch(batch_id)
        sent_count = 0
        skipped_dnc = 0
        if self._dispatch_item is not None:
            for item_id in summary.item_ids:
                if self._is_dnc is not None and self._is_dnc(item_id):
                    skipped_dnc += 1
                    continue
                self._dispatch_item(item_id, self._dry_mode)
                sent_count += 1

        if self._client is not None:
            mode_label = "Dry Mode" if self._dry_mode else "Live"
            self._client.chat_postMessage(
                channel=self._channel_id,
                text=(
                    f"Batch {batch_id} complete ({mode_label}): "
                    f"{sent_count} dispatched, {skipped_dnc} skipped (DNC)."
                ),
            )
        return result

    def _on_socket_request(self, client: Any, req: Any) -> None:
        if getattr(req, "type", None) != "interactive":
            return
        ack = getattr(client, "send_socket_mode_response", None)
        if callable(ack):
            ack({"envelope_id": getattr(req, "envelope_id", None)})
        payload = getattr(req, "payload", None)
        if isinstance(payload, dict):
            self.handle_interaction(payload)

    def start(self) -> None:
        if self._socket_client is None:
            return
        listeners = getattr(self._socket_client, "socket_mode_request_listeners", None)
        if isinstance(listeners, list) and self._on_socket_request not in listeners:
            listeners.append(self._on_socket_request)
        connect = getattr(self._socket_client, "connect", None)
        if callable(connect):
            connect()

    def stop(self) -> None:
        if self._socket_client is None:
            return
        close = getattr(self._socket_client, "close", None)
        if callable(close):
            close()
