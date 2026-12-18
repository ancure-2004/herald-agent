import json
import subprocess
from unittest.mock import MagicMock, patch

import pytest
from pydantic import BaseModel


class SampleVerification(BaseModel):
    status: str
    score: int


def test_get_llm_client_defaults_to_local_cli(monkeypatch):
    from app.llm.client import LLMClient, LocalCLILLMClient, get_llm_client

    monkeypatch.delenv("HERALD_LLM_PROVIDER", raising=False)
    client = get_llm_client()
    assert isinstance(client, LLMClient)
    assert isinstance(client, LocalCLILLMClient)
    assert client.model == "gemini-4-hydrogen-low"
    assert client.timeout_seconds == 30.0


def test_local_cli_generate_structured_returns_validated_model():
    from app.llm.client import get_llm_client

    client = get_llm_client("local_cli")

    fake_stdout = json.dumps(
        {
            "status": "SUCCESS",
            "structured_output": {"status": "verified_ready", "score": 92},
        }
    ).encode("utf-8")

    mock_result = MagicMock(returncode=0, stdout=fake_stdout, stderr=b"")

    with (
        patch("app.services.ai_providers.local_cli.shutil.which", return_value="/usr/local/bin/agy"),
        patch("app.services.ai_providers.local_cli.subprocess.run", return_value=mock_result) as mock_run,
    ):
        result = client.generate_structured("Verify this lead", SampleVerification)

    assert result == SampleVerification(status="verified_ready", score=92)
    call_kwargs = mock_run.call_args.kwargs
    assert call_kwargs["timeout"] == 30.0
    cmd = mock_run.call_args.args[0]
    assert "--model" in cmd
    assert "gemini-4-hydrogen-low" in cmd


def test_local_cli_generate_structured_raises_on_timeout():
    from app.core.exceptions import AIProviderError
    from app.llm.client import get_llm_client

    client = get_llm_client("local_cli")

    with (
        patch("app.services.ai_providers.local_cli.shutil.which", return_value="/usr/local/bin/agy"),
        patch(
            "app.services.ai_providers.local_cli.subprocess.run",
            side_effect=subprocess.TimeoutExpired(cmd=["agy"], timeout=30.0),
        ),
    ):
        with pytest.raises(AIProviderError, match="timed out"):
            client.generate_structured("Verify this lead", SampleVerification)


def test_local_cli_generate_structured_raises_on_malformed_json():
    from app.core.exceptions import AIProviderError
    from app.llm.client import get_llm_client

    client = get_llm_client("local_cli")

    mock_result = MagicMock(returncode=0, stdout=b"not-valid-json", stderr=b"")

    with (
        patch("app.services.ai_providers.local_cli.shutil.which", return_value="/usr/local/bin/agy"),
        patch("app.services.ai_providers.local_cli.subprocess.run", return_value=mock_result),
    ):
        with pytest.raises(AIProviderError, match="parse"):
            client.generate_structured("Verify this lead", SampleVerification)
