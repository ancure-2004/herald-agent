from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
CI_WORKFLOW = REPO_ROOT / ".github" / "workflows" / "ci.yml"
ONBOARDING_WORKFLOW = REPO_ROOT / ".github" / "workflows" / "onboarding-e2e.yml"


def _load_workflow(path: Path) -> dict:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    assert isinstance(data, dict), f"{path} must parse as a YAML mapping"
    return data


def _job_run_text(job: dict) -> str:
    return "\n".join(str(step.get("run", "")) for step in job.get("steps", []))


def test_ci_workflow_has_no_docker_smoke_job() -> None:
    ci = _load_workflow(CI_WORKFLOW)
    jobs = ci.get("jobs", {})
    assert "docker-smoke" not in jobs, "docker-smoke duplicates onboarding-e2e.yml"


def test_onboarding_e2e_triggers_on_push_to_main() -> None:
    onboarding = _load_workflow(ONBOARDING_WORKFLOW)
    # PyYAML parses unquoted `on` as boolean True
    triggers = onboarding.get("on") or onboarding.get(True) or {}
    push = triggers.get("push", {})
    branches = push.get("branches", [])
    assert "main" in branches, "onboarding-e2e.yml must trigger on push to main"


def test_ui_journeys_omits_duplicate_pytest_and_tsc() -> None:
    ci = _load_workflow(CI_WORKFLOW)
    ui_journeys = ci["jobs"]["ui-journeys"]
    run_text = _job_run_text(ui_journeys)
    assert "pytest" not in run_text, "ui-journeys must not re-run pytest"
    assert "tsc --noEmit" not in run_text, "ui-journeys must not re-run tsc --noEmit"
    assert "./verify --full" not in run_text, (
        "ui-journeys must not run ./verify --full which re-runs pytest and tsc --noEmit"
    )
    assert "VERIFY_JOURNEYS=" in run_text, (
        "ui-journeys must pass VERIFY_JOURNEYS to ./verify so only journeys run"
    )
