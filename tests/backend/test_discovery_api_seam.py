from unittest.mock import MagicMock, patch

from app.autopilot.runs.job_manager import JobManager
from app.autopilot.types import Candidate
from app.database import get_db
from app.models import Lead
from fastapi.testclient import TestClient


def _make_fake_discovery_provider():
    provider = MagicMock()
    provider.fetch_candidates.side_effect = [
        [
            Candidate(
                name="No Phone Clinic",
                phone="",
                locality="South Delhi",
                website=None,
                source_tier="mock",
            ),
            Candidate(
                name="Bright Smile Dental",
                phone="+919876543210",
                locality="South Delhi",
                website=None,
                source_tier="mock",
            ),
        ],
        [],
    ]
    return provider


def _make_fake_llm_client():
    llm = MagicMock()
    llm.complete_json.return_value = {
        "decision": "VERIFIED_READY",
        "reason": "No working website found; WhatsApp mobile confirmed",
        "confidence": 0.95,
    }
    return llm


def test_discovery_api_returns_verified_ready_and_rejected_zero_quarantined(
    client: TestClient,
):
    fake_provider = _make_fake_discovery_provider()
    fake_llm = _make_fake_llm_client()

    fake_search = MagicMock()
    fake_search.search.return_value = []

    with (
        patch(
            "app.autopilot.runs.stages._build_discovery_provider",
            return_value=fake_provider,
        ),
        patch(
            "app.autopilot.runs.stages._build_web_search_provider",
            return_value=fake_search,
        ),
        patch(
            "app.autopilot.runs.stages._build_llm_client",
            return_value=fake_llm,
        ),
    ):
        response = client.post(
            "/api/autopilot/discover",
            json={"hustle_id": 1, "target_count": 1, "locality": "South Delhi"},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "succeeded"
    assert len(data.get("verified_leads", [])) >= 1

    db_gen = client.app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        verified = db.query(Lead).filter(Lead.status == "VERIFIED_READY").all()
        rejected = db.query(Lead).filter(Lead.status == "REJECTED").all()
        quarantined = db.query(Lead).filter(Lead.status == "QUARANTINED").all()

        assert len(verified) >= 1
        assert verified[0].fit_reasons
        assert len(rejected) >= 1
        assert rejected[0].archive_reason
        assert len(quarantined) == 0
    finally:
        db_gen.close()


def test_discovery_api_concurrent_run_returns_409(client: TestClient):
    JobManager.acquire_single_flight(999)
    try:
        response = client.post(
            "/api/autopilot/discover",
            json={"hustle_id": 1, "target_count": 1, "locality": "South Delhi"},
        )
        assert response.status_code == 409
    finally:
        JobManager.release_single_flight(999)
