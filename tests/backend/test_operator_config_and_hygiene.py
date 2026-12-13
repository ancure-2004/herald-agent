import subprocess
from pathlib import Path

from backend.app.core.config import Settings

ROOT = Path(__file__).resolve().parents[2]


def test_settings_loads_with_safe_defaults(monkeypatch):
    for key in (
        "OPERATOR_NAME",
        "OPERATOR_EMAIL",
        "CONTACT_USER_AGENT",
    ):
        monkeypatch.delenv(key, raising=False)

    settings = Settings()

    assert settings.PROJECT_NAME
    assert "example.com" in settings.CONTACT_USER_AGENT


def test_settings_loads_operator_config_from_env(monkeypatch):
    monkeypatch.setenv("CONTACT_USER_AGENT", "Herald-Test/1.0 (contact: ops@acme.test)")
    settings = Settings()
    assert settings.CONTACT_USER_AGENT == "Herald-Test/1.0 (contact: ops@acme.test)"


def test_gitignore_ignores_local_db_and_env():
    for path in (
        "backend/personal_os.db",
        "backend/personal_os.db-wal",
        "backend/personal_os.db-shm",
        "backend/.env",
    ):
        result = subprocess.run(
            ["git", "check-ignore", path],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        assert result.returncode == 0, f"Expected {path} to be ignored, got returncode {result.returncode}"

    not_ignored = subprocess.run(
        ["git", "check-ignore", "backend/app/core/config.py"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert not_ignored.returncode == 1, (
        f"Expected backend/app/core/config.py not to be ignored, got returncode {not_ignored.returncode}"
    )
