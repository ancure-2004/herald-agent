"""In-process CLI for Herald operations (`discover`, `demo`, `outbox`)."""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from typing import Any, NoReturn

from app.autopilot.runs.run_events import emit_run_event
from app.cli_leads import register_leads_subcommand
from app.cli_runs import register_runs_subcommands
from app.cli_workflows import register_workflows_subcommands
from app.db.session import Base, SessionLocal, engine
from app.models.entities import Lead, OutboxItem
from app.outbox import (
    OutboundMessage,
    OutboxDispatcher,
    TransportNotConfiguredError,
    resolve_transport,
)
from app.playbooks import register_playbook_subcommand


class CLIError(Exception):
    """Structured error raised by CLI handlers."""

    def __init__(self, message: str, code: str = "cli_error", exit_code: int = 1) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.exit_code = exit_code


class _JSONArgumentParser(argparse.ArgumentParser):
    """ArgumentParser that raises CLIError instead of printing plain-text usage errors."""

    def error(self, message: str) -> NoReturn:
        raise CLIError(message=message, code="invalid_arguments", exit_code=2)


def _emit_json(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, separators=(",", ":"), default=str))


def _ensure_tables() -> None:
    Base.metadata.create_all(bind=engine)


def _serialize_outbox(item: OutboxItem) -> dict[str, Any]:
    return {
        "id": item.id,
        "lead_id": item.lead_id,
        "hustle_id": item.hustle_id,
        "channel": item.channel,
        "text": item.text,
        "unique_key": item.unique_key,
        "status": item.status,
        "error_message": item.error_message,
        "scheduled_for": item.scheduled_for.isoformat() if item.scheduled_for else None,
        "sent_at": item.sent_at.isoformat() if item.sent_at else None,
        "created_at": item.created_at.isoformat() if item.created_at else None,
    }


def _handle_outbox_list(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        query = db.query(OutboxItem)
        if args.status:
            query = query.filter(OutboxItem.status == args.status)
        items = query.order_by(OutboxItem.id.desc()).all()
        return {"ok": True, "items": [_serialize_outbox(i) for i in items]}
    finally:
        db.close()


def _handle_outbox_stage_batch(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    limit = max(1, int(args.limit))
    channel = getattr(args, "channel", None)
    db = SessionLocal()
    try:
        query = db.query(OutboxItem).filter(OutboxItem.status == "draft")
        if channel:
            query = query.filter(OutboxItem.channel == channel)
        items = query.order_by(OutboxItem.id.asc()).limit(limit).all()
        for item in items:
            item.status = "pending_approval"
        db.commit()
        emit_run_event(
            event_type="outbox.stage_batch",
            status="completed",
            payload={"channel": channel, "staged_count": len(items), "dry_mode": True},
        )
        return {
            "ok": True,
            "dry_mode": True,
            "channel": channel,
            "staged_count": len(items),
            "items": [_serialize_outbox(i) for i in items],
        }
    finally:
        db.close()


def _update_outbox_status(outbox_id: int, new_status: str) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        item = db.query(OutboxItem).filter(OutboxItem.id == outbox_id).first()
        if item is None:
            raise CLIError(
                message=f"Outbox item {outbox_id} not found",
                code="not_found",
                exit_code=1,
            )
        item.status = new_status
        db.commit()
        db.refresh(item)
        return {"ok": True, **_serialize_outbox(item)}
    finally:
        db.close()


def _handle_outbox_approve(args: argparse.Namespace) -> dict[str, Any]:
    return _update_outbox_status(args.id, "approved")


def _handle_outbox_skip(args: argparse.Namespace) -> dict[str, Any]:
    return _update_outbox_status(args.id, "skipped")


def _recipient_for_channel(lead: Lead | None, channel: str) -> str | None:
    if lead is None:
        return None
    mapping = {
        "whatsapp": lead.primary_phone,
        "email": lead.email,
        "instagram": lead.instagram_handle,
    }
    return mapping.get(channel) or None


def _handle_outbox_send(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    channel = getattr(args, "channel", None)
    live = bool(getattr(args, "live", False))
    dry_mode = not live
    transports: dict[str, Any] = {}
    if live and channel:
        try:
            transports[channel] = resolve_transport(channel)
        except TransportNotConfiguredError as exc:
            raise CLIError(
                message=str(exc),
                code="transport_not_configured",
                exit_code=1,
            ) from exc

    emit_run_event(
        event_type="outbox.send",
        status="started",
        payload={"channel": channel, "dry_mode": dry_mode},
    )
    db = SessionLocal()
    try:
        if args.id is not None:
            item = db.query(OutboxItem).filter(OutboxItem.id == args.id).first()
            if item is None:
                raise CLIError(
                    message=f"Outbox item {args.id} not found",
                    code="not_found",
                    exit_code=1,
                )
            items = [item]
        else:
            query = db.query(OutboxItem).filter(OutboxItem.status == "approved")
            if channel:
                query = query.filter(OutboxItem.channel == channel)
            items = query.order_by(OutboxItem.id.asc()).all()
        results = []
        now = datetime.now(timezone.utc)
        for item in items:
            lead = db.query(Lead).filter(Lead.id == item.lead_id).first()
            msg = OutboundMessage(
                lead_id=item.lead_id,
                channel=item.channel,
                stage_or_step=item.unique_key,
                body=item.text,
                is_dnc=bool(lead.do_not_contact) if lead else False,
            )
            if live:
                if item.channel not in transports:
                    try:
                        transports[item.channel] = resolve_transport(item.channel)
                    except TransportNotConfiguredError as exc:
                        raise CLIError(
                            message=str(exc),
                            code="transport_not_configured",
                            exit_code=1,
                        ) from exc
                transport = transports[item.channel]
                recipient = _recipient_for_channel(lead, item.channel)
                dispatcher = OutboxDispatcher(
                    transport=lambda m, _t=transport, _r=recipient: _t.send(m, recipient=_r),
                    dry_mode=False,
                )
            else:
                dispatcher = OutboxDispatcher(dry_mode=True)
            res = dispatcher.dispatch(msg)
            if res.status == "sent":
                item.status = "sent"
                item.sent_at = now
            elif res.status == "rejected":
                item.status = "rejected"
                item.error_message = res.reason or ""
            else:
                item.status = "skipped"
                item.error_message = res.reason or ""
            results.append({"id": item.id, "status": res.status, "reason": res.reason})
        db.commit()
        emit_run_event(
            event_type="outbox.send",
            status="completed",
            payload={"channel": channel, "dispatched_count": len(results), "dry_mode": dry_mode},
        )
        return {"ok": True, "dry_mode": dry_mode, "channel": channel, "dispatched": results}
    finally:
        db.close()


def _handle_notify_listen(args: argparse.Namespace) -> dict[str, Any]:
    app_token = os.environ.get("SLACK_APP_TOKEN", "").strip()
    bot_token = os.environ.get("SLACK_BOT_TOKEN", "").strip()

    if bool(app_token) != bool(bot_token):
        raise CLIError(
            message="Both SLACK_APP_TOKEN and SLACK_BOT_TOKEN must be set (only one is configured).",
            code="config_error",
            exit_code=1,
        )

    if not app_token and not bot_token:
        from app.notifications import NoOpNotificationChannel

        NoOpNotificationChannel()
        return {"ok": True, "mode": "noop", "dry_check": bool(args.dry_check), "listening": False}

    from app.notifications import SlackNotificationChannel

    channel_id = os.environ.get("SLACK_CHANNEL_ID", "").strip()
    channel = SlackNotificationChannel(channel_id=channel_id)
    if args.dry_check:
        return {"ok": True, "mode": "slack", "dry_check": True, "listening": False}

    channel.start()
    try:
        return {"ok": True, "mode": "slack", "dry_check": False, "listening": True}
    finally:
        channel.stop()


def _add_json_flag(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--json", action="store_true", help="Emit compact JSON output")


def build_parser() -> _JSONArgumentParser:
    parser = _JSONArgumentParser(prog="herald", description="Herald in-process CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # discover & demo
    register_runs_subcommands(subparsers, _add_json_flag)

    # record, runs & tracking
    register_workflows_subcommands(subparsers, _add_json_flag)

    # outbox
    outbox = subparsers.add_parser("outbox", help="Manage outbox messages")
    outbox_sub = outbox.add_subparsers(dest="subcommand", required=True)

    outbox_list = outbox_sub.add_parser("list", help="List outbox items")
    outbox_list.add_argument("--status", default=None, help="Filter by status")
    _add_json_flag(outbox_list)
    outbox_list.set_defaults(handler=_handle_outbox_list)

    outbox_stage = outbox_sub.add_parser("stage-batch", help="Stage draft items for approval")
    outbox_stage.add_argument("--limit", type=int, default=25, help="Maximum items to stage")
    outbox_stage.add_argument(
        "--channel",
        choices=("whatsapp", "email", "instagram"),
        default=None,
        help="Filter by channel",
    )
    _add_json_flag(outbox_stage)
    outbox_stage.set_defaults(handler=_handle_outbox_stage_batch)

    outbox_approve = outbox_sub.add_parser("approve", help="Approve an outbox item")
    outbox_approve.add_argument("id", type=int, help="Outbox item ID")
    _add_json_flag(outbox_approve)
    outbox_approve.set_defaults(handler=_handle_outbox_approve)

    outbox_skip = outbox_sub.add_parser("skip", help="Skip an outbox item")
    outbox_skip.add_argument("id", type=int, help="Outbox item ID")
    _add_json_flag(outbox_skip)
    outbox_skip.set_defaults(handler=_handle_outbox_skip)

    outbox_send = outbox_sub.add_parser("send", help="Send approved outbox item(s)")
    outbox_send.add_argument("--id", type=int, default=None, help="Specific outbox item ID")
    outbox_send.add_argument(
        "--channel",
        choices=("whatsapp", "email", "instagram"),
        default=None,
        help="Filter by channel",
    )
    outbox_send.add_argument(
        "--live",
        action="store_true",
        help="Dispatch approved items via the configured Channel Transport (Live Mode)",
    )
    _add_json_flag(outbox_send)
    outbox_send.set_defaults(handler=_handle_outbox_send)

    # leads
    register_leads_subcommand(subparsers, _add_json_flag)

    # playbook
    register_playbook_subcommand(subparsers, _add_json_flag)

    # notify
    notify = subparsers.add_parser("notify", help="Manage notification channel listeners")
    notify_sub = notify.add_subparsers(dest="subcommand", required=True)

    notify_listen = notify_sub.add_parser("listen", help="Start notification channel listener")
    notify_listen.add_argument(
        "--dry-check",
        action="store_true",
        help="Validate configuration and report mode without starting Socket Mode",
    )
    _add_json_flag(notify_listen)
    notify_listen.set_defaults(handler=_handle_notify_listen)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    try:
        args = parser.parse_args(argv)
        result = args.handler(args)
        _emit_json(result)
        return 0
    except CLIError as exc:
        _emit_json({"ok": False, "error": exc.message, "code": exc.code})
        return exc.exit_code
    except Exception as exc:
        _emit_json({"ok": False, "error": str(exc), "code": "internal_error"})
        return 1


if __name__ == "__main__":
    sys.exit(main())
