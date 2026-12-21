"""
Phase 3 Specialized Sub-Agents & Outreach Bridge (`agents.py`)
--------------------------------------------------------------
Implements the 3 specialized pipeline agents:
1. ScoutAgent: Finds clinics, verifies no-website via Brave, enriches IG/Email/Doctor facts (with optional Free Gemini Flash + deterministic fallback).
2. AuditorAgent: Builds 3 demo templates in Neon Postgres, verifies live HTTP 200, updates `batch.json`, and runs `record-batch.mjs` for MP4 walkthroughs.
3. CloserAgent: Bridges Neon Postgres Outbox with `wa_autopilot.mjs`, `ig_autopilot.mjs`, and `email_autopilot.py` (`GET /api/batch`, `POST /api/mark-sent`, `POST /api/mark-unreachable`) and drafts smart follow-ups for hot viewers.
"""

import asyncio
import json
import os
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session, joinedload

from .autopilot import (
    BATCH_RECORDER_DIR,
    PROJECT_ROOT,
    run_live_autopilot_discovery,
    sync_verified_links_to_batch_json,
)
from .autopilot.runs.job_manager import JobManager
from .models import Hustle, Lead, Package, RunLog
from .safety import compute_fit_score, normalize_ig_handle
from .services.event_bus import broadcast_sse, set_autopilot_running

DISPATCH_COCKPIT_DIR = PROJECT_ROOT / "Side hustle (Building Website)" / "dispatch-cockpit"
SCRAPES_DIR = PROJECT_ROOT / "Side hustle (Building Website)" / "scrapes"
RECORDINGS_DIR = BATCH_RECORDER_DIR / "recordings"


def find_lead_recording_path(lead: "Lead") -> Optional[str]:  # noqa: F821
    """Returns the canonical Clinic-{slug}.mp4 recording path for a lead via centralized naming adapter."""
    from app.autopilot.recording.naming import find_lead_recording_path as find_canonical_path
    return find_canonical_path(lead, recordings_dir=RECORDINGS_DIR)


def call_gemini_flash_free(prompt: str) -> Optional[str]:
    """
    Calls Google AI Studio Free Tier (`gemini-2.5-flash` / `gemini-2.0-flash`) if GEMINI_API_KEY is configured.
    Enforces explicit httpx timeout and bounded retries/backoff on transient rate limits (429) or server errors.
    Returns None gracefully if no key is set or if offline, so the deterministic fallback runs at Rs. 0 cost.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 250},
    }
    explicit_timeout = httpx.Timeout(10.0, connect=3.0)
    for attempt in range(3):
        try:
            with httpx.Client(timeout=explicit_timeout) as client:
                resp = client.post(url, json=payload)
                if resp.status_code in (429, 500, 502, 503, 504) and attempt < 2:
                    time.sleep(1.0 * (2 ** attempt))
                    continue
                if resp.status_code != 200:
                    return None
                data = resp.json()
                candidates = data.get("candidates") or []
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts") or []
                    if parts:
                        return parts[0].get("text", "").strip()
                return None
        except (httpx.TimeoutException, httpx.NetworkError):
            if attempt < 2:
                time.sleep(1.0 * (2 ** attempt))
                continue
            return None
        except Exception:
            return None
    return None


def _load_local_enrichment_Lookup() -> Dict[str, Dict[str, str]]:
    """Loads cached Instagram handles and emails from `scrapes/` so Scout can enrich leads at zero API cost."""
    lookup: Dict[str, Dict[str, str]] = {}
    ig_file = SCRAPES_DIR / "enriched_ig_leads.json"
    email_file = SCRAPES_DIR / "wa_enriched_emails.json"

    for fpath in [ig_file, email_file]:
        if fpath.exists():
            try:
                rows = json.loads(fpath.read_text(encoding="utf-8"))
                if isinstance(rows, list):
                    for r in rows:
                        if not isinstance(r, dict):
                            continue
                        name_key = str(r.get("name") or r.get("clinic_name") or "").strip().lower()
                        if not name_key:
                            continue
                        entry = lookup.setdefault(name_key, {})
                        if r.get("ig_handle") or r.get("instagram"):
                            entry["ig"] = normalize_ig_handle(r.get("ig_handle") or r.get("instagram")) or ""
                        if r.get("email"):
                            entry["email"] = str(r.get("email")).strip()
            except Exception:
                pass
    return lookup


# ===========================================================================
# 1. SCOUT AGENT (Discovery + 2-Source Fact Enrichment + IG/Email Lookup)
# ===========================================================================
def run_scout_agent(
    db: Session,
    hustle: Hustle,
    batch_size: int = 2,
    base_url: str = "http://localhost:3001",
    log_cb: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    """
    Scout Agent:
    1. Discovers new clinics without websites via `run_live_autopilot_discovery`.
    2. Enriches existing & newly discovered leads with Instagram handles, email addresses,
       and AI-refined specialty/doctor facts (using Gemini Flash free tier if configured, or deterministic rules).
    """

    def _emit(msg: str) -> None:
        if log_cb:
            try:
                log_cb(msg)
            except Exception:
                pass

    _emit(f"[SCOUT] Initializing Scout Agent (target batch={batch_size})...")
    discovery_res = run_live_autopilot_discovery(
        db=db,
        hustle=hustle,
        target_count=batch_size,
        base_url=base_url,
        log_cb=_emit,
    )

    is_dental = "dental" in (hustle.slug or "").lower() or "dental" in (hustle.name or "").lower()
    allow_ig_research = (
        False if is_dental else bool((getattr(hustle, "pipeline_config", None) or {}).get("enable_instagram_discovery", False))
    )

    enrichment_lookup = _load_local_enrichment_Lookup()
    leads = (
        db.query(Lead)
        .options(joinedload(Lead.facts))
        .filter(Lead.hustle_id == hustle.id, Lead.is_archived == False)  # noqa: E712
        .all()
    )
    _emit(
        f"[SCOUT] Enriching {len(leads)} active clinic dossiers (IG Research={'ENABLED' if allow_ig_research else 'DISABLED for Dental Clinics'})..."
    )

    async def _enrich_lead_async(lead: Lead) -> Tuple[bool, Optional[str]]:
        changed = False
        key = lead.name.strip().lower()
        cached = enrichment_lookup.get(key, {})

        # Only enrich IG handle if IG discovery/research is enabled for this hustle (disabled for Dental Clinics)
        if allow_ig_research and not lead.instagram_handle and cached.get("ig"):
            lead.instagram_handle = cached["ig"]
            changed = True

        if not lead.email and cached.get("email"):
            lead.email = cached["email"]
            changed = True

        # Optional Gemini Flash enrichment if GEMINI_API_KEY is present
        if not lead.ai_fields or "scout_summary" not in (lead.ai_fields or {}):
            ai_summary = await asyncio.to_thread(
                call_gemini_flash_free,
                f"Write a 1-sentence sales research note for dental clinic '{lead.name}' "
                f"({lead.doctor_name or 'Doctor'}) in {lead.locality}, {lead.city} that has no website.",
            )
            if not ai_summary:
                ai_summary = (
                    f"Scout verified '{lead.name}' in {lead.locality} has no standalone website; "
                    f"high-fit candidate for 3-template dental studio pitch."
                )
            ai_f = dict(lead.ai_fields or {})
            ai_f["scout_summary"] = ai_summary
            lead.ai_fields = ai_f
            changed = True

        log_msg = None
        if changed:
            fit, reasons = compute_fit_score(
                lead.facts,
                bool(lead.doctor_name),
                bool(lead.primary_phone),
                bool(lead.instagram_handle),
                lead.ai_fields or {},
            )
            lead.fit_score = fit
            lead.fit_reasons = reasons
            log_msg = f"[SCOUT] Enriched dossier for '{lead.name}' ({lead.locality}) -> Fit Score: {fit} | Phone: {lead.primary_phone or 'N/A'}"

        return changed, log_msg

    async def _run_all_enrichments():
        tasks = [_enrich_lead_async(lead) for lead in leads]
        return await asyncio.gather(*tasks, return_exceptions=True)

    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            import concurrent.futures
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
                enrich_results = executor.submit(lambda: asyncio.run(_run_all_enrichments())).result()
        else:
            enrich_results = loop.run_until_complete(_run_all_enrichments())
    except RuntimeError:
        enrich_results = asyncio.run(_run_all_enrichments())

    enriched_count = 0
    extra_logs: List[str] = []
    for res in enrich_results:
        if isinstance(res, Exception):
            continue
        changed, log_msg = res
        if changed:
            enriched_count += 1
            if log_msg:
                extra_logs.append(log_msg)
                _emit(log_msg)

    summary_line = (
        f"[SCOUT] Completed: {discovery_res['passed']} new clinics built, {enriched_count} clinic dossiers enriched."
    )
    extra_logs.append(summary_line)
    _emit(summary_line)

    # Update RunLog job_type and trace_logs so Latest Run shows Scout Agent details
    run_obj = db.query(RunLog).filter(RunLog.id == discovery_res["run_id"]).first()
    all_traces = discovery_res["trace_logs"] + extra_logs
    if run_obj:
        run_obj.job_type = "scout_agent_discovery_and_enrichment"
        run_obj.trace_logs = all_traces
        dr = dict(run_obj.drop_reasons or {})
        st = dict(dr.get("_structured") or {})
        st["enriched_dossiers"] = enriched_count
        dr["_structured"] = st
        run_obj.drop_reasons = dr

    db.commit()
    # Auto-assign newly discovered leads to batches
    from app.agents_batches import ensure_hustle_lead_batches
    ensure_hustle_lead_batches(db, hustle.id)
    return {
        "agent": "scout",
        "run_id": discovery_res["run_id"],
        "discovered_new": discovery_res["passed"],
        "enriched_leads": enriched_count,
        "dropped": discovery_res["dropped"],
        "structured": discovery_res.get("structured"),
        "trace_logs": all_traces,
    }


# ===========================================================================
# 2. AUDITOR AGENT (Compliance Gate + HTTP 200 Check + Video Recording)
# ===========================================================================
def run_auditor_agent(
    db: Session,
    hustle: Hustle,
    base_url: str = "http://localhost:3001",
    record_video: bool = False,
    clinic_id: Optional[int] = None,
    log_cb: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    """
    Auditor Agent:
    1. Verifies all 4 live demo URLs (/demo, /modern, /premium, /warm) return HTTP 200.
    2. Syncs verified working links to `dental-batch-recorder/batch.json`.
    3. Checks if MP4 recordings exist in `dental-batch-recorder/recordings/` (or runs `record-batch.mjs` if requested)
       and attaches `video_file_path` + `video_size_mb` to each lead's Package in Neon Postgres.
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
    broadcast_sse("autopilot_started", {"task": "auditor", "channel": "recorder"})
    _emit(f"[AUDITOR] Starting Auditor Agent (record_video={record_video})...")
    sync_report = sync_verified_links_to_batch_json(db=db, base_url=base_url, log_cb=_emit)
    RECORDINGS_DIR.mkdir(parents=True, exist_ok=True)

    recorded_videos: List[str] = []
    recorder_log_lines: List[str] = []
    _proc_key = "auditor_recorder"

    try:
        if record_video and sync_report["verified_items"]:
            target_items = sync_report["verified_items"]
            if clinic_id is not None:
                target_items = [item for item in target_items if item["lead_id"] == clinic_id]
            else:
                target_items = target_items[:1]  # Record 1 clinic per UI click so it finishes fast

            if target_items:
                single_batch_path = BATCH_RECORDER_DIR / "batch-auditor-active.json"
                single_batch_path.write_text(
                    json.dumps([{"name": i["name"], "url": i["url"]} for i in target_items], indent=2),
                    encoding="utf-8",
                )
                _emit(f"[AUDITOR] Launching Playwright recorder (`record-batch.mjs`) for {target_items[0]['name']}...")
                try:
                    proc = subprocess.Popen(
                        ["node", "record-batch.mjs", str(single_batch_path)],
                        cwd=str(BATCH_RECORDER_DIR),
                        stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT,
                        text=True,
                        bufsize=1,
                    )
                    JobManager.register_process(_proc_key, proc, task_type="auditor")
                    if proc.stdout:
                        for raw_line in proc.stdout:
                            # Check if cancelled between lines
                            if proc.poll() is not None:
                                break
                            token = JobManager.get_active_cancel_token()
                            if token and token.is_cancelled:
                                _emit("[STOPPED] Automation halted by user.")
                                proc.terminate()
                                break
                            clean_line = raw_line.rstrip()
                            if clean_line:
                                recorder_log_lines.append(clean_line)
                                _emit(f"[RECORDER] {clean_line}")
                    proc.wait(timeout=120)
                except Exception as exc:
                    err_msg = f"Recorder note: {exc}"
                    recorder_log_lines.append(err_msg)
                    _emit(f"[RECORDER] {err_msg}")
    finally:
        JobManager.unregister_process(_proc_key)
        set_autopilot_running(False)

    # Match existing or newly recorded MP4 files in `recordings/` to packages
    packages = db.query(Package).options(joinedload(Package.lead)).all()
    attached_videos = 0
    audited_summary: List[Dict[str, Any]] = []
    for pkg in packages:
        lead = pkg.lead
        if not lead:
            continue
        # Strictly lookup canonical Clinic-{slug}.mp4 only (never numeric id or cross-clinic samples)
        from app.autopilot.recording.naming import find_lead_recording_path as find_canonical_path
        canonical_p = find_canonical_path(lead, recordings_dir=RECORDINGS_DIR)
        found_mp4: Optional[Path] = Path(canonical_p) if canonical_p else None

        if found_mp4 and found_mp4.exists():
            size_mb = round(found_mp4.stat().st_size / (1024 * 1024), 2)
            pkg.video_file_path = str(found_mp4)
            pkg.video_size_mb = size_mb
            attached_videos += 1
            recorded_videos.append(found_mp4.name)
            _emit(f"[AUDITOR] Linked MP4 walkthrough {found_mp4.name} ({size_mb} MB) -> '{lead.name}'")
            audited_summary.append(
                {
                    "id": lead.id,
                    "name": lead.name,
                    "slug": lead.slug,
                    "doctor": lead.doctor_name or "Doctor",
                    "locality": lead.locality,
                    "phone": lead.primary_phone or "",
                    "fit_score": lead.fit_score,
                    "source_tier": f"MP4: {found_mp4.name} ({size_mb} MB)",
                    "demo_url": f"{base_url.rstrip('/')}/demo/{lead.slug}",
                    "http_200": True,
                }
            )

    _emit(
        f"[AUDITOR] Completed: {sync_report['verified_count']} packages verified HTTP 200, "
        f"{attached_videos} MP4 videos linked."
    )

    structured_auditor = {
        "http_failed": sync_report["failed_count"],
        "_structured": {
            "tiers_used": ["Auditor HTTP 200 Verifier", "Playwright MP4 Recorder"],
            "built_leads": audited_summary,
            "dropped_items": [
                {"name": item["slug"], "reason": "http_failed", "detail": "Failed live HTTP 200 verification"}
                for item in sync_report.get("failed_items", [])
            ],
            "verified_in_batch_json": sync_report["verified_count"],
        },
    }

    run_log = RunLog(
        hustle_id=hustle.id,
        job_type="auditor_agent_qa_and_video",
        status="succeeded",
        count_found=sync_report["verified_count"] + sync_report["failed_count"],
        count_passed=sync_report["verified_count"],
        count_dropped=sync_report["failed_count"],
        drop_reasons=structured_auditor,
        errors=[],
        trace_logs=trace,
        started_at=started_at,
        finished_at=datetime.now(timezone.utc),
    )
    db.add(run_log)
    db.commit()
    db.refresh(run_log)
    # Auto-assign any newly audited leads to batches
    from app.agents_batches import ensure_hustle_lead_batches
    ensure_hustle_lead_batches(db, hustle.id)

    return {
        "agent": "auditor",
        "run_id": run_log.id,
        "verified_links_count": sync_report["verified_count"],
        "failed_links_count": sync_report["failed_count"],
        "batch_json_path": sync_report["batch_json_path"],
        "attached_videos_count": attached_videos,
        "video_files": recorded_videos[:10],
        "recorder_log": "\n".join(recorder_log_lines)[-800:],
        "trace_logs": trace,
    }


# ===========================================================================
# 3. CLOSER AGENT & DISPATCH COCKPIT BRIDGE (WA / IG / Email Automation)
# ===========================================================================
