"""In-process CLI handlers for `herald discover` and `herald demo` subcommands."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.autopilot.build import resolve_demo_template
from app.autopilot.runs.runner import resolve_discovery_params
from app.db.session import Base, SessionLocal, engine
from app.models.entities import Lead, Package, RunLog
from app.playbooks import PlaybookError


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


def _build_discovery_engine(db: Session) -> Any:
    """Construct the default DiscoveryEngine using repository adapters."""
    from app.autopilot.discovery import (
        DiscoveryEngine,
        build_default_discovery_providers,
    )

    _ = db
    return build_default_discovery_providers(DiscoveryEngine)


def _build_demo_builder() -> Any:
    """Construct the default DemoBuilder using repository adapters."""
    from app.autopilot.build import DemoBuilder, build_default_demo_builder

    return build_default_demo_builder(DemoBuilder)


def _handle_discover_run(args: argparse.Namespace) -> dict[str, Any]:
    playbook_path = getattr(args, "playbook", None)
    query_override = getattr(args, "query", None)
    city_override = getattr(args, "city", None)
    try:
        playbook, effective_query, effective_city = resolve_discovery_params(
            playbook_path=playbook_path,
            query_override=query_override,
            city_override=city_override,
        )
    except PlaybookError as exc:
        raise _cli_error(message=exc.message, code=exc.code, exit_code=1) from exc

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
            status="running",
            trace_logs=[
                {
                    "playbook": playbook.name,
                    "query": effective_query,
                    "city": effective_city,
                    "dry_mode": True,
                }
            ],
        )
        db.add(run)
        db.commit()
        db.refresh(run)

        try:
            discovery_engine = _build_discovery_engine(db)
            result = discovery_engine.run(
                locality=effective_city,
                category=effective_query,
                target_count=5,
            )
            passed = len(result.verified_leads)
            dropped = int(result.rejected_count)
            run.status = "completed"
            run.count_found = passed + dropped
            run.count_passed = passed
            run.count_dropped = dropped
            run.finished_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(run)
            return {
                "ok": True,
                "run": _serialize_run(run),
                "playbook": playbook.name,
                "query": effective_query,
                "city": effective_city,
                "dry_mode": True,
                "summary": {
                    "verified_count": passed,
                    "rejected_count": dropped,
                    "outdated_count": int(result.outdated_count),
                    "pages_fetched": int(result.pages_fetched),
                    "stopped_reason": result.stopped_reason,
                },
            }
        except Exception as exc:
            run.status = "failed"
            run.finished_at = datetime.now(timezone.utc)
            trace = list(run.trace_logs or [])
            trace.append({"error": str(exc)})
            run.trace_logs = trace
            db.commit()
            raise _cli_error(
                message=f"Discovery run failed: {exc}",
                code="execution_failed",
                exit_code=1,
            ) from exc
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
    lead_id = getattr(args, "lead_id_flag", None)
    if lead_id is None:
        lead_id = getattr(args, "lead_id", None)
    if lead_id is None:
        raise _cli_error(
            message="Lead ID is required",
            code="invalid_arguments",
            exit_code=2,
        )

    playbook_path = getattr(args, "playbook", None)
    template_override = getattr(args, "template", None)
    try:
        template_id, accent_color, playbook = resolve_demo_template(
            playbook_path=playbook_path,
            template_override=template_override,
        )
    except PlaybookError as exc:
        raise _cli_error(message=exc.message, code=exc.code, exit_code=1) from exc

    _ensure_tables()
    db = SessionLocal()
    try:
        lead = db.query(Lead).filter(Lead.id == lead_id).first()
        if lead is None:
            raise _cli_error(
                message=f"Lead {lead_id} not found",
                code="not_found",
                exit_code=1,
            )
        builder = _build_demo_builder()
        result = builder.build_for_lead(
            db,
            lead,
            template=template_id,
            accent_color=accent_color,
        )
        pkg = None
        if result.package_id is not None:
            pkg = db.query(Package).filter(Package.id == result.package_id).first()
        if pkg is None:
            existing_count = db.query(Package).filter(Package.lead_id == lead.id).count()
            pkg = Package(
                lead_id=lead.id,
                version=existing_count + 1,
                status=result.status or "failed",
                self_check_passed=False,
            )
            db.add(pkg)
            db.commit()
            db.refresh(pkg)
        return {
            "ok": True,
            "lead_id": lead.id,
            "status": result.status,
            "dry_mode": True,
            "playbook": playbook.name if playbook is not None else None,
            "template": template_id,
            "accent_color": accent_color,
            "package": _serialize_package(pkg),
        }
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

    discover_run = discover_sub.add_parser("run", help="Run a discovery batch synchronously")
    discover_run.add_argument("--playbook", default=None, help="Path to Playbook YAML file")
    discover_run.add_argument("--query", default=None, help="Search query override")
    discover_run.add_argument("--city", default=None, help="City override")
    add_json_flag(discover_run)
    discover_run.set_defaults(handler=_handle_discover_run)

    discover_status = discover_sub.add_parser("status", help="List recent discovery runs")
    add_json_flag(discover_status)
    discover_status.set_defaults(handler=_handle_discover_status)

    # demo
    demo = subparsers.add_parser("demo", help="Manage demo builds")
    demo_sub = demo.add_subparsers(dest="subcommand", required=True)

    demo_build = demo_sub.add_parser("build", help="Build a demo synchronously for a lead")
    demo_build.add_argument("lead_id", type=int, nargs="?", default=None, help="Lead ID")
    demo_build.add_argument("--lead-id", dest="lead_id_flag", type=int, default=None, help="Lead ID")
    demo_build.add_argument("--playbook", default=None, help="Path to Playbook YAML file")
    demo_build.add_argument("--template", default=None, help="Demo template ID override")
    add_json_flag(demo_build)
    demo_build.set_defaults(handler=_handle_demo_build)

    demo_status = demo_sub.add_parser("status", help="Show demo build status for a lead")
    demo_status.add_argument("lead_id", type=int, help="Lead ID")
    add_json_flag(demo_status)
    demo_status.set_defaults(handler=_handle_demo_status)
