import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_pre_commit_hook_has_type_checks():
    hook = ROOT / ".githooks" / "pre-commit"
    assert hook.exists(), ".githooks/pre-commit is missing"
    assert os.access(hook, os.X_OK), ".githooks/pre-commit must be executable"
    text = hook.read_text(encoding="utf-8")
    assert "pyright" in text, "pre-commit must run pyright on staged Python files"
    assert "tsc --noEmit" in text, "pre-commit must run tsc --noEmit on staged frontend files"


def test_pre_push_hook_runs_fast_hypothesis_and_contracts():
    hook = ROOT / ".githooks" / "pre-push"
    assert hook.exists(), ".githooks/pre-push is missing"
    assert os.access(hook, os.X_OK), ".githooks/pre-push must be executable"
    text = hook.read_text(encoding="utf-8")
    assert "HYPOTHESIS_PROFILE=fast" in text
    assert "test_api_contracts.py" in text
    assert "invariants" in text


def test_ci_workflow_defines_four_required_jobs():
    ci_file = ROOT / ".github" / "workflows" / "ci.yml"
    assert ci_file.exists(), ".github/workflows/ci.yml is missing"
    text = ci_file.read_text(encoding="utf-8")

    required_jobs = [
        "backend-checks",
        "frontend-checks",
        "security-and-audit",
        "ui-journeys",
    ]
    for job in required_jobs:
        assert re.search(rf"(?m)^  {re.escape(job)}:\s*$", text), f"Missing CI job: {job}"

    assert "HYPOTHESIS_PROFILE: ci" in text, "backend-checks must set HYPOTHESIS_PROFILE: ci"
