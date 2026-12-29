"""Seam tests verifying DiscoveryEngine forwards web_search_provider and website_check supports num_results."""

from __future__ import annotations

from typing import Any, Optional

import pytest

from app.autopilot.discovery import DiscoveryEngine
from app.autopilot.settings import AutopilotSettings
from app.autopilot.types import Candidate
from app.autopilot.verification.website_check import check_candidate_website
from app.llm import FakeLLMClient


class _FakeDiscoveryProvider:
    def __init__(self, candidates: list[Candidate]) -> None:
        self._candidates = list(candidates)

    def fetch_candidates(
        self,
        locality: str,
        category: str,
        page: int = 0,
    ) -> list[Candidate]:
        return list(self._candidates) if page == 0 else []


class _FakeWebSearchProvider:
    """Matches WebSearchProvider protocol: search(query, num_results=...)."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, int]] = []

    def search(self, query: str, num_results: int = 5) -> list[dict[str, Any]]:
        self.calls.append((query, num_results))
        return []


class _FakeLeadStore:
    def __init__(self) -> None:
        self.verified: list[dict[str, Any]] = []
        self.rejected: list[dict[str, Any]] = []

    def get_daily_quota_remaining(self) -> int:
        return 100

    def is_duplicate(self, candidate: Candidate, normalized_phone: str) -> bool:
        return False

    def save_verified(
        self,
        candidate: Candidate,
        normalized_phone: str,
        proof: dict[str, Any],
        is_outdated: bool = False,
    ) -> None:
        self.verified.append({"name": candidate.name, "phone": normalized_phone, "proof": proof})

    def save_rejected(self, candidate: Candidate, reason: str, detail: str = "") -> None:
        self.rejected.append({"name": candidate.name, "reason": reason, "detail": detail})


def _make_candidate() -> Candidate:
    return Candidate(
        name="Smile Care 1",
        phone="+919876543201",
        address="100 Feet Road, Indiranagar, Bangalore",
        locality="Indiranagar, Bangalore",
        website="",
    )


def _make_settings() -> AutopilotSettings:
    return AutopilotSettings(
        target_locality="Indiranagar",
        country_mobile_prefix="+91",
        exclusion_keywords=["hospital", "apollo"],
    )


def test_discovery_engine_forwards_web_search_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: list[Optional[Any]] = []

    def _spy_verify_single_candidate(*args: Any, **kwargs: Any) -> tuple[None, None]:
        captured.append(kwargs.get("search_provider"))
        return None, None

    import importlib

    engine_module = importlib.import_module("app.autopilot.discovery.engine")
    monkeypatch.setattr(
        engine_module,
        "verify_single_candidate",
        _spy_verify_single_candidate,
        raising=False,
    )

    fake_search = _FakeWebSearchProvider()
    engine = DiscoveryEngine(
        discovery_provider=_FakeDiscoveryProvider([_make_candidate()]),
        web_search_provider=fake_search,
        llm_client=FakeLLMClient(),
        lead_store=_FakeLeadStore(),
        settings=_make_settings(),
    )

    engine.run(locality="Indiranagar", category="dental", target_count=1)

    assert len(captured) == 1
    assert captured[0] is fake_search


def test_discovery_engine_forwards_none_web_search_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: list[Optional[Any]] = []

    def _spy_verify_single_candidate(*args: Any, **kwargs: Any) -> tuple[None, None]:
        captured.append(kwargs.get("search_provider"))
        return None, None

    import importlib

    engine_module = importlib.import_module("app.autopilot.discovery.engine")
    monkeypatch.setattr(
        engine_module,
        "verify_single_candidate",
        _spy_verify_single_candidate,
        raising=False,
    )

    engine = DiscoveryEngine(
        discovery_provider=_FakeDiscoveryProvider([_make_candidate()]),
        web_search_provider=None,
        llm_client=FakeLLMClient(),
        lead_store=_FakeLeadStore(),
        settings=_make_settings(),
    )

    engine.run(locality="Indiranagar", category="dental", target_count=1)

    assert len(captured) == 1
    assert captured[0] is None


def test_website_check_supports_num_results_search_provider() -> None:
    provider = _FakeWebSearchProvider()
    verdict, organic = check_candidate_website(
        candidate=_make_candidate(),
        search_provider=provider,
        locality_label="Indiranagar",
        last10_phone="9876543201",
    )
    assert verdict.status == "NO_SITE"
    assert organic == []
    assert len(provider.calls) >= 1
