"""Seam tests for scripts/check_website_parity.py and onboarding-e2e CI workflow."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "check_website_parity.py"
ALLOWLIST_PATH = REPO_ROOT / ".github" / "parity-allowlist.json"
WORKFLOW_PATH = REPO_ROOT / ".github" / "workflows" / "onboarding-e2e.yml"


def _run_parity(fixture_dir: Path, allowlist: Path | None = None, today: str | None = None) -> subprocess.CompletedProcess[str]:
    cmd = [
        sys.executable,
        str(SCRIPT_PATH),
        "--fixture-dir",
        str(fixture_dir),
    ]
    if allowlist is not None:
        cmd.extend(["--allowlist", str(allowlist)])
    if today is not None:
        cmd.extend(["--today", today])
    return subprocess.run(cmd, cwd=REPO_ROOT, capture_output=True, text=True, check=False)


def _write_valid_fixtures(fixture_dir: Path) -> None:
    (fixture_dir / "index.html").write_text(
        """
        <html><body>
          <p>Requires Python 3.12+ and includes 11 MCP tools.</p>
          <pre><code>herald discover run --help
herald leads list
herald outbox list</code></pre>
        </body></html>
        """,
        encoding="utf-8",
    )
    (fixture_dir / "docs.html").write_text(
        """
        <html><body>
          <h2>CLI Reference</h2>
          <code>herald demo build --lead-id 1</code>
          <code>herald notify listen</code>
        </body></html>
        """,
        encoding="utf-8",
    )


def test_valid_fixture_passes(tmp_path: Path) -> None:
    _write_valid_fixtures(tmp_path)
    result = _run_parity(tmp_path, allowlist=ALLOWLIST_PATH, today="2026-12-26")
    assert result.returncode == 0, f"Expected 0, got {result.returncode}\nstdout: {result.stdout}\nstderr: {result.stderr}"


def test_unknown_cli_command_fails(tmp_path: Path) -> None:
    _write_valid_fixtures(tmp_path)
    (tmp_path / "docs.html").write_text(
        """
        <html><body>
          <code>herald nonexistent-cmd run</code>
        </body></html>
        """,
        encoding="utf-8",
    )
    result = _run_parity(tmp_path, allowlist=ALLOWLIST_PATH, today="2026-12-26")
    assert result.returncode != 0
    combined = result.stdout + result.stderr
    assert "nonexistent-cmd" in combined


def test_wrong_mcp_tool_count_fails(tmp_path: Path) -> None:
    _write_valid_fixtures(tmp_path)
    (tmp_path / "index.html").write_text(
        """
        <html><body>
          <p>Includes 99 MCP tools.</p>
        </body></html>
        """,
        encoding="utf-8",
    )
    result = _run_parity(tmp_path, allowlist=ALLOWLIST_PATH, today="2026-12-26")
    assert result.returncode != 0
    combined = result.stdout + result.stderr
    assert "99" in combined or "MCP" in combined


def test_expired_allowlist_fails(tmp_path: Path) -> None:
    _write_valid_fixtures(tmp_path)
    expired_allowlist = tmp_path / "allowlist.json"
    expired_allowlist.write_text(
        json.dumps(
            {
                "expires": "2026-01-01",
                "items": [
                    {
                        "kind": "cli_command",
                        "value": "herald hustle",
                        "reason": "Wave 2 placeholder",
                        "expires": "2026-01-01",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    result = _run_parity(tmp_path, allowlist=expired_allowlist, today="2026-12-26")
    assert result.returncode != 0
    combined = result.stdout + result.stderr
    assert "expired" in combined.lower()


def test_allowlist_contains_only_wave2_with_expiry() -> None:
    data = json.loads(ALLOWLIST_PATH.read_text(encoding="utf-8"))
    assert data.get("expires") == "2027-01-05"
    items = data.get("items", [])
    assert isinstance(items, list) and len(items) > 0
    for item in items:
        assert item.get("expires") == "2027-01-05"
        assert "wave 2" in item.get("reason", "").lower()


def test_onboarding_e2e_workflow_parses_with_required_jobs() -> None:
    workflow = yaml.safe_load(WORKFLOW_PATH.read_text(encoding="utf-8"))
    assert isinstance(workflow, dict)
    # PyYAML parses bare `on:` as boolean True in YAML 1.1.
    triggers = workflow.get("on", workflow.get(True, {}))
    assert "pull_request" in triggers
    assert "schedule" in triggers
    jobs = workflow.get("jobs", {})
    assert "fresh-clone-onboarding" in jobs
    assert "website-parity" in jobs
