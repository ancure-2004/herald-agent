import csv
import io
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import NotFoundError, UnprocessableEntityError
from app.models.entities import (
    Lead,
    Message,
    Objection,
    Stage,
)
from app.repositories.lead_repo import LeadRepository
from app.services.cache_manager import get_cache_manager
from app.services.event_bus import emit_terminal_log
from app.utils.safety import (
    parse_promises_and_snoozes,
)

# ---------------------------------------------------------------------------
# Item 13: Stage / Status Single Source of Truth
# ---------------------------------------------------------------------------
# The Lead model carries BOTH a stage_id (FK to stages table, the full pipeline
# position) and a denormalized status string (used by the frontend smart views
# and the outbox safety guard).  Historically these were updated independently,
# leading to drift (e.g. stage='viewed_demo' but status still 'STAGED').
#
# Rule:
#   stage.slug           → lead.status
#   -----------------------  --------------------
#   staged / queued          STAGED
#   contacted                CONTACTED
#   viewed_demo              INTERESTED
#   package_ready            PACKAGE_READY
#   negotiating              NEGOTIATING
#   closed_won / won         WON
#   closed_lost / lost       LOST
#   do_not_contact / dnc     DNC
#   (anything else)          STAGED (safe default)
#
# ALWAYS call sync_lead_stage_and_status() when mutating lead.stage_id so that
# lead.status is never stale.  Do NOT call db.commit() inside this helper —
# the caller owns the transaction.
# ---------------------------------------------------------------------------

_STAGE_SLUG_TO_STATUS: dict = {
    "staged": "STAGED",
    "queued": "STAGED",
    "package_ready": "PACKAGE_READY",
    "contacted": "CONTACTED",
    "viewed_demo": "INTERESTED",
    "negotiating": "NEGOTIATING",
    "closed_won": "WON",
    "won": "WON",
    "closed_lost": "LOST",
    "lost": "LOST",
    "do_not_contact": "DNC",
    "dnc": "DNC",
}



def export_csv(db: Session, hustle_id: Optional[int] = None) -> io.StringIO:
    q = db.query(Lead).options(joinedload(Lead.stage_rel))
    if hustle_id is not None:
        q = q.filter(Lead.hustle_id == hustle_id)
    leads = q.order_by(Lead.id).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "ID",
            "Slug",
            "Name",
            "Doctor Name",
            "Locality",
            "City",
            "Stage",
            "Fit Score",
            "Intent Score",
            "Primary Phone",
            "Instagram",
            "Next Action",
            "Next Action Due",
            "Is Archived",
            "Do Not Contact",
        ]
    )
    for l in leads:
        writer.writerow(
            [
                l.id,
                l.slug,
                l.name,
                l.doctor_name,
                l.locality,
                l.city,
                l.stage_rel.name if l.stage_rel else "",
                l.fit_score,
                l.intent_score,
                l.primary_phone,
                l.instagram_handle,
                l.next_action,
                l.next_action_due_at.isoformat() if l.next_action_due_at else "",
                l.is_archived,
                l.do_not_contact,
            ]
        )
    output.seek(0)
    return output

def get_reply_copilot(db: Session, lead_id: int) -> Dict[str, Any]:
    cache = get_cache_manager()
    cache_key = f"leads:reply_copilot:{lead_id}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    from app.services.lead_service import LeadService

    lead = LeadService.get_lead(db, lead_id)
    preferred_design = "Modern"
    for e in lead.events:
        if e.design_chosen:
            preferred_design = e.design_chosen.title()
            break

    doctor = lead.doctor_name or "Doctor"
    clinic = lead.name
    followup_day = (datetime.now(timezone.utc) + timedelta(days=3)).strftime("%A")

    objections = db.query(Objection).filter(Objection.hustle_id == lead.hustle_id).all()
    suggestions = []
    for obj in objections:
        for rep in obj.best_replies or []:
            rendered = (
                rep["text"]
                .replace("{doctor_name}", doctor.replace("Dr.", "").strip())
                .replace("{clinic_name}", clinic)
                .replace("{preferred_design}", preferred_design)
                .replace("{followup_day}", followup_day)
            )
            suggestions.append(
                {
                    "objection_label": obj.label,
                    "lang": rep.get("lang", "en"),
                    "wins": rep.get("wins", 1),
                    "text": rendered,
                }
            )

    result = {
        "lead_id": lead.id,
        "preferred_design": preferred_design,
        "suggestions": suggestions[:4],
    }
    cache.set(cache_key, result, ttl=60)
    return result

def post_call_draft(db: Session, lead_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
    lead = db.query(Lead).options(joinedload(Lead.packages)).filter(Lead.id == lead_id).first()
    if not lead:
        raise NotFoundError("Lead not found.")

    call_note = str(payload.get("call_note") or "").strip()
    if not call_note:
        raise UnprocessableEntityError("call_note is required.")

    now = datetime.now(timezone.utc)
    db.add(
        Message(
            lead_id=lead.id,
            channel="phone_call",
            direction="internal_note",
            text=f"[Post-Call Log] {call_note}",
            created_at=now,
        )
    )

    proposals = parse_promises_and_snoozes(lead.id, call_note, "outbound", now)
    for p in proposals:
        p.status = "confirmed"
        db.add(p)

    due_at = (
        proposals[0].due_at
        if proposals
        else (now + timedelta(days=1)).replace(hour=18, minute=0, second=0, microsecond=0)
    )
    next_act = proposals[0].what if proposals else f"Send post-call WhatsApp follow-up ({call_note[:45]})"

    from app.core.config import get_settings as _get_settings
    base_url = _get_settings().DEMO_ENGINE_BASE_URL.rstrip("/")
    demo_url = f"{base_url}/demo/{lead.slug}"
    if lead.packages and lead.packages[-1].asset_links:
        demo_url = lead.packages[-1].asset_links.get("choice_page") or demo_url

    doc = lead.doctor_name or "Doctor"
    chosen = "Modern"
    low_note = call_note.lower()
    if "warm" in low_note:
        chosen = "Warm Family Care"
    elif "premium" in low_note or "luxury" in low_note:
        chosen = "Luxury Implant Studio"

    draft_msg = (
        f"Namaste {doc} Ji, thank you for speaking with me today regarding *{lead.name}* ({lead.locality})!\n\n"
        f"As discussed ({call_note}), here is the direct link to your 3 custom website previews "
        f"(especially the {chosen} layout):\n{demo_url}\n\n"
        f"Shall I connect with you at the scheduled time to finalize your preferred layout?"
    )

    lead.next_action = next_act
    lead.next_action_due_at = due_at
    lead.what_changed_summary = (
        f"Post-call follow-up drafted & task scheduled for {due_at.strftime('%d %b %H:%M')}."
    )
    db.commit()

    emit_terminal_log("POST-CALL-DRAFT", f"Drafted follow-up & locked task for '{lead.name}' -> {next_act}")
    return {
        "lead_id": lead.id,
        "draft_message": draft_msg,
        "next_action": next_act,
        "next_action_due_at": due_at.isoformat(),
        "commitments_created": len(proposals),
    }

def find_lead_recording_path(db: Session, lead_id: int) -> Optional[str]:
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    # Same resolution order as build_cockpit_batch_payload: package path if on disk first
    try:
        import os as _os

        pkgs = getattr(lead, "packages", None) or []
        pkg_path = (pkgs[-1].video_file_path or "") if pkgs else ""
        if pkg_path and _os.path.exists(pkg_path):
            return pkg_path
    except Exception:
        pass

    from app.autopilot.recording.naming import find_lead_recording_path as find_canonical_path
    canonical = find_canonical_path(lead)
    if canonical:
        return canonical

    # Check PROJECTS_ROOT / Dental-Clinic-Clients with exact canonical file match: Clinic-{slug}.mp4
    try:
        from app.autopilot.config import PROJECTS_ROOT
        clean_slug = (lead.slug or "").lower().strip()
        if clean_slug:
            clients_dir = PROJECTS_ROOT / "Dental-Clinic-Clients"
            if clients_dir.exists():
                exact_file = f"Clinic-{clean_slug}.mp4"
                for p in clients_dir.glob(f"**/{exact_file}"):
                    if p.exists() and p.stat().st_size > 1000:
                        return str(p)
    except Exception:
        pass

    return None

def get_recording_status(db: Session, lead_id: int) -> Dict[str, Any]:
    path_str = find_lead_recording_path(db, lead_id)
    if path_str and os.path.exists(path_str):
        size_mb = round(os.path.getsize(path_str) / (1024 * 1024), 2)
        return {
            "has_recording": True,
            "url": f"/api/leads/{lead_id}/recording",
            "filename": os.path.basename(path_str),
            "size_mb": size_mb,
        }
    return {
        "has_recording": False,
        "url": None,
        "filename": None,
        "size_mb": 0.0,
    }

def auto_transition_unreplied_to_closed_lost(
    db: Session, hustle_id: Optional[int] = None, dry_run: bool = False
) -> List[Lead]:
    """Item 3.2: 7-day auto-lost rule.

    If a lead was contacted/followed up and no reply was received within 7 days,
    automatically transition the lead to CLOSED_LOST / lost stage.
    """
    now = datetime.now(timezone.utc)
    seven_days_ago = now - timedelta(days=7)

    # Find lost stage for the hustle
    lost_stage = db.query(Stage).filter(
        Stage.is_lost == True if hustle_id is None else (Stage.hustle_id == hustle_id) & (Stage.is_lost == True)
    ).first()

    q = db.query(Lead).filter(
        Lead.is_archived == False,
        Lead.do_not_contact == False,
        Lead.status.notin_(["CLOSED_LOST", "LOST", "WON", "CLOSED_WON"]),
    )
    if hustle_id is not None:
        q = q.filter(Lead.hustle_id == hustle_id)

    leads = q.all()
    transitioned: List[Lead] = []

    for lead in leads:
        # Check if lead is already won or lost
        if lead.is_lost or lead.is_won:
            continue

        # Check if lead received any inbound reply
        has_inbound_reply = any(m.direction == "inbound" for m in (lead.messages or []))
        if has_inbound_reply or (lead.status or "").upper() == "REPLIED":
            continue

        # Determine baseline follow-up / outreach sent time
        # 1. next_followup_at exists and was scheduled >= 7 days ago, OR
        # 2. last outbound message was sent >= 7 days ago, OR
        # 3. lead package sent_at >= 7 days ago
        eligible = False

        if lead.next_followup_at:
            fup_tz = lead.next_followup_at if lead.next_followup_at.tzinfo else lead.next_followup_at.replace(tzinfo=timezone.utc)
            # If follow-up was scheduled and 7 days have passed since that follow-up due date (or 7 days since outreach)
            # Rule: "if no reply is received 7 days after follow-up, automatically transition the lead to CLOSED_LOST"
            if fup_tz <= seven_days_ago:
                eligible = True

        if not eligible and lead.messages:
            last_outbound = next((m for m in reversed(lead.messages) if m.direction == "outbound"), None)
            if last_outbound and last_outbound.created_at:
                out_tz = last_outbound.created_at if last_outbound.created_at.tzinfo else last_outbound.created_at.replace(tzinfo=timezone.utc)
                # 7 days after outreach/followup
                if out_tz <= seven_days_ago:
                    eligible = True

        if not eligible and lead.packages:
            last_pkg = lead.packages[-1]
            if last_pkg.sent_at:
                pkg_tz = last_pkg.sent_at if last_pkg.sent_at.tzinfo else last_pkg.sent_at.replace(tzinfo=timezone.utc)
                if pkg_tz <= seven_days_ago:
                    eligible = True

        if eligible:
            if not dry_run:
                lead.status = "CLOSED_LOST"
                if lost_stage:
                    lead.stage_id = lost_stage.id
                elif lead.hustle_id:
                    hustle_lost = db.query(Stage).filter(Stage.hustle_id == lead.hustle_id, Stage.is_lost == True).first()
                    if hustle_lost:
                        lead.stage_id = hustle_lost.id
                else:
                    any_lost = db.query(Stage).filter(Stage.is_lost == True).first()
                    if any_lost:
                        lead.stage_id = any_lost.id

                lead.needs_followup = False
                lead.next_action = "Auto-closed: No reply received 7 days after follow-up"
                lead.what_changed_summary = "Auto-transitioned to CLOSED_LOST (unreplied after 7 days)."
            transitioned.append(lead)

    if transitioned and not dry_run:
        db.commit()
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("leads:")
        get_cache_manager().invalidate_prefix("messages:")

    return transitioned

