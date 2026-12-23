from datetime import datetime, timezone

from app.schemas.lead import LeadOut


def _base_lead_payload(**overrides):
    now = datetime.now(timezone.utc)
    payload = {
        "id": 1,
        "hustle_id": 1,
        "stage_id": 1,
        "slug": "test-clinic",
        "name": "Test Clinic",
        "doctor_name": "Dr. Test",
        "locality": "Dwarka",
        "city": "Delhi NCR",
        "address": "123 Main St",
        "primary_phone": "+919999999999",
        "phones": ["+919999999999"],
        "email": None,
        "instagram_handle": None,
        "preferred_channel": "whatsapp",
        "status": "STAGED",
        "is_lost": False,
        "is_won": False,
        "fit_score": 85,
        "fit_reasons": [],
        "intent_score": 50,
        "intent_reasons": [],
        "next_action": None,
        "next_action_due_at": None,
        "do_not_contact": False,
        "do_not_contact_reason": "",
        "is_archived": False,
        "archive_reason": "",
        "custom_fields": {},
        "ai_fields": {},
        "what_changed_summary": "",
        "deal_value_inr": 15000,
        "automation_enabled": True,
        "needs_followup": False,
        "next_followup_at": None,
        "created_at": now,
        "updated_at": now,
    }
    payload.update(overrides)
    return payload


def test_lead_out_coerces_legacy_dict_fit_reasons():
    lead = LeadOut.model_validate(
        _base_lead_payload(
            fit_reasons=[
                {"website_status": "no_website", "is_outdated": False},
                {
                    "website_status": "social_or_directory",
                    "url": "https://www.facebook.com/example",
                    "is_outdated": False,
                },
                "High review count",
            ],
            intent_reasons=None,
        )
    )
    assert lead.fit_reasons == [
        "no_website",
        "social_or_directory: https://www.facebook.com/example",
        "High review count",
    ]
    assert lead.intent_reasons == []
