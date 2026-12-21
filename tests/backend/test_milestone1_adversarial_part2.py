import threading

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.exceptions import MethodNotAllowedError
from app.db.schema_migrations import ensure_schema_columns
from app.db.session import Base
from app.models.entities import Call, Hustle, Lead, Message, OutboxItem, TerminalLog
from app.schemas.call import CallOut
from app.schemas.message import MessageCreate, MessageOut
from app.schemas.terminal_log import TerminalLogOut
from app.seed import seed_initial_data
from app.services.message_service import MessageService


@pytest.fixture
def adversarial_db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    Session = sessionmaker(bind=engine)
    db = Session()
    seed_initial_data(db, include_demo_leads=True)
    yield db
    db.close()


# ============================================================================
# 1. BOUNDARY CONDITIONS ON CALL MODEL
# ============================================================================


def test_message_delivery_status_transition_simulation(adversarial_db):
    """Simulate worker workflow: message begins as 'queued', then transitions to 'sent' or 'failed'."""
    lead = adversarial_db.query(Lead).first()

    # Step 1: Outgoing message queued for automation
    msg = Message(
        lead_id=lead.id,
        channel="whatsapp",
        direction="outbound",
        text="Pitch message to be dispatched via Playwright",
        delivery_status="queued",
    )
    adversarial_db.add(msg)
    adversarial_db.commit()
    adversarial_db.refresh(msg)
    assert msg.delivery_status == "queued"

    # Step 2: Automation worker successfully delivers message
    msg.delivery_status = "sent"
    adversarial_db.commit()
    adversarial_db.refresh(msg)
    assert msg.delivery_status == "sent"

    # Step 3: Failure scenario on another message
    msg_fail = Message(
        lead_id=lead.id,
        channel="whatsapp",
        direction="outbound",
        text="Pitch message that encountered timeout",
        delivery_status="queued",
    )
    adversarial_db.add(msg_fail)
    adversarial_db.commit()
    adversarial_db.refresh(msg_fail)

    # Worker marks failed
    msg_fail.delivery_status = "failed"
    msg_fail.metadata_json = {"error": "Playwright navigation timeout"}
    adversarial_db.commit()
    adversarial_db.refresh(msg_fail)
    assert msg_fail.delivery_status == "failed"
    assert msg_fail.metadata_json.get("error") == "Playwright navigation timeout"


def test_message_immutability_rule_enforced(adversarial_db):
    """Verify that MessageService.modify_message_blocked raises MethodNotAllowedError."""
    with pytest.raises(MethodNotAllowedError) as exc_info:
        MessageService.modify_message_blocked()
    assert "Messages are immutable" in str(exc_info.value)


def test_message_linked_with_outbox_item_and_cascade(adversarial_db):
    """Verify Message foreign key link to OutboxItem and behavior when outbox item is unlinked."""
    lead = adversarial_db.query(Lead).first()

    outbox = OutboxItem(
        lead_id=lead.id,
        hustle_id=lead.hustle_id,
        channel="whatsapp",
        text="Outbox item text",
        unique_key="adversarial_test_unique_key_1",  # gitleaks:allow
        status="sent",
    )
    adversarial_db.add(outbox)
    adversarial_db.flush()

    msg = Message(
        lead_id=lead.id,
        channel="whatsapp",
        direction="outbound",
        text="Outbox item text",
        delivery_status="sent",
        outbox_id=outbox.id,
    )
    adversarial_db.add(msg)
    adversarial_db.commit()
    adversarial_db.refresh(msg)

    assert msg.outbox_id == outbox.id
    assert msg.outbox_item.id == outbox.id

    # Test outbox item unlinked
    msg.outbox_id = None
    adversarial_db.commit()
    adversarial_db.refresh(msg)
    assert msg.outbox_id is None


# ============================================================================
# 4. INBOUND REPLY SIDE-EFFECTS
# ============================================================================


def test_inbound_reply_transitions_lead_to_replied_and_clears_needs_followup(adversarial_db):
    """Verify logging an inbound reply reliably sets lead.status='REPLIED' and clears lead.needs_followup=False."""
    # Find a lead in 'contacted' stage
    lead = adversarial_db.query(Lead).filter(Lead.stage_rel.has(slug="contacted")).first()
    assert lead is not None

    # Artificially flag lead as needing followup
    lead.needs_followup = True
    lead.status = "CONTACTED"
    adversarial_db.commit()
    adversarial_db.refresh(lead)

    assert lead.needs_followup is True
    assert lead.status == "CONTACTED"

    # Log inbound reply via MessageService
    payload = MessageCreate(
        channel="whatsapp",
        direction="inbound",
        text="Hello, we are interested in seeing the demo website for our clinic.",
    )
    msg = MessageService.append_message(adversarial_db, lead.id, payload)
    assert msg.id is not None
    assert msg.direction == "inbound"

    adversarial_db.refresh(lead)
    assert lead.status == "REPLIED", f"Expected lead status to be 'REPLIED', got {lead.status}"
    assert lead.needs_followup is False, f"Expected needs_followup to be False, got {lead.needs_followup}"
    assert lead.stage_rel.slug == "replied", f"Expected lead stage to be 'replied', got {lead.stage_rel.slug}"


def test_rapid_consecutive_inbound_replies(adversarial_db):
    """Verify that multiple consecutive inbound messages maintain lead.status='REPLIED' and needs_followup=False."""
    lead = adversarial_db.query(Lead).filter(Lead.stage_rel.has(slug="contacted")).first()
    lead.needs_followup = True
    adversarial_db.commit()

    replies = [
        "First reply: We saw your message.",
        "Second reply: Can you share Dr. Sneha's sample design?",
        "Third reply: What are your commercial terms?",
    ]

    for reply_text in replies:
        MessageService.append_message(
            adversarial_db,
            lead.id,
            MessageCreate(
                channel="whatsapp",
                direction="inbound",
                text=reply_text,
            ),
        )
        adversarial_db.refresh(lead)
        assert lead.status == "REPLIED"
        assert lead.needs_followup is False


def test_outbound_and_internal_notes_do_not_clear_needs_followup(adversarial_db):
    """Verify that internal_note and outbound messages do NOT clear needs_followup or transition status to REPLIED."""
    lead = adversarial_db.query(Lead).filter(Lead.stage_rel.has(slug="contacted")).first()
    lead.needs_followup = True
    lead.status = "CONTACTED"
    adversarial_db.commit()

    # 1. Add internal note
    MessageService.append_message(
        adversarial_db,
        lead.id,
        MessageCreate(
            channel="note",
            direction="internal_note",
            text="Internal note: Called doctor, clinic receptionist picked up.",
        ),
    )
    adversarial_db.refresh(lead)
    assert lead.needs_followup is True, "Internal note must NOT clear needs_followup"
    assert lead.status == "CONTACTED", "Internal note must NOT set status to REPLIED"

    # 2. Add outbound message
    MessageService.append_message(
        adversarial_db,
        lead.id,
        MessageCreate(
            channel="whatsapp",
            direction="outbound",
            text="Outbound nudge: Doctor, please let us know when is a good time.",
        ),
    )
    adversarial_db.refresh(lead)
    assert lead.needs_followup is True, "Outbound message must NOT clear needs_followup"
    assert lead.status == "CONTACTED", "Outbound message must NOT set status to REPLIED"


def test_inbound_stop_reply_sets_do_not_contact_and_moves_to_lost(adversarial_db):
    """Verify that an inbound message with STOP intent sets do_not_contact=True and transitions to lost stage."""
    lead = adversarial_db.query(Lead).filter(Lead.stage_rel.has(slug="contacted")).first()
    lead.do_not_contact = False
    lead.needs_followup = True
    adversarial_db.commit()

    stop_payload = MessageCreate(
        channel="whatsapp",
        direction="inbound",
        text="STOP please. Do not contact us again or send any more messages.",
    )
    MessageService.append_message(adversarial_db, lead.id, stop_payload)
    adversarial_db.refresh(lead)

    assert lead.do_not_contact is True
    assert "STOP" in lead.do_not_contact_reason
    assert lead.stage_rel.slug == "lost"


def test_inbound_disallowed_channel_rejected_with_403(adversarial_db):
    """Verify that logging an inbound reply on a disallowed channel (e.g. Email or Instagram) raises HTTP 403."""
    lead = adversarial_db.query(Lead).first()

    for disallowed in ["email", "instagram", "sms", "telegram"]:
        with pytest.raises(HTTPException) as exc_info:
            MessageService.append_message(
                adversarial_db,
                lead.id,
                MessageCreate(
                    channel=disallowed,
                    direction="inbound",
                    text="Inbound reply via unauthorized channel",
                ),
            )
        assert exc_info.value.status_code == 403
        assert "Channel restriction" in exc_info.value.detail


def test_won_lead_retains_won_stage_on_inbound_reply(adversarial_db):
    """Verify that a lead in 'won' stage does NOT have its stage downgraded on inbound reply, but status updates."""
    lead = adversarial_db.query(Lead).filter(Lead.stage_rel.has(is_won=True)).first()
    assert lead is not None
    assert lead.stage_rel.is_won is True
    original_stage_id = lead.stage_id

    lead.needs_followup = True
    adversarial_db.commit()

    msg = MessageService.append_message(
        adversarial_db,
        lead.id,
        MessageCreate(
            channel="whatsapp",
            direction="inbound",
            text="Hi! We are ready to make the payment for the annual maintenance package.",
        ),
    )
    assert msg.id is not None
    adversarial_db.refresh(lead)

    # Stage must remain WON
    assert lead.stage_id == original_stage_id
    assert lead.stage_rel.is_won is True
    # Status should reflect REPLIED and needs_followup cleared
    assert lead.status == "REPLIED"
    assert lead.needs_followup is False


# ============================================================================
# 5. CONCURRENCY & MULTI-THREADED STRESS HARNESS
# ============================================================================


def test_concurrent_terminal_logging_multithreaded():
    """Verify that concurrent writes to TerminalLog across multiple worker threads preserve data integrity."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    SessionFactory = sessionmaker(bind=engine)

    num_threads = 5
    logs_per_thread = 20
    barrier = threading.Barrier(num_threads)
    db_lock = threading.Lock()

    def worker_log(thread_idx: int):
        barrier.wait()
        session = SessionFactory()
        try:
            for i in range(logs_per_thread):
                with db_lock:
                    log = TerminalLog(
                        service="outreach" if thread_idx % 2 == 0 else "discovery",
                        level="info",
                        message=f"Thread {thread_idx} log entry #{i}",
                        metadata_json={"thread": thread_idx, "entry": i},
                    )
                    session.add(log)
                    session.commit()
        finally:
            session.close()

    threads = [threading.Thread(target=worker_log, args=(t,)) for t in range(num_threads)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    verify_session = SessionFactory()
    total_logs = verify_session.query(TerminalLog).count()
    verify_session.close()

    assert total_logs == num_threads * logs_per_thread, f"Expected {num_threads * logs_per_thread}, got {total_logs}"


def test_concurrent_call_creation_multithreaded():
    """Verify that multiple threads concurrently creating Call entities on different leads succeed without corruption."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    SessionFactory = sessionmaker(bind=engine)

    # Seed leads
    init_db = SessionFactory()
    seed_initial_data(init_db, include_demo_leads=True)
    leads = init_db.query(Lead).all()
    lead_ids = [l.id for l in leads[:5]]
    init_db.close()

    barrier = threading.Barrier(len(lead_ids))
    db_lock = threading.Lock()

    def worker_call(lead_id: int):
        barrier.wait()
        session = SessionFactory()
        try:
            for i in range(5):
                with db_lock:
                    call = Call(
                        lead_id=lead_id,
                        raw_text=f"Concurrent call transcript for lead {lead_id} run {i}",
                        summary=f"Summary {i}",
                        interests=["Laser", "Zirconia"],
                        objections=[],
                        commitments=[],
                        next_steps=[f"Next action {i}"],
                        duration_seconds=120 * (i + 1),
                        outcome="completed",
                    )
                    session.add(call)
                    session.commit()
        finally:
            session.close()

    threads = [threading.Thread(target=worker_call, args=(lid,)) for lid in lead_ids]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    verify_session = SessionFactory()
    for lid in lead_ids:
        lead_calls = verify_session.query(Call).filter(Call.lead_id == lid).all()
        # Seeded call might exist, so count is at least 5
        assert len(lead_calls) >= 5
    verify_session.close()

