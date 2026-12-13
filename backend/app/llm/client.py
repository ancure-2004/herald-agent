import os
from collections.abc import Callable
from typing import Any, Protocol, TypeVar, runtime_checkable

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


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


_PROVIDERS: dict[str, Callable[[], LLMClient]] = {
    "fake": FakeLLMClient,
}


def get_llm_client(provider: str | None = None) -> LLMClient:
    """Resolve an LLMClient for the configured or explicit provider."""
    resolved = (provider if provider is not None else os.getenv("HERALD_LLM_PROVIDER", "")).strip().lower()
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
