import pytest
from pydantic import BaseModel


class SampleResponse(BaseModel):
    status: str
    score: int


def test_fake_llm_client_returns_deterministic_structured_response():
    from app.llm import FakeLLMClient, LLMClient

    client = FakeLLMClient(
        structured_responses={
            SampleResponse: SampleResponse(status="verified_ready", score=95),
        }
    )
    assert isinstance(client, LLMClient)

    first = client.generate_structured("Verify lead", SampleResponse)
    second = client.generate_structured("Verify lead", SampleResponse)

    assert first == SampleResponse(status="verified_ready", score=95)
    assert second == first


def test_get_llm_client_resolves_fake_provider(monkeypatch):
    from app.llm import FakeLLMClient, get_llm_client

    monkeypatch.setenv("HERALD_LLM_PROVIDER", "fake")
    client = get_llm_client()
    assert isinstance(client, FakeLLMClient)

    explicit_client = get_llm_client(provider="fake")
    assert isinstance(explicit_client, FakeLLMClient)


def test_get_llm_client_raises_on_missing_or_invalid_provider(monkeypatch):
    from app.llm import LLMConfigError, get_llm_client
    from app.llm.client import LocalCLILLMClient

    monkeypatch.delenv("HERALD_LLM_PROVIDER", raising=False)
    assert isinstance(get_llm_client(), LocalCLILLMClient)

    with pytest.raises(LLMConfigError, match="provider"):
        get_llm_client(provider="")

    with pytest.raises(LLMConfigError, match="unknown-provider"):
        get_llm_client(provider="unknown-provider")
