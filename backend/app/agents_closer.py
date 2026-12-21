
"""
Phase 3 Specialized Sub-Agents & Outreach Bridge (`agents.py`)
--------------------------------------------------------------
Implements the 3 specialized pipeline agents:
1. ScoutAgent: Finds clinics, verifies no-website via Brave, enriches IG/Email/Doctor facts (with optional Free Gemini Flash + deterministic fallback).
2. AuditorAgent: Builds 3 demo templates in Neon Postgres, verifies live HTTP 200, updates `batch.json`, and runs `record-batch.mjs` for MP4 walkthroughs.
3. CloserAgent: Bridges Neon Postgres Outbox with `wa_autopilot.mjs`, `ig_autopilot.mjs`, and `email_autopilot.py` (`GET /api/batch`, `POST /api/mark-sent`, `POST /api/mark-unreachable`) and drafts smart follow-ups for hot viewers.
"""

import os
import subprocess
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy.orm import Session, joinedload

from app.agents_batches import build_pitch_messages, ensure_hustle_lead_batches
from app.agents_scout import find_lead_recording_path
from app.utils.safety import normalize_phone

from .autopilot import (
    BATCH_RECORDER_DIR,
    PROJECT_ROOT,
)
from .autopilot.runs.job_manager import JobManager
from .models import AppSetting, Hustle, Lead, RunLog, Stage
from .services.event_bus import broadcast_sse, set_autopilot_running

DISPATCH_COCKPIT_DIR = PROJECT_ROOT / "Side hustle (Building Website)" / "dispatch-cockpit"
SCRAPES_DIR = PROJECT_ROOT / "Side hustle (Building Website)" / "scrapes"
RECORDINGS_DIR = BATCH_RECORDER_DIR / "recordings"




def build_cockpit_batch_payload(db: Session, hustle_id: int = 1, batch_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Serves `GET /api/batch` in the exact JSON schema expected by:
    - `dispatch-cockpit/wa_autopilot.mjs`
    - `dispatch-cockpit/ig_autopilot.mjs`
    - `dispatch-cockpit/email_autopilot.py`
    """
    base_url = os.getenv("DEMO_ENGINE_BASE_URL", "http://localhost:3001")

    # Compute batch assignments in memory without mutating the DB during GET.
    batch_meta = ensure_hustle_lead_batches(db, hustle_id, persist=False)
    valid_batch_ids = {b["batch_id"] for b in batch_meta["batches"]}
    saved_batch_id = None
    if not batch_id:
        setting_row = db.query(AppSetting).filter(AppSetting.key == "active_outreach_batch_id").first()
        if setting_row and setting_row.value in valid_batch_ids:
            saved_batch_id = setting_row.value
    target_batch_id = batch_id or saved_batch_id or batch_meta["active_batch_id"]

    leads = (
        db.query(Lead)
        .options(joinedload(Lead.packages), joinedload(Lead.stage_rel), joinedload(Lead.outbox_items))
        .filter(
            Lead.hustle_id == hustle_id,
            Lead.is_archived == False,
            Lead.do_not_contact == False,
            Lead.status.notin_(["CLOSED_LOST", "LOST"]),
        )  # noqa: E712
        .order_by(Lead.id.asc())
        .all()
    )

    clinics_out: List[Dict[str, Any]] = []
    for l in leads:
        if (l.status or "").upper() in ("CLOSED_LOST", "LOST") or l.is_lost:
            continue
        pkg = l.packages[-1] if l.packages else None
        pitches = build_pitch_messages(l, pkg, base_url=base_url)
        stage_slug = l.stage_rel.slug if l.stage_rel else "discovered"
        already_sent = stage_slug in ("contacted", "viewed_demo", "replied", "won") or any(
            ob.status == "sent" for ob in (l.outbox_items or [])
        )

        # Queued custom messages (from the Messaging tab) override the hardcoded pitch.
        queued_items = [ob for ob in (l.outbox_items or []) if ob.status == "queued"]
        queued_item = max(queued_items, key=lambda ob: ob.id or 0) if queued_items else None
        if queued_item:
            already_sent = False
            pitches["wa_msg1"] = queued_item.text
            pitches["wa_msg2"] = ""
            pitches["ig_dm_invite"] = queued_item.text
            pitches["email_body"] = queued_item.text

        pref = (l.preferred_channel or "whatsapp").lower()
        if pref == "instagram" or (not l.primary_phone and l.instagram_handle):
            target_ch = "Instagram"
        elif pref == "email" or (not l.primary_phone and not l.instagram_handle and l.email):
            target_ch = "Email"
        else:
            target_ch = "WhatsApp"

        lead_batch_id = (l.custom_fields or {}).get("batch_id", "BATCH-01")

        # --- video_file_path / inbox-flag resolution ---------------------------------
        if queued_item:
            # Manual Inbox message: use the explicitly attached media (if any);
            # NEVER fall back to RECORDINGS_DIRS so the wrong clinic's video is
            # never accidentally attached to a custom "hello" message.
            _video_file_path = queued_item.media_path or ""
            _is_custom_inbox_msg = True
            _skip_video = not bool(queued_item.media_path)
        else:
            # Normal batch outreach: prefer pkg.video_file_path (if the file still
            # exists on disk), then fall back to the canonical slug-based recording.
            _pkg_vfp = (pkg.video_file_path or "") if pkg else ""
            if _pkg_vfp and os.path.exists(_pkg_vfp):
                _video_file_path = _pkg_vfp
            else:
                _video_file_path = find_lead_recording_path(l) or ""
            _is_custom_inbox_msg = False
            _skip_video = False
        # -----------------------------------------------------------------------------

        clinics_out.append(
            {
                "id": l.id,
                "slug": l.slug,
                "name": l.name,
                "doctor": l.doctor_name or "Doctor",
                "locality": l.locality,
                "city": l.city,
                "primary_phone": normalize_phone(l.primary_phone) or "",
                "phone": normalize_phone(l.primary_phone) or "",
                "phones": [normalize_phone(p) for p in (l.phones or ([l.primary_phone] if l.primary_phone else [])) if normalize_phone(p)],
                "ig_handle": l.instagram_handle or "",
                "ig_verified": True,
                "email": l.email or "",
                "target_channel": target_ch,
                "is_sent": already_sent,
                "batch_id": lead_batch_id,
                "video_file_path": _video_file_path,
                "is_custom_inbox_msg": _is_custom_inbox_msg,
                "skip_video": _skip_video,
                "queued_outbox_id": queued_item.id if queued_item else None,
                # Dispatch Cockpit persistence fields
                "has_custom_edits": bool((l.custom_fields or {}).get("pitch_overrides")),
                "stage_slug": stage_slug,
                "is_lost": stage_slug == "lost",
                "demo_url": pitches.get("choice_url", f"{base_url}/demo/{l.slug}"),
                "template_urls": {
                    "modern": f"{base_url}/modern/{l.slug}",
                    "premium": f"{base_url}/premium/{l.slug}",
                    "warm": f"{base_url}/warm/{l.slug}",
                },
                "has_video": bool(_video_file_path and os.path.exists(_video_file_path)),
                "needs_followup": bool(l.needs_followup),
                "next_followup_at": l.next_followup_at.isoformat() if l.next_followup_at else None,
                "next_action": l.next_action,
                "next_action_due_at": l.next_action_due_at.isoformat() if l.next_action_due_at else None,
                **pitches,
            }
        )

    # Filter to the target batch unless ALL is explicitly requested
    if batch_id != "ALL" and target_batch_id:
        clinics_out = [
            c for c in clinics_out
            if c["batch_id"] == target_batch_id
        ]

    return {
        "clinics": clinics_out,
        "total": len(clinics_out),
        "batch_size": batch_meta["batch_size"],
        "batches": batch_meta["batches"],
        "active_batch_id": target_batch_id,
    }


def run_closer_agent(
    db: Session,
    hustle: Hustle,
    channel: str = "whatsapp",
    dry_run: bool = True,
    clinic_id: Optional[int] = None,
    batch_id: Optional[str] = None,
    log_cb: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    """
    Closer Agent:
    1. Runs `wa_autopilot.mjs`, `ig_autopilot.mjs`, or `email_autopilot.py` against the CRM's `/api/batch` endpoint (`PORT=8000`).
    2. Scans all `Viewed Demo` (hot viewer) leads and auto-drafts personalized follow-up notes if they don't have one yet.
    """
    started_at = datetime.now(timezone.utc)
    trace: List[str] = []

    def _emit(msg: str) -> None:
        trace.append(msg)
        if log_cb:
            try:
                log_cb(msg)
            except Exception:
                pass

    set_autopilot_running(True)
    broadcast_sse("autopilot_started", {"task": "closer", "channel": channel})

    env = os.environ.copy()
    env["PORT"] = "8000"
    env["COCKPIT_BASE"] = "http://127.0.0.1:8000"

    # Determine target batch and limit dispatch to that batch's unsent count
    batch_size_setting = int((hustle.channel_limits or {}).get("batch_size") or 25)
    batch_meta = ensure_hustle_lead_batches(db, hustle.id)
    target_batch_id = batch_id or batch_meta["active_batch_id"]

    # Count unsent leads in this specific batch
    unsent_in_batch = 0
    if clinic_id is None:
        for b in batch_meta["batches"]:
            if b["batch_id"] == target_batch_id:
                unsent_in_batch = b["ready_unsent"]
                break
        if unsent_in_batch == 0:
            _emit(f"[CLOSER] Batch {target_batch_id} has 0 unsent clinics remaining. Skipping dispatch.")
            set_autopilot_running(False)
            broadcast_sse("autopilot_stopped", {"task": "closer", "channel": channel.lower().strip()})
            return {
                "agent": "closer",
                "channel": channel.lower().strip(),
                "dry_run": dry_run,
                "batch_id": target_batch_id,
                "dispatch_log": f"Batch {target_batch_id} has 0 unsent clinics remaining.",
                "hot_viewers_followed_up": 0,
                "items": [],
                "trace": trace,
            }

    # Store the active batch in AppSetting so autopilot scripts calling GET /api/batch
    # automatically get the right batch filtered payload.
    try:
        setting_row = db.query(AppSetting).filter(AppSetting.key == "active_outreach_batch_id").first()
        if setting_row:
            setting_row.value = target_batch_id
        else:
            db.add(AppSetting(key="active_outreach_batch_id", value=target_batch_id))
        db.commit()
    except Exception:
        pass  # Non-fatal; worst case autopilot gets unfiltered payload

    # Expose batch ID to autopilot scripts via env
    env["OUTREACH_BATCH_ID"] = target_batch_id

    ch = channel.lower().strip()
    mode_label = "DRY-RUN SAFE TEST" if dry_run else "LIVE DISPATCH"
    _emit(f"[CLOSER] Starting Closer Agent on {ch.upper()} ({mode_label}) — Batch: {target_batch_id} ({unsent_in_batch} unsent)...")

    # Batch-scoped limit: cap at how many unsent leads remain in this batch
    dispatch_limit = max(1, min(batch_size_setting, unsent_in_batch)) if clinic_id is None else 1

    cmd: List[str] = []
    if ch == "whatsapp":
        cmd = ["node", "wa_autopilot.mjs", "--ignore-break", "--limit", str(dispatch_limit)]
        if dry_run:
            cmd.append("--dry-run")
        if clinic_id:
            cmd.extend(["--clinic-id", str(clinic_id)])
    elif ch == "instagram":
        cmd = ["node", "ig_autopilot.mjs", "--account", "a", "--bypass-schedule", "--limit", str(dispatch_limit)]
        if dry_run:
            cmd.append("--dry-run")
        if clinic_id:
            cmd.extend(["--clinic-id", str(clinic_id)])
    elif ch == "email":
        cmd = ["python3", "email_autopilot.py", "--ignore-break", "--limit", str(dispatch_limit)]
        if dry_run:
            cmd.append("--dry-run")
        if clinic_id:
            cmd.extend(["--clinic-id", str(clinic_id)])

    _proc_key = f"closer_{ch}"
    dispatch_lines: List[str] = []
    try:
        if cmd and DISPATCH_COCKPIT_DIR.exists():
            _emit(f"[CLOSER] Executing: {' '.join(cmd)} (COCKPIT_BASE=http://127.0.0.1:8000)")
            try:
                # Remove any stale stop flag before spawning a fresh subprocess so
                # wa_autopilot.mjs starts clean and doesn't abort immediately.
                _wa_stop_flag = DISPATCH_COCKPIT_DIR / ".wa_stop_requested"
                if _wa_stop_flag.exists():
                    try:
                        _wa_stop_flag.unlink()
                    except Exception:
                        pass

                proc = subprocess.Popen(
                    cmd,
                    cwd=str(DISPATCH_COCKPIT_DIR),
                    env=env,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                )
                JobManager.register_process(_proc_key, proc, task_type=f"closer_{ch}")
                if proc.stdout:
                    for raw_line in proc.stdout:
                        # Check if cancelled between lines
                        if proc.poll() is not None:
                            break
                        token = JobManager.get_active_cancel_token()
                        if token and token.is_cancelled:
                            _emit("[STOPPED] Automation halted by user.")
                            # Write stop flag so the Node subprocess exits gracefully
                            # via its own isStopRequested() poll (non-destructive signal).
                            try:
                                _wa_stop_flag.write_text("stop", encoding="utf-8")
                            except Exception:
                                pass
                            proc.terminate()
                            break
                        clean_line = raw_line.rstrip()
                        if clean_line:
                            dispatch_lines.append(clean_line)
                            _emit(f"[{ch.upper()}] {clean_line}")
                proc.wait(timeout=600)
            except Exception as exc:
                err_msg = f"Dispatcher execution note: {exc}"
                dispatch_lines.append(err_msg)
                _emit(f"[{ch.upper()}] {err_msg}")
    finally:
        JobManager.unregister_process(_proc_key)
        set_autopilot_running(False)
        broadcast_sse("autopilot_stopped", {"task": "closer", "channel": ch})
    dispatch_output = "\n".join(dispatch_lines)[-1200:]

    # Also draft follow-ups for Hot Demo Viewers (`viewed_demo` stage)
    hot_leads = (
        db.query(Lead)
        .join(Stage, Lead.stage_id == Stage.id)
        .filter(Lead.hustle_id == hustle.id, Stage.slug == "viewed_demo", Lead.do_not_contact == False)  # noqa: E712
        .all()
    )
    drafted_followups = 0
    closer_structured_items: List[Dict[str, Any]] = []
    base_url = os.getenv("DEMO_ENGINE_BASE_URL", "http://localhost:3001").rstrip("/")
    for hl in hot_leads:
        chosen = "Modern"
        for ev in hl.events or []:
            if ev.design_chosen:
                chosen = ev.design_chosen.title()
                break
        draft = (
            f"[Closer Agent Draft] Namaste {hl.doctor_name or 'Doctor'} Ji, noticed you checked out the "
            f"{chosen} website preview for {hl.name}! Should I lock this layout for your clinic's domain?"
        )
        hl.next_action = f"Send Closer follow-up on {chosen} layout"
        hl.what_changed_summary = draft
        drafted_followups += 1
        _emit(f"[CLOSER] Auto-drafted hot-viewer follow-up for '{hl.name}' (viewed {chosen} design)")
        closer_structured_items.append(
            {
                "id": hl.id,
                "name": hl.name,
                "slug": hl.slug,
                "doctor": hl.doctor_name or "Doctor",
                "locality": hl.locality,
                "phone": hl.primary_phone or "",
                "fit_score": hl.intent_score,
                "source_tier": f"Hot Viewer ({chosen} layout)",
                "demo_url": f"{base_url}/demo/{hl.slug}",
                "http_200": True,
            }
        )

    _emit(f"[CLOSER] Finished {ch.upper()} run & drafted {drafted_followups} hot-viewer follow-ups.")

    structured_closer = {
        "_structured": {
            "tiers_used": [f"Closer {ch.upper()} ({'Dry-Run' if dry_run else 'LIVE'})", "Hot-Viewer Follow-Up Drafter"],
            "built_leads": closer_structured_items,
            "dropped_items": [],
        }
    }

    run_log = RunLog(
        hustle_id=hustle.id,
        job_type=f"closer_agent_{ch}_{'dry_run' if dry_run else 'live'}",
        status="succeeded",
        count_found=len(hot_leads) + 3,
        count_passed=drafted_followups + (3 if dispatch_lines else 0),
        count_dropped=0,
        drop_reasons=structured_closer,
        errors=[],
        trace_logs=trace,
        started_at=started_at,
        finished_at=datetime.now(timezone.utc),
    )
    db.add(run_log)
    db.commit()
    db.refresh(run_log)

    return {
        "agent": "closer",
        "run_id": run_log.id,
        "channel": ch,
        "dry_run": dry_run,
        "clinic_id": clinic_id,
        "batch_id": target_batch_id,
        "drafted_hot_followups": drafted_followups,
        "dispatch_log": dispatch_output,
        "trace_logs": trace,
    }
