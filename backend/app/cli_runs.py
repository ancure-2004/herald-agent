"""In-process CLI handlers for `herald discover` and `herald demo` subcommands."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from typing import Any

from app.db.session import Base, SessionLocal, engine
from app.models.entities import Lead, Package, RunLog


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
            raise _cli_error(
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
            raise _cli_error(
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
            raise _cli_error(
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


def register_runs_subcommands(
    subparsers: Any,
    add_json_flag: Callable[[argparse.ArgumentParser], None],
) -> None:
    # discover
    discover = subparsers.add_parser("discover", help="Manage discovery runs")
    discover_sub = discover.add_subparsers(dest="subcommand", required=True)

    discover_run = discover_sub.add_parser("run", help="Queue a discovery run")
    discover_run.add_argument("--query", default=None, help="Search query override")
    add_json_flag(discover_run)
    discover_run.set_defaults(handler=_handle_discover_run)

    discover_status = discover_sub.add_parser("status", help="List recent discovery runs")
    add_json_flag(discover_status)
    discover_status.set_defaults(handler=_handle_discover_status)

    # demo
    demo = subparsers.add_parser("demo", help="Manage demo builds")
    demo_sub = demo.add_subparsers(dest="subcommand", required=True)

    demo_build = demo_sub.add_parser("build", help="Queue a demo build for a lead")
    demo_build.add_argument("lead_id", type=int, help="Lead ID")
    add_json_flag(demo_build)
    demo_build.set_defaults(handler=_handle_demo_build)

    demo_status = demo_sub.add_parser("status", help="Show demo build status for a lead")
    demo_status.add_argument("lead_id", type=int, help="Lead ID")
    add_json_flag(demo_status)
    demo_status.set_defaults(handler=_handle_demo_status)
