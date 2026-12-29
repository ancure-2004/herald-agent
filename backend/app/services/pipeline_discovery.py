import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.autopilot.runs.job_manager import JobManager
from app.core.exceptions import NotFoundError
from app.models.entities import RunLog
from app.repositories.hustle_repo import HustleRepository
from app.services.event_bus import emit_terminal_log, set_autopilot_running
from app.services.pipeline_service import _db_assert_no_active_run

logger = logging.getLogger("personal_os.pipeline_service")

# Item 11: DB-backed lock helpers
# ---------------------------------------------------------------------------
# The in-memory JobManager lock is reset when the server process restarts or
# when mcp_server.py runs in a different process.  These helpers treat the
# RunLog table as the authoritative lock: a row with status='running' that is
# younger than STALE_RUN_TIMEOUT_SECONDS is considered an active lock.
# ---------------------------------------------------------------------------
_STALE_RUN_TIMEOUT_SECONDS = 1200  # 20 min: runs older than this are force-released




def discover_leads(
    db: Session,
    hustle_id: int = 1,
    target_count: int = 30,
    locality: Optional[str] = None,
    testing_mode: bool = False,
    async_mode: bool = False,
) -> Dict[str, Any]:
    from app.autopilot.discovery.service import DiscoveryService

    if testing_mode:
        target_count = min(target_count, 2)

    if async_mode:
        # Item 11: Check both in-memory lock (same process) and DB lock (cross-process)
        active_id = JobManager.get_active_run_id()
        if active_id is not None:
            raise HTTPException(status_code=409, detail=f"Run #{active_id} already in progress")
        _db_assert_no_active_run(db)  # cross-process / mcp_server.py check

        hustle = HustleRepository.get_by_id(db, hustle_id)
        if not hustle:
            raise NotFoundError(f"Hustle #{hustle_id} not found")

        # Synchronously create RunLog and acquire single-flight lock before returning 202
        run_log = RunLog(
            hustle_id=hustle.id,
            job_type="autopilot_discovery_and_staging",
            status="running",
            count_found=0,
            count_passed=0,
            count_dropped=0,
            drop_reasons={},
            errors=[],
            trace_logs=[],
            started_at=datetime.now(timezone.utc),
        )
        db.add(run_log)
        db.commit()
        db.refresh(run_log)

        run_log_id = run_log.id
        try:
            JobManager.acquire_single_flight(run_log_id)
        except HTTPException:
            run_log.status = "conflict"
            db.commit()
            raise

        set_autopilot_running(True, run_id=run_log_id)

        def _bg_worker():
            with __import__("app.services.pipeline_service", fromlist=["SessionLocal"]).SessionLocal() as bg_db:
                try:
                    DiscoveryService.run_discovery_and_staging(
                        db=bg_db,
                        hustle_id=hustle_id,
                        target_count=target_count,
                        locality=locality,
                        testing_mode=testing_mode,
                        log_cb=lambda msg: emit_terminal_log("DISCOVERY", msg),
                        existing_run_log_id=run_log_id,
                    )
                except Exception as ex:
                    logger.error("Async discovery run failed: %s", ex)
                    try:
                        rl = bg_db.query(RunLog).filter(RunLog.id == run_log_id).first()
                        if rl and rl.status == "running":
                            rl.status = "failed"
                            rl.finished_at = datetime.now(timezone.utc)
                            rl.errors = (rl.errors or []) + [str(ex)]
                            bg_db.commit()
                    except Exception:
                        pass
                finally:
                    JobManager.release_single_flight(run_log_id)
                    set_autopilot_running(False, run_id=run_log_id)

        from app.services.job_queue import get_job_queue

        job_info = get_job_queue().submit_job(
            job_type="autopilot_discovery",
            func=_bg_worker,
            hustle_id=hustle_id,
            input_payload={
                "target_count": target_count,
                "locality": locality,
                "testing_mode": testing_mode,
                "run_id": run_log.id,
            },
        )
        return {
            "job_id": job_info["job_id"],
            "status": "queued",
            "async": True,
            "message": "Autopilot lead discovery started in background job queue",
            "run_id": run_log.id,
        }

    if JobManager.get_active_run_id() is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Run #{JobManager.get_active_run_id()} already in progress",
        )
    _db_assert_no_active_run(db)
    from app.autopilot.discovery.localities import resolve_locality
    from app.autopilot.runs.context import RunContext
    from app.autopilot.runs.stages import stage_discovery_and_verify
    from app.autopilot.types import RunOptions

    hustle = HustleRepository.get_by_id(db, hustle_id)
    if not hustle:
        raise NotFoundError(f"Hustle #{hustle_id} not found")

    loc = resolve_locality(locality)
    opts = RunOptions(
        hustle_id=hustle.id,
        target_count=target_count,
        base_url="",
        testing_mode=testing_mode,
        locality=locality,
    )
    rl = RunLog(hustle_id=hustle.id, job_type="discovery", status="running")
    db.add(rl)
    db.flush()

    ctx = RunContext(
        db=db,
        options=opts,
        log_cb=lambda msg: emit_terminal_log("DISCOVERY", msg),
    )
    ctx.run_log_id = rl.id
    result = stage_discovery_and_verify(
        ctx=ctx,
        locality=loc,
        query=getattr(hustle, "name", None) or "Dentist",
    )
    rl.status = "completed"
    db.commit()
    return {
        "status": "succeeded",
        "run_id": rl.id,
        "stopped_reason": result.stopped_reason,
        "verified_leads": result.verified_leads,
        "rejected_count": result.rejected_count,
        "pages_fetched": result.pages_fetched,
    }

