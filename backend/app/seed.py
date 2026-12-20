from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from .models import (
    AvailabilityDay,
    Hustle,
    Lead,
    Objection,
    OutboxItem,
    RunLog,
    SmartView,
    Stage,
)


def seed_initial_data(db: Session, include_demo_leads: bool = False) -> Hustle:
    """Seeds the Dental Clinics hustle, stages, smart views, and objection library.

    All fake/seed clinics have been removed so startup never re-seeds fake data.
    """
    existing = db.query(Hustle).filter(Hustle.slug == "dental-clinics").first()
    if existing:
        updated = False
        if existing.allowed_channels != ["whatsapp"]:
            existing.allowed_channels = ["whatsapp"]
            updated = True
        if updated:
            db.commit()
            db.refresh(existing)
        return existing

    now = datetime.now(timezone.utc)

    dental = Hustle(
        slug="dental-clinics",
        name="Dental Clinics (No Website)",
        description="Finds high-rated dental clinics in Delhi NCR with no website, builds 3 custom Next.js demos + walkthrough video, and dispatches via WhatsApp.",
        proof_asset_type="3_demo_sites_and_video",
        search_query="dental clinic in Delhi NCR",
        pipeline_steps=[
            "find",
            "confirm_no_website",
            "research",
            "channel_check",
            "build",
            "self_check",
            "record",
        ],
        allowed_channels=["whatsapp"],
        channel_limits={"whatsapp": 20},
        channel_goals={"whatsapp": 15},
        minimum_stock_days=3,
        template_set={
            "modern": "/modern/{slug}",
            "premium": "/premium/{slug}",
            "warm": "/warm/{slug}",
            "choice_page": "/demo/{slug}",
        },
        followup_sequence=[
            {"day_offset": 0, "step": "initial_pitch", "label": "3 Demo Links + Walkthrough Video"},
            {"day_offset": 3, "step": "followup_1", "label": "Design Preference Check-in"},
            {"day_offset": 7, "step": "followup_2", "label": "Link Expiry Reminder"},
        ],
        ai_field_questions=[
            {
                "key": "multi_doctor_or_implant_center",
                "question": "Is this a multi-doctor or specialist implant center?",
            },
            {
                "key": "has_active_instagram_reels",
                "question": "Does the clinic actively post patient transformations on Instagram?",
            },
            {
                "key": "primary_specialty",
                "question": "What is the lead doctor's primary MDS specialty (Endodontics, Orthodontics, Prosthodontics, General)?",
            },
        ],
        custom_field_defs=[
            {"key": "degrees", "label": "Doctor Degrees", "type": "text"},
            {"key": "consultation_fee", "label": "Consultation Fee", "type": "text"},
            {"key": "operating_hours", "label": "Operating Hours", "type": "text"},
        ],
        autonomy_mode="copilot",
        deal_value_inr=15000,
        is_active=True,
    )
    db.add(dental)
    db.flush()

    stage_defs = [
        ("discovered", "1. Discovered & Researching", 1, "slate", False, False),
        ("package_ready", "2. Review Tray (Ready)", 2, "indigo", False, False),
        ("queued", "3. Approved & Outbox", 3, "blue", False, False),
        ("contacted", "4. Pitch Sent", 4, "amber", False, False),
        ("follow_up", "5. Follow-Up", 5, "violet", False, False),
        ("viewed_demo", "6. Viewed Demo", 6, "purple", False, False),
        ("replied", "7. Replied / Warm", 7, "emerald", False, False),
        ("won", "8. Won (Client)", 8, "green", True, False),
        ("lost", "9. Lost / Closed", 9, "rose", False, True),
    ]
    for slug, name, order, color, is_won, is_lost in stage_defs:
        st = Stage(
            hustle_id=dental.id,
            slug=slug,
            name=name,
            order=order,
            color=color,
            is_won=is_won,
            is_lost=is_lost,
        )
        db.add(st)

    smart_views = [
        ("all_active", "All Active Pipeline", "LayoutGrid", {"archived": False}, 1),
        ("review_tray", "Review Tray (Approve & Send)", "CheckCircle2", {"stage_slug": "package_ready"}, 2),
        ("due_today", "Due Today & Overdue", "Clock", {"due": "today_or_overdue"}, 3),
        ("hot_intent", "Hot Demo Viewers", "Flame", {"min_intent": 40}, 4),
        ("replied_warm", "Active Replies", "MessageSquare", {"stage_slug": "replied"}, 5),
        ("no_reply_5d", "Follow-up Queue (Stale)", "RefreshCw", {"stage_slug": "contacted"}, 6),
        ("archived", "Archived & DNC", "Archive", {"archived": True}, 7),
    ]
    for slug, name, icon, spec, order in smart_views:
        db.add(
            SmartView(
                hustle_id=dental.id,
                slug=slug,
                name=name,
                icon=icon,
                filter_spec=spec,
                sort_order=order,
            )
        )

    objections = [
        (
            "High Price / Budget Concern",
            ["too expensive", "budget issue", "price is high", "can do cheaper"],
            [
                {
                    "text": "Completely understand, Dr. {doctor_name}! Unlike agencies that charge Rs. 40k upfront plus monthly retainers, our Rs. 15,000 setup is a one-time fee with zero recurring maintenance charges. It pays for itself with just 2-3 new RCT or implant patients.",
                    "lang": "en",
                    "wins": 7,
                }
            ],
            14,
            8,
        ),
        (
            "Already Have Instagram / Practo",
            ["already have instagram", "practo", "justdial", "don't need website"],
            [
                {
                    "text": "Completely agree Instagram and Practo are great for discovery, Dr. {doctor_name}! The gap is that on Practo, patients see 5 competing clinics right next to your profile, whereas your own website on Google Maps sends 100% of high-intent implant/RCT patients straight to your WhatsApp. Since your preview is already built, tap the link once when free between OPDs!",
                    "lang": "en",
                    "wins": 5,
                }
            ],
            11,
            5,
        ),
        (
            "Busy in OPD / Call Next Week",
            ["busy", "in opd", "next week", "monday", "after diwali", "call later"],
            [
                {
                    "text": "No rush at all, Dr. {doctor_name}! Have a smooth OPD. I have extended your clinic's demo link so it stays live for you till {followup_day}. Will drop a quick reminder then.",
                    "lang": "en",
                    "wins": 8,
                }
            ],
            19,
            12,
        ),
    ]
    for label, triggers, replies, enc, prog in objections:
        db.add(
            Objection(
                hustle_id=dental.id,
                label=label,
                trigger_phrases=triggers,
                best_replies=replies,
                times_encountered=enc,
                times_progressed=prog,
            )
        )

    # Seed upcoming 7 days availability
    for offset in range(7):
        d_str = (now.date() + timedelta(days=offset)).isoformat()
        db.add(AvailabilityDay(date_str=d_str, mode="normal", note="Standard 9 AM - Midnight window"))

    db.commit()
    db.refresh(dental)
    return dental


_VERIFIER_RUN_ID = "verifier-seed"
_VERIFIER_JOB_TYPE = "verifier_seed_discovery"

_VERIFIER_LEADS = [
    {
        "slug": "verifier-apex-dental-south-ex",
        "name": "Apex Dental Care",
        "doctor_name": "Dr. Rohan Mehta",
        "locality": "South Extension",
        "city": "Delhi NCR",
        "primary_phone": "+919810000101",
        "stage_slug": "discovered",
        "status": "VERIFIED_READY",
        "fit_score": 82,
        "intent_score": 10,
        "next_action": "Run demo build generation",
        "due_hours": 4,
    },
    {
        "slug": "verifier-bright-smile-gk",
        "name": "Bright Smile Studio",
        "doctor_name": "Dr. Ananya Kapoor",
        "locality": "Greater Kailash",
        "city": "Delhi NCR",
        "primary_phone": "+919810000102",
        "stage_slug": "package_ready",
        "status": "VERIFIED_READY",
        "fit_score": 88,
        "intent_score": 25,
        "next_action": "Review demo package and approve outreach",
        "due_hours": 2,
    },
    {
        "slug": "verifier-crest-implants-lajpat",
        "name": "Crest Implant Clinic",
        "doctor_name": "Dr. Vikram Nair",
        "locality": "Lajpat Nagar",
        "city": "Delhi NCR",
        "primary_phone": "+919810000103",
        "stage_slug": "queued",
        "status": "VERIFIED_READY",
        "fit_score": 91,
        "intent_score": 35,
        "next_action": "Dispatch approved WhatsApp pitch",
        "due_hours": 1,
    },
    {
        "slug": "verifier-pearl-ortho-hauz-khas",
        "name": "Pearl Orthodontics",
        "doctor_name": "Dr. Meera Iyer",
        "locality": "Hauz Khas",
        "city": "Delhi NCR",
        "primary_phone": "+919810000104",
        "stage_slug": "contacted",
        "status": "VERIFIED_READY",
        "fit_score": 85,
        "intent_score": 45,
        "next_action": "Send day-3 design preference follow-up",
        "due_hours": 48,
    },
    {
        "slug": "verifier-crown-dental-defence-colony",
        "name": "Crown Dental Centre",
        "doctor_name": "Dr. Kabir Sharma",
        "locality": "Defence Colony",
        "city": "Delhi NCR",
        "primary_phone": "+919810000105",
        "stage_slug": "replied",
        "status": "VERIFIED_READY",
        "fit_score": 94,
        "intent_score": 72,
        "next_action": "Confirm discovery call slot",
        "due_hours": 6,
    },
]

_VERIFIER_OUTBOX = [
    {
        "unique_key": "verifier-outbox-bright-smile-initial",
        "lead_slug": "verifier-bright-smile-gk",
        "channel": "whatsapp",
        "status": "pending_approval",
        "text": "Hi Dr. Ananya, we built 3 mobile-ready website previews for Bright Smile Studio. Want to take a look?",
    },
    {
        "unique_key": "verifier-outbox-crest-implants-initial",
        "lead_slug": "verifier-crest-implants-lajpat",
        "channel": "whatsapp",
        "status": "approved",
        "text": "Hi Dr. Vikram, here are the custom demo links and walkthrough video for Crest Implant Clinic.",
    },
]


def seed_verifier_data(db: Session) -> dict[str, int]:
    """Seeds deterministic, idempotent Leads, Outbox items, and cockpit RunLog data for Verifier UI journeys."""
    hustle = seed_initial_data(db)
    now = datetime.now(timezone.utc)

    stages_by_slug = {
        stage.slug: stage
        for stage in db.query(Stage).filter(Stage.hustle_id == hustle.id).all()
    }

    leads_by_slug: dict[str, Lead] = {}
    for spec in _VERIFIER_LEADS:
        lead = db.query(Lead).filter(Lead.slug == spec["slug"]).first()
        if not lead:
            stage = stages_by_slug[spec["stage_slug"]]
            lead = Lead(
                hustle_id=hustle.id,
                stage_id=stage.id,
                slug=spec["slug"],
                name=spec["name"],
                doctor_name=spec["doctor_name"],
                locality=spec["locality"],
                city=spec["city"],
                primary_phone=spec["primary_phone"],
                phones=[spec["primary_phone"]],
                preferred_channel="whatsapp",
                status=spec["status"],
                fit_score=spec["fit_score"],
                intent_score=spec["intent_score"],
                next_action=spec["next_action"],
                next_action_due_at=now + timedelta(hours=spec["due_hours"]),
                deal_value_inr=15000,
                is_test=True,
                test_run_id=_VERIFIER_RUN_ID,
            )
            db.add(lead)
            db.flush()
        leads_by_slug[spec["slug"]] = lead

    for item_spec in _VERIFIER_OUTBOX:
        existing_item = (
            db.query(OutboxItem)
            .filter(OutboxItem.unique_key == item_spec["unique_key"])
            .first()
        )
        if not existing_item:
            lead = leads_by_slug[item_spec["lead_slug"]]
            db.add(
                OutboxItem(
                    lead_id=lead.id,
                    hustle_id=hustle.id,
                    channel=item_spec["channel"],
                    text=item_spec["text"],
                    unique_key=item_spec["unique_key"],
                    status=item_spec["status"],
                    scheduled_for=now,
                )
            )

    existing_run = (
        db.query(RunLog)
        .filter(RunLog.job_type == _VERIFIER_JOB_TYPE)
        .first()
    )
    if not existing_run:
        db.add(
            RunLog(
                hustle_id=hustle.id,
                job_type=_VERIFIER_JOB_TYPE,
                status="succeeded",
                count_found=8,
                count_passed=5,
                count_dropped=3,
                drop_reasons={"has_website": 2, "invalid_phone": 1},
                trace_logs=[{"step": "verifier_seed", "message": "Seeded deterministic Verifier run log."}],
                started_at=now - timedelta(minutes=10),
                finished_at=now - timedelta(minutes=9),
            )
        )

    db.commit()

    return {
        "leads": db.query(Lead).filter(Lead.test_run_id == _VERIFIER_RUN_ID).count(),
        "outbox": db.query(OutboxItem).filter(OutboxItem.unique_key.like("verifier-outbox-%")).count(),
        "runs": db.query(RunLog).filter(RunLog.job_type == _VERIFIER_JOB_TYPE).count(),
    }
