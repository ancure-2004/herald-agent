"""Seam tests for Docker configuration, CI smoke job, and quickstart docs."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_backend_dockerfile_exists_with_playwright_and_ffmpeg() -> None:
    dockerfile = REPO_ROOT / "docker" / "backend.Dockerfile"
    assert dockerfile.is_file(), "docker/backend.Dockerfile must exist"
    content = dockerfile.read_text(encoding="utf-8")
    assert "FROM python:" in content
    assert "ffmpeg" in content.lower()
    assert "playwright" in content.lower()
    assert "chromium" in content.lower()


def test_frontend_dockerfile_exists_with_standalone_and_api_arg() -> None:
    dockerfile = REPO_ROOT / "docker" / "frontend.Dockerfile"
    assert dockerfile.is_file(), "docker/frontend.Dockerfile must exist"
    content = dockerfile.read_text(encoding="utf-8")
    assert "FROM node:" in content
    assert "ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000" in content
    assert ".next/standalone" in content
    assert 'CMD ["node", "server.js"]' in content


def test_docker_compose_defines_services_volumes_and_research_profile() -> None:
    compose_file = REPO_ROOT / "docker-compose.yml"
    assert compose_file.is_file(), "docker-compose.yml must exist"
    data = yaml.safe_load(compose_file.read_text(encoding="utf-8"))
    assert isinstance(data, dict)

    services = data.get("services", {})
    assert "backend" in services
    assert "frontend" in services
    assert "searxng" in services
    assert "research" in services["searxng"].get("profiles", [])

    volumes = data.get("volumes", {})
    assert len(volumes) >= 2, "Expected named volumes for SQLite DB and demo assets"

    if shutil.which("docker"):
        compose_probe = subprocess.run(
            ["docker", "compose", "version"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        if compose_probe.returncode == 0:
            result = subprocess.run(
                ["docker", "compose", "config", "-q"],
                cwd=REPO_ROOT,
                capture_output=True,
                text=True,
                check=False,
            )
            assert result.returncode == 0, f"docker compose config failed: {result.stderr}"


def test_next_config_enables_standalone_output() -> None:
    next_config = REPO_ROOT / "frontend" / "next.config.ts"
    content = next_config.read_text(encoding="utf-8")
    assert 'output: "standalone"' in content


def test_root_env_example_contains_required_keys() -> None:
    env_example = REPO_ROOT / ".env.example"
    assert env_example.is_file(), "root .env.example must exist"
    content = env_example.read_text(encoding="utf-8")
    for key in (
        "DATABASE_URL=",
        "NEXT_PUBLIC_API_BASE_URL=",
        "SECRET_KEY=",
        "CORS_ORIGINS=",
    ):
        assert key in content, f"Missing required key {key} in .env.example"


def test_ci_workflow_includes_docker_smoke_job() -> None:
    onboarding_file = REPO_ROOT / ".github" / "workflows" / "onboarding-e2e.yml"
    data = yaml.safe_load(onboarding_file.read_text(encoding="utf-8"))
    jobs = data.get("jobs", {})
    assert "fresh-clone-onboarding" in jobs, (
        "onboarding-e2e.yml must include fresh-clone-onboarding docker smoke job"
    )

    job_text = yaml.dump(jobs["fresh-clone-onboarding"])
    assert "docker compose up -d" in job_text
    assert "docker compose down" in job_text
    assert "curl" in job_text


def test_readme_documents_docker_quickstart() -> None:
    readme = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
    assert "Docker Quickstart" in readme
    assert "docker compose up" in readme
