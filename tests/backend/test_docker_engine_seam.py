"""Seam tests for the Docker Demo Engine service and Compose wiring."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_engine_dockerfile_builds_dental_clinic_engine_on_3001() -> None:
    dockerfile = REPO_ROOT / "docker" / "engine.Dockerfile"
    assert dockerfile.is_file(), "docker/engine.Dockerfile must exist"
    content = dockerfile.read_text(encoding="utf-8")
    assert "FROM node:" in content
    assert "engines/dental-clinic-engine" in content
    assert "NEXT_TELEMETRY_DISABLED=1" in content
    assert "PORT=3001" in content
    assert "EXPOSE 3001" in content


def test_docker_compose_defines_demo_engine_and_wires_backend() -> None:
    compose_file = REPO_ROOT / "docker-compose.yml"
    assert compose_file.is_file(), "docker-compose.yml must exist"
    data = yaml.safe_load(compose_file.read_text(encoding="utf-8"))
    assert isinstance(data, dict)

    services = data.get("services", {})
    assert "demo-engine" in services, "docker-compose.yml must define demo-engine service"

    demo_engine = services["demo-engine"]
    assert demo_engine.get("build", {}).get("dockerfile") == "docker/engine.Dockerfile"

    ports = [str(p) for p in demo_engine.get("ports", [])]
    assert any(":3001" in p for p in ports), "demo-engine must expose port 3001"

    engine_env = demo_engine.get("environment", {})
    assert str(engine_env.get("NEXT_TELEMETRY_DISABLED")) == "1"

    backend = services.get("backend", {})
    backend_env = backend.get("environment", {})
    demo_url = str(backend_env.get("DEMO_ENGINE_BASE_URL", ""))
    assert "http://demo-engine:3001" in demo_url, (
        "backend DEMO_ENGINE_BASE_URL must point to http://demo-engine:3001 inside Compose"
    )
    assert "http://localhost:3001" not in demo_url, (
        "backend DEMO_ENGINE_BASE_URL must not default to unreachable http://localhost:3001"
    )


def test_docker_compose_config_is_valid() -> None:
    if not shutil.which("docker"):
        return
    compose_probe = subprocess.run(
        ["docker", "compose", "version"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if compose_probe.returncode != 0:
        return
    result = subprocess.run(
        ["docker", "compose", "config", "-q"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, f"docker compose config failed: {result.stderr}"
