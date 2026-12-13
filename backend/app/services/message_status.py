from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.entities import Message, OutboxItem
from app.repositories.hustle_repo import HustleRepository
from app.repositories.lead_repo import LeadRepository
from app.repositories.message_repo import MessageRepository
from app.services.cache_manager import get_cache_manager
from app.services.event_bus import broadcast_sse
from app.services.message_dispatch import _find_queued_outbox
from app.utils.safety import (
    can_send_to_lead,
    get_today_channel_send_count,
)

# ---------------------------------------------------------------------------
# Automation settings helpers — DB-persisted so --reload doesn't reset them
# ---------------------------------------------------------------------------
_AUTOMATION_DEFAULTS: Dict[str, Any] = {
    "automation_enabled": True,
    "whatsapp_sender_mode": "playwright",
    "auto_reply_analysis": True,
}




def mark_sent(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Records that the external WhatsApp script already sent a message.

    Item 6: We ALWAYS write the Message row first so we never lose track of
    a send that already happened. DNC / daily-limit violations are logged as
    warnings instead of refusing the DB write.
    """
    lead_id = int(payload.get("id") or 0)
    channel = str(payload.get("channel") or "whatsapp").lower()
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    hustle = HustleRepository.get_by_id(db, lead.hustle_id)

    # Queued custom message (sent instantly from the Messaging tab): finalize the existing row, never duplicate it.
    queued_outbox = _find_queued_outbox(db, lead.id, channel, payload.get("queued_outbox_id"))
    if queued_outbox:
        now = datetime.now(timezone.utc)
        queued_outbox.status = "sent"
        queued_outbox.sent_at = now
        existing_msg = (
            db.query(Message)
            .filter(Message.lead_id == lead.id, Message.outbox_id == queued_outbox.id)
            .order_by(Message.id.desc())
            .first()
        )
        if existing_msg is None:
            existing_msg = (
                db.query(Message)
                .filter(
                    Message.lead_id == lead.id,
                    Message.direction == "outbound",
                    Message.delivery_status == "queued",
                )
                .order_by(Message.id.desc())
                .first()
            )
        if existing_msg:
            existing_msg.delivery_status = "sent"
        db.commit()
        broadcast_sse(
            "message_sent",
            {
                "lead_id": lead.id,
                "message_id": existing_msg.id if existing_msg else None,
                "outbox_id": queued_outbox.id,
            },
        )
        broadcast_sse("outbox_sent", {"lead_id": lead.id, "channel": channel, "unique_key": queued_outbox.unique_key})
        return {
            "status": "sent",
            "unique_key": queued_outbox.unique_key,
            "lead_id": lead.id,
            "today_channel_sends": get_today_channel_send_count(db, lead.hustle_id or 1, channel),
        }

    # Determine the demo URL for the message text
    from app.core.config import get_settings
    demo_base = get_settings().DEMO_ENGINE_BASE_URL
    demo_url = f"{demo_base}/demo/{lead.slug}"
    if lead.packages and lead.packages[-1].asset_links:
        demo_url = lead.packages[-1].asset_links.get("choice_page") or demo_url

    msg_text = f"Dispatched 3-template dental studio pitch + video via {channel.upper()} Autopilot: {demo_url}"
    now = datetime.now(timezone.utc)
    unique_key = f"lead:{lead.id}:ch:{channel}:step:initial_pitch"

    # Check if already recorded (idempotent)
    existing_outbox = db.query(OutboxItem).filter(OutboxItem.unique_key == unique_key).first()
    if existing_outbox:
        return {"status": "already_recorded", "lead_id": lead.id}

    # --- Item 6 core: check safety AFTER the external send, log warnings, but ALWAYS record ---
    if hustle:
        allowed_to_send, block_reason = can_send_to_lead(db, lead, hustle, channel)
        if not allowed_to_send:
            logger.warning(
                f"mark_sent: message already dispatched to lead #{lead.id} but safety check failed: {block_reason}. "
                "Recording the send anyway to maintain an accurate audit trail."
            )

    outbox_item = OutboxItem(
        lead_id=lead.id,
        hustle_id=lead.hustle_id if lead.hustle_id else (hustle.id if hustle else 1),
        channel=channel,
        text=msg_text,
        unique_key=unique_key,
        status="sent",
        sent_at=now,
    )
    db.add(outbox_item)
    db.flush()

    db.add(
        Message(
            lead_id=lead.id,
            channel=channel,
            direction="outbound",
            text=msg_text,
            template_used="initial_pitch",
            delivery_status="sent",
            outbox_id=outbox_item.id,
            created_at=now,
        )
    )

    from app.models.entities import Stage as StageModel
    for pkg in lead.packages:
        pkg.status = "sent"
        pkg.sent_at = now
        pkg.expires_at = now + timedelta(days=7)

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
    lead.what_changed_summary = f"Approved & sent {channel} pitch. Demo link expires in 7 days."

    db.commit()
    get_cache_manager().invalidate_prefix("cockpit:")
    get_cache_manager().invalidate_prefix("messages:")
    get_cache_manager().invalidate_prefix("leads:")
    broadcast_sse("outbox_sent", {"lead_id": lead.id, "channel": channel, "unique_key": unique_key})
    return {
        "status": "sent",
        "unique_key": unique_key,
        "lead_id": lead.id,
        "today_channel_sends": get_today_channel_send_count(db, lead.hustle_id or 1, channel),
    }

def mark_unreachable(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    lead_id = int(payload.get("id") or 0)
    reason = str(payload.get("reason") or "Channel unreachable")
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    current_pref = (lead.preferred_channel or "whatsapp").lower()
    if current_pref == "whatsapp" and lead.instagram_handle:
        lead.preferred_channel = "instagram"
    elif lead.email:
        lead.preferred_channel = "email"

    lead.what_changed_summary = (
        f"Channel fallback triggered ({reason}) -> switched preferred channel to {lead.preferred_channel}."
    )
    MessageRepository.create_message(
        db,
        Message(
            lead_id=lead.id,
            channel="system",
            direction="internal_note",
            text=lead.what_changed_summary,
        ),
    )
    db.commit()
    get_cache_manager().invalidate_prefix("cockpit:")
    get_cache_manager().invalidate_prefix("messages:")
    get_cache_manager().invalidate_prefix("leads:")
    return {"status": "fallback_applied", "lead_id": lead.id, "preferred_channel": lead.preferred_channel}


def unmark_sent(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Resets a lead back to package_ready and cancels any sent OutboxItem rows.

    Used from the Dispatch Cockpit when a send needs to be undone (e.g. the
    message was delivered to the wrong number or the content needs editing).
    """
    lead_id = int(payload.get("id") or 0)
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    from app.models.entities import Stage as StageModel

    package_ready_stage = (
        db.query(StageModel)
        .filter(StageModel.hustle_id == lead.hustle_id, StageModel.slug == "package_ready")
        .first()
    )
    if package_ready_stage:
        lead.stage_id = package_ready_stage.id

    # Mark all "sent" OutboxItems for this lead as cancelled so they can be
    # re-queued without hitting the idempotency key guard.
    for ob in lead.outbox_items:
        if ob.status == "sent":
            ob.status = "cancelled"
    db.commit()
    get_cache_manager().invalidate_prefix("cockpit:")
    get_cache_manager().invalidate_prefix("messages:")
    get_cache_manager().invalidate_prefix("leads:")
    return {"success": True, "lead_id": lead.id, "stage_id": lead.stage_id}

    db.commit()
    broadcast_sse("outbox_sent", {"lead_id": lead.id, "action": "unmark_sent"})
    return {"success": True}

