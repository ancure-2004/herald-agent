"""
Stage 2 AI Verification: token-capped LLM resolution for Stage 1 AMBIGUOUS leads.
"""

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel

from app.autopilot.types import Candidate
from app.llm.client import LLMClient

DEFAULT_MAX_TOKENS = 256
MAX_PROMPT_CHARS = 2000


class Stage2Status(str, Enum):
    VERIFIED_READY = "VERIFIED_READY"
    REJECTED = "REJECTED"


class Stage2Decision(BaseModel):
    verdict: Literal["VERIFIED_READY", "REJECTED"] = "REJECTED"
    classification: str = ""
    reason: str = ""
    proof: str = ""


@dataclass
class Stage2Result:
    status: Stage2Status
    reason: str = ""
    proof: dict[str, Any] = field(default_factory=dict)
    ai_calls: int = 1


def _build_stage2_prompt(
    candidate: Candidate,
    stage1_detail: str,
    html_snippet: str,
) -> str:
    header = (
        "Classify this local business lead as VERIFIED_READY (no working website: "
        "parked, broken, or outdated) or REJECTED (working website or invalid lead).\n"
        f"Business: {candidate.name}\n"
        f"Locality: {candidate.locality}\n"
        f"Website: {candidate.website}\n"
        f"Stage1 Detail: {stage1_detail}\n"
        "HTML Snippet:\n"
    )
    remaining = max(0, MAX_PROMPT_CHARS - len(header))
    bounded_snippet = html_snippet[:remaining]
    return f"{header}{bounded_snippet}"[:MAX_PROMPT_CHARS]


def verify_candidate_stage2(
    candidate: Candidate,
    llm_client: LLMClient,
    *,
    stage1_detail: str = "",
    html_snippet: str = "",
    max_tokens: int = DEFAULT_MAX_TOKENS,
) -> Stage2Result:
    """Resolve an AMBIGUOUS candidate via LLMClient into VERIFIED_READY or REJECTED."""
    prompt = _build_stage2_prompt(candidate, stage1_detail, html_snippet)
    try:
        decision = llm_client.generate_structured(
            prompt,
            Stage2Decision,
            max_tokens=max_tokens,
        )
    except Exception as exc:
        return Stage2Result(
            status=Stage2Status.REJECTED,
            reason=f"stage2_llm_error:{type(exc).__name__}:{exc}",
            proof={"error": str(exc), "stage1_detail": stage1_detail},
            ai_calls=1,
        )

    if decision.verdict == Stage2Status.VERIFIED_READY.value:
        summary = decision.proof or decision.reason or decision.classification or "stage2_verified"
        return Stage2Result(
            status=Stage2Status.VERIFIED_READY,
            reason=decision.reason or "stage2_verified",
            proof={
                "summary": summary,
                "classification": decision.classification,
                "stage1_detail": stage1_detail,
            },
            ai_calls=1,
        )

    return Stage2Result(
        status=Stage2Status.REJECTED,
        reason=decision.reason or "stage2_rejected",
        proof={
            "classification": decision.classification,
            "stage1_detail": stage1_detail,
        },
        ai_calls=1,
    )
