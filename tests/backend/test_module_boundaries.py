"""Seam tests enforcing deep module public entry points for autopilot callers."""
import ast
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
TARGETS = (
    "backend/app/autopilot/runs/runner.py",
    "backend/app/autopilot/verification/verifier.py",
    "backend/app/autopilot/pipelines/dental_pipeline.py",
)
DEEP_MODULES = (
    "app.autopilot.discovery",
    "app.autopilot.build",
)


def _internal_violations(rel_path: str) -> list[str]:
    source = (REPO_ROOT / rel_path).read_text(encoding="utf-8")
    tree = ast.parse(source, filename=rel_path)
    violations: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            for dm in DEEP_MODULES:
                if node.module.startswith(dm + "."):
                    violations.append(f"{rel_path}:{node.lineno}: {node.module}")
        elif isinstance(node, ast.Import):
            for alias in node.names:
                for dm in DEEP_MODULES:
                    if alias.name.startswith(dm + "."):
                        violations.append(f"{rel_path}:{node.lineno}: {alias.name}")
    return violations


def test_runner_uses_public_entry_points() -> None:
    assert _internal_violations("backend/app/autopilot/runs/runner.py") == []


def test_verifier_uses_public_entry_points() -> None:
    assert _internal_violations("backend/app/autopilot/verification/verifier.py") == []


def test_dental_pipeline_uses_public_entry_points() -> None:
    assert _internal_violations("backend/app/autopilot/pipelines/dental_pipeline.py") == []
