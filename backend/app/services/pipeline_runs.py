import logging
from typing import Any, Dict, List, Optional, Union

from sqlalchemy.orm import Session

from app.autopilot.runs.job_manager import JobManager
from app.core.exceptions import NotFoundError
from app.models.entities import Lead, RunLog
from app.services.event_bus import emit_terminal_log

logger = logging.getLogger("personal_os.pipeline_service")

# Item 11: DB-backed lock helpers
# ---------------------------------------------------------------------------
# The in-memory JobManager lock is reset when the server process restarts or
# when mcp_server.py runs in a different process.  These helpers treat the
# RunLog table as the authoritative lock: a row with status='running' that is
# younger than STALE_RUN_TIMEOUT_SECONDS is considered an active lock.
# ---------------------------------------------------------------------------
_STALE_RUN_TIMEOUT_SECONDS = 1200  # 20 min: runs older than this are force-released



def list_runs(
    db: Session,
    hustle_id: Optional[int] = None,
    job_type: Optional[str] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
    cursor: Optional[int] = None,
) -> Union[List[RunLog], Dict[str, Any]]:
    q = db.query(RunLog)
    if hustle_id is not None:
        q = q.filter(RunLog.hustle_id == hustle_id)
    if job_type is not None:
        q = q.filter(RunLog.job_type == job_type)

    is_paginated = (limit is not None) or (offset is not None) or (cursor is not None)
    if is_paginated:
        total = q.count()
        q = q.order_by(RunLog.id.desc())
        if cursor is not None:
            q = q.filter(RunLog.id < cursor)
        if offset is not None:
            q = q.offset(offset)
        if limit is not None:
            q = q.limit(limit)
        items = q.all()
        next_cursor = items[-1].id if (items and limit is not None and len(items) == limit) else None
        return {
            "items": items,
            "next_cursor": next_cursor,
            "total": total,
        }

    return q.order_by(RunLog.id.desc()).limit(30).all()

@staticmethod
def list_discovery_candidates(
    db: Session,
    hustle_id: Optional[int] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
    cursor: Optional[int] = None,
) -> Union[List[Dict[str, Any]], Dict[str, Any]]:
    q = db.query(Lead).filter(Lead.status == "STAGED", Lead.is_archived == False)  # noqa: E712
    if hustle_id is not None:
        q = q.filter(Lead.hustle_id == hustle_id)
    if hasattr(Lead, "is_test"):
        q = q.filter((Lead.is_test == False) | (Lead.is_test == None))  # noqa: E711, E712

    is_paginated = (limit is not None) or (offset is not None) or (cursor is not None)
    if is_paginated:
        total = q.count()
        q = q.order_by(Lead.id.desc())
        if cursor is not None:
            q = q.filter(Lead.id < cursor)
        if offset is not None:
            q = q.offset(offset)
        if limit is not None:
            q = q.limit(limit)
        leads = q.all()
        items = [
            {
                "id": l.id,
                "name": l.name,
                "doctor_name": l.doctor_name,
                "locality": l.locality,
                "phone": l.primary_phone,
                "status": l.status,
                "fit_score": l.fit_score,
                "intent_score": l.intent_score,
                "created_at": l.created_at.isoformat() if l.created_at else None,
            }
            for l in leads
        ]
        next_cursor = items[-1]["id"] if (items and limit is not None and len(items) == limit) else None
        return {
            "items": items,
            "next_cursor": next_cursor,
            "total": total,
        }

    leads = q.order_by(Lead.id.desc()).limit(50).all()
    return [
        {
            "id": l.id,
            "name": l.name,
            "doctor_name": l.doctor_name,
            "locality": l.locality,
            "phone": l.primary_phone,
            "status": l.status,
            "fit_score": l.fit_score,
            "intent_score": l.intent_score,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in leads
    ]

@staticmethod
def list_discovery_runs(
    db: Session,
    hustle_id: Optional[int] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
    cursor: Optional[int] = None,
) -> Union[List[RunLog], Dict[str, Any]]:
    return list_runs(
        db=db,
        hustle_id=hustle_id,
        job_type="autopilot_discovery_and_staging",
        limit=limit,
        offset=offset,
        cursor=cursor,
    )

@staticmethod
def get_run_by_id(db: Session, run_id: int) -> Dict[str, Any]:
    run = db.query(RunLog).filter(RunLog.id == run_id).first()
    if not run:
        raise NotFoundError(f"Run #{run_id} not found")
    structured = (run.drop_reasons or {}).get("_structured", {})
    return {
        "id": run.id,
        "hustle_id": run.hustle_id,
        "status": run.status,
        "count_found": run.count_found,
        "count_passed": run.count_passed,
        "count_dropped": run.count_dropped,
        "drop_reasons": run.drop_reasons,
        "errors": run.errors or [],
        "trace_logs": (run.trace_logs or [])[-100:],
        "provenance": structured.get("provenance", {}),
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "finished_at": run.finished_at.isoformat() if run.finished_at else None,
    }

@staticmethod
def cancel_run(run_id: Optional[int] = None) -> Dict[str, Any]:
    active_id = JobManager.get_active_run_id()
    target_id = run_id if run_id is not None else active_id

    if target_id is None and not JobManager.has_active_processes():
        return {"status": "no_run_active", "stopped": False, "detail": "No autopilot run is currently executing"}

    stopped = JobManager.cancel_active_run(target_id)
    if stopped:
        emit_terminal_log("AUTOPILOT", f"Automation stopped (run_id={target_id})")
        return {"status": "cancelling", "stopped": True, "run_id": target_id}

    if run_id is not None:
        return {"status": "not_running", "stopped": False, "run_id": run_id}

    return {"status": "no_run_active", "stopped": False, "detail": "No autopilot run is currently executing"}

