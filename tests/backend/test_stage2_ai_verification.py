from typing import Any

from app.autopilot.types import Candidate
from app.autopilot.verification.stage2 import (
    DEFAULT_MAX_TOKENS,
    MAX_PROMPT_CHARS,
    Stage2Decision,
    Stage2Status,
    verify_candidate_stage2,
)
from app.llm.client import FakeLLMClient


class _RecordingFakeLLMClient(FakeLLMClient):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self.calls: list[dict[str, Any]] = []

    def generate_structured(
        self,
        prompt: str,
        response_model: type[Any],
        **kwargs: Any,
    ) -> Any:
        self.calls.append(
            {
                "prompt": prompt,
                "response_model": response_model,
                "kwargs": kwargs,
            }
        )
        return super().generate_structured(prompt, response_model, **kwargs)


class _FailingLLMClient:
    def __init__(self, exc: Exception) -> None:
        self._exc = exc

    def generate_structured(
        self,
        prompt: str,
        response_model: type[Any],
        **kwargs: Any,
    ) -> Any:
        raise self._exc


def _sample_candidate(website: str = "https://example-parked.com") -> Candidate:
    return Candidate(
        name="Sunrise Dental",
        locality="Indiranagar",
        address="100 Feet Road, Indiranagar",
        phone="+919876543210",
        website=website,
    )


def test_stage2_resolves_ambiguous_parked_domain_to_verified_ready_with_proof() -> None:
    client = _RecordingFakeLLMClient(
        structured_responses={
            Stage2Decision: Stage2Decision(
                verdict="VERIFIED_READY",
                classification="parked",
                reason="domain_parked_for_sale",
                proof="Page displays domain-for-sale parking banner with no business content.",
            )
        }
    )
    long_html = "<html><body>Domain is for sale. " + ("x" * 5000) + "</body></html>"

    result = verify_candidate_stage2(
        _sample_candidate(),
        client,
        stage1_detail="ambiguous_website_signals",
        html_snippet=long_html,
    )

    assert result.status == Stage2Status.VERIFIED_READY
    assert result.reason == "domain_parked_for_sale"
    assert result.proof["summary"] == (
        "Page displays domain-for-sale parking banner with no business content."
    )
    assert result.proof["classification"] == "parked"
    assert result.ai_calls == 1

    assert len(client.calls) == 1
    assert client.calls[0]["kwargs"]["max_tokens"] == DEFAULT_MAX_TOKENS
    assert len(client.calls[0]["prompt"]) <= MAX_PROMPT_CHARS


def test_stage2_resolves_working_site_to_rejected_with_reason() -> None:
    client = FakeLLMClient(
        structured_responses={
            Stage2Decision: Stage2Decision(
                verdict="REJECTED",
                classification="working_website",
                reason="active_business_website",
                proof="Site has booking form and current clinic hours.",
            )
        }
    )

    result = verify_candidate_stage2(
        _sample_candidate("https://sunrisedental.in"),
        client,
        stage1_detail="ambiguous_website_signals",
    )

    assert result.status == Stage2Status.REJECTED
    assert result.reason == "active_business_website"
    assert result.ai_calls == 1


def test_stage2_llm_error_or_timeout_resolves_to_rejected_never_quarantined() -> None:
    for exc in (TimeoutError("LLM request timed out"), RuntimeError("provider unavailable")):
        client = _FailingLLMClient(exc)
        result = verify_candidate_stage2(
            _sample_candidate(),
            client,
            stage1_detail="ambiguous_website_signals",
        )

        assert result.status == Stage2Status.REJECTED
        assert "stage2_llm_error" in result.reason
        assert type(exc).__name__ in result.reason


def test_stage2_has_zero_quarantine_statuses() -> None:
    assert {s.value for s in Stage2Status} == {"VERIFIED_READY", "REJECTED"}
