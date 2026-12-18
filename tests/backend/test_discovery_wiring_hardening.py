from unittest.mock import patch

from app.autopilot.discovery.engine import Candidate
from app.autopilot.discovery.localities import Locality
from app.autopilot.runs.context import RunContext, RunOptions
from app.autopilot.runs.stages import stage_discovery_and_verify
from app.models import Lead


class _FakeDiscoveryProvider:
    def __init__(self, candidates: list[Candidate]) -> None:
        self._candidates = candidates

    def fetch_candidates(self, locality: str, category: str, page: int = 0) -> list[Candidate]:
        return self._candidates if page == 0 else []


class _FakeWebSearchProvider:
    def __init__(self, results: list[dict]) -> None:
        self._results = results
        self.calls: list[tuple[str, int]] = []

    def search(self, query: str, num_results: int = 5) -> list[dict]:
        self.calls.append((query, num_results))
        return self._results


def _make_ctx(db):
    options = RunOptions(hustle_id=1, target_count=1, testing_mode=True)
    return RunContext(db=db, options=options)


def _make_locality() -> Locality:
    return Locality(label="Noida", city="Noida", state="Uttar Pradesh", bbox=(28.5, 77.3, 28.6, 77.4))


def test_stage_discovery_and_verify_wires_web_search_and_rejects_official_website(client) -> None:
    db = client.get_db_session()
    try:
        candidate = Candidate(
            name="Smile Care Dental Clinic",
            phone="+919899887766",
            address="Sector 18, Noida",
            website="",
            locality=None,
        )
        fake_discovery = _FakeDiscoveryProvider([candidate])
        fake_web_search = _FakeWebSearchProvider(
            [{"href": "https://smilecaredental.in", "title": "Smile Care Dental Clinic - Noida"}]
        )
        ctx = _make_ctx(db)
        locality = _make_locality()

        with (
            patch("app.autopilot.runs.stages._build_discovery_provider", return_value=fake_discovery),
            patch("app.autopilot.runs.stages._build_web_search_provider", return_value=fake_web_search),
            patch(
                "app.autopilot.runs.stages.DiscoveryEngine",
                wraps=__import__("app.autopilot.discovery.engine", fromlist=["DiscoveryEngine"]).DiscoveryEngine,
            ) as mock_engine_cls,
        ):
            stage_discovery_and_verify(ctx, locality, "dentist")

        mock_engine_cls.assert_called_once()
        assert mock_engine_cls.call_args.kwargs["web_search_provider"] is fake_web_search
    finally:
        db.close()


def test_stage_discovery_and_verify_populates_lead_locality_when_candidate_locality_none(client) -> None:
    db = client.get_db_session()
    try:
        candidate = Candidate(
            name="Noida Tooth Studio",
            phone="+919811112222",
            address="Sector 18, Noida",
            website="",
            locality=None,
        )
        fake_discovery = _FakeDiscoveryProvider([candidate])
        fake_web_search = _FakeWebSearchProvider([])
        ctx = _make_ctx(db)
        locality = _make_locality()

        with (
            patch("app.autopilot.runs.stages._build_discovery_provider", return_value=fake_discovery),
            patch("app.autopilot.runs.stages._build_web_search_provider", return_value=fake_web_search),
        ):
            result = stage_discovery_and_verify(ctx, locality, "dentist")

        assert len(result.verified_leads) == 1
        lead = db.query(Lead).filter(Lead.name == "Noida Tooth Studio").one()
        assert lead.status == "VERIFIED_READY"
        assert lead.locality == "Sector 18"
    finally:
        db.close()
