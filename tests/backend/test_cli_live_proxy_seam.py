"""Seam tests for cli_proxy live forwarding, offline fallback, and HTTP 409 conflict handling."""

from __future__ import annotations

import json
import urllib.error
from email.message import Message
from io import BytesIO
from typing import Any, Dict
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.pipeline import router as pipeline_router
from app.cli_proxy import dispatch_workflow
from app.services import WorkflowConflictError


class _FakeHTTPResponse:
    def __init__(self, payload: Dict[str, Any], status: int = 200) -> None:
        self._body = json.dumps(payload).encode("utf-8")
        self.status = status

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> "_FakeHTTPResponse":
        return self

    def __exit__(self, exc_type, exc, tb) -> bool:
        return False


def test_reachable_server_forwards_and_returns_200():
    seen_requests: list[Any] = []
    local_called = False

    def fake_urlopen(req, timeout):
        seen_requests.append((req.full_url, req.get_method(), json.loads(req.data.decode("utf-8"))))
        return _FakeHTTPResponse({"ok": True, "source": "server", "run_id": 42}, status=200)

    def local_fn():
        nonlocal local_called
        local_called = True
        return {"ok": True, "source": "local"}

    with patch("app.cli_proxy.urllib.request.urlopen", side_effect=fake_urlopen):
        result = dispatch_workflow(
            endpoint="/api/v1/autopilot/discover",
            payload={"hustle_id": 1, "target_count": 5},
            local_fn=local_fn,
            base_url="http://127.0.0.1:8000",
        )

    assert result == {"ok": True, "source": "server", "run_id": 42}
    assert local_called is False
    assert seen_requests == [
        (
            "http://127.0.0.1:8000/api/v1/autopilot/discover",
            "POST",
            {"hustle_id": 1, "target_count": 5},
        )
    ]


def test_unreachable_server_falls_back_to_local_workflow():
    def fake_urlopen(req, timeout):
        raise urllib.error.URLError("Connection refused")

    local_called = False

    def local_fn():
        nonlocal local_called
        local_called = True
        return {"ok": True, "source": "local"}

    with patch("app.cli_proxy.urllib.request.urlopen", side_effect=fake_urlopen):
        result = dispatch_workflow(
            endpoint="/api/v1/autopilot/discover",
            payload={"hustle_id": 1, "target_count": 5},
            local_fn=local_fn,
            base_url="http://127.0.0.1:8000",
        )

    assert local_called is True
    assert result == {"ok": True, "source": "local"}


def test_reachable_server_409_raises_conflict_and_does_not_fall_back():
    def fake_urlopen(req, timeout):
        body = json.dumps({"detail": "Workflow 'discover' is already running (run_id=7)"}).encode(
            "utf-8"
        )
        raise urllib.error.HTTPError(
            url=req.full_url,
            code=409,
            msg="Conflict",
            hdrs=Message(),
            fp=BytesIO(body),
        )

    local_called = False

    def local_fn():
        nonlocal local_called
        local_called = True
        return {"ok": True, "source": "local"}

    with patch("app.cli_proxy.urllib.request.urlopen", side_effect=fake_urlopen):
        with pytest.raises(WorkflowConflictError) as exc_info:
            dispatch_workflow(
                endpoint="/api/v1/autopilot/discover",
                payload={"hustle_id": 1, "target_count": 5},
                local_fn=local_fn,
                base_url="http://127.0.0.1:8000",
                job_type="discover",
            )

    assert "already running" in str(exc_info.value)
    assert local_called is False


def test_pipeline_discover_returns_409_on_workflow_conflict():
    app = FastAPI()
    app.include_router(pipeline_router, prefix="/api/v1")
    client = TestClient(app)

    conflict = WorkflowConflictError(
        "Workflow 'discover' is already running (run_id=99)",
        job_type="discover",
        active_run_id=99,
    )

    with patch("app.api.v1.routes.pipeline.run_workflow", side_effect=conflict):
        resp = client.post("/api/v1/autopilot/discover", json={"hustle_id": 1, "target_count": 2})

    assert resp.status_code == 409
    assert "already running" in resp.json()["detail"]
