from __future__ import annotations

from typing import Any

from app.autopilot.research.engine import ClinicResearchFacts, ResearchEngine


class FakeSearchProvider:
    def __init__(self, results: list[dict[str, Any]]) -> None:
        self._results = results
        self.queries: list[str] = []

    def search(self, query: str, num_results: int = 5) -> list[dict[str, Any]]:
        self.queries.append(query)
        return self._results[:num_results]


class FakePlacesProvider:
    def __init__(self, details: dict[str, Any]) -> None:
        self._details = details
        self.place_ids: list[str] = []

    def get_place_details(self, place_id: str) -> dict[str, Any]:
        self.place_ids.append(place_id)
        return self._details


def test_research_clinic_returns_verified_facts_when_found() -> None:
    search = FakeSearchProvider(
        [
            {
                "link": "https://practo.com/delhi/smile-care-rohini",
                "title": "Smile Care Dental Clinic - Rohini, Delhi",
                "snippet": "Dr. Priya Verma (MDS) offers Root Canal, Dental Implants, and Braces in Rohini. Call 9876543210.",
            }
        ]
    )
    places = FakePlacesProvider(
        {
            "rating": 4.8,
            "userRatingCount": 142,
            "formattedAddress": "Sector 7, Rohini, New Delhi",
            "nationalPhoneNumber": "9876543210",
            "regularOpeningHours": {
                "weekdayDescriptions": ["Monday: 10:00 AM - 8:00 PM"],
                "periods": [
                    {"open": {"day": 1, "hour": 10, "minute": 0}, "close": {"day": 1, "hour": 20, "minute": 0}},
                ],
            },
        }
    )

    engine = ResearchEngine(search_provider=search, places_provider=places)
    facts = engine.research_clinic(
        name="Smile Care Dental Clinic",
        phone="9876543210",
        locality="Rohini",
        place_id="place-123",
    )

    assert isinstance(facts, ClinicResearchFacts)
    assert facts.name == "Smile Care Dental Clinic"
    assert facts.doctor_name == "Dr. Priya Verma"
    assert facts.degrees == "MDS"
    assert facts.opening_hours["verified"] is True
    assert facts.rating == 4.8
    assert facts.review_count == 142
    assert "Root Canal" in facts.services
    assert "Dental Implants" in facts.services
    assert "Braces" in facts.services
    assert facts.missing_fields == []
    assert places.place_ids == ["place-123"]
    assert len(search.queries) == 1


def test_research_clinic_excludes_unverified_facts_on_entity_mismatch() -> None:
    search = FakeSearchProvider(
        [
            {
                "link": "https://example.com/other-clinic-saket",
                "title": "Bright Smiles - Saket",
                "snippet": "Dr. Amitabh Rao (BDS) specializes in Orthodontics and Teeth Whitening in Saket.",
            }
        ]
    )
    places = FakePlacesProvider({})

    engine = ResearchEngine(search_provider=search, places_provider=places)
    facts = engine.research_clinic(
        name="Smile Care Dental Clinic",
        phone="9876543210",
        locality="Rohini",
        place_id="place-456",
    )

    assert facts.doctor_name is None
    assert facts.degrees == ""
    assert facts.services == []
    assert facts.opening_hours["verified"] is False
    assert "doctor_name" in facts.missing_fields
    assert "degrees" in facts.missing_fields
    assert "services" in facts.missing_fields
    assert "opening_hours" in facts.missing_fields
