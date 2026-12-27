import importlib
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

AI_ENV_KEYS = (
    "HERALD_AI_PROVIDER",
    "HERALD_GEMINI_MODEL",
    "HERALD_GROQ_MODEL",
    "HERALD_LOCAL_CLI_BIN",
    "HERALD_LOCAL_CLI_MODEL",
)

EXPECTED_DEFAULTS = {
    "HERALD_AI_PROVIDER": "local_cli",
    "HERALD_GEMINI_MODEL": "gemini-2.5-flash",
    "HERALD_GROQ_MODEL": "llama-3.3-70b-versatile",
    "HERALD_LOCAL_CLI_BIN": "agy",
    "HERALD_LOCAL_CLI_MODEL": "gemini-helium-low",
}


def _clear_ai_env(monkeypatch: pytest.MonkeyPatch) -> None:
    for key in AI_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)


def _load_config():
    return importlib.import_module("app.core.config")


def test_ai_model_config_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_ai_env(monkeypatch)
    settings = _load_config().Settings(_env_file=None)

    for key, expected in EXPECTED_DEFAULTS.items():
        assert getattr(settings, key) == expected


def test_ai_model_config_env_overrides(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_ai_env(monkeypatch)
    custom = {
        "HERALD_AI_PROVIDER": "groq",
        "HERALD_GEMINI_MODEL": "gemini-2.5-pro",
        "HERALD_GROQ_MODEL": "llama-3.1-8b-instant",
        "HERALD_LOCAL_CLI_BIN": "custom-agy",
        "HERALD_LOCAL_CLI_MODEL": "gemini-custom",
    }
    for key, value in custom.items():
        monkeypatch.setenv(key, value)

    settings = _load_config().Settings(_env_file=None)

    for key, expected in custom.items():
        assert getattr(settings, key) == expected


@pytest.mark.parametrize("blank_value", ["", "   ", "\t\n"])
def test_ai_model_config_blank_env_falls_back_to_default(
    monkeypatch: pytest.MonkeyPatch, blank_value: str
) -> None:
    _clear_ai_env(monkeypatch)
    for key in AI_ENV_KEYS:
        monkeypatch.setenv(key, blank_value)

    settings = _load_config().Settings(_env_file=None)

    for key, expected in EXPECTED_DEFAULTS.items():
        assert getattr(settings, key) == expected


def test_ai_providers_base_reads_defaults_from_config(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_ai_env(monkeypatch)
    monkeypatch.setenv("HERALD_GEMINI_MODEL", "gemini-seam-test")
    monkeypatch.setenv("HERALD_GROQ_MODEL", "groq-seam-test")
    monkeypatch.setenv("HERALD_LOCAL_CLI_MODEL", "local-seam-test")
    get_settings = _load_config().get_settings
    get_settings.cache_clear()
    ai_base = importlib.import_module("app.services.ai_providers.base")
    try:
        reloaded = importlib.reload(ai_base)
        assert reloaded.GEMINI_DEFAULT_MODEL == "gemini-seam-test"
        assert reloaded.GROQ_DEFAULT_MODEL == "groq-seam-test"
        assert reloaded.LOCAL_CLI_DEFAULT_MODEL == "local-seam-test"
    finally:
        get_settings.cache_clear()
        importlib.reload(ai_base)
