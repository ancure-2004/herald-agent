"""Guarded research agent for recovering missing critical clinic facts."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Optional

from pydantic import BaseModel, Field

from app.autopilot.research.entity_match import verify_search_entity_match
from app.llm.client import LLMClient

if TYPE_CHECKING:
    from app.autopilot.research.engine import WebSearchProvider


class ExtractedClinicFacts(BaseModel):
    """Structured facts extracted strictly from entity-matched search snippets."""

    doctor_name: Optional[str] = None
    degrees: str = ""
    services: list[str] = Field(default_factory=list)


class GuardedResearchAgent:
    """Runs targeted follow-up queries and extracts facts only from entity-matched results."""

    def __init__(self, search_provider: WebSearchProvider, llm_client: LLMClient) -> None:
        self.search_provider = search_provider
        self.llm_client = llm_client

    def research_missing_facts(
        self,
        clinic_name: str,
        locality: str = "",
        phone: str = "",
        missing_doctor: bool = True,
        missing_services: bool = True,
    ) -> ExtractedClinicFacts:
        """Recover missing doctor or service facts using entity-matched search snippets."""
        if not missing_doctor and not missing_services:
            return ExtractedClinicFacts()

        queries: list[str] = []
        if missing_doctor:
            queries.append(f"{clinic_name} {locality} doctor dentist".strip())
        if missing_services:
            queries.append(f"{clinic_name} {locality} dental services treatments".strip())

        matched_snippets: list[str] = []
        seen_urls: set[str] = set()
        for query in queries:
            results: list[dict[str, Any]] = self.search_provider.search(query)
            for item in results:
                url = item.get("link") or item.get("href") or ""
                title = item.get("title", "")
                snippet = item.get("snippet") or item.get("body", "")
                matched, _ = verify_search_entity_match(
                    clinic_name, locality, phone, url, title, snippet
                )
                if not matched:
                    continue
                if url and url in seen_urls:
                    continue
                if url:
                    seen_urls.add(url)
                matched_snippets.append(f"- {title}\n  URL: {url}\n  Snippet: {snippet}")

        if not matched_snippets:
            return ExtractedClinicFacts()

        prompt = (
            f"Extract verified clinic facts for '{clinic_name}' in '{locality}' "
            "strictly from the entity-matched search snippets below. "
            "Leave fields null or empty if not explicitly supported by the snippets.\n\n"
            + "\n".join(matched_snippets)
        )
        return self.llm_client.generate_structured(prompt, ExtractedClinicFacts)
