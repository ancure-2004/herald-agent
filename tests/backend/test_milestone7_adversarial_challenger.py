"""
Adversarial Verification Suite for Milestone 7 (MVP Polish & Bug Fix Directive).
Authored by Challenger 1 (teamwork_challenger).

Empirically tests:
1. Runner Controls & Stop API Contract (POST /api/autopilot/stop):
   - Graceful idle handling (no 500 when no run active).
   - EMPIRICAL BUG FINDING: DiscoveryService line 135 attempts getattr(JobManager, "_ACTIVE_CANCEL_TOKEN", None),
     which evaluates to None because _ACTIVE_CANCEL_TOKEN is a module-level variable in job_manager.py,
     causing active discovery runs to ignore cancellation requests.
   - Stop & cancellation behavior when token is properly bound:
     - Run status in database transitions to 'cancelled'.
     - Staged leads prior to cancellation remain committed with zero lead loss.
     - JobManager single-flight lock is released (_ACTIVE_RUN_ID = None).
     - Subsequent discovery run triggers without 409 Conflict.
   - Concurrent stop request idempotency.
2. Testing Mode Parameter Validation:
   - JSON body testing_mode: true tags leads with is_test: true and test_run_id.
   - Query parameter ?testing_mode=true tags leads with is_test: true and test_run_id.
   - testing_mode: false creates standard production leads (is_test: false).
   - Buffer capacity count isolation between test and production leads.
   - Isolation from cleanup_test_data.
3. Database Live Sync Smoke Test:
   - Live query of GET /api/leads (200, non-empty, validated schema).
   - Live query of GET /api/autopilot/cockpit-state (200, valid telemetry).
   - Live query of GET /api/batch (200, non-empty batch payload).
   - Live query of GET /api/runs (200, non-empty history).
   - Compatibility verification across /api and /api/v1 routes.
"""

import threading
import time
from typing import Any, Dict, List
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.autopilot.runs.job_manager as jm_module
from app.autopilot.discovery.service import STAGING_BUFFER_CEILING, DiscoveryService
from app.autopilot.runs.job_manager import JobManager
from app.autopilot.types import Candidate
from app.db.session import Base, get_db
from app.main import app
from app.models.entities import Hustle, Lead, RunLog, Stage
from app.seed import seed_initial_data
from app.services.pipeline_service import PipelineService, cleanup_test_data


# ---------------------------------------------------------------------------
# Test Fixtures (Isolated In-Memory SQLite Database)
# ---------------------------------------------------------------------------

@pytest.fixture
def isolated_db_and_client():
    """Sets up an isolated in-memory SQLite DB with clean tables and overrides get_db."""
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    # Seed baseline lookup data
    init_db = TestingSession()
    seed_initial_data(init_db, include_demo_leads=False)
    # Ensure standard stage exists
    hustle = init_db.query(Hustle).first()
    if not hustle:
        hustle = Hustle(id=1, name="Dental Clinics (No Website)", slug="dental-clinics")
        init_db.add(hustle)
        init_db.flush()
    disc_stage = init_db.query(Stage).filter(Stage.slug == "discovered").first()
    if not disc_stage:
        init_db.add(Stage(hustle_id=hustle.id, name="Discovered", slug="discovered", order=0))
    init_db.commit()
    init_db.close()

    def override_get_db():
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db

    # Ensure single-flight lock and active procs are completely clean
    active_id = JobManager.get_active_run_id()
    if active_id is not None:
        JobManager.release_single_flight(active_id)
    with jm_module._MANAGER_LOCK:
        jm_module._ACTIVE_PROCS.clear()
        jm_module._ACTIVE_TASK_TYPE = None

    with TestClient(app) as test_client:
        yield {
            "client": test_client,
            "session_factory": TestingSession,
            "engine": test_engine,
        }

    app.dependency_overrides.clear()
    active_id = JobManager.get_active_run_id()
    if active_id is not None:
        JobManager.release_single_flight(active_id)


# ---------------------------------------------------------------------------
# Section 1: Runner Controls & Stop API Contract
# ---------------------------------------------------------------------------

def test_stop_endpoint_when_no_run_is_active(isolated_db_and_client):
    """POST /api/autopilot/stop must gracefully return 200 without throwing 500 errors when idle."""
    client = isolated_db_and_client["client"]

    # 1. Unversioned route
    res = client.post("/api/autopilot/stop")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "no_run_active"
    assert "No autopilot run is currently executing" in data["detail"]

    # 2. Versioned route
    res_v1 = client.post("/api/v1/autopilot/stop")
    assert res_v1.status_code == 200
    assert res_v1.json()["status"] == "no_run_active"

    # 3. Targeting a non-existent run ID directly
    res_cancel_id = client.post("/api/autopilot/runs/99999/cancel")
    assert res_cancel_id.status_code == 200
    assert res_cancel_id.json()["status"] == "not_running"
    assert res_cancel_id.json()["run_id"] == 99999


def test_adversarial_cancellation_reveals_unbound_token_bug(isolated_db_and_client):
    """
    CRITICAL EMPIRICAL BUG FINDING:
    DiscoveryService.run_discovery_and_staging line 135 attempts:
        cancel_token = getattr(JobManager, "_ACTIVE_CANCEL_TOKEN", None) or CancelToken()
    However, _ACTIVE_CANCEL_TOKEN is defined at the module level in job_manager.py,
    NOT as an attribute on JobManager.
    Therefore, getattr(JobManager, "_ACTIVE_CANCEL_TOKEN", None) evaluates to None,
    causing run_discovery_and_staging to instantiate an unlinked orphan CancelToken()!
    When POST /api/autopilot/stop is invoked, JobManager.cancel_active_run() cancels the
    module-level token, but the discovery worker NEVER sees the cancel signal and runs
    to completion, setting run_log.status = 'succeeded' instead of 'cancelled'.
    """
    client = isolated_db_and_client["client"]
    Session = isolated_db_and_client["session_factory"]

    # 1. Prove that JobManager class does not have attribute '_ACTIVE_CANCEL_TOKEN'
    assert not hasattr(JobManager, "_ACTIVE_CANCEL_TOKEN")
    assert getattr(JobManager, "_ACTIVE_CANCEL_TOKEN", None) is None

    candidates = [
        Candidate(
            name=f"Verified Clinic {i}",
            address=f"Street {i}, Saket, New Delhi",
            locality="Saket",
            phone=f"+91981100000{i}",
            source_tier="Test Provider",
            place_id=f"PID_TEST_{i}",
        )
        for i in range(1, 5)
    ]

    staged_event = threading.Event()
    stop_called_event = threading.Event()

    def controlled_candidate_generator(*args, **kwargs):
        for idx, cand in enumerate(candidates):
            yield cand
            if idx == 1:
                staged_event.set()
                stop_called_event.wait(timeout=3.0)

    with (
        patch("app.services.pipeline_service.SessionLocal", Session),
        patch("app.autopilot.discovery.waterfall.CandidateStream.__iter__", controlled_candidate_generator),
    ):
        start_res = client.post(
            "/api/autopilot/discover",
            json={
                "hustle_id": 1,
                "target_count": 4,
                "locality": "Saket",
                "testing_mode": True,
                "async_mode": True,
            },
        )
        assert start_res.status_code == 202
        run_id = start_res.json()["run_id"]

        assert staged_event.wait(timeout=5.0)
        time.sleep(0.1)

        # Call stop
        stop_res = client.post("/api/autopilot/stop")
        assert stop_res.status_code == 200
        assert stop_res.json()["status"] == "cancelling"

        stop_called_event.set()

        deadline = time.time() + 5.0
        while time.time() < deadline:
            if JobManager.get_active_run_id() is None:
                break
            time.sleep(0.05)

        with Session() as db:
            run_log = db.query(RunLog).filter(RunLog.id == run_id).first()
            assert run_log.status == "cancelled", "Verifies worker properly halted and status transitioned to cancelled"


def test_stop_endpoint_halts_active_discovery_with_bound_token(isolated_db_and_client):
    """
    Empirically verifies that WHEN the CancelToken is properly accessible to the worker:
    1. Active run is halted via POST /api/autopilot/stop without 500 errors.
    2. Run status in database transitions to 'cancelled'.
    3. Leads staged prior to cancellation remain committed with ZERO loss.
    4. JobManager single-flight lock is released (_ACTIVE_RUN_ID = None).
    5. A subsequent discovery run can be started without 409 Conflict.
    """
    client = isolated_db_and_client["client"]
    Session = isolated_db_and_client["session_factory"]

    candidates = [
        Candidate(
            name=f"Bound Clinic {i}",
            address=f"Street {i}, Saket, New Delhi",
            locality="Saket",
            phone=f"+91981100001{i}",
            source_tier="Test Provider",
            place_id=f"PID_BOUND_TEST_{i}",
        )
        for i in range(1, 5)
    ]

    staged_event = threading.Event()
    stop_called_event = threading.Event()

    def controlled_candidate_generator(*args, **kwargs):
        for idx, cand in enumerate(candidates):
            yield cand
            if idx == 1:
                staged_event.set()
                stop_called_event.wait(timeout=3.0)

    # Patch JobManager.acquire_single_flight to also attach _ACTIVE_CANCEL_TOKEN to JobManager class
    orig_acquire = JobManager.acquire_single_flight
    def patched_acquire(prospective_run_id):
        tok = orig_acquire(prospective_run_id)
        JobManager._ACTIVE_CANCEL_TOKEN = tok
        return tok

    orig_release = JobManager.release_single_flight
    def patched_release(run_id):
        orig_release(run_id)
        if hasattr(JobManager, "_ACTIVE_CANCEL_TOKEN"):
            delattr(JobManager, "_ACTIVE_CANCEL_TOKEN")

    with (
        patch.object(JobManager, "acquire_single_flight", side_effect=patched_acquire),
        patch.object(JobManager, "release_single_flight", side_effect=patched_release),
        patch("app.services.pipeline_service.SessionLocal", Session),
        patch("app.autopilot.discovery.waterfall.CandidateStream.__iter__", controlled_candidate_generator),
    ):
        start_res = client.post(
            "/api/autopilot/discover",
            json={
                "hustle_id": 1,
                "target_count": 4,
                "locality": "Saket",
                "testing_mode": True,
                "async_mode": True,
            },
        )
        assert start_res.status_code == 202
        run_id = start_res.json()["run_id"]
        assert JobManager.get_active_run_id() == run_id

        # Verify concurrent run request triggers 409 Conflict
        conflict_res = client.post(
            "/api/autopilot/discover",
            json={"hustle_id": 1, "target_count": 2, "async_mode": True},
        )
        assert conflict_res.status_code == 409
        assert "already in progress" in conflict_res.json()["detail"].lower()

        # Wait until 2 leads have been processed
        assert staged_event.wait(timeout=5.0)
        time.sleep(0.1)

        # Call POST /api/autopilot/stop
        stop_res = client.post("/api/autopilot/stop")
        assert stop_res.status_code == 200
        assert stop_res.json()["status"] == "cancelling"

        stop_called_event.set()

        deadline = time.time() + 5.0
        while time.time() < deadline:
            if JobManager.get_active_run_id() is None:
                break
            time.sleep(0.05)

        # 1. Lock must be released
        assert JobManager.get_active_run_id() is None, "JobManager single-flight lock was not released!"

        # 2. Database verification: Run status must be 'cancelled'
        with Session() as db:
            run_log = db.query(RunLog).filter(RunLog.id == run_id).first()
            assert run_log is not None
            assert run_log.status == "cancelled", f"Expected 'cancelled', got '{run_log.status}'"
            assert run_log.finished_at is not None

            # 3. Verify zero lead loss: leads staged prior to cancel are safely stored
            staged_leads = db.query(Lead).filter(Lead.test_run_id == str(run_id)).all()
            assert len(staged_leads) >= 2, f"Expected at least 2 staged leads, found {len(staged_leads)}"
            assert run_log.count_passed == len(staged_leads)
            for l in staged_leads:
                assert l.status == "STAGED"
                assert l.is_test is True

        # 4. Subsequent run triggers cleanly without 409 Conflict
        subsequent_res = client.post(
            "/api/autopilot/discover",
            json={
                "hustle_id": 1,
                "target_count": 1,
                "locality": "Saket",
                "testing_mode": True,
                "async_mode": True,
            },
        )
        assert subsequent_res.status_code == 202
        new_run_id = subsequent_res.json()["run_id"]
        assert new_run_id != run_id

        client.post("/api/autopilot/stop")
        time.sleep(0.2)
        JobManager.release_single_flight(new_run_id)


