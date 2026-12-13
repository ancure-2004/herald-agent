import json
from typing import Any, Dict, List, Optional, Union

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.entities import AppSetting, Lead, Message
from app.repositories.lead_repo import LeadRepository
from app.services.ai_service import AIService
from app.services.cache_manager import get_cache_manager
from app.services.event_bus import broadcast_sse

# ---------------------------------------------------------------------------
# Automation settings helpers — DB-persisted so --reload doesn't reset them
# ---------------------------------------------------------------------------
_AUTOMATION_DEFAULTS: Dict[str, Any] = {
    "automation_enabled": True,
    "whatsapp_sender_mode": "playwright",
    "auto_reply_analysis": True,
}



def _load_automation_settings(db: Session) -> Dict[str, Any]:
    """Reads automation settings from app_settings table, falling back to defaults."""
    settings = dict(_AUTOMATION_DEFAULTS)
    rows = db.query(AppSetting).filter(AppSetting.key.like("automation.%")).all()
    for row in rows:
        field = row.key[len("automation."):]
        try:
            settings[field] = json.loads(row.value)
        except (json.JSONDecodeError, ValueError):
            settings[field] = row.value
    return settings


def _save_automation_settings(db: Session, updates: Dict[str, Any]) -> None:
    """Persists automation setting changes to app_settings table."""
    for field, value in updates.items():
        key = f"automation.{field}"
        row = db.query(AppSetting).filter(AppSetting.key == key).first()
        serialized = json.dumps(value)
        if row:
            row.value = serialized
        else:
            db.add(AppSetting(key=key, value=serialized))
    db.commit()




def get_lead_messages(
    db: Session,
    lead_id: int,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
    cursor: Optional[int] = None,
) -> Union[List[Message], Dict[str, Any]]:
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise NotFoundError("Lead not found.")

    q = db.query(Message).filter(Message.lead_id == lead.id)
    is_paginated = (limit is not None) or (offset is not None) or (cursor is not None)
    if is_paginated:
        total = q.count()
        q = q.order_by(Message.created_at.asc(), Message.id.asc())
        if cursor is not None:
            q = q.filter(Message.id > cursor)
        if offset is not None:
            q = q.offset(offset)
        if limit is not None:
            q = q.limit(limit)
        items = q.all()
        next_cursor = items[-1].id if (items and limit is not None and len(items) == limit) else None
        return {
            "items": items,
            "next_cursor": next_cursor,
            "total": total,
        }

    return q.order_by(Message.created_at.asc()).all()

# -------------------------------------------------------------------------
# Dispatch Cockpit persistence helpers
# -------------------------------------------------------------------------

def update_messages(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Saves custom pitch overrides into lead.custom_fields["pitch_overrides"].

    Only non-empty string values are written so callers can send partial
    payloads and leave other fields untouched.
    """
    lead_id = int(payload.get("id") or 0)
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    from sqlalchemy.orm.attributes import flag_modified
    override_keys = ["wa_msg1", "wa_msg2", "ig_dm_invite", "ig_reply_caption", "email_subject", "email_body"]
    cf = dict(lead.custom_fields or {})
    overrides = dict(cf.get("pitch_overrides") or {})
    for key in override_keys:
        if key in payload and payload[key] is not None:
            stripped = str(payload[key]).strip()
            if stripped:
                overrides[key] = stripped
            else:
                overrides.pop(key, None)
    cf["pitch_overrides"] = overrides
    lead.custom_fields = cf
    flag_modified(lead, "custom_fields")
    db.commit()
    get_cache_manager().invalidate_prefix("cockpit:")
    get_cache_manager().invalidate_prefix("messages:")
    get_cache_manager().invalidate_prefix("leads:")
    broadcast_sse("lead_updated", {"lead_id": lead.id, "has_custom_edits": True})
    return {"success": True, "has_custom_edits": True}

def reset_messages(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Removes pitch_overrides from lead.custom_fields, reverting to defaults."""
    lead_id = int(payload.get("id") or 0)
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    cf = dict(lead.custom_fields or {})
    cf.pop("pitch_overrides", None)
    lead.custom_fields = cf
    db.commit()
    get_cache_manager().invalidate_prefix("cockpit:")
    get_cache_manager().invalidate_prefix("messages:")
    get_cache_manager().invalidate_prefix("leads:")
    broadcast_sse("lead_updated", {"lead_id": lead.id, "has_custom_edits": False})
    return {"success": True, "has_custom_edits": False}

def update_clinic_contact(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Updates lead contact details (phone, email, ig_handle, target_channel)."""
    lead_id = int(payload.get("id") or 0)
    lead = LeadRepository.get_by_id(db, lead_id)
    if not lead:
        raise NotFoundError("Lead not found.")

    raw_phone_val = payload.get("phone") if "phone" in payload else payload.get("primary_phone")
    if raw_phone_val is not None:
        # Normalize to international format (e.g. 919876543210)
        raw = str(raw_phone_val).strip()
        digits = "".join(c for c in raw if c.isdigit()).lstrip("0")
        if len(digits) == 10:
            normalized = "91" + digits
        elif len(digits) == 12 and digits.startswith("91"):
            normalized = digits
        else:
            normalized = raw
        lead.primary_phone = normalized or raw
        phones: List[str] = list(lead.phones or [])
        if lead.primary_phone not in phones:
            phones.insert(0, lead.primary_phone)
        lead.phones = phones

    if "email" in payload:
        lead.email = str(payload["email"]).strip() or None  # type: ignore[assignment]

    if "ig_handle" in payload:
        raw_ig = str(payload["ig_handle"]).strip().lstrip("@")
        lead.instagram_handle = raw_ig or None  # type: ignore[assignment]

    if "target_channel" in payload:
        ch = str(payload["target_channel"]).strip().lower()
        if ch in ("whatsapp", "instagram", "email"):
            lead.preferred_channel = ch

    db.commit()
    get_cache_manager().invalidate_prefix("cockpit:")
    get_cache_manager().invalidate_prefix("messages:")
    get_cache_manager().invalidate_prefix("leads:")
    broadcast_sse("lead_updated", {"lead_id": lead.id})
    return {
        "success": True,
        "primary_phone": lead.primary_phone,
        "email": lead.email,
        "ig_handle": lead.instagram_handle,
        "target_channel": lead.preferred_channel,
    }


def get_automation_settings(db: Optional[Session] = None) -> Dict[str, Any]:  # type: ignore[name-defined]
    """Returns automation settings. Reads from DB when a session is provided."""
    if db is not None:
        return _load_automation_settings(db)
    return dict(_AUTOMATION_DEFAULTS)

def update_automation_settings(payload: Dict[str, Any], db: Optional[Session] = None) -> Dict[str, Any]:  # type: ignore[name-defined]
    """Persists automation setting changes to DB so restarts respect the toggle."""
    filtered = {k: v for k, v in payload.items() if v is not None and k in _AUTOMATION_DEFAULTS}
    if db is not None and filtered:
        _save_automation_settings(db, filtered)
    # Return the merged current state
    if db is not None:
        return _load_automation_settings(db)
    merged = dict(_AUTOMATION_DEFAULTS)
    merged.update(filtered)
    return merged

def get_ai_settings(db: Optional[Session] = None) -> Dict[str, Any]:
    return AIService.get_masked_ai_settings(db)

def update_ai_settings(payload: Dict[str, Any], db: Session) -> Dict[str, Any]:
    return AIService.save_ai_settings(db, payload)

def test_ai_connection(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    return AIService.test_connection(
        db=db,
        provider=payload.get("provider"),
        api_key=payload.get("api_key"),
    )


