"""
Phase 3 Specialized Sub-Agents & Outreach Bridge (`agents.py`)
--------------------------------------------------------------
Implements the 3 specialized pipeline agents:
1. ScoutAgent: Finds clinics, verifies no-website via Brave, enriches IG/Email/Doctor facts (with optional Free Gemini Flash + deterministic fallback).
2. AuditorAgent: Builds 3 demo templates in Neon Postgres, verifies live HTTP 200, updates `batch.json`, and runs `record-batch.mjs` for MP4 walkthroughs.
3. CloserAgent: Bridges Neon Postgres Outbox with `wa_autopilot.mjs`, `ig_autopilot.mjs`, and `email_autopilot.py` (`GET /api/batch`, `POST /api/mark-sent`, `POST /api/mark-unreachable`) and drafts smart follow-ups for hot viewers.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session, joinedload
from sqlalchemy.orm.attributes import flag_modified

from .autopilot import (
    BATCH_RECORDER_DIR,
    PROJECT_ROOT,
)
from .models import Hustle, Lead, Package

DISPATCH_COCKPIT_DIR = PROJECT_ROOT / "Side hustle (Building Website)" / "dispatch-cockpit"
SCRAPES_DIR = PROJECT_ROOT / "Side hustle (Building Website)" / "scrapes"
RECORDINGS_DIR = BATCH_RECORDER_DIR / "recordings"



def _clean_doctor_name(raw: Optional[str]) -> str:
    """Normalizes doctor names for outreach greetings, rejecting handle/newline garbage."""
    if not raw:
        return "Doctor"
    text = raw.strip()
    if "\n" in text:
        parts = [p.strip() for p in text.splitlines() if p.strip()]
        # Reject handle-like tokens (e.g. 'drrohinijosanmalik\nDr')
        if any(" " not in p and len(p) > 12 for p in parts):
            return "Doctor"
        text = parts[0]
    if "/" in text:
        text = text.split("/", 1)[0].strip()
    text = " ".join(text.split())
    if not text or (len(text) > 15 and " " not in text):
        return "Doctor"
    if not text.lower().startswith("dr"):
        return f"Dr. {text}"
    return text


def _clean_clinic_name(raw: Optional[str]) -> str:
    """Strips trailing Google Maps SEO keyword stuffing after | or long - suffixes."""
    if not raw:
        return "your clinic"
    name = " ".join(raw.split())
    if "|" in name:
        name = name.split("|", 1)[0].strip()
    if " - " in name and len(name) > 40:
        name = name.split(" - ", 1)[0].strip()
    return name or "your clinic"


def _resolve_short_code(full_slug: str) -> str:
    """Maps a full clinic slug to its short /d/<code> if present in DENTAL_ENGINE_DIR/data/short-slugs.json."""
    try:
        import json as _json

        from .autopilot import DENTAL_ENGINE_DIR
        short_file = DENTAL_ENGINE_DIR / "data" / "short-slugs.json"
        if short_file.exists():
            data = _json.loads(short_file.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                for code, slug in data.items():
                    if slug == full_slug:
                        return str(code)
    except Exception:
        pass
    return full_slug


def _normalize_url(raw: Optional[str], base_url: str, fallback_path: str) -> str:
    """Ensures outreach links are always full absolute URLs (never bare /demo/...)."""
    base = base_url.rstrip("/")
    if not raw:
        return f"{base}{fallback_path}"
    if raw.startswith("/"):
        return f"{base}{raw}"
    return raw


def build_pitch_messages(lead: Lead, pkg: Optional[Package], base_url: str = "http://localhost:3001") -> Dict[str, str]:
    """Builds the 2-part WhatsApp Hook + Demo Link, Instagram DM invite, and Email pitch for a clinic."""
    doc = _clean_doctor_name(lead.doctor_name)
    clinic = _clean_clinic_name(lead.name)
    loc = lead.locality or lead.city or "Delhi NCR"

    short_code = _resolve_short_code(lead.slug)
    choice_url = f"{base_url.rstrip('/')}/d/{short_code}"

    wa_msg1 = (
        f"Namaste {doc} Ji,\n\n"
        f"Google par *{clinic}* ({loc}) dekha - patients ka feedback kaafi achha hai, "
        f"lekin clinic ki apni website nahi mili.\n\n"
        f"Maine aapke clinic ke liye 3 custom mobile website designs banaye hain "
        f"(chhota sa video preview upar bhej raha hoon)."
    )
    wa_msg2 = (
        f"Teeno designs aap apne phone par yahan khol kar dekh sakte hain:\n"
        f"{choice_url}\n\n"
        f"Dekh kar batayiyega aapko kaunsa design sabse achha laga? "
        f"Agar kuch change karwana ho toh woh bhi kar dunga."
    )
    ig_dm_invite = (
        f"Namaste {doc} Ji,\n\n"
        f"Google par {clinic} ({loc}) dekha - patients ka feedback kaafi achha hai. "
        f"Maine aapke clinic ke liye 3 custom mobile website designs banaye hain.\n\n"
        f"Yahan dekh sakte hain:\n{choice_url}\n\n"
        f"Dekh kar batayiyega aapko kaunsa sabse achha laga?"
    )
    ig_reply_caption = wa_msg2
    email_subject = f"3 Custom Mobile Website Previews for {clinic} ({loc})"
    email_body = f"{wa_msg1}\n\n{wa_msg2}\n\nBest regards,\nAnkur"

    # Apply saved pitch overrides from lead.custom_fields["pitch_overrides"]
    # (written by POST /update-messages).  Only non-empty strings override.
    overrides: Dict[str, str] = (lead.custom_fields or {}).get("pitch_overrides") or {}
    if overrides.get("wa_msg1"):
        wa_msg1 = overrides["wa_msg1"]
    if overrides.get("wa_msg2"):
        wa_msg2 = overrides["wa_msg2"]
    if overrides.get("ig_dm_invite"):
        ig_dm_invite = overrides["ig_dm_invite"]
    if overrides.get("ig_reply_caption"):
        ig_reply_caption = overrides["ig_reply_caption"]
    if overrides.get("email_subject"):
        email_subject = overrides["email_subject"]
    if overrides.get("email_body"):
        email_body = overrides["email_body"]

    return {
        "wa_msg1": wa_msg1,
        "wa_msg2": wa_msg2,
        "ig_dm_invite": ig_dm_invite,
        "ig_reply_caption": ig_reply_caption,
        "email_subject": email_subject,
        "email_body": email_body,
        "choice_url": choice_url,
    }


# ===========================================================================
# 0. BATCH HELPER (Auto-assign leads to BATCH-01, BATCH-02, ...)
# ===========================================================================
def ensure_hustle_lead_batches(
    db: Session,
    hustle_id: int = 1,
    force_rebatch: bool = False,
    persist: bool = True,
) -> Dict[str, Any]:
    """
    Zero-migration auto-batching helper.  Assigns every non-archived lead for
    `hustle_id` a `custom_fields["batch_id"]` ("BATCH-01", "BATCH-02", …).

    If `force_rebatch` is False: existing assignments are kept intact; only
    unbatched leads (regardless of stage) are appended to the latest open batch
    (or a new one). Every non-archived lead ends up with a batch_id — zero
    "UNBATCHED" leads anywhere in the pipeline.

    If `force_rebatch` is True: ALL non-archived leads (regardless of stage,
    including contacted, viewed_demo, replied, etc.) are re-sliced cleanly into
    BATCH-01, BATCH-02, ... of size `batch_size` ordered by Lead.id.asc().
    This guarantees zero unbatched leads after clicking "Re-Batch Stock".
    """
    hustle = db.query(Hustle).filter(Hustle.id == hustle_id).first()
    if not hustle:
        return {"batch_size": 25, "batches": [], "active_batch_id": "BATCH-01"}

    batch_size = int((hustle.channel_limits or {}).get("batch_size") or 25)

    # Fetch ALL non-archived leads ordered by id asc
    leads = (
        db.query(Lead)
        .options(joinedload(Lead.stage_rel), joinedload(Lead.outbox_items), joinedload(Lead.packages))
        .filter(Lead.hustle_id == hustle_id, Lead.is_archived == False, Lead.do_not_contact == False)  # noqa: E712
        .order_by(Lead.id.asc())
        .all()
    )

    def is_lead_lost(l: Lead) -> bool:
        if (l.status or "").upper() in ("CLOSED_LOST", "LOST") or l.is_lost:
            return True
        if l.stage_rel and (l.stage_rel.slug in ("lost", "closed_lost") or l.stage_rel.is_lost):
            return True
        return False

    active_leads = [l for l in leads if not is_lead_lost(l)]
    lost_leads = [l for l in leads if is_lead_lost(l)]

    any_updated = False

    if force_rebatch:
        # Re-slice leads cleanly in two groups:
        # 1) First pack ALL CLOSED_LOST leads into batches of 25 starting from BATCH-01, BATCH-02, ...
        # 2) Then pack ALL active (non-lost) leads starting from the very next batch number (e.g. BATCH-17, BATCH-18, ...),
        #    each with exact size 25 (only the very last active batch may have < 25).
        # Do NOT mix lost and active leads in the same batch.
        batch_num = 1
        slot_count = 0
        for lead in lost_leads:
            if slot_count >= batch_size:
                batch_num += 1
                slot_count = 0
            new_bid = f"BATCH-{batch_num:02d}"
            cf = dict(lead.custom_fields or {})
            if cf.get("batch_id") != new_bid:
                cf["batch_id"] = new_bid
                lead.custom_fields = cf
                flag_modified(lead, "custom_fields")
                any_updated = True
            slot_count += 1

        if lost_leads:
            batch_num += 1
            slot_count = 0

        for lead in active_leads:
            if slot_count >= batch_size:
                batch_num += 1
                slot_count = 0
            new_bid = f"BATCH-{batch_num:02d}"
            cf = dict(lead.custom_fields or {})
            if cf.get("batch_id") != new_bid:
                cf["batch_id"] = new_bid
                lead.custom_fields = cf
                flag_modified(lead, "custom_fields")
                any_updated = True
            slot_count += 1
    else:
        # Incremental mode:
        # Keep existing assignments intact; assign unbatched lost leads to open/next lost batches,
        # and unbatched active leads to open/next active batches without mixing.
        lost_batch_counts: Dict[str, int] = {}
        active_batch_counts: Dict[str, int] = {}
        for lead in leads:
            bid = (lead.custom_fields or {}).get("batch_id")
            if bid and bid.startswith("BATCH-"):
                if is_lead_lost(lead):
                    lost_batch_counts[bid] = lost_batch_counts.get(bid, 0) + 1
                else:
                    active_batch_counts[bid] = active_batch_counts.get(bid, 0) + 1

        all_nums = [
            int(k.replace("BATCH-", ""))
            for k in list(lost_batch_counts.keys()) + list(active_batch_counts.keys())
            if k.startswith("BATCH-")
        ]
        max_all_num = max(all_nums) if all_nums else 0

        # Unbatched lost leads
        unbatched_lost = [l for l in lost_leads if not ((l.custom_fields or {}).get("batch_id") or "").startswith("BATCH-")]
        if unbatched_lost:
            # find an open lost batch or start new
            open_lost_bids = [b for b, cnt in lost_batch_counts.items() if cnt < batch_size and b not in active_batch_counts]
            if open_lost_bids:
                curr_lost_bid = open_lost_bids[0]
                lost_slot = lost_batch_counts[curr_lost_bid]
                lost_num = int(curr_lost_bid.replace("BATCH-", ""))
            else:
                max_all_num += 1
                lost_num = max_all_num
                curr_lost_bid = f"BATCH-{lost_num:02d}"
                lost_slot = 0

            for lead in unbatched_lost:
                if lost_slot >= batch_size:
                    max_all_num += 1
                    lost_num = max_all_num
                    curr_lost_bid = f"BATCH-{lost_num:02d}"
                    lost_slot = 0
                cf = dict(lead.custom_fields or {})
                cf["batch_id"] = curr_lost_bid
                lead.custom_fields = cf
                flag_modified(lead, "custom_fields")
                any_updated = True
                lost_slot += 1

        # Unbatched active leads
        unbatched_active = [l for l in active_leads if not ((l.custom_fields or {}).get("batch_id") or "").startswith("BATCH-")]
        if unbatched_active:
            # find open active batch or start new
            open_active_bids = [b for b, cnt in active_batch_counts.items() if cnt < batch_size and b not in lost_batch_counts]
            if open_active_bids:
                curr_act_bid = open_active_bids[0]
                act_slot = active_batch_counts[curr_act_bid]
                act_num = int(curr_act_bid.replace("BATCH-", ""))
            else:
                max_all_num += 1
                act_num = max_all_num
                curr_act_bid = f"BATCH-{act_num:02d}"
                act_slot = 0

            for lead in unbatched_active:
                if act_slot >= batch_size:
                    max_all_num += 1
                    act_num = max_all_num
                    curr_act_bid = f"BATCH-{act_num:02d}"
                    act_slot = 0
                cf = dict(lead.custom_fields or {})
                cf["batch_id"] = curr_act_bid
                lead.custom_fields = cf
                flag_modified(lead, "custom_fields")
                any_updated = True
                act_slot += 1

    if any_updated and persist:
        db.commit()

    # Build summary per batch
    now_utc = datetime.now(timezone.utc)
    today_start = now_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = today_start + timedelta(days=1)

    batch_map: Dict[str, Dict[str, Any]] = {}
    for lead in leads:
        bid = (lead.custom_fields or {}).get("batch_id") or "BATCH-01"
        if bid not in batch_map:
            batch_map[bid] = {
                "batch_id": bid,
                "total": 0,
                "ready_unsent": 0,
                "sent": 0,
                "followup_count": 0,
                "followup_due_today": 0,
                "followup_overdue": 0,
                "followup_upcoming": 0,
                "stage_counts": {},
                "demo_ready_count": 0,
            }
        batch_map[bid]["total"] += 1
        stage_slug = lead.stage_rel.slug if lead.stage_rel else "discovered"
        batch_map[bid]["stage_counts"][stage_slug] = batch_map[bid]["stage_counts"].get(stage_slug, 0) + 1

        # Check demo readiness (aligned with Demo Factory):
        # Excludes lost leads and unbuilt discovered leads ("No Video");
        # Requires lead to be non-lost and have a built demo package (ready/ready_for_review/sent) or DEMO_READY status / package_ready stage.
        lead_lost = is_lead_lost(lead)
        has_ready_pkg = any(p.status in ("ready", "ready_for_review", "sent") for p in (lead.packages or []))
        is_demo_ready = not lead_lost and (
            stage_slug in ("package_ready", "queued", "contacted", "viewed_demo", "replied", "won")
            or (lead.status or "").upper() == "DEMO_READY"
            or has_ready_pkg
        )
        if is_demo_ready:
            batch_map[bid]["demo_ready_count"] = batch_map[bid].get("demo_ready_count", 0) + 1
        already_sent = stage_slug in ("contacted", "viewed_demo", "replied", "won") or any(
            ob.status == "sent" for ob in (lead.outbox_items or [])
        )
        has_queued = any(ob.status == "queued" for ob in (lead.outbox_items or []))
        if has_queued:
            already_sent = False
        if not already_sent and not lead.do_not_contact:
            batch_map[bid]["ready_unsent"] += 1
        else:
            batch_map[bid]["sent"] += 1

        # Track follow-up eligibility and schedule
        is_fup = bool(lead.needs_followup) or stage_slug in ("contacted", "viewed_demo", "replied")
        if is_fup and not lead.do_not_contact:
            batch_map[bid]["followup_count"] += 1
            fup_dt = None
            if lead.next_followup_at:
                fup_dt = lead.next_followup_at if lead.next_followup_at.tzinfo else lead.next_followup_at.replace(tzinfo=timezone.utc)
            elif lead.next_action_due_at:
                fup_dt = lead.next_action_due_at if lead.next_action_due_at.tzinfo else lead.next_action_due_at.replace(tzinfo=timezone.utc)

            if fup_dt:
                if fup_dt < today_start:
                    batch_map[bid]["followup_overdue"] += 1
                elif today_start <= fup_dt < today_end:
                    batch_map[bid]["followup_due_today"] += 1
                else:
                    batch_map[bid]["followup_upcoming"] += 1
            else:
                # Default for active follow-up without future date is due today
                batch_map[bid]["followup_due_today"] += 1

        # Track closed-lost count to identify all-lost batches
        if is_lead_lost(lead):
            batch_map[bid]["lost_count"] = batch_map[bid].get("lost_count", 0) + 1

    # Mark is_all_lost on each batch (True when total > 0 and lost_count == total)
    for b in batch_map.values():
        b["is_all_lost"] = b.get("total", 0) > 0 and b.get("lost_count", 0) == b.get("total", 0)

    # Sort batch list: continuous BATCH-xx sorted numerically
    def batch_sort_key(b: Dict[str, Any]):
        bid = b["batch_id"]
        if bid.startswith("BATCH-"):
            try:
                return (0, int(bid.replace("BATCH-", "")))
            except ValueError:
                return (0, 999999)
        return (1, bid)

    batches = sorted(batch_map.values(), key=batch_sort_key)

    # Active batch = first active (non-all-lost) batch that still has unsent leads; fall back to last active batch
    active_batches = [b for b in batches if not b.get("is_all_lost")]
    if not active_batches:
        active_batches = batches
    active_batch_id = active_batches[-1]["batch_id"] if active_batches else (batches[0]["batch_id"] if batches else "BATCH-01")
    for b in active_batches:
        if b["ready_unsent"] > 0:
            active_batch_id = b["batch_id"]
            break

    return {
        "batch_size": batch_size,
        "batches": batches,
        "active_batch_id": active_batch_id,
    }


