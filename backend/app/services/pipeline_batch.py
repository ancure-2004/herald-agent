import logging
from typing import Any, Dict, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.autopilot.runs.job_manager import JobManager
from app.core.exceptions import NotFoundError
from app.repositories.hustle_repo import HustleRepository
from app.services.event_bus import broadcast_sse, emit_terminal_log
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




def build_batch(
    db: Session,
    hustle_id: int = 1,
    batch_id: Optional[str] = None,
    batch_size: Optional[int] = None,
    testing_mode: bool = False,
    async_mode: bool = False,
) -> Dict[str, Any]:
    from app.autopilot.build import DemoFactoryService

    if async_mode:
        # Item 11: DB lock check for build_batch cross-process safety
        active_id = JobManager.get_active_run_id()
        if active_id is not None:
            raise HTTPException(status_code=409, detail=f"Run #{active_id} already in progress")
        _db_assert_no_active_run(db)

        def _bg_worker():
            with __import__("app.services.pipeline_service", fromlist=["SessionLocal"]).SessionLocal() as bg_db:
                try:
                    DemoFactoryService.build_batch(
                        db=bg_db,
                        hustle_id=hustle_id,
                        batch_id=batch_id,
                        batch_size=batch_size,
                        testing_mode=testing_mode,
                        log_cb=lambda msg: emit_terminal_log("DEMO-FACTORY", msg),
                    )
                except Exception as ex:
                    logger.error("Async demo factory build batch failed: %s", ex)

        from app.services.job_queue import get_job_queue

        job_info = get_job_queue().submit_job(
            job_type="demo_build_batch",
            func=_bg_worker,
            hustle_id=hustle_id,
            input_payload={
                "batch_id": batch_id,
                "batch_size": batch_size,
                "testing_mode": testing_mode,
            },
        )
        return {
            "job_id": job_info["job_id"],
            "status": "queued",
            "async": True,
            "message": "Autopilot demo factory batch build started in background job queue",
        }

    return DemoFactoryService.build_batch(
        db=db,
        hustle_id=hustle_id,
        batch_id=batch_id,
        batch_size=batch_size,
        testing_mode=testing_mode,
        log_cb=lambda msg: emit_terminal_log("DEMO-FACTORY", msg),
    )

def trigger_refill(
    db: Session,
    hustle_id: int = 1,
    batch_size: int = 3,
    testing_mode: bool = False,
    locality: Optional[str] = None,
    async_mode: bool = False,
    stop_after: Optional[str] = None,
) -> Dict[str, Any]:
    if stop_after == "discovery":
        from app.services.pipeline_discovery import discover_leads
        return discover_leads(
            db=db,
            hustle_id=hustle_id,
            target_count=batch_size,
            locality=locality,
            testing_mode=testing_mode,
            async_mode=async_mode,
        )
    if stop_after == "build":
        return build_batch(
            db=db,
            hustle_id=hustle_id,
            batch_size=batch_size,
            testing_mode=testing_mode,
            async_mode=async_mode,
        )

    hustle = HustleRepository.get_by_id(db, hustle_id)
    if not hustle:
        raise NotFoundError("Hustle not found.")

    from app.core.config import get_settings as _get_settings
    base_url = _get_settings().DEMO_ENGINE_BASE_URL
    mode_tag = " [TESTING MODE: LIVE-ONLY / NO-CACHE]" if testing_mode else ""

    def _worker(
        bg_hustle_id: int,
        bg_batch_size: int,
        bg_testing_mode: bool,
        bg_locality: Optional[str],
        bg_stop_after: Optional[str],
    ):
        with __import__("app.services.pipeline_service", fromlist=["SessionLocal"]).SessionLocal() as bg_db:
            bg_h = HustleRepository.get_by_id(bg_db, bg_hustle_id)
            if not bg_h:
                return
            try:
                __import__("app.services.pipeline_service", fromlist=["run_live_autopilot_discovery"]).run_live_autopilot_discovery(
                    db=bg_db,
                    hustle=bg_h,
                    target_count=bg_batch_size,
                    base_url=base_url,
                    log_cb=lambda msg: emit_terminal_log("REFILL-BATCH", msg),
                    testing_mode=bg_testing_mode,
                    locality=bg_locality,
                    stop_after=bg_stop_after,
                )
            except Exception as ex:
                logger.error("Async autopilot run failed: %s", ex)

    if async_mode:
        emit_terminal_log(
            "REFILL-BATCH", f"Spawning async background Autopilot run (target_count={batch_size}){mode_tag}..."
        )
        # Item 11: Check in-memory AND DB lock before spawning thread
        active_id = JobManager.get_active_run_id()
        if active_id is not None:
            raise HTTPException(status_code=409, detail=f"Run #{active_id} already in progress")
        _db_assert_no_active_run(db)

        from app.services.job_queue import get_job_queue

        job_info = get_job_queue().submit_job(
            "autopilot_refill",
            _worker,
            hustle_id,
            batch_size,
            testing_mode,
            locality,
            stop_after,
            hustle_id=hustle_id,
            input_payload={
                "batch_size": batch_size,
                "locality": locality,
                "testing_mode": testing_mode,
                "stop_after": stop_after,
            },
        )
        return {
            "job_id": job_info["job_id"],
            "status": "queued",
            "async": True,
            "message": "Autopilot refill started in background job queue",
        }

    emit_terminal_log(
        "REFILL-BATCH", f"Starting 7-Step Autopilot Refill Batch (target_count={batch_size}){mode_tag}..."
    )
    result = __import__("app.services.pipeline_service", fromlist=["run_live_autopilot_discovery"]).run_live_autopilot_discovery(
        db=db,
        hustle=hustle,
        target_count=batch_size,
        base_url=base_url,
        log_cb=lambda msg: emit_terminal_log("REFILL-BATCH", msg),
        testing_mode=testing_mode,
        locality=locality,
        stop_after=stop_after,
    )
    emit_terminal_log(
        "REFILL-BATCH",
        f"Run #{result['run_id']} finished: {result['passed']} built, {result['batch_sync']['verified_count']} live URLs synced to batch.json.",
    )
    broadcast_sse(
        "autopilot_run",
        {
            "run_id": result["run_id"],
            "passed": result["passed"],
            "verified_in_batch_json": result["batch_sync"]["verified_count"],
            "title": f"Refill Run #{result['run_id']} finished ({result['passed']} built)",
        },
    )
    return result

