"""In-process CLI for Herald operations (`discover`, `demo`, `outbox`)."""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from typing import Any, NoReturn

from app.cli_leads import register_leads_subcommand
from app.db.session import Base, SessionLocal, engine
from app.models.entities import Lead, OutboxItem, Package, RunLog
from app.outbox.dispatcher import OutboxDispatcher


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


def _serialize_run(run: RunLog) -> dict[str, Any]:
    return {
        "id": run.id,
        "job_type": run.job_type,
        "status": run.status,
        "count_found": run.count_found,
        "count_passed": run.count_passed,
        "count_dropped": run.count_dropped,
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "finished_at": run.finished_at.isoformat() if run.finished_at else None,
    }


def _serialize_package(pkg: Package) -> dict[str, Any]:
    return {
        "id": pkg.id,
        "lead_id": pkg.lead_id,
        "version": pkg.version,
        "status": pkg.status,
        "quality_score": pkg.quality_score,
        "self_check_passed": bool(pkg.self_check_passed),
        "video_file_path": pkg.video_file_path,
        "created_at": pkg.created_at.isoformat() if pkg.created_at else None,
    }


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


def _handle_discover_run(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        active = (
            db.query(RunLog)
            .filter(RunLog.job_type == "discover", RunLog.status == "running")
            .first()
        )
        if active is not None:
            raise CLIError(
                message=f"Discovery run {active.id} is already running",
                code="conflict",
                exit_code=1,
            )
        run = RunLog(
            job_type="discover",
            status="queued",
            trace_logs=[{"query": args.query}] if args.query else [],
        )
        db.add(run)
        db.commit()
        db.refresh(run)
        return {"ok": True, "run": _serialize_run(run), "query": args.query}
    finally:
        db.close()


def _handle_discover_status(_args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        runs = (
            db.query(RunLog)
            .filter(RunLog.job_type == "discover")
            .order_by(RunLog.started_at.desc(), RunLog.id.desc())
            .limit(20)
            .all()
        )
        return {"ok": True, "runs": [_serialize_run(r) for r in runs]}
    finally:
        db.close()


def _handle_demo_build(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        lead = db.query(Lead).filter(Lead.id == args.lead_id).first()
        if lead is None:
            raise CLIError(
                message=f"Lead {args.lead_id} not found",
                code="not_found",
                exit_code=1,
            )
        existing_count = db.query(Package).filter(Package.lead_id == lead.id).count()
        pkg = Package(
            lead_id=lead.id,
            version=existing_count + 1,
            status="queued",
            self_check_passed=False,
        )
        db.add(pkg)
        db.commit()
        db.refresh(pkg)
        return {"ok": True, "lead_id": lead.id, "package": _serialize_package(pkg)}
    finally:
        db.close()


def _handle_demo_status(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        lead = db.query(Lead).filter(Lead.id == args.lead_id).first()
        if lead is None:
            raise CLIError(
                message=f"Lead {args.lead_id} not found",
                code="not_found",
                exit_code=1,
            )
        packages = (
            db.query(Package)
            .filter(Package.lead_id == lead.id)
            .order_by(Package.version.desc(), Package.id.desc())
            .all()
        )
        return {
            "ok": True,
            "lead_id": lead.id,
            "lead_name": lead.name,
            "packages": [_serialize_package(p) for p in packages],
        }
    finally:
        db.close()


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
    db = SessionLocal()
    try:
        items = (
            db.query(OutboxItem)
            .filter(OutboxItem.status == "draft")
            .order_by(OutboxItem.id.asc())
            .limit(limit)
            .all()
        )
        for item in items:
            item.status = "pending_approval"
        db.commit()
        return {"ok": True, "staged_count": len(items), "items": [_serialize_outbox(i) for i in items]}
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


def _handle_outbox_send(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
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
            items = (
                db.query(OutboxItem)
                .filter(OutboxItem.status == "approved")
                .order_by(OutboxItem.id.asc())
                .all()
            )
        dispatcher = OutboxDispatcher()
        results = []
        now = datetime.now(timezone.utc)
        for item in items:
            lead = db.query(Lead).filter(Lead.id == item.lead_id).first()
            from app.outbox.dispatcher import OutboundMessage

            msg = OutboundMessage(
                lead_id=item.lead_id,
                channel=item.channel,
                stage_or_step=item.unique_key,
                body=item.text,
                is_dnc=bool(lead.do_not_contact) if lead else False,
            )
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
        return {"ok": True, "dispatched": results}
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

    # discover
    discover = subparsers.add_parser("discover", help="Manage discovery runs")
    discover_sub = discover.add_subparsers(dest="subcommand", required=True)

    discover_run = discover_sub.add_parser("run", help="Queue a discovery run")
    discover_run.add_argument("--query", default=None, help="Search query override")
    _add_json_flag(discover_run)
    discover_run.set_defaults(handler=_handle_discover_run)

    discover_status = discover_sub.add_parser("status", help="List recent discovery runs")
    _add_json_flag(discover_status)
    discover_status.set_defaults(handler=_handle_discover_status)

    # demo
    demo = subparsers.add_parser("demo", help="Manage demo builds")
    demo_sub = demo.add_subparsers(dest="subcommand", required=True)

    demo_build = demo_sub.add_parser("build", help="Queue a demo build for a lead")
    demo_build.add_argument("lead_id", type=int, help="Lead ID")
    _add_json_flag(demo_build)
    demo_build.set_defaults(handler=_handle_demo_build)

    demo_status = demo_sub.add_parser("status", help="Show demo build status for a lead")
    demo_status.add_argument("lead_id", type=int, help="Lead ID")
    _add_json_flag(demo_status)
    demo_status.set_defaults(handler=_handle_demo_status)

    # outbox
    outbox = subparsers.add_parser("outbox", help="Manage outbox messages")
    outbox_sub = outbox.add_subparsers(dest="subcommand", required=True)

    outbox_list = outbox_sub.add_parser("list", help="List outbox items")
    outbox_list.add_argument("--status", default=None, help="Filter by status")
    _add_json_flag(outbox_list)
    outbox_list.set_defaults(handler=_handle_outbox_list)

    outbox_stage = outbox_sub.add_parser("stage-batch", help="Stage draft items for approval")
    outbox_stage.add_argument("--limit", type=int, default=25, help="Maximum items to stage")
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
    _add_json_flag(outbox_send)
    outbox_send.set_defaults(handler=_handle_outbox_send)

    # leads
    register_leads_subcommand(subparsers, _add_json_flag)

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
