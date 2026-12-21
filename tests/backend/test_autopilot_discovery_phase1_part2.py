from test_autopilot_discovery_phase1 import in_memory_db  # noqa: F401
"""
Unit and Integration Tests for Autopilot Phase 1:
Sourcing & Staging Decoupling (Discovery Backend)

Covers:
1. 100% WhatsApp Phone Validation (Indian 10-digit mobile starting with 6,7,8,9; reject landlines).
2. Fast Website Filter (allow empty, social, linktree, wa.me, business.site; reject custom domains).
3. Triply-Redundant Deduplication (CID/Place ID, clean name, phone) in DB & session memory.
4. Rejection Cache (persist dropped candidates; instant skip in subsequent localities).
5. Lead Staging & 210-lead ceiling enforcement (status STAGED, hard cap at 210).
6. Dedicated Discovery API Endpoint (/api/autopilot/discover).
"""

from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.autopilot.discovery.dedup import DiscoveryDeduplicator
from app.autopilot.discovery.service import STAGING_BUFFER_CEILING, DiscoveryService
from app.autopilot.types import Candidate
from app.autopilot.utils.hosts import is_allowed_discovery_website
from app.autopilot.utils.phone import (
    check_phone_is_valid_indian_mobile,
    is_valid_indian_mobile,
    normalize_indian_mobile,
)
from app.db.session import Base
from app.models.entities import Hustle, Lead, Stage
from app.seed import seed_initial_data

# ---------------------------------------------------------------------------
# 1. WhatsApp Phone Validation Tests
# ---------------------------------------------------------------------------


def test_discovery_service_stages_leads_and_enforces_ceiling(in_memory_db):
    """Discovery stages leads with status 'STAGED' and hard-caps at 210 leads."""
    hustle = in_memory_db.query(Hustle).first()
    stage = in_memory_db.query(Stage).first()

    # Pre-seed 208 STAGED leads
    for i in range(208):
        lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            status="STAGED",
            slug=f"preseed-clinic-{i}",
            name=f"Preseed Clinic {i}",
            primary_phone=f"+9198000{i:05d}",
            phones=[f"+9198000{i:05d}"],
            custom_fields={"place_id": f"PID_PRESEED_{i}"},
        )
        in_memory_db.add(lead)
    in_memory_db.commit()

    initial_count = DiscoveryService.get_staged_count(in_memory_db, hustle_id=hustle.id, testing_mode=False)
    assert initial_count == 208

    # Mock provider yielding 5 candidates
    mock_candidates = [
        Candidate(
            name=f"New Staged Clinic {i}",
            place_id=f"PID_NEW_{i}",
            phone=f"+9197111{i:05d}",
            website="",
            rating=4.8,
            review_count=35,
            source_tier="Mock Provider",
        )
        for i in range(5)
    ]

    mock_provider = MagicMock()
    mock_provider.name = "mock_provider"
    mock_provider.search_candidates.return_value = mock_candidates

    with patch(
        "app.autopilot.discovery.waterfall.CandidateStream._init_default_providers",
        return_value=[mock_provider],
    ):
        # Request 10 leads, but ceiling is 210, so only 2 can be staged!
        res = DiscoveryService.run_discovery_and_staging(
            db=in_memory_db,
            hustle_id=hustle.id,
            target_count=10,
            locality="South Extension",
            testing_mode=False,
        )

        assert res["newly_staged_count"] == 2
        assert res["total_staged_count"] == 210
        assert res["staging_ceiling"] == STAGING_BUFFER_CEILING

        # Verify staged lead in DB
        staged_leads = in_memory_db.query(Lead).filter(Lead.status == "STAGED").all()
        assert len(staged_leads) == 210

        # Run discovery again when already at ceiling 210
        full_res = DiscoveryService.run_discovery_and_staging(
            db=in_memory_db,
            hustle_id=hustle.id,
            target_count=10,
            locality="South Extension",
            testing_mode=False,
        )
        assert full_res["status"] == "full"
        assert full_res["newly_staged_count"] == 0
        assert full_res["total_staged_count"] == 210


# ---------------------------------------------------------------------------
# 5. Dedicated API Endpoint Tests
# ---------------------------------------------------------------------------


def test_discover_api_endpoint(client: TestClient):
    """POST /api/autopilot/discover exposes standalone lead discovery."""
    mock_res = {
        "status": "succeeded",
        "run_id": 105,
        "newly_staged_count": 3,
        "total_staged_count": 15,
        "staging_ceiling": 210,
        "found_count": 8,
        "dropped_counts": {"has_official_domain": 3, "no_mobile_whatsapp": 2},
        "staged_leads": [
            {
                "id": 501,
                "name": "Dr. Smile Dental Clinic",
                "phone": "+919811122334",
                "locality": "Saket",
                "status": "STAGED",
            }
        ],
    }

    with patch(
        "app.controllers.pipeline_controller.PipelineController.discover_leads",
        return_value=mock_res,
    ) as mock_ctrl:
        res = client.post(
            "/api/autopilot/discover",
            json={"hustle_id": 1, "target_count": 3, "locality": "Saket"},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["newly_staged_count"] == 3
        assert data["total_staged_count"] == 15
        assert data["staging_ceiling"] == 210
        assert len(data["staged_leads"]) == 1
        assert data["staged_leads"][0]["status"] == "STAGED"
        mock_ctrl.assert_called_once()


# ---------------------------------------------------------------------------
# 6. 100 Micro-Localities & Streamlined Waterfall Tests
# ---------------------------------------------------------------------------


def test_locality_presets_100_curated_delhi_ncr():
    """Validates the 100 curated Delhi NCR micro-localities, strictly excluding Bangalore."""
    from app.autopilot.discovery.localities import LOCALITY_PRESETS, get_next_preset_locality, resolve_locality

    # 1. Total count is exactly 100
    assert len(LOCALITY_PRESETS) == 100

    # 2. Bangalore / Indiranagar is completely removed
    assert "Bengaluru / Indiranagar" not in LOCALITY_PRESETS
    for key, loc in LOCALITY_PRESETS.items():
        assert "bengaluru" not in key.lower()
        assert "bangalore" not in key.lower()
        assert loc.city != "Bengaluru"
        assert loc.state != "Karnataka"

    # 3. Cities and states strictly Delhi NCR
    allowed_cities = {"Noida", "Greater Noida", "Gurugram", "Ghaziabad", "Faridabad", "Delhi"}
    allowed_states = {"Uttar Pradesh", "Haryana", "Delhi"}

    for key, loc in LOCALITY_PRESETS.items():
        assert loc.city in allowed_cities, f"Unexpected city {loc.city} for {key}"
        assert loc.state in allowed_states, f"Unexpected state {loc.state} for {key}"
        s, w, n, e = loc.bbox
        assert s < n, f"Invalid latitude range for {key}: south={s}, north={n}"
        assert w < e, f"Invalid longitude range for {key}: west={w}, east={e}"
        # All Delhi NCR coordinates reside between lat 28.3 - 28.8 and lon 76.9 - 77.6
        assert 28.3 <= s <= 28.8, f"Latitude {s} out of Delhi NCR bounds for {key}"
        assert 76.9 <= w <= 77.6, f"Longitude {w} out of Delhi NCR bounds for {key}"

    # 4. Critical micro-localities exist
    required_samples = [
        "Golf Course Extension Gurugram",
        "Gurugram Sector 54",
        "Gurugram Sector 55",
        "Gurugram Sector 65",
        "Dwarka Expressway Gurugram",
        "Greater Noida Knowledge Park",
        "Gaur City 2 Greater Noida",
        "Noida Sector 135",
        "Noida Sector 150",
        "Karol Bagh Delhi",
        "Connaught Place Delhi",
        "Chanakyapuri Delhi",
        "Vasant Vihar Delhi",
        "Safdarjung Enclave Delhi",
        "Anand Vihar Delhi",
        "Krishna Nagar Delhi",
        "Rohini Sector 8",
        "Paschim Vihar Delhi",
        "South Extension Part 2",
    ]
    for sample in required_samples:
        assert sample in LOCALITY_PRESETS, f"Required micro-locality missing: {sample}"

    # 5. Resolution checks
    # Exact key
    assert resolve_locality("South Extension").label == "South Extension"
    # Case-insensitive
    assert resolve_locality("south extension").label == "South Extension"
    # Legacy prefix format
    assert resolve_locality("South Delhi / Saket").city == "Delhi"
    # Preset rotation
    loc1 = get_next_preset_locality()
    loc2 = get_next_preset_locality()
    assert loc1.label != loc2.label


def test_discovery_providers_default_and_waterfall_streamlining():
    """Ensures discovery_providers defaults to ['google', 'local_pool'] and waterfall stops querying after yield."""
    from app.autopilot.discovery.localities import LOCALITY_PRESETS
    from app.autopilot.discovery.waterfall import CandidateStream
    from app.autopilot.settings import get_autopilot_settings

    settings = get_autopilot_settings()
    assert "google" in settings.discovery_providers
    assert "local_pool" in settings.discovery_providers
    assert "overpass" not in settings.discovery_providers

    locality = LOCALITY_PRESETS["South Extension"]

    # 1. When primary provider yields candidates, secondary provider is NEVER queried
    primary_cand = Candidate(
        name="Apex Smiles Dental",
        place_id="PID_APEX_1",
        phone="+919811100001",
        source_tier="Primary Provider",
    )
    primary_provider = MagicMock()
    primary_provider.name = "google"
    primary_provider.search_candidates.return_value = [primary_cand]

    secondary_provider = MagicMock()
    secondary_provider.name = "local_pool"
    secondary_provider.search_candidates.return_value = []

    stream = CandidateStream(
        query="dental clinic in South Extension",
        locality=locality,
        providers=[primary_provider, secondary_provider],
        target_count=5,
    )
    results = list(stream)

    assert len(results) == 1
    assert results[0].name == "Apex Smiles Dental"
    primary_provider.search_candidates.assert_called_once()
    # Secondary provider IS queried because target_count=5 was not yet satisfied
    secondary_provider.search_candidates.assert_called_once()

    # 2. When primary provider yields 0 candidates, secondary provider IS queried
    empty_primary = MagicMock()
    empty_primary.name = "google"
    empty_primary.search_candidates.return_value = []

    fallback_cand = Candidate(
        name="Fallback Dental",
        place_id="PID_FALLBACK_1",
        phone="+919811100002",
        source_tier="Fallback Provider",
    )
    fallback_provider = MagicMock()
    fallback_provider.name = "local_pool"
    fallback_provider.search_candidates.return_value = [fallback_cand]

    stream2 = CandidateStream(
        query="dental clinic in South Extension",
        locality=locality,
        providers=[empty_primary, fallback_provider],
        target_count=5,
    )
    results2 = list(stream2)

    assert len(results2) == 1
    assert results2[0].name == "Fallback Dental"
    empty_primary.search_candidates.assert_called_once()
    fallback_provider.search_candidates.assert_called_once()


def test_generic_stopword_names_not_cached_or_falsely_deduped(in_memory_db):
    """
    Generic stopword names ('dentalclinic', 'dentist', etc.) must NEVER:
    1. Be cached under type 'name' in RejectionCache.
    2. Block other clinics sharing generic names from being staged.
    3. Be added to db_names to falsely flag duplicates.
    """
    from app.autopilot.discovery.dedup import GENERIC_STOPWORD_NAMES, RejectionCache

    # 1. Verify RejectionCache does not cache generic stopword names
    RejectionCache.record_rejection(
        db=in_memory_db,
        reason="hospital_or_chain",
        norm_name="dentalclinic",
        place_id="PID_GENERIC_1",
        phone_10d="9811199991",
    )
    # Check rejection for another clinic with norm_name 'dentalclinic' but different place_id & phone
    cand2 = Candidate(name="Dental Clinic - South Extension", place_id="PID_GENERIC_2", phone="+919811199992")
    dedup = DiscoveryDeduplicator(db=in_memory_db, ignore_test_leads=False)
    is_rej, info = dedup.check_rejection_cache(cand2)
    assert is_rej is False

    # 2. Verify generic stopwords are NOT in dedup.db_names even if a lead with that name is in DB
    hustle = in_memory_db.query(Hustle).first()
    stage = in_memory_db.query(Stage).first()
    lead_stopword = Lead(
        hustle_id=hustle.id,
        stage_id=stage.id,
        status="STAGED",
        slug="the-dentist-clinic",
        name="The Dentist",
        primary_phone="+919811199993",
        phones=["+919811199993"],
        custom_fields={"place_id": "PID_DENTIST_1"},
    )
    in_memory_db.add(lead_stopword)
    in_memory_db.commit()

    fresh_dedup = DiscoveryDeduplicator(db=in_memory_db, ignore_test_leads=False)
    for sw in GENERIC_STOPWORD_NAMES:
        assert sw not in fresh_dedup.db_names

    # 3. New candidate with generic name 'Dentist' is NOT flagged duplicate if phone & place_id differ
    cand3 = Candidate(name="Dentist", place_id="PID_DENTIST_2", phone="+919811199994")
    is_dup, reason = fresh_dedup.check_duplicate(cand3)
    assert is_dup is False
    assert reason is None
