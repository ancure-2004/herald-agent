from __future__ import annotations

from typing import Any, Optional

from app.autopilot.discovery.engine import DiscoveryEngine, DiscoveryRunResult
from app.autopilot.settings import AutopilotSettings
from app.autopilot.types import Candidate
from app.autopilot.verification.stage2 import Stage2Decision
from app.llm.client import FakeLLMClient


class FakeDiscoveryProvider:
    """Fake discovery provider returning pages of Candidate objects."""

    def __init__(self, pages: list[list[Candidate]]) -> None:
        self._pages = list(pages)
        self.calls = 0

    def fetch_candidates(
        self,
        locality: str,
        category: str,
        page: int = 0,
    ) -> list[Candidate]:
        self.calls += 1
        if page < len(self._pages):
            return list(self._pages[page])
        return []


class FakeWebSearchProvider:
    """Fake web search provider for injected adapter."""

    def search(self, query: str, num_results: int = 5) -> list[dict[str, Any]]:
        return []


class FakeLeadStore:
    """In-memory lead store tracking persisted VERIFIED_READY and REJECTED leads."""

    def __init__(self, daily_quota_remaining: int = 100) -> None:
        self.verified_leads: list[dict[str, Any]] = []
        self.rejected_leads: list[dict[str, Any]] = []
        self.daily_quota_remaining = daily_quota_remaining
        self.seen_phones: set[str] = set()

    def get_daily_quota_remaining(self) -> int:
        return self.daily_quota_remaining

    def is_duplicate(self, candidate: Candidate, normalized_phone: str) -> bool:
        return normalized_phone in self.seen_phones

    def save_verified(
        self,
        candidate: Candidate,
        normalized_phone: str,
        proof: dict[str, Any],
        is_outdated: bool = False,
    ) -> None:
        self.seen_phones.add(normalized_phone)
        self.verified_leads.append(
            {
                "name": candidate.name,
                "phone": normalized_phone,
                "website": candidate.website,
                "proof": proof,
                "is_outdated": is_outdated,
                "status": "VERIFIED_READY",
            }
        )
        self.daily_quota_remaining = max(0, self.daily_quota_remaining - 1)

    def save_rejected(
        self,
        candidate: Candidate,
        reason: str,
        detail: str = "",
    ) -> None:
        self.rejected_leads.append(
            {
                "name": candidate.name,
                "reason": reason,
                "detail": detail,
                "status": "REJECTED",
            }
        )


def _make_candidate(
    idx: int,
    *,
    website: str = "",
    phone: Optional[str] = None,
    locality: str = "Indiranagar, Bangalore",
) -> Candidate:
    return Candidate(
        name=f"Smile Care {idx}",
        phone=phone or f"+9198765432{idx:02d}",
        address=f"100 Feet Road, {locality}",
        locality=locality,
        website=website,
    )


def _make_settings() -> AutopilotSettings:
    return AutopilotSettings(
        target_locality="Indiranagar",
        country_mobile_prefix="+91",
        exclusion_keywords=["hospital", "apollo"],
    )


def test_target_seeking_loop_collects_n_verified_ready_across_pages() -> None:
    page0 = [
        _make_candidate(1, website=""),
        _make_candidate(2, website="", phone="08012345678"),  # landline -> rejected
    ]
    page1 = [
        _make_candidate(3, website="https://instagram.com/smile3"),
        _make_candidate(4, website=""),
    ]
    provider = FakeDiscoveryProvider([page0, page1])
    store = FakeLeadStore(daily_quota_remaining=10)
    llm = FakeLLMClient()

    engine = DiscoveryEngine(
        discovery_provider=provider,
        web_search_provider=FakeWebSearchProvider(),
        llm_client=llm,
        lead_store=store,
        settings=_make_settings(),
    )

    result: DiscoveryRunResult = engine.run(
        locality="Indiranagar",
        category="dental clinic",
        target_count=3,
    )

    assert len(result.verified_leads) == 3
    assert len(store.verified_leads) == 3
    assert len(store.rejected_leads) == 1
    assert provider.calls == 2
    assert result.stopped_reason == "target_reached"


def test_daily_quota_stops_target_seeking_loop() -> None:
    page0 = [_make_candidate(i, website="") for i in range(1, 6)]
    provider = FakeDiscoveryProvider([page0])
    store = FakeLeadStore(daily_quota_remaining=2)
    llm = FakeLLMClient()

    engine = DiscoveryEngine(
        discovery_provider=provider,
        web_search_provider=FakeWebSearchProvider(),
        llm_client=llm,
        lead_store=store,
        settings=_make_settings(),
    )

    result = engine.run(
        locality="Indiranagar",
        category="dental clinic",
        target_count=5,
    )

    assert len(result.verified_leads) == 2
    assert len(store.verified_leads) == 2
    assert result.stopped_reason == "daily_quota_reached"


def test_max_outdated_ratio_caps_outdated_leads() -> None:
    # Feed 10 outdated-website leads (Stage 1 AMBIGUOUS -> Stage 2 VERIFIED_READY as outdated)
    # With target_count=5 and max_outdated_ratio=0.2, at most 1 outdated lead is accepted.
    class FakeHttpResponse:
        status_code = 200
        text = "<html><body>Welcome to our clinic</body></html>"

    class FakeHttpClient:
        def get(self, url: str, **kwargs: Any) -> FakeHttpResponse:
            return FakeHttpResponse()

    page0 = [_make_candidate(i, website=f"https://oldclinic{i}.in") for i in range(1, 11)]
    provider = FakeDiscoveryProvider([page0])
    store = FakeLeadStore(daily_quota_remaining=20)
    llm = FakeLLMClient(
        structured_responses={
            Stage2Decision: Stage2Decision(
                verdict="VERIFIED_READY",
                classification="outdated_website",
                reason="outdated_html",
                proof="No mobile viewport or modern layout",
            )
        }
    )

    engine = DiscoveryEngine(
        discovery_provider=provider,
        web_search_provider=FakeWebSearchProvider(),
        llm_client=llm,
        lead_store=store,
        settings=_make_settings(),
        http_client=FakeHttpClient(),
        max_outdated_ratio=0.2,
    )

    result = engine.run(
        locality="Indiranagar",
        category="dental clinic",
        target_count=5,
    )

    assert len(result.verified_leads) == 1
    assert result.outdated_count == 1


def test_prioritizes_no_website_and_social_before_outdated() -> None:
    class FakeHttpResponse:
        status_code = 200
        text = "<html><body>Welcome to our clinic</body></html>"

    class FakeHttpClient:
        def get(self, url: str, **kwargs: Any) -> FakeHttpResponse:
            return FakeHttpResponse()

    # Outdated candidate appears first in the raw feed, no-website & social appear after
    page0 = [
        _make_candidate(1, website="https://oldclinic1.in"),
        _make_candidate(2, website=""),
        _make_candidate(3, website="https://instagram.com/smile3"),
    ]
    provider = FakeDiscoveryProvider([page0])
    store = FakeLeadStore(daily_quota_remaining=10)
    llm = FakeLLMClient(
        structured_responses={
            Stage2Decision: Stage2Decision(
                verdict="VERIFIED_READY",
                classification="outdated_website",
                reason="outdated_html",
                proof="Outdated layout",
            )
        }
    )

    engine = DiscoveryEngine(
        discovery_provider=provider,
        web_search_provider=FakeWebSearchProvider(),
        llm_client=llm,
        lead_store=store,
        settings=_make_settings(),
        http_client=FakeHttpClient(),
        max_outdated_ratio=0.5,
    )

    result = engine.run(
        locality="Indiranagar",
        category="dental clinic",
        target_count=2,
    )

    assert len(result.verified_leads) == 2
    names = [lead["name"] for lead in result.verified_leads]
    assert "Smile Care 2" in names
    assert "Smile Care 3" in names
    assert "Smile Care 1" not in names
