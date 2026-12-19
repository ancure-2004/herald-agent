"""Seam tests for GuardedResearchAgent wired into ResearchEngine.research_clinic."""

from __future__ import annotations

from typing import Any, TypeVar

from pydantic import BaseModel

from app.autopilot.research.agent import ExtractedClinicFacts
from app.autopilot.research.engine import ResearchEngine

T = TypeVar("T", bound=BaseModel)


class StubSearchProvider:
    """Deterministic search provider returning canned results per query order or keyword."""

    def __init__(self, responses: list[list[dict[str, Any]]]) -> None:
        self._responses = list(responses)
        self.queries: list[str] = []

    def search(self, query: str, num_results: int = 5) -> list[dict[str, Any]]:
        self.queries.append(query)
        if not self._responses:
            return []
        return self._responses.pop(0) if len(self._responses) > 1 else self._responses[0]


class RecordingLLMClient:
    """LLMClient stub that records calls and returns a preconfigured response."""

    def __init__(self, response: ExtractedClinicFacts) -> None:
        self.response = response
        self.calls: list[tuple[str, type[BaseModel]]] = []

    def generate_structured(
        self,
        prompt: str,
        response_model: type[T],
        **kwargs: Any,
    ) -> T:
        self.calls.append((prompt, response_model))
        assert isinstance(self.response, response_model)
        return self.response


def test_guarded_agent_recovers_missing_doctor_from_entity_matched_results() -> None:
    search = StubSearchProvider(
        responses=[
            # Initial ResearchEngine search yields no doctor and no services
            [
                {
                    "title": "SmileCraft Dental - Homepage",
                    "link": "https://example.com/smilecraft",
                    "snippet": "Welcome to our clinic in Rohini.",
                }
            ],
            # Follow-up GuardedResearchAgent query returns an entity-matched snippet with doctor info
            [
                {
                    "title": "SmileCraft Dental Rohini - Lead Dentist",
                    "link": "https://practo.example/smilecraft-rohini",
                    "snippet": "Meet the lead specialist at SmileCraft Dental, Rohini. Experienced dentist.",
                }
            ],
        ]
    )
    llm = RecordingLLMClient(
        response=ExtractedClinicFacts(
            doctor_name="Dr. Ananya Mehta",
            degrees="BDS, MDS",
            services=["Root Canal"],
        )
    )

    engine = ResearchEngine(search_provider=search, llm_client=llm)
    facts = engine.research_clinic(
        name="SmileCraft Dental",
        locality="Rohini",
        phone="9876543210",
    )

    assert facts.doctor_name == "Dr. Ananya Mehta"
    assert facts.degrees == "BDS, MDS"
    assert facts.services == ["Root Canal"]
    assert "doctor_name" not in facts.missing_fields
    assert len(llm.calls) == 1
    assert "SmileCraft Dental Rohini - Lead Dentist" in llm.calls[0][0]


def test_guarded_agent_rejects_wrong_clinic_or_locality_results() -> None:
    search = StubSearchProvider(
        responses=[
            # Initial search: no doctor or services
            [
                {
                    "title": "Unrelated Dental - Saket",
                    "link": "https://other.example/saket",
                    "snippet": "Dr. Wrong Name BDS at Other Clinic in Saket.",
                }
            ],
            # Follow-up search: also wrong clinic/locality
            [
                {
                    "title": "Completely Different Clinic - Noida",
                    "link": "https://other.example/noida",
                    "snippet": "Dr. Wrong Name MDS offers Root Canal in Noida.",
                }
            ],
        ]
    )
    llm = RecordingLLMClient(
        response=ExtractedClinicFacts(
            doctor_name="Dr. Wrong Name",
            degrees="MDS",
            services=["Root Canal"],
        )
    )

    engine = ResearchEngine(search_provider=search, llm_client=llm)
    facts = engine.research_clinic(
        name="SmileCraft Dental",
        locality="Rohini",
        phone="9876543210",
    )

    assert facts.doctor_name is None
    assert "doctor_name" in facts.missing_fields
    assert facts.services == []
    assert len(llm.calls) == 0


def test_guarded_agent_skipped_when_doctor_and_services_already_populated() -> None:
    search = StubSearchProvider(
        responses=[
            [
                {
                    "title": "SmileCraft Dental Rohini - Dr. Priya Sharma BDS",
                    "link": "https://practo.example/smilecraft-rohini",
                    "snippet": "SmileCraft Dental in Rohini led by Dr. Priya Sharma, BDS. Services: Root Canal, Braces.",
                }
            ]
        ]
    )
    llm = RecordingLLMClient(
        response=ExtractedClinicFacts(
            doctor_name="Dr. Should Not Run",
            degrees="MDS",
            services=["Dental Implants"],
        )
    )

    engine = ResearchEngine(search_provider=search, llm_client=llm)
    facts = engine.research_clinic(
        name="SmileCraft Dental",
        locality="Rohini",
        phone="9876543210",
    )

    assert facts.doctor_name is not None
    assert "Root Canal" in facts.services
    assert len(llm.calls) == 0
    assert len(search.queries) == 1
