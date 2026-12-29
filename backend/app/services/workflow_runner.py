"""Shared workflow runner with cross-process DB single-flight lock and run events."""

from __future__ import annotations

from contextvars import ContextVar
from typing import Any, Callable, Dict, Optional, TypeVar

from sqlalchemy.orm import Session

from app.autopilot.runs.run_events import emit_run_event
from app.models.ops_entities import RunLog, utcnow

_ACTIVE_WORKFLOW_RUN_ID: ContextVar[Optional[int]] = ContextVar(
    "active_workflow_run_id", default=None
)

T = TypeVar("T")


class WorkflowConflictError(RuntimeError):
    """Raised when a workflow of the same job_type is already running (HTTP 409)."""

    def __init__(
        self,
        message: str,
        *,
        job_type: str,
        active_run_id: Optional[int] = None,
    ) -> None:
        super().__init__(message)
        self.job_type = job_type
        self.active_run_id = active_run_id


def run_workflow(
    db: Session,
    job_type: str,
    fn: Callable[[], T],
    *,
    hustle_id: Optional[int] = None,
    job_id: Optional[int] = None,
    events_db_path: Optional[str] = None,
    api_url: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> T:
    """Acquire a DB single-flight lock on RunLog, execute fn, and emit run_events.

    Args:
        db: SQLAlchemy session bound to the shared DB (SQLite or Postgres).
        job_type: Workflow identifier (e.g., "discover", "demo", "record", "outbox_send").
        fn: Zero-argument callable executing the workflow body.
        hustle_id: Optional hustle ID to record on the RunLog row.
        job_id: Optional job ID to record on the RunLog row.
        events_db_path: Optional SQLite path override for run_events.
        api_url: Optional backend API URL override for SSE notify.
        metadata: Optional JSON payload merged into emitted events.

    Raises:
        WorkflowConflictError: If a RunLog row for job_type already has status == "running".
    """
    existing = (
        db.query(RunLog)
        .filter(RunLog.job_type == job_type, RunLog.status == "running")
        .first()
    )
    if existing is not None:
        raise WorkflowConflictError(
            f"Workflow '{job_type}' is already running (run_id={existing.id})",
            job_type=job_type,
            active_run_id=existing.id,
        )

    run = RunLog(
        job_type=job_type,
        hustle_id=hustle_id,
        job_id=job_id,
        status="running",
        started_at=utcnow(),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    run_id_str = str(run.id)
    base_payload: Dict[str, Any] = dict(metadata) if metadata else {}

    emit_run_event(
        event_type=job_type,
        status="started",
        run_id=run_id_str,
        payload=base_payload,
        db_path=events_db_path,
        api_url=api_url,
    )

    token = _ACTIVE_WORKFLOW_RUN_ID.set(run.id)
    try:
        result = fn()
    except Exception as exc:
        run.status = "failed"
        run.finished_at = utcnow()
        run.errors = [str(exc)]
        db.commit()
        emit_run_event(
            event_type=job_type,
            status="failed",
            run_id=run_id_str,
            payload={**base_payload, "error": str(exc)},
            db_path=events_db_path,
            api_url=api_url,
        )
        raise
    finally:
        _ACTIVE_WORKFLOW_RUN_ID.reset(token)

    run.status = "completed"
    run.finished_at = utcnow()
    db.commit()
    emit_run_event(
        event_type=job_type,
        status="completed",
        run_id=run_id_str,
        payload=base_payload,
        db_path=events_db_path,
        api_url=api_url,
    )
    return result
