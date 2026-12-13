from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Tuple
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.entities import (
    AvailabilityDay,
    Commitment,
    Hustle,
    Lead,
    Message,
    Package,
    TrackingEvent,
)

IST = ZoneInfo("Asia/Kolkata")


def compute_fit_score(
    facts: List[Any],
    has_doctor_name: bool,
    has_phone: bool,
    has_ig: bool,
    ai_fields: Dict[str, Any],
) -> Tuple[int, List[str]]:
    """Calculates acquisition fit score (0-100) and rationale."""
    score = 0
    reasons: List[str] = []

    if has_doctor_name:
        score += 25
        reasons.append("Identified lead doctor name (+25)")
    if has_phone:
        score += 25
        reasons.append("Verified direct phone number (+25)")
    if has_ig:
        score += 15
        reasons.append("Active Instagram presence found (+15)")

    verified_facts = [f for f in facts if getattr(f, "verified_by_two_sources", False)]
    if len(verified_facts) >= 2:
        score += 20
        reasons.append(f"{len(verified_facts)} facts cross-verified across 2+ sources (+20)")
    elif facts:
        score += 10
        reasons.append(f"{len(facts)} facts researched (+10)")

    if ai_fields.get("multi_doctor_or_implant_center") is True:
        score += 15
        reasons.append("Multi-doctor / implant center identified (+15)")

    return min(100, score), reasons


def compute_intent_score(events: List[TrackingEvent], messages: List[Message]) -> Tuple[int, List[str]]:
    """Rule-based Intent score (0-100) with time decay and transparent reasons."""
    now = datetime.now(timezone.utc)
    score = 0
    reasons: List[str] = []

    non_bot_events = [e for e in events if not e.is_bot]
    page_views = [e for e in non_bot_events if e.event_type == "page_view"]
    design_choices = [e for e in non_bot_events if e.event_type == "design_choice"]
    wa_taps = [e for e in non_bot_events if e.event_type == "whatsapp_tap"]
    total_dwell = sum((e.duration_seconds or 0) for e in non_bot_events)

    if page_views:
        score += 25
        reasons.append(f"Opened demo link ({len(page_views)}x) (+25)")
        if len(page_views) >= 2:
            score += 15
            reasons.append("Repeat demo visits (+15)")

    if total_dwell >= 30:
        score += 15
        reasons.append(f"Spent {total_dwell}s exploring sections (+15)")

    if design_choices:
        chosen = design_choices[0].design_chosen
        score += 25
        reasons.append(f"Selected '{chosen.title()}' design on choice page (+25)")

    if wa_taps:
        score += 25
        reasons.append("Tapped WhatsApp CTA button on demo (+25)")

    inbound_msgs = [m for m in messages if m.direction == "inbound"]
    if inbound_msgs:
        latest_inbound = inbound_msgs[-1]
        if latest_inbound.ai_label == "interested":
            score += 35
            reasons.append("Replied with positive interest (+35)")
        elif latest_inbound.ai_label == "price_question":
            score += 30
            reasons.append("Asked about pricing/packages (+30)")
        elif latest_inbound.ai_label == "stop":
            return 0, ["Requested Do-Not-Contact (0)"]
        else:
            score += 20
            reasons.append("Replied to outreach (+20)")

    # Apply time decay if last event/reply is older than 5 days
    latest_ts = None
    for e in non_bot_events:
        ts = e.created_at
        if ts:
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            if latest_ts is None or ts > latest_ts:
                latest_ts = ts
    if latest_ts:
        days_idle = (now - latest_ts).days
        if days_idle >= 5 and score > 0:
            decay = min(score - 5, days_idle * 3)
            if decay > 0:
                score -= decay
                reasons.append(f"Time fade ({days_idle}d since last activity) (-{decay})")

    return max(0, min(100, score)), reasons


def compute_stock_plan(db: Session, hustle: Hustle) -> Dict[str, Any]:
    """
    Stock planner rule (Page 6):
    Ready packages must cover the planned sends until the system can next refill,
    plus a buffer that is larger on away/off days. If stock is short, a refill is triggered.
    """
    today = datetime.now(timezone.utc).date()
    upcoming_days = []
    away_or_off_days = 0

    for offset in range(7):
        d = today + timedelta(days=offset)
        d_str = d.isoformat()
        row = db.query(AvailabilityDay).filter(AvailabilityDay.date_str == d_str).first()
        mode = row.mode if row else "normal"
        upcoming_days.append({"date": d_str, "mode": mode})
        if mode in ("away", "off"):
            away_or_off_days += 1

    goals = hustle.channel_goals or {}
    daily_send_goal = sum(int(v) for v in goals.values()) or 15
    min_stock_days = max(1, hustle.minimum_stock_days or 3)
    effective_buffer_days = min_stock_days + away_or_off_days
    required_ready_packages = daily_send_goal * effective_buffer_days

    ready_packages_count = (
        db.query(func.count(Package.id))
        .join(Lead, Package.lead_id == Lead.id)
        .filter(
            Lead.hustle_id == hustle.id,
            Lead.is_archived == False,  # noqa: E712
            Lead.do_not_contact == False,  # noqa: E712
            Package.status.in_(["ready_for_review", "approved"]),
            Package.self_check_passed == True,  # noqa: E712
        )
        .scalar()
        or 0
    )

    shortfall = max(0, required_ready_packages - ready_packages_count)
    return {
        "hustle_id": hustle.id,
        "hustle_name": hustle.name,
        "daily_send_goal": daily_send_goal,
        "minimum_stock_days": min_stock_days,
        "upcoming_away_or_off_days": away_or_off_days,
        "effective_buffer_days": effective_buffer_days,
        "required_ready_packages": required_ready_packages,
        "current_ready_packages": ready_packages_count,
        "shortfall": shortfall,
        "needs_refill": shortfall > 0,
        "upcoming_schedule": upcoming_days,
    }


def _make_due_at_ist(base_utc: datetime, days_offset: int, hour_ist: int = 18) -> datetime:
    """Returns a timezone-aware UTC datetime = base_utc + days_offset days at hour_ist:00 IST."""
    base_ist = base_utc.astimezone(IST)
    target_ist = (base_ist + timedelta(days=days_offset)).replace(
        hour=hour_ist, minute=0, second=0, microsecond=0
    )
    return target_ist.astimezone(timezone.utc)


def parse_promises_and_snoozes(
    lead_id: int,
    text: str,
    direction: str,
    ref_time: datetime,
) -> List[Commitment]:
    """Promise and snooze parser. All due_at timestamps are computed in IST (item 23)."""
    proposals: List[Commitment] = []
    lowered = text.lower()
    who = "lead" if direction == "inbound" else "us"

    # Ensure ref_time is timezone-aware
    if ref_time.tzinfo is None:
        ref_time = ref_time.replace(tzinfo=timezone.utc)

    if "next monday" in lowered:
        days_ahead = (0 - ref_time.astimezone(IST).weekday() + 7) % 7 or 7
        proposals.append(
            Commitment(
                lead_id=lead_id,
                who_owes_it=who,
                what="Follow up next Monday",
                raw_phrase="next Monday",
                due_at=_make_due_at_ist(ref_time, days_ahead),
                status="proposed",
            )
        )
    elif "after diwali" in lowered:
        proposals.append(
            Commitment(
                lead_id=lead_id,
                who_owes_it="us",
                what="Follow up after Diwali break",
                raw_phrase="after Diwali",
                due_at=_make_due_at_ist(ref_time, 5),
                status="proposed",
            )
        )
    elif "next week" in lowered:
        proposals.append(
            Commitment(
                lead_id=lead_id,
                who_owes_it="us",
                what="Check back next week",
                raw_phrase="next week",
                due_at=_make_due_at_ist(ref_time, 7),
                status="proposed",
            )
        )
    elif "tomorrow" in lowered or "kal" in lowered.split():
        proposals.append(
            Commitment(
                lead_id=lead_id,
                who_owes_it=who,
                what="Follow up tomorrow",
                raw_phrase="tomorrow",
                due_at=_make_due_at_ist(ref_time, 1),
                status="proposed",
            )
        )
    return proposals


