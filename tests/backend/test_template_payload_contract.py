import pytest

from app.autopilot.build.payload_contract import (
    FAQItem,
    HallucinationGuardError,
    LLMTemplateCopy,
    PayloadLintError,
    ServiceItem,
    TemplatePayload,
    build_template_payload,
)
from app.autopilot.research.engine import ClinicResearchFacts


class SequenceFakeLLMClient:
    """Fake LLM client returning a sequence of structured responses and recording prompts."""

    def __init__(self, responses: list[LLMTemplateCopy]) -> None:
        self._responses = list(responses)
        self.prompts: list[str] = []

    def generate_structured(self, prompt: str, response_model: type[LLMTemplateCopy], **kwargs):
        self.prompts.append(prompt)
        if not self._responses:
            return response_model.model_construct()
        return self._responses.pop(0)


def _sample_facts(**overrides) -> ClinicResearchFacts:
    data = {
        "name": "SmileCare Dental Clinic",
        "phone": "+91 98110 12345",
        "address": "12 Market Road, Indiranagar, Bengaluru",
        "locality": "Indiranagar",
        "doctor_name": "Dr. Ananya Sharma",
        "degrees": "BDS",
        "opening_hours": {"Mon-Sat": "10:00 AM - 7:00 PM"},
        "rating": 4.7,
        "review_count": 84,
        "services": ["Root Canal Treatment", "Dental Implants"],
    }
    data.update(overrides)
    return ClinicResearchFacts(**data)


def _rich_copy(**overrides) -> LLMTemplateCopy:
    data = {
        "hero_headline": "Trusted Dental Care in Indiranagar",
        "hero_subheadline": "Compassionate oral healthcare for families at SmileCare Dental Clinic.",
        "about_story": (
            "SmileCare Dental Clinic in Indiranagar offers thoughtful, patient-first dental care "
            "focused on clear diagnostics, conservative treatment planning, and everyday oral wellness "
            "for patients of all ages."
        ),
        "services": [
            ServiceItem(
                name="Root Canal Treatment",
                description="Careful endodontic therapy to relieve toothache and preserve natural teeth.",
            ),
            ServiceItem(
                name="Dental Implants",
                description="Structured tooth replacement consultations tailored to your jawbone health.",
            ),
            ServiceItem(
                name="Teeth Cleaning & Scaling",
                description="Routine ultrasonic scaling and polishing to maintain healthy gums and enamel.",
            ),
            ServiceItem(
                name="Dental Crowns & Bridges",
                description="Custom-fitted restorations designed to restore everyday chewing comfort.",
            ),
        ],
        "faqs": [
            FAQItem(
                question="Where is SmileCare Dental Clinic located?",
                answer="We are located on Market Road in Indiranagar with convenient access for local families.",
            ),
            FAQItem(
                question="How do I book an appointment?",
                answer="You can call our clinic phone number during opening hours to schedule your visit.",
            ),
            FAQItem(
                question="What happens during a first consultation?",
                answer="Our team reviews your dental history, examines your teeth, and explains clear next steps.",
            ),
        ],
        "trust_points": [
            "Clear diagnostic explanations before any procedure",
            "Standard clinical sterilization and hygiene protocols",
            "Convenient Indiranagar location with transparent scheduling",
        ],
    }
    data.update(overrides)
    return LLMTemplateCopy(**data)


def test_build_template_payload_retries_once_on_sparse_lint_failure() -> None:
    facts = _sample_facts()
    sparse_copy = LLMTemplateCopy(
        hero_headline="Hi",
        hero_subheadline="Short",
        about_story="Too short.",
        services=[ServiceItem(name="Cleaning", description="Short")],
        faqs=[],
        trust_points=["Good"],
    )
    rich_copy = _rich_copy()
    llm = SequenceFakeLLMClient([sparse_copy, rich_copy])

    payload = build_template_payload(facts, llm_client=llm, template_id="modern")

    assert isinstance(payload, TemplatePayload)
    assert payload.schema_version == "1.0"
    assert payload.template_id == "modern"
    assert payload.clinic_name == "SmileCare Dental Clinic"
    assert payload.phone == "+91 98110 12345"
    assert payload.locality == "Indiranagar"
    assert payload.degrees == "BDS"
    assert payload.rating == 4.7
    assert len(payload.services) == 4
    assert len(payload.faqs) == 3
    assert len(payload.trust_points) == 3
    assert len(llm.prompts) == 2
    assert "lint" in llm.prompts[1].lower() or "services" in llm.prompts[1].lower()


def test_build_template_payload_fails_after_one_retry_if_still_sparse() -> None:
    facts = _sample_facts()
    sparse_copy = LLMTemplateCopy(
        hero_headline="Hi",
        hero_subheadline="Short",
        about_story="Too short.",
        services=[],
        faqs=[],
        trust_points=[],
    )
    llm = SequenceFakeLLMClient([sparse_copy, sparse_copy])

    with pytest.raises(PayloadLintError):
        build_template_payload(facts, llm_client=llm, template_id="warm")
    assert len(llm.prompts) == 2


def test_hallucination_guard_rejects_forbidden_medical_claim() -> None:
    facts = _sample_facts()
    bad_copy = _rich_copy(
        hero_headline="Best Dentist in Indiranagar with Painless Care",
    )
    llm = SequenceFakeLLMClient([bad_copy, bad_copy])

    with pytest.raises((PayloadLintError, HallucinationGuardError)):
        build_template_payload(facts, llm_client=llm, template_id="premium")


def test_hallucination_guard_rejects_fabricated_doctor_degree() -> None:
    facts = _sample_facts(degrees="")
    bad_copy = _rich_copy(
        about_story=(
            "SmileCare Dental Clinic in Indiranagar is led by a specialist holding an MDS "
            "and PhD in prosthodontics, offering comprehensive dental care for local families."
        ),
    )
    llm = SequenceFakeLLMClient([bad_copy])

    with pytest.raises(HallucinationGuardError):
        build_template_payload(facts, llm_client=llm, template_id="modern")
