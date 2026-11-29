import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_gitignore_ruff_cache():
    ignored = subprocess.run(
        ["git", "check-ignore", ".ruff_cache/test-entry"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert ignored.returncode == 0, f"Expected .ruff_cache/test-entry to be ignored, got returncode {ignored.returncode}"

    nested = subprocess.run(
        ["git", "check-ignore", ".ruff_cache/0.1.0/foo"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert nested.returncode == 0, f"Expected .ruff_cache/0.1.0/foo to be ignored, got returncode {nested.returncode}"

    not_ignored = subprocess.run(
        ["git", "check-ignore", "backend/app/main.py"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert not_ignored.returncode == 1, f"Expected backend/app/main.py not to be ignored, got returncode {not_ignored.returncode}"
