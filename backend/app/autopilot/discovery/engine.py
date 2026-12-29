"""
Deep DiscoveryEngine with Target-Seeking Loop and max_outdated_ratio enforcement.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional, Protocol, runtime_checkable

from app.autopilot.discovery.localities import Locality
from app.autopilot.settings import AutopilotSettings, get_autopilot_settings
from app.autopilot.types import Candidate
from app.autopilot.utils.hosts import is_allowed_discovery_website
from app.autopilot.verification.stage1 import Stage1Status, verify_stage1
from app.autopilot.verification.stage2 import Stage2Status, verify_candidate_stage2
from app.autopilot.verification.verifier import verify_single_candidate
from app.llm import LLMClient


@runtime_checkable
class DiscoveryProvider(Protocol):
    """Adapter protocol for fetching candidate businesses."""

    def fetch_candidates(
        self,
        locality: str,
        category: str,
        page: int = 0,
    ) -> list[Candidate]:
        """Fetch a page of candidate leads for the given locality and category."""
        ...


@runtime_checkable
class WebSearchProvider(Protocol):
    """Adapter protocol for web search enrichment."""

    def search(self, query: str, num_results: int = 5) -> list[dict[str, Any]]:
        """Execute a web search query."""
        ...


@runtime_checkable
class LeadStore(Protocol):
    """Adapter protocol for lead persistence and daily quota checks."""

    def get_daily_quota_remaining(self) -> int:
        """Return remaining daily discovery quota."""
        ...

    def is_duplicate(self, candidate: Candidate, normalized_phone: str) -> bool:
        """Return True if the candidate or phone already exists in the store."""
        ...

    def save_verified(
        self,
        candidate: Candidate,
        normalized_phone: str,
        proof: dict[str, Any],
        is_outdated: bool = False,
    ) -> None:
        """Persist a VERIFIED_READY lead."""
        ...

    def save_rejected(
        self,
        candidate: Candidate,
        reason: str,
        detail: str = "",
    ) -> None:
        """Persist a REJECTED lead with its rejection reason."""
        ...


@dataclass
class DiscoveryRunResult:
    """Summary of a DiscoveryEngine Target-Seeking Loop execution."""

    verified_leads: list[dict[str, Any]] = field(default_factory=list)
    rejected_count: int = 0
    outdated_count: int = 0
    ai_calls: int = 0
    pages_fetched: int = 0
    stopped_reason: str = "exhausted"


def _candidate_priority(candidate: Candidate) -> int:
    """Return sort key: 0 for no-website, 1 for social/directory-only, 2 for other websites."""
    website = (candidate.website or "").strip()
    if not website:
        return 0
    allowed, _ = is_allowed_discovery_website(website)
    if allowed:
        return 1
    return 2


def _is_outdated_classification(reason: str, proof: dict[str, Any]) -> bool:
    """Return True if Stage 1 or Stage 2 classified the lead as an outdated website."""
    haystack = " ".join(
        [
            reason or "",
            str(proof.get("classification", "")),
            str(proof.get("stage1_detail", "")),
            str(proof.get("summary", "")),
        ]
    ).lower()
    return "outdated" in haystack


class DiscoveryEngine:
    """
    Adapter-injected DiscoveryEngine running a Target-Seeking Loop:
    Stage 1 ($0 AI) -> Stage 2 AI Verification -> max_outdated_ratio enforcement.
    """

    def __init__(
        self,
        discovery_provider: DiscoveryProvider,
        web_search_provider: Optional[WebSearchProvider],
        llm_client: LLMClient,
        lead_store: LeadStore,
        *,
        settings: Optional[AutopilotSettings] = None,
        http_client: Optional[Any] = None,
        max_outdated_ratio: float = 0.20,
        max_pages: int = 20,
    ) -> None:
        self.discovery_provider = discovery_provider
        self.web_search_provider = web_search_provider
        self.llm_client = llm_client
        self.lead_store = lead_store
        self.settings = settings or get_autopilot_settings()
        self.http_client = http_client
        self.max_outdated_ratio = max(0.0, min(1.0, max_outdated_ratio))
        self.max_pages = max_pages

    def run(
        self,
        locality: str,
        category: str,
        target_count: int,
    ) -> DiscoveryRunResult:
        """
        Execute the Target-Seeking Loop until target_count VERIFIED_READY leads
        are collected, daily quota is reached, or candidates are exhausted.
        """
        result = DiscoveryRunResult()
        if target_count <= 0:
            result.stopped_reason = "target_reached"
            return result

        max_outdated = int(target_count * self.max_outdated_ratio)

        for page in range(self.max_pages):
            if self.lead_store.get_daily_quota_remaining() <= 0:
                result.stopped_reason = "daily_quota_reached"
                break

            candidates = self.discovery_provider.fetch_candidates(
                locality=locality,
                category=category,
                page=page,
            )
            result.pages_fetched += 1
            if not candidates:
                result.stopped_reason = "exhausted"
                break

            prioritized = sorted(candidates, key=_candidate_priority)

            for candidate in prioritized:
                if len(result.verified_leads) >= target_count:
                    result.stopped_reason = "target_reached"
                    return result

                if self.lead_store.get_daily_quota_remaining() <= 0:
                    result.stopped_reason = "daily_quota_reached"
                    return result

                self._process_candidate(candidate, result, max_outdated, locality=locality)

                if len(result.verified_leads) >= target_count:
                    result.stopped_reason = "target_reached"
                    return result

                if self.lead_store.get_daily_quota_remaining() <= 0:
                    result.stopped_reason = "daily_quota_reached"
                    return result

        return result

    def _process_candidate(
        self,
        candidate: Candidate,
        result: DiscoveryRunResult,
        max_outdated: int,
        locality: str = "",
    ) -> None:
        s1 = verify_stage1(
            candidate,
            settings=self.settings,
            http_client=self.http_client,
        )
        result.ai_calls += s1.ai_calls

        if s1.status == Stage1Status.REJECTED:
            self.lead_store.save_rejected(candidate, reason=s1.reason, detail=s1.detail)
            result.rejected_count += 1
            return

        if self.lead_store.is_duplicate(candidate, s1.normalized_phone):
            self.lead_store.save_rejected(
                candidate,
                reason="already_in_db",
                detail=f"Duplicate phone {s1.normalized_phone}",
            )
            result.rejected_count += 1
            return

        if s1.status != Stage1Status.AMBIGUOUS:
            loc_obj = Locality(label=locality, city=locality, state="", bbox=(0.0, 0.0, 0.0, 0.0))
            _verified_cand, drop_info = verify_single_candidate(
                candidate,
                loc_obj,
                set(),
                set(),
                search_provider=self.web_search_provider,
            )
            if drop_info is not None and drop_info.get("reason") not in {
                "website_check_unverified",
                "has_official_domain",
            }:
                self.lead_store.save_rejected(
                    candidate,
                    reason=str(drop_info.get("reason", "verification_failed")),
                    detail=str(drop_info.get("detail", "")),
                )
                result.rejected_count += 1
                return

        final_reason = s1.reason
        final_proof = dict(s1.proof)

        if s1.status == Stage1Status.AMBIGUOUS:
            html_snippet = str(s1.proof.get("html_snippet", ""))
            s2 = verify_candidate_stage2(
                candidate,
                self.llm_client,
                stage1_detail=s1.detail,
                html_snippet=html_snippet,
            )
            result.ai_calls += s2.ai_calls
            if s2.status == Stage2Status.REJECTED:
                self.lead_store.save_rejected(
                    candidate,
                    reason=s2.reason,
                    detail=str(s2.proof.get("stage1_detail", "")),
                )
                result.rejected_count += 1
                return
            final_reason = s2.reason
            final_proof = dict(s2.proof)

        is_outdated = _is_outdated_classification(final_reason, final_proof)
        if is_outdated and result.outdated_count >= max_outdated:
            self.lead_store.save_rejected(
                candidate,
                reason="outdated_ratio_exceeded",
                detail=f"Outdated cap ({max_outdated}) reached for batch",
            )
            result.rejected_count += 1
            return

        self.lead_store.save_verified(
            candidate,
            normalized_phone=s1.normalized_phone,
            proof=final_proof,
            is_outdated=is_outdated,
        )
        if is_outdated:
            result.outdated_count += 1
        result.verified_leads.append(
            {
                "name": candidate.name,
                "phone": s1.normalized_phone,
                "website": candidate.website,
                "proof": final_proof,
                "is_outdated": is_outdated,
                "status": "VERIFIED_READY",
            }
        )
