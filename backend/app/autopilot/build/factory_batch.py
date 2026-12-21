import logging
import os
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy.orm import Session

from app.autopilot.build.factory_batch_lead import process_staged_leads
from app.autopilot.build.factory_service import DemoFactoryService, ensure_lead_schema
from app.autopilot.recording.link_verifier import sync_verified_links_to_batch_json
from app.autopilot.recording.walkthrough import record_walkthrough_batch
from app.autopilot.runs.job_manager import JobManager
from app.core.exceptions import NotFoundError
from app.models.entities import Lead, Package, RunLog, Stage
from app.repositories.hustle_repo import HustleRepository
from app.services.event_bus import broadcast_sse, emit_pipeline_step, set_autopilot_running

logger = logging.getLogger("personal_os.autopilot.build.factory_service")



def build_batch_impl(
db: Session,
hustle_id: int = 1,
batch_id: Optional[str] = None,
batch_size: Optional[int] = None,
testing_mode: bool = False,
base_url: Optional[str] = None,
log_cb: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    """
    Executes batch demo building and walkthrough video recording for staged leads.
    Pulls staged leads filtered by batch_id (or earliest active BATCH-XX), enriches research,
    scaffolds payloads, validates gates, records videos, and advances state to DEMO_READY.
    """
    hustle = HustleRepository.get_by_id(db, hustle_id)
    if not hustle:
        raise NotFoundError(f"Hustle #{hustle_id} not found")

    ensure_lead_schema(db)

    # If batch_size is not provided, read hustle.channel_limits.batch_size (default 25)
    if batch_size is None:
        default_bs = int((hustle.channel_limits or {}).get("batch_size") or 25)
        batch_size = default_bs
    else:
        batch_size = int(batch_size)
    batch_size = max(1, min(batch_size, 30))

    base_url = (base_url or os.getenv("DEMO_ENGINE_BASE_URL", "http://localhost:3001")).rstrip("/")

    # Initialize RunLog
    run_log = RunLog(
        hustle_id=hustle.id,
        job_type="demo_factory",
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

    cancel_token = JobManager.acquire_single_flight(run_log.id)
    set_autopilot_running(True, run_id=run_log.id)

    trace_logs: List[str] = []

    def emit(text: str) -> None:
        trace_logs.append(text)
        if log_cb:
            try:
                log_cb(text)
            except Exception:
                pass

    try:
        # Ensure lead batches are cleanly assigned
        try:
            from app.agents import ensure_hustle_lead_batches
            ensure_hustle_lead_batches(db, hustle.id, force_rebatch=False)
        except Exception as batch_err:
            emit(f"[DEMO-FACTORY] Note: batch ensure notice: {batch_err}")

        # a) Query candidate leads for this hustle: STAGED leads or BUILD_FAILED / unrecorded leads requiring build retry
        q = db.query(Lead).filter(
            Lead.hustle_id == hustle.id,
            Lead.status.in_(["STAGED", "BUILD_FAILED"]),
            Lead.is_archived == False,
        )
        if not testing_mode and hasattr(Lead, "is_test"):
            q = q.filter((Lead.is_test == False) | (Lead.is_test == None))  # noqa: E711, E712

        all_staged = q.order_by(Lead.id.asc()).all()

        # Determine target batch_id
        target_batch_id: Optional[str] = batch_id
        if not target_batch_id:
            # Pick the earliest BATCH-XX that has STAGED / BUILD_FAILED leads
            for l in all_staged:
                bid = (l.custom_fields or {}).get("batch_id")
                if bid and bid.startswith("BATCH-"):
                    target_batch_id = bid
                    break

        # Filter staged leads to target_batch_id if determined, otherwise use all staged
        if target_batch_id:
            staged_leads = [
                l for l in all_staged
                if (l.custom_fields or {}).get("batch_id") == target_batch_id
            ][:batch_size]
        else:
            staged_leads = all_staged[:batch_size]

        emit(
            f"[DEMO-FACTORY] Starting batch demo build #{run_log.id} "
            f"(batch_id={target_batch_id or 'ALL'}, batch_size={batch_size}, testing_mode={testing_mode})..."
        )

        emit_pipeline_step(
            node_id="node-4",
            step_name="SCAFFOLD",
            status="RUNNING",
            clinic_name="Selecting staged leads for manufacturing...",
            metrics={"processed": 0, "total": len(staged_leads), "badge_text": f"Batch: {target_batch_id or 'ALL'}"},
            payload=[],
        )

        if not staged_leads:
            emit(f"[DEMO-FACTORY] Zero staged leads available in queue for batch {target_batch_id or 'ALL'}.")
            emit_pipeline_step(
                node_id="node-4",
                step_name="SCAFFOLD",
                status="SUCCESS",
                clinic_name="0 Staged Leads",
                metrics={"processed": 0, "total": 0, "badge_text": "Queue Empty"},
                payload=[],
            )
            remaining = DemoFactoryService.get_staged_count(db, hustle_id=hustle.id, testing_mode=testing_mode)
            run_log.status = "succeeded"
            run_log.finished_at = datetime.now(timezone.utc)
            db.commit()
            return {
                "status": "succeeded",
                "batch_id": target_batch_id,
                "batch_size": batch_size,
                "built_count": 0,
                "failed_count": 0,
                "remaining_staged_count": remaining,
                "built_leads": [],
                "failed_leads": [],
            }

        # Find stage 2 (package_ready)
        pkg_stage = (
            db.query(Stage).filter(Stage.hustle_id == hustle.id, Stage.slug == "package_ready").first()
        )
        stage_package_ready_id = pkg_stage.id if pkg_stage else 2

        # Immediately mark target batch leads as BUILDING so UI shows live status right away
        for lead in staged_leads:
            lead.status = "BUILDING"
            pkg_existing = (
                db.query(Package)
                .filter(Package.lead_id == lead.id)
                .order_by(Package.id.desc())
                .first()
            )
            if pkg_existing:
                pkg_existing.status = "building"
        db.commit()
        broadcast_sse("lead_updated", {"status": "BUILDING", "batch_id": target_batch_id})

        built_lead_objects: List[Lead] = []
        failed_leads: List[Dict[str, Any]] = []

        # b) For each staged lead:
        process_staged_leads(
                db=db,
                staged_leads=staged_leads,
                cancel_token=cancel_token,
                emit=emit,
                batch_id=batch_id,
                base_url=base_url,
                built_lead_objects=built_lead_objects,
                failed_leads=failed_leads,
                stage_package_ready_id=stage_package_ready_id,
                emit_pipeline_step=emit_pipeline_step,
                broadcast_sse=broadcast_sse,
            )

        new_lead_ids = [l.id for l in built_lead_objects]
        sync_verified_links_to_batch_json(
            db=db,
            base_url=base_url,
            log_cb=emit,
            only_lead_ids=new_lead_ids,
            cancel_check=lambda: cancel_token.is_cancelled,
            testing_mode=testing_mode,
        )

        record_walkthrough_batch(
            db=db,
            leads=built_lead_objects,
            base_url=base_url,
            log_cb=emit,
            testing_mode=testing_mode,
            cancel_check=lambda: cancel_token.is_cancelled,
            promote_to_ready=True,
        )

        # d) State Transition & Immediate Commit
        built_leads: List[Dict[str, Any]] = []
        for lead in built_lead_objects:
            pkg = (
                db.query(Package)
                .filter(Package.lead_id == lead.id)
                .order_by(Package.id.desc())
                .first()
            )
            video_path = pkg.video_file_path if pkg else None
            video_ok = bool(
                video_path
                and (
                    (os.path.exists(video_path) and os.path.getsize(video_path) > 1000)
                    or (testing_mode and video_path)
                )
            )

            if video_ok:
                lead.status = "DEMO_READY"
                lead.next_action = "Outreach via WhatsApp"
                c_fields = dict(lead.custom_fields or {})
                if "build_error" in c_fields:
                    del c_fields["build_error"]
                lead.custom_fields = c_fields
                if pkg:
                    pkg.status = "ready"
                db.commit()
                broadcast_sse("lead_updated", {"lead_id": lead.id, "status": "DEMO_READY", "pkg_status": "ready"})
                built_leads.append(
                    {
                        "id": lead.id,
                        "slug": lead.slug,
                        "name": lead.name,
                        "phone": lead.primary_phone,
                        "doctor_name": lead.doctor_name,
                        "locality": lead.locality,
                        "city": lead.city,
                        "status": lead.status,
                        "quality_score": pkg.quality_score if pkg else 0,
                        "demo_url": (pkg.asset_links or {}).get("choice_page") if pkg else None,
                        "video_path": pkg.video_file_path if pkg else None,
                    }
                )
                emit(f"[DEMO-READY] ✓ #{lead.id} '{lead.name}' -> DEMO_READY (/demo/{lead.slug})")
            else:
                lead.status = "BUILD_FAILED"
                c_fields = dict(lead.custom_fields or {})
                if not c_fields.get("build_error"):
                    c_fields["build_error"] = (
                        "Walkthrough video recording stopped"
                        if cancel_token.is_cancelled
                        else "Walkthrough video recording failed"
                    )
                lead.custom_fields = c_fields
                if pkg:
                    pkg.status = "video_pending" if cancel_token.is_cancelled else "failed"
                db.commit()
                broadcast_sse(
                    "lead_updated",
                    {"lead_id": lead.id, "status": "BUILD_FAILED", "pkg_status": pkg.status if pkg else "failed"},
                )
                failed_leads.append(
                    {
                        "id": lead.id,
                        "slug": lead.slug,
                        "name": lead.name,
                        "phone": lead.primary_phone,
                        "status": "BUILD_FAILED",
                        "reason": "Walkthrough video recording failed",
                    }
                )
                if not cancel_token.is_cancelled:
                    emit(f"[FAIL] Walkthrough recording failed for lead #{lead.id} ('{lead.name}')")

        # e) Return structured result
        remaining = DemoFactoryService.get_staged_count(db, hustle_id=hustle.id, testing_mode=testing_mode)
        run_status = "cancelled" if cancel_token.is_cancelled else "succeeded"

        run_log.status = run_status
        run_log.count_found = len(staged_leads)
        run_log.count_passed = len(built_leads)
        run_log.count_dropped = len(failed_leads)
        run_log.drop_reasons = {
            "_structured": {
                "batch_id": target_batch_id,
                "built_leads": built_leads,
                "failed_leads": failed_leads,
                "batch_size": batch_size,
                "built_count": len(built_leads),
                "failed_count": len(failed_leads),
                "remaining_staged_count": remaining,
            }
        }
        run_log.trace_logs = trace_logs
        run_log.finished_at = datetime.now(timezone.utc)
        db.commit()

        emit_pipeline_step(
            node_id="node-5",
            step_name="WALKTHROUGH",
            status="SUCCESS",
            clinic_name=f"{len(built_leads)} Demos Ready",
            metrics={
                "processed": len(built_leads),
                "total": len(staged_leads),
                "badge_text": f"✓ {len(built_leads)} Ready",
            },
            payload=built_leads[:15],
        )

        broadcast_sse(
            "autopilot_build_batch_completed",
            {
                "run_id": run_log.id,
                "built_count": len(built_leads),
                "failed_count": len(failed_leads),
                "remaining_staged_count": remaining,
            },
        )

        return {
            "status": run_status,
            "batch_id": target_batch_id,
            "batch_size": batch_size,
            "built_count": len(built_leads),
            "failed_count": len(failed_leads),
            "remaining_staged_count": remaining,
            "built_leads": built_leads,
            "failed_leads": failed_leads,
        }

    except Exception as e:
        db.rollback()
        run_log.status = "failed"
        run_log.errors = [str(e)]
        run_log.finished_at = datetime.now(timezone.utc)
        db.commit()
        emit(f"[FAIL] Demo Factory error: {e}")
        raise
    finally:
        set_autopilot_running(False, run_id=run_log.id)
        JobManager.release_single_flight(run_log.id)

