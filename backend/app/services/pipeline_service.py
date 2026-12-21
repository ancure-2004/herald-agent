import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.autopilot.config import DENTAL_RECORDER_DIR
from app.autopilot.recording.link_verifier import sync_verified_links_to_batch_json
from app.autopilot.runs.job_manager import JobManager
from app.db.session import SessionLocal
from app.models.entities import Lead, LeadFact, Package, RunLog
from app.services.event_bus import broadcast_sse, emit_terminal_log

logger = logging.getLogger("personal_os.pipeline_service")

# Item 11: DB-backed lock helpers
# ---------------------------------------------------------------------------
# The in-memory JobManager lock is reset when the server process restarts or
# when mcp_server.py runs in a different process.  These helpers treat the
# RunLog table as the authoritative lock: a row with status='running' that is
# younger than STALE_RUN_TIMEOUT_SECONDS is considered an active lock.
# ---------------------------------------------------------------------------
_STALE_RUN_TIMEOUT_SECONDS = 1200  # 20 min: runs older than this are force-released


def _db_check_active_run(db: Session) -> Optional[RunLog]:
    """Return the most recent 'running' RunLog if one exists and is not stale."""
    stale_cutoff = datetime.now(timezone.utc) - timedelta(seconds=_STALE_RUN_TIMEOUT_SECONDS)
    candidate = (
        db.query(RunLog)
        .filter(RunLog.status == "running")
        .order_by(RunLog.id.desc())
        .first()
    )
    if candidate is None:
        return None
    started = candidate.started_at
    if started and started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)
    if started and started < stale_cutoff:
        # Stale: treat as interrupted and release the DB lock
        candidate.status = "interrupted"
        candidate.finished_at = candidate.finished_at or datetime.now(timezone.utc)
        candidate.errors = (candidate.errors or []) + [
            "[db_lock] auto-released: exceeded stale timeout of "
            f"{_STALE_RUN_TIMEOUT_SECONDS}s without finishing"
        ]
        db.commit()
        logger.warning("DB lock: stale run #%d auto-released.", candidate.id)
        return None
    return candidate


def _db_assert_no_active_run(db: Session) -> None:
    """Raise HTTP 409 if another run is active in the DB (cross-process safe)."""
    active = _db_check_active_run(db)
    if active is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Run #{active.id} already in progress (DB lock). "
                   "Cancel it before starting a new run.",
        )



class PipelineService:
    @staticmethod
    def list_runs(db: Session, run_type: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
        from app.services.pipeline_runs import list_runs
        return list_runs(db, run_type=run_type, limit=limit)

    @staticmethod
    def list_discovery_candidates(db: Session, hustle_id: int = 1, status: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        from app.services.pipeline_runs import list_discovery_candidates
        return list_discovery_candidates(db, hustle_id=hustle_id, status=status, limit=limit)

    @staticmethod
    def list_discovery_runs(db: Session, hustle_id: int = 1, limit: int = 20) -> List[Dict[str, Any]]:
        from app.services.pipeline_runs import list_discovery_runs
        return list_discovery_runs(db, hustle_id=hustle_id, limit=limit)

    @staticmethod
    def get_run_by_id(db: Session, run_id: int) -> Dict[str, Any]:
        from app.services.pipeline_runs import get_run_by_id
        return get_run_by_id(db, run_id)

    @staticmethod
    def cancel_run(run_id: Optional[int] = None) -> Dict[str, Any]:
        from app.services.pipeline_runs import cancel_run
        return cancel_run(run_id=run_id)

    @staticmethod
    def discover_leads(db: Session, hustle_id: int = 1, count: int = 15, niche_override: Optional[str] = None, location_override: Optional[str] = None) -> Dict[str, Any]:
        from app.services.pipeline_discovery import discover_leads
        return discover_leads(db, hustle_id=hustle_id, count=count, niche_override=niche_override, location_override=location_override)

    @staticmethod
    def build_batch(db: Session, hustle_id: int = 1, count: int = 10, batch_id: Optional[str] = None) -> Dict[str, Any]:
        from app.services.pipeline_batch import build_batch
        return build_batch(db, hustle_id=hustle_id, count=count, batch_id=batch_id)

    @staticmethod
    def trigger_refill(db: Session, hustle_id: int = 1, count: int = 15, niche_override: Optional[str] = None, location_override: Optional[str] = None) -> Dict[str, Any]:
        from app.services.pipeline_batch import trigger_refill
        return trigger_refill(db, hustle_id=hustle_id, count=count, niche_override=niche_override, location_override=location_override)

    def cleanup_test_data(
        db: Session, confirmation: str = "DELETE_TEST_DATA", test_run_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Deletes only is_test rows and their associated recordings."""
        if confirmation != "DELETE_TEST_DATA":
            raise HTTPException(status_code=400, detail="Invalid confirmation string. Must be 'DELETE_TEST_DATA'")

        q = db.query(Lead).filter(Lead.is_test == True)  # noqa: E712
        if test_run_id:
            q = q.filter(Lead.test_run_id == test_run_id)
        test_leads = q.all()
        lead_ids = [l.id for l in test_leads]

        recordings_dir = DENTAL_RECORDER_DIR / "recordings"
        deleted_files = 0
        for l in test_leads:
            cand_mp4 = recordings_dir / f"Clinic-{l.id}-{l.slug}.mp4"
            if cand_mp4.exists():
                try:
                    cand_mp4.unlink()
                    deleted_files += 1
                except Exception:
                    pass

        pkg_count = (
            db.query(Package).filter(Package.lead_id.in_(lead_ids)).delete(synchronize_session=False) if lead_ids else 0
        )
        fact_count = (
            db.query(LeadFact).filter(LeadFact.lead_id.in_(lead_ids)).delete(synchronize_session=False)
            if lead_ids
            else 0
        )
        lead_count = db.query(Lead).filter(Lead.id.in_(lead_ids)).delete(synchronize_session=False) if lead_ids else 0
        run_count = db.query(RunLog).filter(RunLog.job_type.like("%test%")).delete(synchronize_session=False)

        db.commit()
        return {
            "deleted_leads": lead_count,
            "deleted_packages": pkg_count,
            "deleted_facts": fact_count,
            "deleted_recordings": deleted_files,
            "deleted_runs": run_count,
        }

    @staticmethod
    def verify_links(db: Session) -> Dict[str, Any]:
        from app.core.config import get_settings as _get_settings

        base_url = _get_settings().DEMO_ENGINE_BASE_URL
        emit_terminal_log("VERIFY-LINKS", f"Starting HTTP 200 verification on {base_url}...")

        # Temporary lightweight lock or active cancel token check
        cancel_token = JobManager.get_active_cancel_token()
        report = sync_verified_links_to_batch_json(
            db=db,
            base_url=base_url,
            log_cb=lambda msg: emit_terminal_log("VERIFY-LINKS", msg),
            cancel_check=lambda: cancel_token.is_cancelled if cancel_token else False,
        )
        emit_terminal_log(
            "VERIFY-LINKS",
            f"Completed: {report['verified_count']} passed HTTP 200, {report['failed_count']} failed.",
        )
        broadcast_sse(
            "links_verified",
            {"verified_count": report["verified_count"], "title": f"Verified {report['verified_count']} live links"},
        )
        return report

    @classmethod
    def retry_recordings(
        cls,
        db: Session,
        hustle_id: int = 1,
        batch_id: Optional[str] = None,
        testing_mode: bool = False,
        async_mode: bool = False,
    ) -> Dict[str, Any]:
        from app.autopilot.build.factory_service import DemoFactoryService

        if async_mode:
            def _bg_worker():
                with SessionLocal() as bg_db:
                    try:
                        DemoFactoryService.retry_recordings(
                            db=bg_db,
                            hustle_id=hustle_id,
                            batch_id=batch_id,
                            testing_mode=testing_mode,
                            log_cb=lambda msg: emit_terminal_log("RETRY-RECORDER", msg),
                        )
                    except Exception as ex:
                        logger.error("Async retry recordings failed: %s", ex)

            from app.services.job_queue import get_job_queue

            job_info = get_job_queue().submit_job(
                job_type="retry_recordings",
                func=_bg_worker,
                hustle_id=hustle_id,
                input_payload={"batch_id": batch_id, "testing_mode": testing_mode},
            )
            return {
                "job_id": job_info["job_id"],
                "status": "queued",
                "async": True,
                "message": "Retry recordings started in background job queue",
            }

        return DemoFactoryService.retry_recordings(
            db=db,
            hustle_id=hustle_id,
            batch_id=batch_id,
            testing_mode=testing_mode,
            log_cb=lambda msg: emit_terminal_log("RETRY-RECORDER", msg),
        )

    @staticmethod
    @staticmethod
    def get_cockpit_batch(db: Session, hustle_id: int = 1, batch_id: Optional[str] = None) -> Dict[str, Any]:
        from app.services.pipeline_cockpit import get_cockpit_batch
        return get_cockpit_batch(db, hustle_id=hustle_id, batch_id=batch_id)

    @staticmethod
    def get_cockpit_state(db: Session, hustle_id: int = 1) -> Dict[str, Any]:
        from app.services.pipeline_cockpit import get_cockpit_state
        return get_cockpit_state(db, hustle_id=hustle_id)

cleanup_test_data = PipelineService.cleanup_test_data
