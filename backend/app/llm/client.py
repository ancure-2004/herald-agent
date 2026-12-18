import os
from collections.abc import Callable
from typing import Any, Protocol, TypeVar, runtime_checkable

from pydantic import BaseModel

from app.services.ai_providers.local_cli import LocalCLIProvider

T = TypeVar("T", bound=BaseModel)

LOCAL_CLI_LLM_DEFAULT_MODEL = "gemini-4-hydrogen-low"
LOCAL_CLI_LLM_DEFAULT_TIMEOUT_SECONDS = 30.0
LOCAL_CLI_LLM_MAX_PROMPT_CHARS = 16000


class LLMConfigError(ValueError):
    """Raised when the LLM provider configuration is missing or invalid."""


@runtime_checkable
class LLMClient(Protocol):
    """Protocol for LLM client adapters."""

    def generate_structured(
        self,
        prompt: str,
        response_model: type[T],
        **kwargs: Any,
    ) -> T:
        """Generate a deterministic or model-backed structured response."""
        ...


class FakeLLMClient:
    """Deterministic fake LLM client for tests and offline verification."""

    def __init__(
        self,
        structured_responses: dict[type[BaseModel], BaseModel] | None = None,
    ) -> None:
        self._structured_responses: dict[type[BaseModel], BaseModel] = (
            dict(structured_responses) if structured_responses else {}
        )

    def generate_structured(
        self,
        prompt: str,
        response_model: type[T],
        **kwargs: Any,
    ) -> T:
        """Return a configured deterministic response for the given model type."""
        if response_model in self._structured_responses:
            response = self._structured_responses[response_model]
            if isinstance(response, response_model):
                return response
        return response_model.model_construct()


class LocalCLILLMClient:
    """LLMClient adapter backed by LocalCLIProvider (agy CLI)."""

    def __init__(
        self,
        model: str = LOCAL_CLI_LLM_DEFAULT_MODEL,
        timeout_seconds: float = LOCAL_CLI_LLM_DEFAULT_TIMEOUT_SECONDS,
        max_prompt_chars: int = LOCAL_CLI_LLM_MAX_PROMPT_CHARS,
    ) -> None:
        self.model = model
        self.timeout_seconds = timeout_seconds
        self.max_prompt_chars = max_prompt_chars
        self._provider = LocalCLIProvider(model=model)

    def generate_structured(
        self,
        prompt: str,
        response_model: type[T],
        **kwargs: Any,
    ) -> T:
        """Generate a structured response validated against response_model."""
        capped_prompt = prompt[: self.max_prompt_chars]
        timeout = float(kwargs.get("timeout_seconds", self.timeout_seconds))
        raw = self._provider.generate_json(
            prompt=capped_prompt,
            json_schema=response_model.model_json_schema(),
            timeout_seconds=timeout,
        )
        return response_model.model_validate(raw)


_PROVIDERS: dict[str, Callable[[], LLMClient]] = {
    "fake": FakeLLMClient,
    "local_cli": LocalCLILLMClient,
}


def get_llm_client(provider: str | None = None) -> LLMClient:
    """Resolve an LLMClient for the configured or explicit provider."""
    if provider is not None:
        resolved = provider.strip().lower()
    else:
        env_provider = os.getenv("HERALD_LLM_PROVIDER")
        resolved = env_provider.strip().lower() if env_provider is not None else "local_cli"
    if not resolved:
        raise LLMConfigError(
            "LLM provider is not configured. Set HERALD_LLM_PROVIDER or pass provider explicitly."
        )
    factory = _PROVIDERS.get(resolved)
    if factory is None:
        supported = ", ".join(sorted(_PROVIDERS))
        raise LLMConfigError(
            f"Unsupported LLM provider '{resolved}'. Supported providers: {supported}."
        )
    return factory()
