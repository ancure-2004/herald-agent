from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models import (
    AvailabilityDay,
    Call,
    Hustle,
    Lead,
    LeadFact,
    Message,
    Objection,
    OutboxItem,
    Package,
    RunLog,
    SmartView,
    Stage,
    TerminalLog,
    TrackingEvent,
)
from app.safety import compute_fit_score, compute_intent_score



def _backfill_calls_and_logs(db: Session, hustle: Hustle) -> bool:
    now = datetime.now(timezone.utc)
    changed = False

    if db.query(Call).count() == 0:
        sample_calls = {
            "dentique-dental-implant-centre-sector-76-noida": [
                {
                    "raw_text": "Spoke with Dr. Sneha Rao at 4:30 PM for 6 minutes. She loved the Modern template layout, especially the clean patient review section and direct WhatsApp button. Her main objection is that she already pays Practo for leads and wanted to know how this compares. I explained that Practo displays competitor clinics right next to hers, while her own website sends 100% of high-intent Google Maps visitors straight to her phone. She agreed to review the proposal and asked me to follow up on Friday with pricing options. She mentioned a budget of around Rs. 15,000-18,000.",
                    "summary": "Dr. Sneha appreciated the Modern layout and direct WhatsApp booking. Compared value against existing Practo spend and requested a formal pricing comparison before Friday follow-up.",
                    "interests": ["Modern clinic layout", "Direct WhatsApp booking button", "Google Maps review widget integration"],
                    "objections": ["Existing Practo subscription spend", "Needs confirmation on domain ownership"],
                    "commitments": [
                        {"who_owes_it": "us", "what": "Send Practo vs Website comparison sheet and proposal", "due_phrase": "by Thursday evening"},
                        {"who_owes_it": "them", "what": "Review pricing proposal with clinic partner", "due_phrase": "before Friday 11 AM"},
                    ],
                    "next_steps": ["Send WhatsApp proposal summary with domain inclusions", "Call on Friday at 11:30 AM to finalize"],
                    "prep_brief": "- Emphasize that Google Maps traffic converts at 4x higher intent than Practo directory browse.\n- Confirm free assistance with Google Business Profile verification.\n- Close on Rs. 15,000 package with complimentary .in domain.",
                    "duration_seconds": 360,
                    "outcome": "interested",
                }
            ],
            "dr-gargs-advanced-dentistry-rohini-sec9": [
                {
                    "raw_text": "Called Dr. Vivek Garg at 11:00 AM. Conversation lasted 7 minutes. Dr. Garg is expanding his Rohini clinic with a second dental chair and wants new implant patients. He was impressed by the Warm design template. He expressed concern about ongoing maintenance and who updates doctor timings if OPD hours change. I explained that timing updates are handled free via WhatsApp request within 2 hours. He committed to signing off if we include free hosting for the first year. We agreed on Rs. 16,000 total.",
                    "summary": "Dr. Garg is expanding clinic capacity and looking to acquire implant patients. Liked the Warm template. Reassured regarding ongoing maintenance and timing updates. Agreed on Rs. 16,000 with 1-year hosting included.",
                    "interests": ["Warm template design", "Implant patient acquisition", "Google Maps local SEO optimization"],
                    "objections": ["Maintenance hassle for changing OPD timings", "Hosting renewal transparency"],
                    "commitments": [
                        {"who_owes_it": "us", "what": "Send written confirmation of 1-year free hosting & 2-hr maintenance turnaround", "due_phrase": "today by 3 PM"},
                        {"who_owes_it": "them", "what": "Share clinic high-resolution photos and staff credentials", "due_phrase": "by tomorrow"},
                    ],
                    "next_steps": ["Send invoice and bank details for 50% advance token (Rs. 8,000)", "Collect clinic photo assets"],
                    "prep_brief": "- Acknowledge the clinic's new second operatory expansion.\n- Reiterate 2-hour SLA for OPD schedule updates.\n- Request clinic registration certificate for domain mapping.",
                    "duration_seconds": 420,
                    "outcome": "scheduled_call",
                }
            ],
            "dental-aesthetics-india-defence-colony": [
                {
                    "raw_text": "Closing call with Dr. Vandana Sehgal. 10 minutes. Finalized deployment to custom domain dentalaestheticsdelhi.com. Dr. Sehgal paid Rs. 20,000 via UPI. Verified all links, WhatsApp routing to clinic front desk (+919811009988), and Google Analytics tracking. Client expressed high satisfaction with the Premium luxury aesthetic.",
                    "summary": "Client closed and onboarded. Custom domain launched and full payment of Rs. 20,000 received. Clinic staff trained on WhatsApp lead notifications.",
                    "interests": ["Luxury aesthetics", "Ultra-fast mobile load time", "Custom domain configuration"],
                    "objections": ["None remaining - fully resolved"],
                    "commitments": [
                        {"who_owes_it": "us", "what": "Monthly analytics traffic summary on 1st of each month", "due_phrase": "monthly"},
                        {"who_owes_it": "them", "what": "Provide video testimonial after 30 days of live usage", "due_phrase": "in 30 days"},
                    ],
                    "next_steps": ["Send welcome onboarding kit and QR code standee design for clinic reception"],
                    "prep_brief": "- Check 30-day traffic numbers in Google Analytics.\n- Inquire about patient feedback on mobile booking.\n- Request Google review / video testimonial.",
                    "duration_seconds": 600,
                    "outcome": "completed",
                }
            ],
            "city-dental-clinic-karol-bagh": [
                {
                    "raw_text": "Brief courtesy call to Dr. Rajesh Batra after initial inquiry. 2 minutes. Dr. Batra confirmed he is transitioning ownership of the Karol Bagh clinic to a junior associate and retiring from active practice at the end of the quarter. Not interested in investing in digital marketing or website assets at this time. Requested no further communications.",
                    "summary": "Dr. Batra confirmed retirement and clinic ownership transition. Zero interest in digital marketing investments. Flagged as DNC.",
                    "interests": ["None"],
                    "objections": ["Doctor retiring from active clinical practice"],
                    "commitments": [
                        {"who_owes_it": "us", "what": "Respect DNC and remove from all automated sequences", "due_phrase": "immediate"}
                    ],
                    "next_steps": ["Archive lead record and mark DNC permanently"],
                    "prep_brief": "- Do not contact. Lead is archived due to doctor retirement.",
                    "duration_seconds": 120,
                    "outcome": "not_interested",
                }
            ],
        }
        for slug, c_list in sample_calls.items():
            lead = db.query(Lead).filter(Lead.slug == slug).first()
            if lead:
                for c_item in c_list:
                    call_obj = Call(
                        lead_id=lead.id,
                        raw_text=c_item["raw_text"],
                        summary=c_item.get("summary", ""),
                        interests=c_item.get("interests", []),
                        objections=c_item.get("objections", []),
                        commitments=c_item.get("commitments", []),
                        next_steps=c_item.get("next_steps", []),
                        prep_brief=c_item.get("prep_brief", ""),
                        duration_seconds=c_item.get("duration_seconds", 0),
                        outcome=c_item.get("outcome", "completed"),
                        created_at=now - timedelta(hours=6),
                    )
                    db.add(call_obj)
                changed = True

    if db.query(TerminalLog).count() == 0:
        logs_seed_data = [
            ("discovery", "info", "Starting Google Places search for 'dental clinic Rajouri Garden West Delhi'", {"query": "dental clinic Rajouri Garden", "target_count": 10}, 180),
            ("discovery", "info", "Discovered 14 raw Google Places candidates in West Delhi", {"count_found": 14}, 175),
            ("discovery", "info", "Fast Website Filter: Checking domains for 14 candidates", {}, 170),
            ("discovery", "warn", "Candidate 'Clove Dental Rajouri' dropped: Chain hospital detected", {"reason": "hospital_chain"}, 168),
            ("discovery", "info", "Candidate 'Dr. Bhalla Dental Oasis' has no official website (Instagram link only)", {"place_id": "ChIJ_rajouri_01"}, 165),
            ("discovery", "info", "Phone & WhatsApp verification: +919811882211 valid Indian mobile prefix (981)", {"carrier": "Airtel"}, 162),
            ("discovery", "info", "Candidate staged: 'Dr. Bhalla Dental Oasis' (Fit Score: 85, Stage: DISCOVERED)", {"lead_slug": "dr-bhallas-dental-oasis-rajouri-garden"}, 160),
            ("discovery", "info", "Starting local pool search for 'Dwarka Sector 12'", {"locality": "Dwarka Sector 12"}, 155),
            ("discovery", "info", "Evaluating candidate 'Dental Care & Implant Studio' (Dr. Megha Singhal)", {}, 150),
            ("discovery", "info", "Verified 2-source Practo credentials for Dr. Megha Singhal (BDS, MDS Ortho)", {"confidence": 0.98}, 145),
            ("discovery", "info", "Candidate staged: 'Dental Care & Implant Studio' (Fit Score: 82, Stage: DISCOVERED)", {"lead_slug": "dental-care-implant-studio-dwarka-sec12"}, 140),
            ("discovery", "info", "Discovery run complete: 14 found, 6 passed website filter, 2 staged, 8 dropped", {"passed": 2, "dropped": 8}, 135),
            ("building", "info", "Demo Factory: Polling FIFO staged leads with no packages", {"batch_size": 3}, 120),
            ("building", "info", "Claimed lead #1: 'Krystal Dental Care & Implant Centre' (Malviya Nagar)", {}, 118),
            ("building", "info", "Generating multi-template payload: Modern, Premium, Warm JSON definitions", {"slug": "krystal-dental-care-malviya-nagar"}, 115),
            ("building", "info", "Executing clinic self-check gate: verifying hours, phone, map, no banned medical claims", {}, 112),
            ("building", "info", "Self-check gate PASSED for 'Krystal Dental Care' (Quality Score: 98/100)", {"checks": 5}, 110),
            ("building", "info", "Invoking Playwright mobile walkthrough batch recorder on port 3001", {"duration_s": 45}, 105),
            ("building", "info", "Recorded mobile walkthrough video: recordings/krystal-dental-care-malviya-nagar.mp4 (6.4 MB)", {}, 100),
            ("building", "info", "Claimed lead #2: 'Smile On Dental Clinic' (Sector 51, Gurugram)", {}, 95),
            ("building", "info", "Building Warm & Premium layouts with clinic hours schedule", {}, 90),
            ("building", "info", "Batch build complete: 3 packages created, all 3 passed self-check gates", {"batch_built": 3}, 85),
            ("outreach", "info", "Outreach Dispatcher started: Checking active WhatsApp session (.wa_session)", {"driver": "playwright"}, 60),
            ("outreach", "info", "Dentist break schedule check: Current time 02:35 PM IST within afternoon OPD window (01:30 - 04:30 PM)", {"window": "afternoon_break"}, 58),
            ("outreach", "info", "Fetched active outbox queue: 2 approved messages pending dispatch", {"queue_depth": 2}, 55),
            ("outreach", "info", "Human pacing delay: waiting 120s before dispatching next WhatsApp pitch", {"delay_s": 120}, 50),
            ("outreach", "info", "Dispatching 2-part WhatsApp pitch to Dr. Vikas Sharma (+919811445566)", {"template": "initial_pitch"}, 45),
            ("outreach", "info", "WhatsApp dispatch delivered to Dr. Vikas Sharma (Lead: prime-dental-care-tilak-nagar)", {"delivery_status": "sent"}, 40),
            ("outreach", "info", "Tracking webhook: Demo page opened by Dr. Vikas Sharma (User-Agent: iOS Safari Mobile)", {"event": "page_view", "dwell_s": 82}, 30),
            ("outreach", "info", "Design choice captured: Dr. Vikas Sharma selected 'Premium' layout", {"design": "premium"}, 25),
            ("outreach", "info", "Inbound WhatsApp reply received from Dr. Sneha Rao (+919811998877): 'Saw Modern preview, what is pricing?'", {"ai_label": "price"}, 20),
            ("outreach", "info", "AI Reply Copilot generated 3 contextual suggestions for Dr. Sneha Rao in 1.4s", {"model": "gemini-3.8-flash"}, 15),
            ("outreach", "warn", "Inbound reply from Dr. Rajesh Batra: 'Please stop messaging me. STOP' -> Auto-triggered Do-Not-Contact safety brake", {"brake": "DNC_ACTIVATED"}, 10),
        ]
        for service, level, msg, meta, offset_min in logs_seed_data:
            t_log = TerminalLog(
                service=service,
                level=level,
                hustle_id=hustle.id,
                message=msg,
                metadata_json=meta,
                created_at=now - timedelta(minutes=offset_min),
            )
            db.add(t_log)
        changed = True

    return changed



def seed_demo_leads(db: Session, dental: Hustle, stage_map: Dict[str, Stage], now: datetime) -> None:
    try:
        from mock_seed_data_a import get_leads as get_a
        from mock_seed_data_b import get_leads as get_b
        from mock_seed_data_c import get_leads as get_c
    except ImportError:
        from backend.mock_seed_data_a import get_leads as get_a
        from backend.mock_seed_data_b import get_leads as get_b
        from backend.mock_seed_data_c import get_leads as get_c
    sample_leads = get_a(now) + get_b(now) + get_c(now)

    # Item 12: Use the same SSOT slug→status mapping as sync_lead_stage_and_status
    # so seed data never diverges from production stage transitions.
    _SEED_SLUG_TO_STATUS = {
        "staged": "STAGED",
        "discovered": "STAGED",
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
        "archived": "DNC",
    }
    for item in sample_leads:
        status = item.get("status")
        if not status:
            status = _SEED_SLUG_TO_STATUS.get(item["stage_slug"].lower(), "STAGED")

        lead = Lead(
            hustle_id=dental.id,
            stage_id=stage_map[item["stage_slug"]].id,
            slug=item["slug"],
            name=item["name"],
            doctor_name=item["doctor_name"],
            locality=item["locality"],
            city=item["city"],
            address=item["address"],
            primary_phone=item["primary_phone"],
            phones=[item["primary_phone"]],
            instagram_handle=item["instagram_handle"],
            preferred_channel="whatsapp",
            status=status,
            automation_enabled=item.get("automation_enabled", True),
            needs_followup=item.get("needs_followup", False),
            do_not_contact=item.get("do_not_contact", False),
            do_not_contact_reason=item.get("do_not_contact_reason", ""),
            next_action=item["next_action"],
            next_action_due_at=now + timedelta(hours=item["due_offset_hours"]),
            custom_fields=item["custom_fields"],
            ai_fields=item["ai_fields"],
            what_changed_summary=item["what_changed"],
            deal_value_inr=item.get("deal_value_inr", 15000),
        )
        db.add(lead)
        db.flush()

        fact_objs = []
        for f_field, f_val, f_src, f_ver in item["facts"]:
            fo = LeadFact(
                lead_id=lead.id,
                field=f_field,
                value=f_val,
                source=f_src,
                confidence=0.98 if f_ver else 0.8,
                verified_by_two_sources=f_ver,
            )
            db.add(fo)
            fact_objs.append(fo)

        # Only create packages for built leads (stages 2 to 8)
        pkg = None
        if item["stage_slug"] != "discovered":
            pkg_status = "sent" if item["stage_slug"] in ("viewed_demo", "replied", "won", "lost") else "ready_for_review"
            sent_ts = (now - timedelta(days=1)) if pkg_status == "sent" else None
            exp_ts = (sent_ts + timedelta(days=7)) if sent_ts else None

            pkg = Package(
                lead_id=lead.id,
                version=1,
                asset_links={
                    "choice_page": f"http://localhost:3001/demo/{lead.slug}",
                    "modern": f"http://localhost:3001/modern/{lead.slug}",
                    "premium": f"http://localhost:3001/premium/{lead.slug}",
                    "warm": f"http://localhost:3001/warm/{lead.slug}",
                },
                video_file_path=f"recordings/{lead.slug}.mp4",
                video_size_mb=6.4,
                clinic_payload={
                    "slug": lead.slug,
                    "clinicName": lead.name,
                    "shortName": lead.name.split("&")[0].strip(),
                    "doctor": {
                        "name": lead.doctor_name,
                        "qualifications": item["custom_fields"].get("degrees", "BDS"),
                        "consultationFee": item["custom_fields"].get("consultation_fee", "Standard OPD"),
                    },
                    "locality": lead.locality,
                    "city": lead.city,
                    "phone": lead.primary_phone,
                    "hours": {
                        "verified": True,
                        "schedule": item["custom_fields"].get("operating_hours", "Mon-Sat 10 AM - 8 PM"),
                    },
                },
                quality_score=98,
                self_check_passed=True,
                self_check_report={
                    "no_placeholders": True,
                    "no_broken_images": True,
                    "phone_and_map_present": True,
                    "mobile_layout_ok": True,
                    "no_banned_medical_claims": True,
                },
                status=pkg_status,
                sent_at=sent_ts,
                expires_at=exp_ts,
            )
            db.add(pkg)
            db.flush()

        ev_objs = []
        for ev_type, sec, des, dur in item["events"]:
            ev = TrackingEvent(
                lead_id=lead.id,
                package_id=pkg.id if pkg else None,
                event_type=ev_type,
                section=sec,
                design_chosen=des,
                duration_seconds=dur,
                is_bot=False,
            )
            db.add(ev)
            ev_objs.append(ev)

        msg_objs = []
        for m_item in item["messages"]:
            ch = m_item[0]
            direction = m_item[1]
            txt = m_item[2]
            label = m_item[3]
            deliv_status = m_item[4] if len(m_item) > 4 else ("sent" if direction == "outbound" else "delivered")
            m = Message(
                lead_id=lead.id,
                channel=ch,
                direction=direction,
                text=txt,
                ai_label=label,
                delivery_status=deliv_status,
            )
            db.add(m)
            msg_objs.append(m)

        if item.get("calls"):
            for c_item in item["calls"]:
                call_obj = Call(
                    lead_id=lead.id,
                    raw_text=c_item["raw_text"],
                    summary=c_item.get("summary", ""),
                    interests=c_item.get("interests", []),
                    objections=c_item.get("objections", []),
                    commitments=c_item.get("commitments", []),
                    next_steps=c_item.get("next_steps", []),
                    prep_brief=c_item.get("prep_brief", ""),
                    duration_seconds=c_item.get("duration_seconds", 0),
                    outcome=c_item.get("outcome", "completed"),
                    created_at=now - timedelta(hours=6),
                )
                db.add(call_obj)

        if item.get("outbox_items"):
            for ob_item in item["outbox_items"]:
                outbox_obj = OutboxItem(
                    lead_id=lead.id,
                    hustle_id=dental.id,
                    channel=ob_item.get("channel", "whatsapp"),
                    text=ob_item["text"],
                    unique_key=ob_item.get("unique_key", f"lead:{lead.id}:ch:whatsapp:step:{ob_item.get('step_tag', 'initial_pitch')}"),
                    status=ob_item.get("status", "queued"),
                    scheduled_for=now + timedelta(hours=ob_item.get("offset_hours", 2)),
                )
                db.add(outbox_obj)

        fit, fit_r = compute_fit_score(
            fact_objs,
            bool(lead.doctor_name),
            bool(lead.primary_phone),
            bool(lead.instagram_handle),
            lead.ai_fields,
        )
        intent, intent_r = compute_intent_score(ev_objs, msg_objs)
        lead.fit_score = fit
        lead.fit_reasons = fit_r
        lead.intent_score = intent
        lead.intent_reasons = intent_r

    # Seed 30+ structured terminal logs for Discovery, Building, and Outreach terminals
    terminal_logs_data = [
        # 12 Discovery logs
        ("discovery", "info", "Starting Google Places search for 'dental clinic Rajouri Garden West Delhi'", {"query": "dental clinic Rajouri Garden", "target_count": 10}, 180),
        ("discovery", "info", "Discovered 14 raw Google Places candidates in West Delhi", {"count_found": 14}, 175),
        ("discovery", "info", "Fast Website Filter: Checking domains for 14 candidates", {}, 170),
        ("discovery", "warn", "Candidate 'Clove Dental Rajouri' dropped: Chain hospital detected", {"reason": "hospital_chain"}, 168),
        ("discovery", "info", "Candidate 'Dr. Bhalla Dental Oasis' has no official website (Instagram link only)", {"place_id": "ChIJ_rajouri_01"}, 165),
        ("discovery", "info", "Phone & WhatsApp verification: +919811882211 valid Indian mobile prefix (981)", {"carrier": "Airtel"}, 162),
        ("discovery", "info", "Candidate staged: 'Dr. Bhalla Dental Oasis' (Fit Score: 85, Stage: DISCOVERED)", {"lead_slug": "dr-bhallas-dental-oasis-rajouri-garden"}, 160),
        ("discovery", "info", "Starting local pool search for 'Dwarka Sector 12'", {"locality": "Dwarka Sector 12"}, 155),
        ("discovery", "info", "Evaluating candidate 'Dental Care & Implant Studio' (Dr. Megha Singhal)", {}, 150),
        ("discovery", "info", "Verified 2-source Practo credentials for Dr. Megha Singhal (BDS, MDS Ortho)", {"confidence": 0.98}, 145),
        ("discovery", "info", "Candidate staged: 'Dental Care & Implant Studio' (Fit Score: 82, Stage: DISCOVERED)", {"lead_slug": "dental-care-implant-studio-dwarka-sec12"}, 140),
        ("discovery", "info", "Discovery run complete: 14 found, 6 passed website filter, 2 staged, 8 dropped", {"passed": 2, "dropped": 8}, 135),

        # 10 Building / Demo Factory logs
        ("building", "info", "Demo Factory: Polling FIFO staged leads with no packages", {"batch_size": 3}, 120),
        ("building", "info", "Claimed lead #1: 'Krystal Dental Care & Implant Centre' (Malviya Nagar)", {}, 118),
        ("building", "info", "Generating multi-template payload: Modern, Premium, Warm JSON definitions", {"slug": "krystal-dental-care-malviya-nagar"}, 115),
        ("building", "info", "Executing clinic self-check gate: verifying hours, phone, map, no banned medical claims", {}, 112),
        ("building", "info", "Self-check gate PASSED for 'Krystal Dental Care' (Quality Score: 98/100)", {"checks": 5}, 110),
        ("building", "info", "Invoking Playwright mobile walkthrough batch recorder on port 3001", {"duration_s": 45}, 105),
        ("building", "info", "Recorded mobile walkthrough video: recordings/krystal-dental-care-malviya-nagar.mp4 (6.4 MB)", {}, 100),
        ("building", "info", "Claimed lead #2: 'Smile On Dental Clinic' (Sector 51, Gurugram)", {}, 95),
        ("building", "info", "Building Warm & Premium layouts with clinic hours schedule", {}, 90),
        ("building", "info", "Batch build complete: 3 packages created, all 3 passed self-check gates", {"batch_built": 3}, 85),

        # 11 Outreach / Closer logs
        ("outreach", "info", "Outreach Dispatcher started: Checking active WhatsApp session (.wa_session)", {"driver": "playwright"}, 60),
        ("outreach", "info", "Dentist break schedule check: Current time 02:35 PM IST within afternoon OPD window (01:30 - 04:30 PM)", {"window": "afternoon_break"}, 58),
        ("outreach", "info", "Fetched active outbox queue: 2 approved messages pending dispatch", {"queue_depth": 2}, 55),
        ("outreach", "info", "Human pacing delay: waiting 120s before dispatching next WhatsApp pitch", {"delay_s": 120}, 50),
        ("outreach", "info", "Dispatching 2-part WhatsApp pitch to Dr. Vikas Sharma (+919811445566)", {"template": "initial_pitch"}, 45),
        ("outreach", "info", "WhatsApp dispatch delivered to Dr. Vikas Sharma (Lead: prime-dental-care-tilak-nagar)", {"delivery_status": "sent"}, 40),
        ("outreach", "info", "Tracking webhook: Demo page opened by Dr. Vikas Sharma (User-Agent: iOS Safari Mobile)", {"event": "page_view", "dwell_s": 82}, 30),
        ("outreach", "info", "Design choice captured: Dr. Vikas Sharma selected 'Premium' layout", {"design": "premium"}, 25),
        ("outreach", "info", "Inbound WhatsApp reply received from Dr. Sneha Rao (+919811998877): 'Saw Modern preview, what is pricing?'", {"ai_label": "price"}, 20),
        ("outreach", "info", "AI Reply Copilot generated 3 contextual suggestions for Dr. Sneha Rao in 1.4s", {"model": "gemini-3.8-flash"}, 15),
        ("outreach", "warn", "Inbound reply from Dr. Rajesh Batra: 'Please stop messaging me. STOP' -> Auto-triggered Do-Not-Contact safety brake", {"brake": "DNC_ACTIVATED"}, 10),
    ]
    for service, level, msg, meta, offset_min in terminal_logs_data:
        t_log = TerminalLog(
            service=service,
            level=level,
            hustle_id=dental.id,
            message=msg,
            metadata_json=meta,
            created_at=now - timedelta(minutes=offset_min),
        )
        db.add(t_log)
