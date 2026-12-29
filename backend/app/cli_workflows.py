"""In-process CLI handlers for `herald record`, `runs`, and `tracking` subcommands."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from datetime import datetime, timezone
from typing import Any

from app.autopilot.runs.run_events import emit_run_event, list_run_events
from app.cli_proxy import dispatch_workflow
from app.db.session import Base, SessionLocal, engine
from app.models.entities import Lead, OutboxItem, Package, RunLog
from app.services import WorkflowConflictError, run_workflow


def _cli_error(message: str, code: str = "cli_error", exit_code: int = 1) -> Exception:
    main_mod = sys.modules.get("__main__")
    if main_mod is not None and hasattr(main_mod, "CLIError"):
        return main_mod.CLIError(message=message, code=code, exit_code=exit_code)
    from app.cli import CLIError

    return CLIError(message=message, code=code, exit_code=exit_code)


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


def _handle_record_run(args: argparse.Namespace) -> dict[str, Any]:
    lead_id = getattr(args, "lead_id", None)
    batch = max(1, int(getattr(args, "batch", 10) or 10))
    dry_mode = True  # Dry mode is the safe default for CLI record runs.
    explicit_dry_run = bool(getattr(args, "dry_run", False))

    def _run_local() -> dict[str, Any]:
        _ensure_tables()
        db = SessionLocal()
        try:
            def _execute() -> tuple[int, int]:
                query = db.query(Lead).filter(Lead.is_archived.is_(False))
                if lead_id is not None:
                    query = query.filter(Lead.id == lead_id)
                leads = query.order_by(Lead.id.asc()).limit(batch).all()
                active_run = (
                    db.query(RunLog)
                    .filter(RunLog.job_type == "record", RunLog.status == "running")
                    .order_by(RunLog.id.desc())
                    .first()
                )
                if active_run is not None:
                    active_run.count_found = len(leads)
                    active_run.count_passed = len(leads)
                    active_run.count_dropped = 0
                    active_run.trace_logs = [
                        {
                            "lead_id": lead_id,
                            "batch": batch,
                            "dry_mode": dry_mode,
                            "explicit_dry_run": explicit_dry_run,
                        }
                    ]
                    db.commit()
                    return active_run.id, len(leads)
                return 0, len(leads)

            run_id, processed = run_workflow(
                db,
                "record",
                _execute,
                metadata={"lead_id": lead_id, "batch": batch, "dry_mode": dry_mode},
            )
            run = db.get(RunLog, run_id)
            return {
                "ok": True,
                "run": _serialize_run(run) if run is not None else {},
                "dry_mode": dry_mode,
                "lead_id": lead_id,
                "batch": batch,
                "processed": processed,
            }
        finally:
            db.close()

    try:
        return dispatch_workflow(
            "/api/autopilot/record",
            {"lead_id": lead_id, "batch": batch, "dry_run": explicit_dry_run},
            _run_local,
            job_type="record",
        )
    except WorkflowConflictError as exc:
        raise _cli_error(message=str(exc), code="conflict", exit_code=1) from exc


def _handle_record_status(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    limit = max(1, int(getattr(args, "limit", 20) or 20))
    db = SessionLocal()
    try:
        runs = (
            db.query(RunLog)
            .filter(RunLog.job_type == "record")
            .order_by(RunLog.started_at.desc(), RunLog.id.desc())
            .limit(limit)
            .all()
        )
        emit_run_event(
            event_type="record.status",
            status="ok",
            payload={"count": len(runs), "dry_mode": True},
        )
        return {"ok": True, "dry_mode": True, "runs": [_serialize_run(r) for r in runs]}
    finally:
        db.close()


def _handle_runs_list(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    status = getattr(args, "status", None)
    limit = max(1, int(getattr(args, "limit", 20) or 20))
    db = SessionLocal()
    try:
        query = db.query(RunLog)
        if status:
            query = query.filter(RunLog.status == status)
        runs = query.order_by(RunLog.started_at.desc(), RunLog.id.desc()).limit(limit).all()
        return {"ok": True, "runs": [_serialize_run(r) for r in runs]}
    finally:
        db.close()


def _handle_runs_watch(args: argparse.Namespace) -> dict[str, Any]:
    run_id = getattr(args, "run_id", None)
    since_id = getattr(args, "since_id", None)
    limit = max(1, int(getattr(args, "limit", 100) or 100))
    events = list_run_events(run_id=run_id, since_id=since_id, limit=limit)
    return {"ok": True, "events": events, "count": len(events)}


def _handle_runs_cancel(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        run = db.query(RunLog).filter(RunLog.id == args.id).first()
        if run is None:
            raise _cli_error(
                message=f"Run {args.id} not found",
                code="not_found",
                exit_code=1,
            )
        run.status = "cancelled"
        run.finished_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(run)

        emit_run_event(
            event_type="run.cancelled",
            status="cancelled",
            run_id=str(run.id),
            payload={"job_type": run.job_type},
        )
        return {"ok": True, "run": _serialize_run(run)}
    finally:
        db.close()


def _handle_tracking_stats(_args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        stats = {
            "leads_total": db.query(Lead).count(),
            "leads_dnc": db.query(Lead).filter(Lead.do_not_contact.is_(True)).count(),
            "packages_total": db.query(Package).count(),
            "outbox_total": db.query(OutboxItem).count(),
            "outbox_draft": db.query(OutboxItem).filter(OutboxItem.status == "draft").count(),
            "outbox_pending_approval": db.query(OutboxItem)
            .filter(OutboxItem.status == "pending_approval")
            .count(),
            "outbox_approved": db.query(OutboxItem).filter(OutboxItem.status == "approved").count(),
            "outbox_sent": db.query(OutboxItem).filter(OutboxItem.status == "sent").count(),
            "outbox_skipped": db.query(OutboxItem).filter(OutboxItem.status == "skipped").count(),
            "outbox_rejected": db.query(OutboxItem).filter(OutboxItem.status == "rejected").count(),
            "runs_total": db.query(RunLog).count(),
            "runs_running": db.query(RunLog).filter(RunLog.status == "running").count(),
            "runs_completed": db.query(RunLog).filter(RunLog.status == "completed").count(),
            "runs_cancelled": db.query(RunLog).filter(RunLog.status == "cancelled").count(),
        }
        emit_run_event(
            event_type="tracking.stats",
            status="ok",
            payload={"dry_mode": True, "leads_total": stats["leads_total"]},
        )
        return {"ok": True, "dry_mode": True, "stats": stats}
    finally:
        db.close()


def register_workflows_subcommands(
    subparsers: Any,
    add_json_flag: Callable[[argparse.ArgumentParser], None],
) -> None:
    # record
    record = subparsers.add_parser("record", help="Manage demo recording runs")
    record_sub = record.add_subparsers(dest="subcommand", required=True)

    record_run = record_sub.add_parser("run", help="Run a demo recording batch")
    record_run.add_argument("--lead-id", type=int, default=None, help="Specific lead ID")
    record_run.add_argument("--batch", type=int, default=10, help="Maximum leads to process")
    record_run.add_argument("--dry-run", action="store_true", help="Run in safe dry mode")
    add_json_flag(record_run)
    record_run.set_defaults(handler=_handle_record_run)

    record_status = record_sub.add_parser("status", help="List recent record runs")
    record_status.add_argument("--limit", type=int, default=20, help="Maximum runs to return")
    add_json_flag(record_status)
    record_status.set_defaults(handler=_handle_record_status)

    # runs
    runs = subparsers.add_parser("runs", help="Inspect and cancel Herald runs")
    runs_sub = runs.add_subparsers(dest="subcommand", required=True)

    runs_list = runs_sub.add_parser("list", help="List recent runs")
    runs_list.add_argument("--status", default=None, help="Filter by status")
    runs_list.add_argument("--limit", type=int, default=20, help="Maximum runs to return")
    add_json_flag(runs_list)
    runs_list.set_defaults(handler=_handle_runs_list)

    runs_watch = runs_sub.add_parser("watch", help="Read live run events")
    runs_watch.add_argument("--run-id", default=None, help="Filter by run ID")
    runs_watch.add_argument("--since-id", type=int, default=None, help="Return events after this ID")
    runs_watch.add_argument("--limit", type=int, default=100, help="Maximum events to return")
    add_json_flag(runs_watch)
    runs_watch.set_defaults(handler=_handle_runs_watch)

    runs_cancel = runs_sub.add_parser("cancel", help="Cancel a run by ID")
    runs_cancel.add_argument("id", type=int, help="Run ID")
    add_json_flag(runs_cancel)
    runs_cancel.set_defaults(handler=_handle_runs_cancel)

    # tracking
    tracking = subparsers.add_parser("tracking", help="Inspect outreach tracking stats")
    tracking_sub = tracking.add_subparsers(dest="subcommand", required=True)

    tracking_stats = tracking_sub.add_parser("stats", help="Show summary tracking statistics")
    add_json_flag(tracking_stats)
    tracking_stats.set_defaults(handler=_handle_tracking_stats)
