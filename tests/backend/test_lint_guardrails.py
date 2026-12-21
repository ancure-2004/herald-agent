"""Seam tests for mechanical boundary and TypeScript file size lint guardrails."""
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
LINT_BOUNDARIES = REPO_ROOT / "checks" / "lint-boundaries"
LINT_TS_SIZE = REPO_ROOT / "checks" / "lint-ts-size"


def _run_check(script: Path, target: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(script), str(target)],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
    )


def test_lint_boundaries_rejects_internal_imports_for_all_six_modules(tmp_path: Path) -> None:
    deep_internals = [
        "app.llm.client",
        "app.outbox.dispatcher",
        "app.notifications.slack_bot",
        "app.autopilot.discovery.engine",
        "app.autopilot.build.payload",
        "app.services.event_bus",
    ]
    for mod in deep_internals:
        bad = tmp_path / f"bad_{mod.replace('.', '_')}.py"
        bad.write_text(f"from {mod} import something\n", encoding="utf-8")
        res = _run_check(LINT_BOUNDARIES, bad)
        assert res.returncode == 1, f"Expected failure for {mod}, got {res.returncode}: {res.stdout}{res.stderr}"
        assert mod in res.stdout


def test_lint_boundaries_accepts_public_root_imports(tmp_path: Path) -> None:
    good = tmp_path / "good_imports.py"
    good.write_text(
        "\n".join(
            [
                "from app.llm import get_client",
                "from app.outbox import OutboxDispatcher",
                "from app.notifications import notify",
                "from app.autopilot.discovery import run_discovery",
                "from app.autopilot.build import build_demo",
                "from app.services import get_event_bus",
                "",
            ]
        ),
        encoding="utf-8",
    )
    res = _run_check(LINT_BOUNDARIES, good)
    assert res.returncode == 0, f"Expected pass, got {res.returncode}: {res.stdout}{res.stderr}"


def test_lint_ts_size_rejects_oversized_tsx_file(tmp_path: Path) -> None:
    bad = tmp_path / "Oversized.tsx"
    bad.write_text("\n".join(f"const x{i} = {i};" for i in range(421)) + "\n", encoding="utf-8")
    res = _run_check(LINT_TS_SIZE, bad)
    assert res.returncode == 1, f"Expected failure, got {res.returncode}: {res.stdout}{res.stderr}"
    assert "420" in res.stdout


def test_lint_ts_size_accepts_file_at_cap(tmp_path: Path) -> None:
    good = tmp_path / "JustRight.ts"
    good.write_text("\n".join(f"const x{i} = {i};" for i in range(420)) + "\n", encoding="utf-8")
    res = _run_check(LINT_TS_SIZE, good)
    assert res.returncode == 0, f"Expected pass, got {res.returncode}: {res.stdout}{res.stderr}"
