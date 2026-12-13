import pytest


def test_dispatch_valid_message_records_idempotency_key_and_skips_duplicate():
    from app.outbox.dispatcher import OutboundMessage, OutboxDispatcher

    sent_messages = []
    dispatcher = OutboxDispatcher(transport=sent_messages.append)
    message = OutboundMessage(
        lead_id="lead-1",
        channel="whatsapp",
        stage_or_step="initial_outreach",
        body="Hello, we built a demo for your business.",
        is_dnc=False,
    )

    first = dispatcher.dispatch(message)
    second = dispatcher.dispatch(message)

    assert first.status == "sent"
    assert first.idempotency_key == "lead-1:whatsapp:initial_outreach"
    assert second.status == "skipped"
    assert second.idempotency_key == first.idempotency_key
    assert len(sent_messages) == 1


def test_dispatch_dnc_lead_rejected_before_transport():
    from app.outbox.dispatcher import OutboundMessage, OutboxDispatcher

    sent_messages = []
    dispatcher = OutboxDispatcher(transport=sent_messages.append)
    message = OutboundMessage(
        lead_id="lead-2",
        channel="whatsapp",
        stage_or_step="initial_outreach",
        body="Hello!",
        is_dnc=True,
    )

    result = dispatcher.dispatch(message)

    assert result.status == "rejected"
    assert result.reason == "do_not_contact"
    assert sent_messages == []


def test_dispatch_empty_body_raises_validation_error():
    from app.outbox.dispatcher import OutboundMessage, OutboxDispatcher

    dispatcher = OutboxDispatcher()
    message = OutboundMessage(
        lead_id="lead-3",
        channel="email",
        stage_or_step="follow_up",
        body="   ",
        is_dnc=False,
    )

    with pytest.raises(ValueError, match="body"):
        dispatcher.dispatch(message)
