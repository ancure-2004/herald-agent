import urllib.parse
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.entities import Message, OutboxItem, Stage
from app.repositories.hustle_repo import HustleRepository
from app.repositories.lead_repo import LeadRepository
from app.repositories.message_repo import MessageRepository
from app.schemas.message import (
    MessageSendRequest,
    OutboxApproveRequest,
)

# ---------------------------------------------------------------------------
from app.services.cache_manager import get_cache_manager
from app.services.event_bus import broadcast_sse, emit_terminal_log
from app.services.message_templates import _load_automation_settings
from app.utils.safety import (
    can_send_to_lead,
    check_outbox_safety,
    get_today_channel_send_count,
)

# Automation settings helpers — DB-persisted so --reload doesn't reset them
# ---------------------------------------------------------------------------
_AUTOMATION_DEFAULTS: Dict[str, Any] = {
    "automation_enabled": True,
    "whatsapp_sender_mode": "playwright",
    "auto_reply_analysis": True,
}





def approve_and_send_pitch(db: Session, payload: OutboxApproveRequest) -> Dict[str, Any]:
    lead = LeadRepository.get_by_id(db, payload.lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")
    hustle = HustleRepository.get_by_id(db, lead.hustle_id)
    if not hustle:
        raise NotFoundError("Hustle not found.")

    unique_key = f"lead:{lead.id}:ch:{payload.channel.lower()}:step:{payload.step_tag}"

    check_outbox_safety(
        db=db,
        lead=lead,
        hustle=hustle,
        channel=payload.channel,
        unique_key=unique_key,
    )

    now = datetime.now(timezone.utc)
    status = "sent" if payload.send_immediately else "queued"
    sent_at = now if payload.send_immediately else None

    outbox_item = OutboxItem(
        lead_id=lead.id,
        hustle_id=hustle.id,
        channel=payload.channel.lower(),
        text=payload.text,
        media_path=payload.media_path,
        unique_key=unique_key,
        status=status,
        sent_at=sent_at,
    )
    MessageRepository.create_outbox_item(db, outbox_item)

    if payload.send_immediately:
        db.add(
            Message(
                lead_id=lead.id,
                channel=payload.channel.lower(),
                direction="outbound",
                text=payload.text,
                template_used=payload.step_tag,
                delivery_status="sent",
                outbox_id=outbox_item.id,
                created_at=now,
            )
        )
        for pkg in lead.packages:
            pkg.status = "sent"
            pkg.sent_at = now
            pkg.expires_at = now + timedelta(days=7)

        contacted_stage = db.query(Stage).filter(Stage.hustle_id == hustle.id, Stage.slug == "contacted").first()
        if contacted_stage:
            lead.stage_id = contacted_stage.id
        lead.next_action = "Check demo view telemetry & follow up in 3 days"
        lead.next_action_due_at = now + timedelta(days=3)
        lead.next_followup_at = now + timedelta(days=3)
        lead.what_changed_summary = f"Approved & sent {payload.channel} pitch. Demo link expires in 7 days."

    db.commit()
    get_cache_manager().invalidate_prefix("cockpit:")
    get_cache_manager().invalidate_prefix("messages:")
    get_cache_manager().invalidate_prefix("leads:")
    broadcast_sse("outbox_sent", {"lead_id": lead.id, "channel": payload.channel, "unique_key": unique_key})
    return {
        "status": status,
        "unique_key": unique_key,
        "lead_id": lead.id,
        "today_channel_sends": get_today_channel_send_count(db, hustle.id, payload.channel),
    }

def _find_queued_outbox(db: Session, lead_id: int, channel: str, queued_outbox_id: Any = None) -> Optional[OutboxItem]:
    """Returns the queued custom OutboxItem for this lead/channel, preferring an explicit id if given."""
    q = db.query(OutboxItem).filter(
        OutboxItem.lead_id == lead_id,
        OutboxItem.channel == channel,
        OutboxItem.status == "queued",
    )
    if queued_outbox_id:
        try:
            match = q.filter(OutboxItem.id == int(queued_outbox_id)).first()
        except (TypeError, ValueError):
            match = None
        if match:
            return match
    return q.order_by(OutboxItem.id.desc()).first()

def _launch_instant_dispatch(lead_id: int, channel: str) -> None:
    """Runs the dispatcher for one lead in a daemon thread so the HTTP send returns immediately."""
    import threading

    def _worker() -> None:
        from app.agents import run_closer_agent
        from app.db.session import SessionLocal

        bg_db = SessionLocal()
        try:
            lead = LeadRepository.get_by_id(bg_db, lead_id)
            if not lead:
                return
            bg_hustle = HustleRepository.get_by_id(bg_db, lead.hustle_id)
            if not bg_hustle:
                return
            result = run_closer_agent(
                db=bg_db,
                hustle=bg_hustle,
                channel=channel,
                dry_run=False,
                clinic_id=lead.id,
                log_cb=lambda m: emit_terminal_log("OUTREACH-INSTANT", m),
            )
            broadcast_sse(
                "closer_complete",
                {"lead_id": lead_id, "channel": channel, "dispatch_log": bool(result.get("dispatch_log"))},
            )
        except Exception as exc:
            logger.error(f"Instant dispatch failed for lead #{lead_id}: {exc}")
            emit_terminal_log("OUTREACH-INSTANT", f"Instant dispatch failed: {exc}")
        finally:
            bg_db.close()

    threading.Thread(target=_worker, daemon=True).start()

def send_message(db: Session, lead_id: int, payload: MessageSendRequest) -> Dict[str, Any]:
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    clean_channel = payload.channel.strip().lower()
    hustle = HustleRepository.get_by_id(db, lead.hustle_id)

    # ---- Item 2: Run shared can_send_to_lead guard BEFORE any send path ----
    if hustle:
        allowed_to_send, block_reason = can_send_to_lead(db, lead, hustle, clean_channel)
        if not allowed_to_send:
            status_code = 429 if "Daily limit" in block_reason else 403
            raise HTTPException(status_code=status_code, detail=f"Send blocked: {block_reason}")
    else:
        # Fallback: at minimum enforce DNC even without a hustle row
        if lead.do_not_contact or lead.is_archived:
            raise HTTPException(status_code=403, detail=f"Lead '{lead.name}' is Do-Not-Contact.")

    now = datetime.now(timezone.utc)

    # ---- Item 4: Read automation toggle from DB, not an in-process global ----
    automation_settings = _load_automation_settings(db)
    use_automation = payload.automation
    if use_automation is None:
        use_automation = lead.automation_enabled and automation_settings.get("automation_enabled", True)

    if use_automation:
        # ---- Item 3: Idempotency key bucketed to 60s to block double-clicks ----
        ts_bucket = int(now.timestamp()) // 60  # same bucket for all clicks within 60s
        unique_key = f"outbox:lead:{lead.id}:ch:{clean_channel}:bucket:{ts_bucket}"

        # Also check the recent Message table for identical text in the last 60s
        cutoff = now - timedelta(seconds=60)
        recent_duplicate = (
            db.query(Message)
            .filter(
                Message.lead_id == lead.id,
                Message.direction == "outbound",
                Message.text == payload.text.strip(),
                Message.created_at >= cutoff,
            )
            .first()
        )
        if recent_duplicate:
            raise HTTPException(
                status_code=409,
                detail="Duplicate send blocked: identical message already sent to this lead within the last 60 seconds.",
            )

        # Check for existing outbox item with the same 60s-bucket key
        existing_outbox = db.query(OutboxItem).filter(OutboxItem.unique_key == unique_key).first()
        if existing_outbox:
            raise HTTPException(
                status_code=409,
                detail=f"Duplicate send blocked: outbox item '{unique_key}' already queued (status: {existing_outbox.status}).",
            )

        outbox_item = OutboxItem(
            lead_id=lead.id,
            hustle_id=lead.hustle_id,
            channel=clean_channel,
            text=payload.text.strip(),
            unique_key=unique_key,
            status="queued",
            scheduled_for=now,
        )
        db.add(outbox_item)
        db.flush()

        msg = Message(
            lead_id=lead.id,
            channel=clean_channel,
            direction="outbound",
            text=payload.text.strip(),
            delivery_status="queued",
            outbox_id=outbox_item.id,
            created_at=now,
        )
        MessageRepository.create_message(db, msg)
        db.commit()
        db.refresh(outbox_item)
        db.refresh(msg)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("messages:")
        get_cache_manager().invalidate_prefix("leads:")

        broadcast_sse("message_queued", {"lead_id": lead.id, "outbox_id": outbox_item.id, "text": msg.text})
        emit_terminal_log("OUTREACH", f"Queued WhatsApp message for {lead.name}: {msg.text[:60]}")
        _launch_instant_dispatch(lead.id, clean_channel)
        return {
            "status": "queued",
            "outbox_id": outbox_item.id,
            "wa_url": None,
            "delivery_status": "queued",
            "message_id": msg.id,
        }
    else:
        phone_raw = lead.primary_phone or ""
        digits = "".join(ch for ch in phone_raw if ch.isdigit()).lstrip("0")
        if len(digits) == 10:
            digits = "91" + digits
        elif len(digits) == 12 and digits.startswith("91"):
            pass
        encoded_text = urllib.parse.quote(payload.text.strip())
        wa_url = f"https://wa.me/{digits}?text={encoded_text}" if digits else f"https://wa.me/?text={encoded_text}"

        msg = Message(
            lead_id=lead.id,
            channel=clean_channel,
            direction="outbound",
            text=payload.text.strip(),
            delivery_status="sent_manually",
            outbox_id=None,
            created_at=now,
        )
        MessageRepository.create_message(db, msg)
        from app.models.entities import Stage as StageModel
        contacted_stage = (
            db.query(StageModel)
            .filter(StageModel.hustle_id == lead.hustle_id, StageModel.slug == "contacted")
            .first()
        )
        if contacted_stage:
            lead.stage_id = contacted_stage.id
        lead.next_action = "Check demo view telemetry & follow up in 3 days"
        lead.next_action_due_at = now + timedelta(days=3)
        lead.next_followup_at = now + timedelta(days=3)
        lead.what_changed_summary = f"Sent manual {clean_channel} message. Follow-up scheduled in 3 days."

        db.commit()
        db.refresh(msg)
        db.refresh(lead)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("messages:")
        get_cache_manager().invalidate_prefix("leads:")

        emit_terminal_log("OUTREACH", f"Generated manual wa.me link for {lead.name}")
        return {
            "status": "sent_manually",
            "outbox_id": None,
            "wa_url": wa_url,
            "delivery_status": "sent_manually",
            "message_id": msg.id,
        }


