def _sample_clinic() -> dict:
    return {
        "id": 42,
        "name": "Smile Care Dental",
        "slug": "smile-care-dental",
        "doc_name": "Dr. Sharma",
        "locality": "South Delhi",
        "phone": "+919876543210",
        "rating": 4.8,
        "review_count": 120,
        "recommended_template": "modern",
    }


def test_generate_whatsapp_pitch_uses_llm_polish_when_available():
    from app.autopilot.adapters.outreach import PolishedOutreach, generate_whatsapp_pitch
    from app.llm.client import FakeLLMClient

    polished = PolishedOutreach(
        text_hook="Namaste Dr. Sharma Ji, quick preview ready for Smile Care Dental.",
        video_caption="Check out your 3 customized designs here.",
    )
    client = FakeLLMClient(structured_responses={PolishedOutreach: polished})

    result = generate_whatsapp_pitch(
        _sample_clinic(),
        base_url="https://demo.example.com",
        llm_client=client,
    )

    assert result["channel"] == "WhatsApp"
    assert result["text_hook"] == polished.text_hook
    assert result["video_caption"] == polished.video_caption
    assert polished.text_hook in result["full_text"]
    assert polished.video_caption in result["full_text"]


def test_generate_whatsapp_pitch_falls_back_to_template_when_llm_fails():
    from app.autopilot.adapters.outreach import generate_whatsapp_pitch

    class FailingLLMClient:
        def generate_structured(self, prompt, response_model, **kwargs):
            raise RuntimeError("llm unavailable")

    result = generate_whatsapp_pitch(
        _sample_clinic(),
        base_url="https://demo.example.com",
        llm_client=FailingLLMClient(),
    )

    assert "Dr. Sharma Ji" in result["text_hook"]
    assert "Smile Care Dental" in result["text_hook"]
    assert "https://demo.example.com/modern/smile-care-dental" in result["video_caption"]


def test_audit_outreach_message_accepts_clean_copy_and_live_url():
    from app.autopilot.adapters.outreach import audit_outreach_message

    result = audit_outreach_message(
        "Namaste Dr. Sharma Ji, your demo is ready: https://demo.example.com/modern/smile-care-dental",
        preview_url="https://demo.example.com/modern/smile-care-dental",
        url_checker=lambda url: True,
    )

    assert result.passed is True
    assert result.reasons == ()


def test_audit_outreach_message_rejects_broken_placeholders_and_dead_url():
    from app.autopilot.adapters.outreach import audit_outreach_message

    placeholder_result = audit_outreach_message(
        "Namaste {doctor_name}, check out {{demo_url}}",
        preview_url="https://demo.example.com/modern/smile-care-dental",
        url_checker=lambda url: True,
    )
    assert placeholder_result.passed is False
    assert "broken_placeholder" in placeholder_result.reasons

    dead_url_result = audit_outreach_message(
        "Namaste Dr. Sharma Ji, your demo is ready.",
        preview_url="https://demo.example.com/modern/missing",
        url_checker=lambda url: False,
    )
    assert dead_url_result.passed is False
    assert "preview_url_not_live" in dead_url_result.reasons


def test_dispatcher_stage_and_dry_mode_dispatch_valid_message():
    from app.outbox.dispatcher import OutboundMessage, OutboxDispatcher

    sent_messages = []
    dispatcher = OutboxDispatcher(
        transport=sent_messages.append,
        url_checker=lambda url: True,
        dry_mode=True,
    )
    message = OutboundMessage(
        lead_id="lead-10",
        channel="whatsapp",
        stage_or_step="initial_outreach",
        body="Namaste Dr. Sharma Ji, your preview is live.",
        preview_url="https://demo.example.com/modern/smile-care-dental",
        lead_status="preview_ready",
    )

    staged = dispatcher.stage(message)
    dispatched = dispatcher.dispatch(message)

    assert staged.status == "staged"
    assert dispatched.status == "sent"
    assert sent_messages == []


def test_dispatcher_rejects_invalid_messages_at_staging_and_predispatch():
    from app.outbox.dispatcher import OutboundMessage, OutboxDispatcher

    sent_messages = []
    dispatcher = OutboxDispatcher(
        transport=sent_messages.append,
        url_checker=lambda url: url.endswith("/live"),
    )

    cases = [
        (
            OutboundMessage(
                lead_id="lead-placeholder",
                channel="whatsapp",
                stage_or_step="initial_outreach",
                body="Hello {name}, preview ready.",
                preview_url="https://demo.example.com/live",
            ),
            "broken_placeholder",
        ),
        (
            OutboundMessage(
                lead_id="lead-dead-url",
                channel="whatsapp",
                stage_or_step="initial_outreach",
                body="Hello Dr. Sharma Ji, preview ready.",
                preview_url="https://demo.example.com/dead",
            ),
            "preview_url_not_live",
        ),
        (
            OutboundMessage(
                lead_id="lead-dnc",
                channel="whatsapp",
                stage_or_step="initial_outreach",
                body="Hello Dr. Sharma Ji, preview ready.",
                preview_url="https://demo.example.com/live",
                is_dnc=True,
            ),
            "do_not_contact",
        ),
        (
            OutboundMessage(
                lead_id="lead-video-failed",
                channel="whatsapp",
                stage_or_step="initial_outreach",
                body="Hello Dr. Sharma Ji, preview ready.",
                preview_url="https://demo.example.com/live",
                lead_status="preview_ready_video_failed",
            ),
            "preview_ready_video_failed",
        ),
    ]

    for message, expected_reason in cases:
        staged = dispatcher.stage(message)
        dispatched = dispatcher.dispatch(message)
        assert staged.status == "rejected"
        assert staged.reason == expected_reason
        assert dispatched.status == "rejected"
        assert dispatched.reason == expected_reason

    assert sent_messages == []
