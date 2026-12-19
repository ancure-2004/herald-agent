"""
Deep ResearchEngine producing ClinicResearchFacts once per clinic.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Protocol, runtime_checkable

from app.autopilot.research.agent import GuardedResearchAgent
from app.autopilot.research.doctor import extract_doctor_and_degrees
from app.autopilot.research.entity_match import verify_search_entity_match
from app.autopilot.research.hours import parse_places_opening_hours
from app.llm.client import LLMClient

KNOWN_SERVICES: tuple[str, ...] = (
    "Root Canal",
    "Dental Implants",
    "Orthodontics",
    "Teeth Whitening",
    "Braces",
    "Aligners",
    "Crowns & Bridges",
    "Pediatric Dentistry",
    "Cosmetic Dentistry",
    "Scaling & Polishing",
    "Wisdom Tooth Extraction",
)


@runtime_checkable
class WebSearchProvider(Protocol):
    """Adapter protocol for web search enrichment."""

    def search(self, query: str, num_results: int = 5) -> list[dict[str, Any]]:
        """Execute a web search query."""
        ...


@runtime_checkable
class PlacesProvider(Protocol):
    """Adapter protocol for fetching Google Places details."""

    def get_place_details(self, place_id: str) -> dict[str, Any]:
        """Fetch place details for the given place_id."""
        ...


@dataclass
class ClinicResearchFacts:
    """Structured factual research output for a single clinic."""

    name: str
    phone: str = ""
    address: str = ""
    locality: str = ""
    doctor_name: Optional[str] = None
    degrees: str = ""
    doctor_source: str = ""
    opening_hours: Dict[str, Any] = field(default_factory=dict)
    rating: Optional[float] = None
    review_count: Optional[int] = None
    services: List[str] = field(default_factory=list)
    missing_fields: List[str] = field(default_factory=list)


def _extract_verified_services(
    clinic_name: str,
    locality: str,
    phone: str,
    organic_results: List[Dict[str, Any]],
) -> List[str]:
    """Extract services only from search results that pass entity matching."""
    found: List[str] = []
    seen: set[str] = set()
    for item in organic_results:
        url = item.get("link") or item.get("href") or ""
        title = item.get("title", "")
        snip = item.get("snippet") or item.get("body", "")
        matched, _ = verify_search_entity_match(clinic_name, locality, phone, url, title, snip)
        if not matched:
            continue
        blob = f"{title} {snip}".lower()
        for service in KNOWN_SERVICES:
            if service.lower() in blob and service not in seen:
                seen.add(service)
                found.append(service)
    return found


class ResearchEngine:
    """Deep research engine that gathers verified clinic facts once per clinic."""

    def __init__(
        self,
        search_provider: Optional[WebSearchProvider] = None,
        places_provider: Optional[PlacesProvider] = None,
        llm_client: Optional[LLMClient] = None,
    ) -> None:
        self.search_provider = search_provider
        self.places_provider = places_provider
        self.llm_client = llm_client

    def research_clinic(
        self,
        name: str,
        phone: str = "",
        address: str = "",
        locality: str = "",
        place_id: Optional[str] = None,
        rating: Optional[float] = None,
        review_count: Optional[int] = None,
        places_details: Optional[Dict[str, Any]] = None,
    ) -> ClinicResearchFacts:
        """Run factual research for a single clinic using injected adapters."""
        details = places_details
        if details is None and self.places_provider is not None and place_id:
            details = self.places_provider.get_place_details(place_id)
        details = details or {}

        resolved_phone = phone or details.get("nationalPhoneNumber") or ""
        resolved_address = address or details.get("formattedAddress") or ""
        resolved_rating = rating if rating is not None else details.get("rating")
        resolved_reviews = review_count if review_count is not None else details.get("userRatingCount")

        opening_hours = parse_places_opening_hours(details.get("regularOpeningHours"))

        organic_results: List[Dict[str, Any]] = []
        if self.search_provider is not None:
            query = f"{name} {locality}".strip()
            organic_results = self.search_provider.search(query)

        doc_name, degrees, doc_source = extract_doctor_and_degrees(
            name,
            organic_results,
            lead_phone=resolved_phone,
            locality=locality,
        )
        if doc_source == "Neutral Default":
            verified_doctor: Optional[str] = None
            verified_degrees = ""
        else:
            verified_doctor = doc_name
            verified_degrees = degrees

        services = _extract_verified_services(name, locality, resolved_phone, organic_results)

        missing_doctor = not verified_doctor
        missing_services = not services
        if (
            (missing_doctor or missing_services)
            and self.llm_client is not None
            and self.search_provider is not None
        ):
            agent = GuardedResearchAgent(self.search_provider, self.llm_client)
            recovered = agent.research_missing_facts(
                clinic_name=name,
                locality=locality,
                phone=resolved_phone,
                missing_doctor=missing_doctor,
                missing_services=missing_services,
            )
            if missing_doctor and recovered.doctor_name:
                verified_doctor = recovered.doctor_name
                verified_degrees = recovered.degrees or verified_degrees
                doc_source = "Guarded Research Agent"
            if missing_services and recovered.services:
                services = recovered.services

        missing_fields: List[str] = []
        if not resolved_phone:
            missing_fields.append("phone")
        if not resolved_address:
            missing_fields.append("address")
        if not verified_doctor:
            missing_fields.append("doctor_name")
        if not verified_degrees:
            missing_fields.append("degrees")
        if not opening_hours.get("verified"):
            missing_fields.append("opening_hours")
        if resolved_rating is None:
            missing_fields.append("rating")
        if resolved_reviews is None:
            missing_fields.append("review_count")
        if not services:
            missing_fields.append("services")

        return ClinicResearchFacts(
            name=name,
            phone=resolved_phone,
            address=resolved_address,
            locality=locality,
            doctor_name=verified_doctor,
            degrees=verified_degrees,
            doctor_source=doc_source,
            opening_hours=opening_hours,
            rating=resolved_rating,
            review_count=resolved_reviews,
            services=services,
            missing_fields=missing_fields,
        )
