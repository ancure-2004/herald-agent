from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.exceptions import MethodNotAllowedError, NotFoundError
from app.models.entities import Message, OutboxItem, Stage
from app.repositories.hustle_repo import HustleRepository
from app.repositories.lead_repo import LeadRepository
from app.repositories.message_repo import MessageRepository
from app.schemas.message import (
    ManualReplyRequest,
    MessageCreate,
    MessageOut,
    MessageSendRequest,
    OutboxApproveRequest,
)
from app.services import message_dispatch, message_status, message_templates

# ---------------------------------------------------------------------------
from app.services.ai_service import AIService
from app.services.cache_manager import get_cache_manager
from app.services.event_bus import broadcast_sse, emit_terminal_log
from app.services.message_templates import _load_automation_settings, _save_automation_settings  # noqa: F401
from app.utils.reply import classify_inbound_reply
from app.utils.safety import (
    compute_intent_score,
    detect_stop_intent,
    parse_promises_and_snoozes,
)

# Automation settings helpers — DB-persisted so --reload doesn't reset them
# ---------------------------------------------------------------------------
_AUTOMATION_DEFAULTS: Dict[str, Any] = {
    "automation_enabled": True,
    "whatsapp_sender_mode": "playwright",
    "auto_reply_analysis": True,
}




class MessageService:
    @staticmethod
    def append_message(db: Session, lead_id: int, payload: MessageCreate) -> Message:
        lead = LeadRepository.get_by_id(db, lead_id)
        if not lead:
            raise NotFoundError("Lead not found.")

        # Enforce Channel Restriction Invariant: inbound/outbound messages must adhere to hustle.allowed_channels
        clean_channel = payload.channel.strip().lower()
        if payload.direction in ("inbound", "outbound"):
            hustle = HustleRepository.get_by_id(db, lead.hustle_id)
            if hustle:
                allowed = [c.lower() for c in (hustle.allowed_channels or ["whatsapp"])]
                if clean_channel not in allowed:
                    raise HTTPException(
                        status_code=403,
                        detail=f"Channel restriction: '{payload.channel}' is not permitted for {hustle.name}. Allowed: {allowed}",
                    )

        now = datetime.now(timezone.utc)
        ai_label = payload.ai_label
        if payload.direction == "inbound" and not ai_label:
            ai_label = classify_inbound_reply(payload.text)

        delivery_status = getattr(payload, "delivery_status", None) or "sent"
        outbox_id = getattr(payload, "outbox_id", None)

        msg = Message(
            lead_id=lead.id,
            channel=clean_channel,
            direction=payload.direction,
            text=payload.text.strip(),
            template_used=payload.template_used,
            ai_label=ai_label,
            delivery_status=delivery_status,
            outbox_id=outbox_id,
            created_at=now,
        )
        MessageRepository.create_message(db, msg)

        # Safety Rule: Any reply asking to stop immediately sets do_not_contact
        if payload.direction == "inbound" and (ai_label == "stop" or detect_stop_intent(payload.text)):
            lead.do_not_contact = True
            lead.do_not_contact_reason = f"Auto-flagged from inbound reply: '{payload.text[:80]}'"
            lead.needs_followup = False
            lost_stage = (
                db.query(Stage)
                .filter(Stage.hustle_id == lead.hustle_id, Stage.is_lost == True)  # noqa: E712
                .first()
            )
            if lost_stage:
                lead.stage_id = lost_stage.id
            for ob in lead.outbox_items:
                if ob.status in ("pending_approval", "queued"):
                    ob.status = "blocked"
                    ob.error_message = "Blocked by inbound STOP reply."
        elif payload.direction == "inbound":
            replied_stage = db.query(Stage).filter(Stage.hustle_id == lead.hustle_id, Stage.slug == "replied").first()
            if replied_stage and not (lead.stage_rel and lead.stage_rel.is_won):
                lead.stage_id = replied_stage.id
            lead.status = "REPLIED"
            lead.needs_followup = False
            lead.what_changed_summary = f"Inbound {payload.channel} reply ({ai_label}): {payload.text[:100]}"

        # Parse promises and snoozes ("next Monday", "after Diwali", etc.)
        commitments = parse_promises_and_snoozes(lead.id, payload.text, payload.direction, now)
        for c in commitments:
            db.add(c)

        db.flush()
        intent, intent_reasons = compute_intent_score(lead.events, lead.messages)
        lead.intent_score = intent
        lead.intent_reasons = intent_reasons

        db.commit()
        db.refresh(msg)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("messages:")
        get_cache_manager().invalidate_prefix("leads:")
        broadcast_sse("message_appended", {"lead_id": lead.id, "direction": msg.direction, "ai_label": msg.ai_label})

        try:
            from app.services.rag_service import RAGIndexingService
            RAGIndexingService.index_message(msg, lead=lead)
        except Exception:
            pass

        return msg

    @staticmethod
    def modify_message_blocked() -> None:
        raise MethodNotAllowedError("Messages are immutable in Herald and can never be edited or deleted.")

    @staticmethod
    def confirm_commitment(db: Session, commitment_id: int) -> Dict[str, Any]:
        c = MessageRepository.get_commitment_by_id(db, commitment_id)
        if not c:
            raise NotFoundError("Commitment not found.")
        c.status = "confirmed"
        lead = LeadRepository.get_by_id(db, c.lead_id)
        if lead:
            lead.next_action = c.what
            lead.next_action_due_at = c.due_at
            lead.what_changed_summary = f"Confirmed snooze/promise ({c.raw_phrase}): {c.what}"
        db.commit()
        return {"status": "confirmed", "lead_id": c.lead_id, "next_action": c.what, "due_at": c.due_at}

    @staticmethod
    def log_reply(db: Session, lead_id: int, payload: ManualReplyRequest) -> Dict[str, Any]:
        lead = LeadRepository.get_by_id(db, lead_id)
        if not lead:
            raise NotFoundError("Lead not found.")

        clean_channel = payload.channel.strip().lower()
        hustle = HustleRepository.get_by_id(db, lead.hustle_id)
        if hustle:
            allowed = [c.lower() for c in (hustle.allowed_channels or ["whatsapp"])]
            if clean_channel not in allowed:
                raise HTTPException(
                    status_code=403,
                    detail=f"Channel restriction: '{payload.channel}' is not permitted for {hustle.name}. Allowed: {allowed}",
                )

        msg_ts = payload.created_at or datetime.now(timezone.utc)
        raw_lines = [l.strip() for l in payload.text.split("\n") if l.strip()]
        if not raw_lines:
            raw_lines = [payload.text.strip()]

        created_messages = []
        is_stop = False
        for line in raw_lines:
            ai_label = classify_inbound_reply(line)
            if ai_label == "stop" or detect_stop_intent(line):
                is_stop = True
            msg = Message(
                lead_id=lead.id,
                channel=clean_channel,
                direction="inbound",
                text=line,
                ai_label=ai_label,
                delivery_status="delivered",
                created_at=msg_ts,
            )
            MessageRepository.create_message(db, msg)
            created_messages.append(msg)

        if is_stop:
            lead.do_not_contact = True
            lead.do_not_contact_reason = f"Logged STOP reply: '{raw_lines[0][:80]}'"
            lead.needs_followup = False
            lost_stage = (
                db.query(Stage)
                .filter(Stage.hustle_id == lead.hustle_id, Stage.is_lost == True)  # noqa: E712
                .first()
            )
            if lost_stage:
                lead.stage_id = lost_stage.id
            for ob in lead.outbox_items:
                if ob.status in ("pending_approval", "queued"):
                    ob.status = "blocked"
                    ob.error_message = "Blocked by inbound STOP reply."
        else:
            replied_stage = db.query(Stage).filter(Stage.hustle_id == lead.hustle_id, Stage.slug == "replied").first()
            if replied_stage and not (lead.stage_rel and lead.stage_rel.is_won):
                lead.stage_id = replied_stage.id
            lead.status = "REPLIED"
            lead.needs_followup = False
            lead.what_changed_summary = f"Logged inbound reply: {raw_lines[0][:100]}"

        db.commit()
        for m in created_messages:
            db.refresh(m)
        db.refresh(lead)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("messages:")
        get_cache_manager().invalidate_prefix("leads:")

        try:
            suggestions = AIService.generate_reply_suggestions(lead, lead.messages, db=db)
            emit_terminal_log("OUTREACH", f"Inbound reply logged for {lead.name} ({len(created_messages)} msgs) -> AI suggestions ready")
        except Exception as e:
            suggestions = []
            emit_terminal_log("OUTREACH", f"Inbound reply logged for {lead.name} ({len(created_messages)} msgs) -> AI suggestions skipped: {e}", level="warning")

        return {
            "messages": [MessageOut.model_validate(m).model_dump() for m in created_messages],
            "lead_status": lead.status,
            "needs_followup": lead.needs_followup,
            "ai_suggestions": suggestions,
        }

    @staticmethod
    def get_reply_suggestions(db: Session, lead_id: int) -> Dict[str, Any]:
        cache = get_cache_manager()
        cache_key = f"messages:reply_suggestions:{lead_id}"
        cached = cache.get(cache_key)
        if cached is not None:
            return cached

        lead = LeadRepository.get_by_id(db, lead_id)
        if not lead:
            raise NotFoundError("Lead not found.")
        suggestions = AIService.generate_reply_suggestions(lead, lead.messages, db=db)
        res = {
            "lead_id": lead.id,
            "suggestions": suggestions,
        }
        cache.set(cache_key, res, ttl=60)
        return res

    @staticmethod
    def approve_and_send_pitch(db: Session, payload: OutboxApproveRequest) -> Dict[str, Any]:
        return message_dispatch.approve_and_send_pitch(db, payload)

    @staticmethod
    def mark_sent(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        return message_status.mark_sent(db, payload)

    @staticmethod
    def mark_unreachable(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        return message_status.mark_unreachable(db, payload)

    @staticmethod
    def _find_queued_outbox(db: Session, lead_id: int, channel: str, queued_outbox_id: Any = None) -> Optional[OutboxItem]:
        return message_dispatch._find_queued_outbox(db, lead_id, channel, queued_outbox_id)

    @staticmethod
    def _launch_instant_dispatch(lead_id: int, channel: str) -> None:
        message_dispatch._launch_instant_dispatch(lead_id, channel)

    @staticmethod
    def send_message(db: Session, lead_id: int, payload: MessageSendRequest) -> Dict[str, Any]:
        return message_dispatch.send_message(db, lead_id, payload)

    @staticmethod
    def unmark_sent(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        return message_status.unmark_sent(db, payload)

    @staticmethod
    def get_lead_messages(
        db: Session,
        lead_id: int,
        limit: Optional[int] = None,
        offset: int = 0,
        cursor: Optional[int] = None,
    ) -> Dict[str, Any]:
        return message_templates.get_lead_messages(db, lead_id, limit, offset, cursor)

    @staticmethod
    def update_messages(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        return message_templates.update_messages(db, payload)

    @staticmethod
    def reset_messages(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        return message_templates.reset_messages(db, payload)

    @staticmethod
    def update_clinic_contact(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        return message_templates.update_clinic_contact(db, payload)

    @staticmethod
    def get_automation_settings(db: Optional[Session] = None) -> Dict[str, Any]:
        return message_templates.get_automation_settings(db)

    @staticmethod
    def update_automation_settings(payload: Dict[str, Any], db: Optional[Session] = None) -> Dict[str, Any]:
        return message_templates.update_automation_settings(payload, db)

    @staticmethod
    def get_ai_settings(db: Optional[Session] = None) -> Dict[str, Any]:
        return message_templates.get_ai_settings(db)

    @staticmethod
    def update_ai_settings(payload: Dict[str, Any], db: Session) -> Dict[str, Any]:
        return message_templates.update_ai_settings(payload, db)

    @staticmethod
    def test_ai_connection(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        return message_templates.test_ai_connection(db, payload)
