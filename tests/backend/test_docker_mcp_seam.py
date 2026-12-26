"""Seam tests for Docker MCP sibling module copies and Slack/telemetry env wiring."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
MCP_MODULES = (
    "backend/mcp_server.py",
    "backend/mcp_handlers_ops.py",
    "backend/mcp_handlers_write.py",
    "backend/mcp_tools.py",
)


def _missing_mcp_copies(dockerfile_text: str) -> list[str]:
    return [
        mod
        for mod in MCP_MODULES
        if f"COPY {mod} /app/{mod}" not in dockerfile_text
    ]


def test_backend_dockerfile_copies_all_mcp_modules() -> None:
    dockerfile = REPO_ROOT / "docker" / "backend.Dockerfile"
    content = dockerfile.read_text(encoding="utf-8")
    missing = _missing_mcp_copies(content)
    assert not missing, f"docker/backend.Dockerfile missing COPY for: {missing}"


def test_missing_mcp_module_is_detected() -> None:
    incomplete = "\n".join(
        f"COPY {mod} /app/{mod}" for mod in MCP_MODULES[:-1]
    )
    assert _missing_mcp_copies(incomplete) == [MCP_MODULES[-1]]


def test_docker_compose_wires_slack_and_telemetry_env() -> None:
    compose_file = REPO_ROOT / "docker-compose.yml"
    data = yaml.safe_load(compose_file.read_text(encoding="utf-8"))
    services = data["services"]

    backend_env = services["backend"].get("environment", {})
    for key in ("SLACK_BOT_TOKEN", "SLACK_APP_TOKEN", "SLACK_CHANNEL_ID"):
        assert key in backend_env, f"Missing {key} in backend.environment"

    frontend_env = services["frontend"].get("environment", {})
    assert "NEXT_TELEMETRY_DISABLED" in frontend_env, (
        "Missing NEXT_TELEMETRY_DISABLED in frontend.environment"
    )
    assert str(frontend_env["NEXT_TELEMETRY_DISABLED"]) == "1"


def test_env_example_documents_slack_and_telemetry_vars() -> None:
    env_example = REPO_ROOT / ".env.example"
    content = env_example.read_text(encoding="utf-8")
    for entry in (
        "SLACK_BOT_TOKEN=",
        "SLACK_APP_TOKEN=",
        "SLACK_CHANNEL_ID=",
        "NEXT_TELEMETRY_DISABLED=1",
    ):
        assert entry in content, f"Missing {entry} in .env.example"


def test_mcp_server_stdio_initialize_and_tools_list() -> None:
    requests = [
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "seam-test", "version": "1.0.0"},
            },
        },
        {
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/list",
            "params": {},
        },
    ]
    payload = "\n".join(json.dumps(r) for r in requests) + "\n"
    proc = subprocess.run(
        [sys.executable, str(BACKEND_DIR / "mcp_server.py")],
        input=payload,
        capture_output=True,
        text=True,
        cwd=BACKEND_DIR,
        timeout=15,
        check=False,
    )
    assert proc.returncode == 0, f"mcp_server.py failed: {proc.stderr}"

    responses = [json.loads(line) for line in proc.stdout.splitlines() if line.strip()]
    assert len(responses) == 2

    init_resp, tools_resp = responses
    assert init_resp["id"] == 1
    assert init_resp["result"]["protocolVersion"] == "2024-11-05"
    assert init_resp["result"]["serverInfo"]["name"] == "herald-mcp"

    assert tools_resp["id"] == 2
    tools = tools_resp["result"]["tools"]
    assert len(tools) == 11, f"Expected 11 MCP tools, got {len(tools)}"
