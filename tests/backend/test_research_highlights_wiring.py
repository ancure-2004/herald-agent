from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from app.autopilot.build.payload_contract import (
    FAQItem,
    HallucinationGuardError,
    LLMTemplateCopy,
    ServiceItem,
    TemplatePayload,
    _hydrate_payload,
    build_template_payload,
    verify_no_hallucinations,
)
from app.autopilot.config import FORBIDDEN_MEDICAL_CLAIMS
from app.autopilot.discovery.localities import Locality
from app.autopilot.research.engine import ClinicResearchFacts
from app.autopilot.runs import stages
from app.autopilot.search.base import SearchUnavailable


def _sample_facts() -> ClinicResearchFacts:
    return ClinicResearchFacts(
        name="Smile Care Dental",
        phone="9876543210",
        address="12 Main Road, Indiranagar, Bengaluru",
        locality="Indiranagar",
        doctor_name="Dr. Asha Rao",
        degrees="BDS",
        opening_hours={"monday": "09:00-18:00"},
        rating=4.5,
        review_count=42,
        services=["Cleaning", "Fillings", "Root Canal", "Crowns"],
    )


def _sample_llm_copy(patient_highlights: list[str] | None = None) -> LLMTemplateCopy:
    highlights = patient_highlights or [
        "Patients appreciate gentle care and clear treatment explanations.",
        "Clean clinic environment with short waiting times for appointments.",
        "Friendly staff who help families feel comfortable every visit.",
    ]
    return LLMTemplateCopy(
        hero_headline="Trusted Dental Care in Indiranagar",
        hero_subheadline="Gentle, modern dentistry for families and working professionals in Indiranagar.",
        about_story=(
            "Smile Care Dental serves Indiranagar families with preventive checkups, restorative care, "
            "and clear treatment plans designed around patient comfort and long-term oral health every single visit."
        ),
        services=[
            ServiceItem(name="Dental Cleaning", description="Thorough preventive scaling and polishing for healthy gums."),
            ServiceItem(name="Tooth Fillings", description="Tooth-colored restorations that blend naturally with your smile."),
            ServiceItem(name="Root Canal Care", description="Comfortable endodontic care to save natural teeth."),
            ServiceItem(name="Dental Crowns", description="Durable custom crowns to restore strength and appearance."),
        ],
        faqs=[
            FAQItem(
                question="How do I book an appointment?",
                answer="Call or message our clinic directly to reserve a convenient weekday slot.",
            ),
            FAQItem(
                question="What are your clinic hours?",
                answer="We are open Monday through Saturday with morning and evening consultation times.",
            ),
            FAQItem(
                question="Do you treat children and seniors?",
                answer="Yes, we provide calm preventive and restorative dental care for every age group.",
            ),
        ],
        trust_points=[
            "Experienced clinician led preventive care",
            "Transparent treatment plans and pricing",
            "Strict sterilization and hygiene standards",
        ],
        patient_highlights=highlights,
    )


class _FakeLLMClient:
    def __init__(self, copy: LLMTemplateCopy) -> None:
        self._copy = copy

    def generate_structured(self, prompt: str, schema: type):
        assert schema is LLMTemplateCopy
        return self._copy


def _fake_ctx() -> SimpleNamespace:
    return SimpleNamespace(
        db=MagicMock(),
        options=SimpleNamespace(hustle_id=1, target_count=1, testing_mode=True),
        run_log_id=1,
        emit=MagicMock(),
        check_cancelled=MagicMock(return_value=False),
    )


def _fake_locality() -> Locality:
    return Locality(label="Indiranagar", city="Bengaluru", state="Karnataka", bbox=(12.9, 77.6, 13.0, 77.7))


def test_build_template_payload_includes_patient_highlights_without_quotes():
    facts = _sample_facts()
    payload = build_template_payload(facts, _FakeLLMClient(_sample_llm_copy()), template_id="modern")

    assert isinstance(payload, TemplatePayload)
    assert len(payload.patient_highlights) >= 3
    for item in payload.patient_highlights:
        assert '"' not in item
        assert "“" not in item
        assert "”" not in item


def test_verify_no_hallucinations_rejects_unverified_rating_in_patient_highlights():
    facts = _sample_facts()
    copy = _sample_llm_copy(
        patient_highlights=[
            "Rated 4.9 stars by happy local dental patients.",
            "Clean clinic environment with short waiting times for appointments.",
            "Friendly staff who help families feel comfortable every visit.",
        ]
    )
    with pytest.raises(HallucinationGuardError, match="rating"):
        build_template_payload(facts, _FakeLLMClient(copy), template_id="modern")


def test_verify_no_hallucinations_rejects_forbidden_claim_in_patient_highlights():
    facts = _sample_facts()
    forbidden = next(iter(FORBIDDEN_MEDICAL_CLAIMS))
    copy = _sample_llm_copy(
        patient_highlights=[
            f"Patients love our {forbidden} approach to every visit.",
            "Clean clinic environment with short waiting times for appointments.",
            "Friendly staff who help families feel comfortable every visit.",
        ]
    )
    payload = _hydrate_payload(facts, copy, template_id="modern")
    with pytest.raises(HallucinationGuardError, match="forbidden claim"):
        verify_no_hallucinations(payload, facts)


def test_verify_no_hallucinations_rejects_individual_review_quote_in_patient_highlights():
    facts = _sample_facts()
    copy = _sample_llm_copy(
        patient_highlights=[
            '"Very calm and friendly staff!" - Rahul',
            "Clean clinic environment with short waiting times for appointments.",
            "Friendly staff who help families feel comfortable every visit.",
        ]
    )
    payload = _hydrate_payload(facts, copy, template_id="modern")
    with pytest.raises(HallucinationGuardError, match="quote"):
        verify_no_hallucinations(payload, facts)


def test_web_search_provider_uses_searxng_primary_and_falls_back_to_ddgs():
    ctx = _fake_ctx()
    searxng_results = [{"title": "SearXNG hit", "link": "https://example.com", "snippet": "ok"}]
    ddgs_results = [{"title": "DDGS hit", "link": "https://fallback.example.com", "snippet": "ok"}]

    with (
        patch.object(stages, "SearXNGSearchProvider") as mock_searxng_cls,
        patch.object(stages, "DDGSSearchProvider") as mock_ddgs_cls,
    ):
        mock_searxng = mock_searxng_cls.return_value
        mock_ddgs = mock_ddgs_cls.return_value
        mock_searxng.search.return_value = searxng_results
        mock_ddgs.search.return_value = ddgs_results

        provider = stages._build_web_search_provider(ctx)
        assert provider.search("dental clinic", num_results=3) == searxng_results
        mock_ddgs.search.assert_not_called()

        mock_searxng.search.side_effect = SearchUnavailable("connection refused")
        assert provider.search("dental clinic", num_results=3) == ddgs_results
        mock_ddgs.search.assert_called_once()


def test_stage_discovery_and_verify_uses_searxng_session_and_falls_back_when_unavailable():
    ctx = _fake_ctx()
    locality = _fake_locality()

    with (
        patch.object(stages, "SearXNGSession") as mock_session_cls,
        patch.object(stages, "_build_discovery_provider", return_value=MagicMock()),
        patch.object(stages, "_build_llm_client", return_value=MagicMock()),
        patch.object(stages, "_DbLeadStore", return_value=MagicMock()),
        patch.object(stages, "DiscoveryEngine") as mock_engine_cls,
    ):
        mock_session_cls.return_value = nullcontext()
        mock_engine_cls.return_value.run.return_value = "ok"

        result = stages.stage_discovery_and_verify(ctx, locality, "dentist")
        assert result == "ok"
        mock_session_cls.assert_called_once()

        # When SearXNGSession fails to start with SearchUnavailable, still runs via DDGSSearchProvider fallback
        failing_cm = MagicMock()
        failing_cm.__enter__.side_effect = SearchUnavailable("docker unavailable")
        mock_session_cls.return_value = failing_cm

        result = stages.stage_discovery_and_verify(ctx, locality, "dentist")
        assert result == "ok"
