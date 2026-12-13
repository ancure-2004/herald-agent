import re
from datetime import datetime, timezone
from typing import Optional, Tuple
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.entities import (
    Hustle,
    Lead,
    Message,
    OutboxItem,
    Stage,
)
from app.utils.lead_scoring import (  # noqa: F401
    _make_due_at_ist,
    compute_fit_score,
    compute_intent_score,
    compute_stock_plan,
    parse_promises_and_snoozes,
)

IST = ZoneInfo("Asia/Kolkata")

# Lead and Message are used in get_today_channel_send_count for cross-path counting

STOP_KEYWORDS = [
    r"\bunsubscribe\b",
    r"\bdon'?t message\b",
    r"\bdo not contact\b",
    r"\bdo not message\b",
    r"\bremove me\b",
    r"\bnot interested\s+please\s+stop\b",
    r"\bspam\b",
    # Hinglish opt-out phrases
    r"\bmat\s+bhejo\b",
    r"\bmt\s+bhejo\b",
    r"\bband\s+karo\b",
    r"\bbnd\s+karo\b",
    r"\bmessage\s+mat\s+karo\b",
    r"\bmsg\s+mat\s+karo\b",
    r"\bbhejna\s+band\b",
]

# Negative-context phrases containing "stop" that are NOT opt-outs
# (e.g. "don't stop", "stop by tomorrow").
_STOP_NEGATIVE_CONTEXT = re.compile(
    r"don'?t\s+stop|do\s+not\s+stop|never\s+stop|stop\s+by|stop\s+over",
    re.IGNORECASE,
)


def normalize_phone(raw: Optional[str]) -> Optional[str]:
    """Normalizes Indian mobile and landline numbers to E.164 (+91XXXXXXXXXX).

    Handles:
    - 10-digit mobile  [6-9]XXXXXXXXX           → +91XXXXXXXXXX
    - 11-digit  0 + mobile  (0[6-9]XXXXXXXXX)   → +91XXXXXXXXXX
    - 12-digit  91XXXXXXXXXX                     → +91XXXXXXXXXX
    - 13-digit  091XXXXXXXXXX                    → +91XXXXXXXXXX
    - Indian STD landlines with trunk prefix 0:
        011-XXXXXXXX (Delhi 8-digit, 11 total)   → +9111XXXXXXXX
        0XX-XXXXXXX / 0XXX-XXXXXX (10–12 digits) → +91{digits[1:]}
    """
    if not raw:
        return None
    digits = re.sub(r"\D", "", str(raw))
    if not digits:
        return None
    # 10-digit mobile: [6-9]XXXXXXXXX
    if len(digits) == 10 and digits[0] in "6789":
        return f"+91{digits}"
    # 11-digit: trunk-0 + 10-digit mobile (0[6-9]XXXXXXXXX)
    if len(digits) == 11 and digits[0] == "0" and digits[1] in "6789":
        return f"+91{digits[1:]}"
    # 12-digit: 91 + 10 digits (already country-prefixed, mobile or landline)
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    # 13-digit: 091 + 10 digits (rare prefix variant)
    if len(digits) == 13 and digits.startswith("091"):
        return f"+91{digits[3:]}"
    # Indian STD landlines with leading trunk-0: strip the 0 and prepend +91.
    # Covers: 011-XXXXXXXX (Delhi, 11 digits), 044-XXXXXXX, 022-XXXXXXXX, etc.
    if digits[0] == "0" and 9 <= len(digits) <= 12:
        return f"+91{digits[1:]}"
    # Already +91-prefixed without country-code digit (len >= 11 starting with 91)
    if digits.startswith("91") and len(digits) >= 11:
        return f"+{digits}"
    return f"+{digits}"


def normalize_ig_handle(raw: Optional[str]) -> Optional[str]:
    """Normalizes an Instagram handle or URL to lowercase @handle without the leading @."""
    if not raw:
        return None
    val = str(raw).strip().lower()
    if "instagram.com/" in val:
        val = val.split("instagram.com/", 1)[1].split("/")[0].split("?")[0]
    val = val.lstrip("@").strip()
    return val if val else None


def assert_no_duplicate_contact(
    db: Session,
    primary_phone: Optional[str],
    instagram_handle: Optional[str],
    exclude_lead_id: Optional[int] = None,
) -> Tuple[Optional[str], Optional[str]]:
    """
    Blocks duplicate leads sharing a phone number or Instagram handle.
    Returns (normalized_phone, normalized_ig).
    """
    norm_phone = normalize_phone(primary_phone)
    norm_ig = normalize_ig_handle(instagram_handle)

    if norm_phone:
        q = db.query(Lead).filter(Lead.primary_phone == norm_phone)
        if exclude_lead_id is not None:
            q = q.filter(Lead.id != exclude_lead_id)
        existing = q.first()
        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"Duplicate blocked: phone {norm_phone} already belongs to lead '{existing.name}' (ID #{existing.id}).",
            )

    if norm_ig:
        q = db.query(Lead).filter(Lead.instagram_handle == norm_ig)
        if exclude_lead_id is not None:
            q = q.filter(Lead.id != exclude_lead_id)
        existing = q.first()
        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"Duplicate blocked: Instagram @{norm_ig} already belongs to lead '{existing.name}' (ID #{existing.id}).",
            )

    return norm_phone, norm_ig


def assert_active_lead_has_next_step(
    stage: Stage,
    is_archived: bool,
    next_action: Optional[str],
    next_action_due_at: Optional[datetime],
) -> None:
    """
    Enforces the core Excel-replacement invariant:
    Every active lead (not archived and not in a Won/Lost stage) MUST have a next_action and next_action_due_at.
    """
    is_terminal = bool(stage.is_won or stage.is_lost or is_archived)
    if not is_terminal:
        if not next_action or not str(next_action).strip():
            raise HTTPException(
                status_code=422,
                detail="Active leads must always have a scheduled 'next_action' (cannot be empty).",
            )
        if not next_action_due_at:
            raise HTTPException(
                status_code=422,
                detail="Active leads must always have a 'next_action_due_at' datetime.",
            )


def detect_stop_intent(text: str) -> bool:
    """Scans text for stop/unsubscribe intent keywords.

    Guards against false positives:
    - "Don't stop by tomorrow" or "never stop" do NOT trigger DNC.
    - Bare \\bstop\\b only fires when no negative-context phrase is present.
    - Hinglish opt-out phrases (mat bhejo, band karo, etc.) always trigger.
    """
    if not text:
        return False
    lowered = text.lower()
    # Always-opt-out keywords (never false-positive).
    if any(re.search(pat, lowered) for pat in STOP_KEYWORDS):
        return True
    # Bare \bstop\b — only fire when no negative-context phrase is present.
    if re.search(r"\bstop\b", lowered) and not _STOP_NEGATIVE_CONTEXT.search(lowered):
        return True
    return False


def get_today_channel_send_count(db: Session, hustle_id: int, channel: str) -> int:
    """Counts outbound messages sent TODAY (IST midnight-to-midnight) for this hustle+channel.

    Counts both OutboxItem rows (status='sent') AND direct Message rows (direction='outbound',
    delivery_status in sent/sent_manually/queued) so the daily cap covers all send paths.
    """
    # IST midnight for today
    now_ist = datetime.now(IST)
    today_ist_start = now_ist.replace(hour=0, minute=0, second=0, microsecond=0)
    # Convert to UTC for DB comparison (DB stores UTC)
    today_start_utc = today_ist_start.astimezone(timezone.utc)

    outbox_count = (
        db.query(func.count(OutboxItem.id))
        .filter(
            OutboxItem.hustle_id == hustle_id,
            OutboxItem.channel == channel,
            OutboxItem.status == "sent",
            OutboxItem.sent_at >= today_start_utc,
        )
        .scalar()
        or 0
    )

    # Also count direct chat sends (not linked to an OutboxItem) so send_message path is covered
    direct_chat_count = (
        db.query(func.count(Message.id))
        .join(Lead, Message.lead_id == Lead.id)
        .filter(
            Lead.hustle_id == hustle_id,
            Message.channel == channel,
            Message.direction == "outbound",
            Message.outbox_id == None,  # noqa: E711 — only direct (non-outbox) messages
            Message.delivery_status.in_(["sent", "sent_manually", "queued"]),
            Message.created_at >= today_start_utc,
        )
        .scalar()
        or 0
    )

    return outbox_count + direct_chat_count


def can_send_to_lead(
    db: Session,
    lead: Lead,
    hustle: Hustle,
    channel: str,
) -> Tuple[bool, str]:
    """Shared pre-send guard used by BOTH pitch approval and chat send.

    Returns (True, "") when the send is allowed, or (False, reason) when blocked.
    Call this BEFORE dispatching any message to WhatsApp/external script.
    """
    if lead.do_not_contact or lead.is_archived:
        reason = (
            f"Lead '{lead.name}' is marked Do-Not-Contact "
            f"({lead.do_not_contact_reason or 'opted out'})."
        )
        return False, reason

    allowed = [c.lower() for c in (hustle.allowed_channels or [])]
    if allowed and channel.lower() not in allowed:
        return False, f"Channel '{channel}' is not enabled for hustle '{hustle.name}'. Allowed: {allowed}."

    limits = hustle.channel_limits or {}
    daily_limit = int(limits.get(channel.lower(), 0))
    if daily_limit > 0:
        sent_today = get_today_channel_send_count(db, hustle.id, channel)
        if sent_today >= daily_limit:
            return (
                False,
                f"Daily limit reached: hustle '{hustle.name}' allows {daily_limit} "
                f"'{channel}' sends/day (already sent {sent_today} today in IST).",
            )

    return True, ""


def check_outbox_safety(
    db: Session,
    lead: Lead,
    hustle: Hustle,
    channel: str,
    unique_key: str,
) -> None:
    """
    Enforces all outreach safety rules before queuing or sending a message:
    1. Lead must not have do_not_contact == True.
    2. Channel must be allowed by the hustle.
    3. Unique idempotency key must not already exist (no-double-send).
    4. Daily limit for that hustle + channel must not be exceeded.
    """
    ch = channel.lower().strip()

    # Reuse the shared can_send_to_lead guard for DNC + channel + daily-limit checks
    allowed_to_send, block_reason = can_send_to_lead(db, lead, hustle, ch)
    if not allowed_to_send:
        status_code = 429 if "Daily limit" in block_reason else 403
        raise HTTPException(status_code=status_code, detail=f"Safety brake: {block_reason}")

    existing_key = db.query(OutboxItem).filter(OutboxItem.unique_key == unique_key).first()
    if existing_key:
        raise HTTPException(
            status_code=409,
            detail=f"No-double-send brake: Outbox item with unique_key '{unique_key}' already exists (status: {existing_key.status}).",
        )





def check_daily_channel_limit(db: Session, hustle: Hustle, channel: str) -> Tuple[bool, int, int]:
    """Safety Check 1: Verifies daily outreach cap for a channel (IST-based count)."""
    limits = hustle.channel_limits or {}
    max_allowed = int(limits.get(channel.lower(), 20))
    sent_today = get_today_channel_send_count(db, hustle.id, channel)
    return (sent_today < max_allowed), sent_today, max_allowed


def check_do_not_contact(lead: Lead) -> bool:
    """Safety Check 2: Returns True if contact is strictly forbidden."""
    return bool(lead.do_not_contact or lead.is_archived)
