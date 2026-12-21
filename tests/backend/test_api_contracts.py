"""OpenAPI contract tests ensuring backend routes stay aligned with frontend/CLI consumers."""

import pytest

from app.main import app


@pytest.fixture(scope="module")
def openapi_schema() -> dict:
    """Return the live FastAPI OpenAPI schema without mocking routes."""
    return app.openapi()


def _assert_contract(schema: dict, path: str, methods: set[str]) -> None:
    paths = schema.get("paths", {})
    assert path in paths, f"Missing OpenAPI path: {path}"
    exposed = set(paths[path].keys())
    missing = methods - exposed
    assert not missing, f"Path {path} missing HTTP methods {sorted(missing)}; exposed={sorted(exposed)}"
    for method in methods:
        operation = paths[path][method]
        responses = operation.get("responses", {})
        assert "200" in responses or "201" in responses, (
            f"{method.upper()} {path} missing 200/201 response spec"
        )


def test_openapi_has_health_contract(openapi_schema: dict):
    """Health endpoints exist on both legacy /api and versioned /api/v1 paths."""
    _assert_contract(openapi_schema, "/api/health", {"get"})
    _assert_contract(openapi_schema, "/api/v1/health", {"get"})


@pytest.mark.parametrize(
    ("path", "methods"),
    [
        ("/api/v1/leads", {"get", "post"}),
        ("/api/v1/leads/export/csv", {"get"}),
        ("/api/v1/leads/{lead_id}", {"patch", "delete"}),
        ("/api/v1/leads/{lead_id}/approve-send", {"post"}),
        ("/api/v1/leads/{lead_id}/archive", {"post"}),
        ("/api/v1/leads/{lead_id}/reply-copilot", {"get"}),
        ("/api/v1/leads/{lead_id}/recording/status", {"get"}),
    ],
)
def test_openapi_has_leads_contracts(openapi_schema: dict, path: str, methods: set[str]):
    """Core leads routes consumed by frontend/src/api/leadsApi.ts and CLI are exposed."""
    _assert_contract(openapi_schema, path, methods)


@pytest.mark.parametrize(
    ("path", "methods"),
    [
        ("/api/v1/leads/{lead_id}/messages", {"get", "post"}),
        ("/api/v1/leads/{lead_id}/messages/send", {"post"}),
        ("/api/v1/leads/{lead_id}/messages/log-reply", {"post"}),
        ("/api/v1/leads/{lead_id}/reply-suggestions", {"get"}),
        ("/api/v1/messages/{message_id}", {"patch", "put", "delete"}),
        ("/api/v1/outbox/approve", {"post"}),
    ],
)
def test_openapi_has_messages_contracts(openapi_schema: dict, path: str, methods: set[str]):
    """Core message and outbox routes consumed by frontend/src/api/messagesApi.ts are exposed."""
    _assert_contract(openapi_schema, path, methods)


@pytest.mark.parametrize(
    ("path", "methods"),
    [
        ("/api/v1/autopilot/status", {"get"}),
        ("/api/v1/autopilot/cockpit-state", {"get"}),
        ("/api/v1/autopilot/discover", {"post"}),
        ("/api/v1/autopilot/build-batch", {"post"}),
        ("/api/v1/autopilot/discovery/candidates", {"get"}),
        ("/api/v1/autopilot/discovery/runs", {"get"}),
        ("/api/v1/autopilot/runs/{run_id}", {"get"}),
        ("/api/v1/autopilot/runs/{run_id}/cancel", {"post"}),
        ("/api/v1/runs", {"get"}),
        ("/api/v1/batch", {"get"}),
        ("/api/v1/sprint", {"get"}),
    ],
)
def test_openapi_has_pipeline_and_autopilot_contracts(
    openapi_schema: dict, path: str, methods: set[str]
):
    """Core pipeline, autopilot, and run routes consumed by UI/CLI are exposed."""
    _assert_contract(openapi_schema, path, methods)


@pytest.mark.parametrize(
    ("path", "methods"),
    [
        ("/api/v1/hustles", {"get", "post"}),
        ("/api/v1/hustles/{hustle_id}", {"patch"}),
        ("/api/v1/settings/ai", {"get", "patch"}),
        ("/api/v1/settings/automation", {"get", "patch"}),
    ],
)
def test_openapi_has_settings_contracts(openapi_schema: dict, path: str, methods: set[str]):
    """Core settings and hustles routes consumed by frontend/src/api/settingsApi.ts are exposed."""
    _assert_contract(openapi_schema, path, methods)


def test_openapi_v1_mirrors_legacy_api_paths(openapi_schema: dict):
    """Every /api/v1/ route should have a matching legacy /api/ route during migration."""
    paths = openapi_schema.get("paths", {})
    v1_paths = sorted(p for p in paths if p.startswith("/api/v1/"))
    assert v1_paths, "Expected versioned /api/v1/ routes in OpenAPI schema"
    for v1_path in v1_paths:
        legacy_path = "/api/" + v1_path.removeprefix("/api/v1/")
        assert legacy_path in paths, f"Versioned path {v1_path} has no legacy counterpart {legacy_path}"
        assert set(paths[v1_path].keys()) == set(paths[legacy_path].keys()), (
            f"Method mismatch between {v1_path} and {legacy_path}"
        )
