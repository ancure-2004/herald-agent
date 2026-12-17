"""
Stage 1 Verification ($0 AI): deterministic, config-driven candidate filtering.
"""

import re
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, Optional

import httpx

from app.autopilot.settings import AutopilotSettings, get_autopilot_settings
from app.autopilot.types import Candidate
from app.autopilot.utils.hosts import is_allowed_discovery_website


class Stage1Status(str, Enum):
    VERIFIED_READY = "VERIFIED_READY"
    REJECTED = "REJECTED"
    AMBIGUOUS = "AMBIGUOUS"


@dataclass
class Stage1Result:
    status: Stage1Status
    reason: str = ""
    detail: str = ""
    normalized_phone: str = ""
    proof: Dict[str, Any] = field(default_factory=dict)
    ai_calls: int = 0


_MODERN_HTML_SIGNALS = (
    "tailwindcss",
    "_next/static",
    "__next",
    "react",
    "wp-content/themes",
    "wix.com",
    "squarespace",
    "webflow",
    "shopify",
    "elementor",
    "bootstrap",
    "application/ld+json",
    "gtag(",
    "googletagmanager.com",
)

_SUSPICIOUS_OR_OUTDATED_SIGNALS = (
    "domain is for sale",
    "buy this domain",
    "parked free",
    "sedo",
    "coming soon",
    "under construction",
    "index of /",
    "<marquee",
    "<frameset",
    "<font ",
)


def _match_exclusion_keyword(name: str, keywords: list[str]) -> Optional[str]:
    lower_name = name.lower()
    for kw in keywords:
        token = kw.strip().lower()
        if token and re.search(rf"\b{re.escape(token)}\b", lower_name):
            return token
    return None


def _matches_locality(candidate: Candidate, target_locality: str) -> bool:
    target = target_locality.strip().lower()
    if not target:
        return True
    haystack = f"{candidate.locality} {candidate.address}".lower()
    return target in haystack


def _normalize_mobile(phone: str, country_prefix: str) -> Optional[str]:
    raw = (phone or "").strip()
    if not raw:
        return None
    cleaned = re.sub(r"[\s\-().]", "", raw)
    if cleaned.startswith("00"):
        cleaned = "+" + cleaned[2:]
    if not cleaned.startswith("+") or not cleaned[1:].isdigit():
        return None
    digits = cleaned[1:]
    if not (8 <= len(digits) <= 15):
        return None
    prefix = country_prefix.strip()
    if prefix and not cleaned.startswith(prefix):
        return None
    return cleaned


def _classify_html(html: str) -> Stage1Status:
    lower_html = html.lower()
    if any(sig in lower_html for sig in _SUSPICIOUS_OR_OUTDATED_SIGNALS):
        return Stage1Status.AMBIGUOUS
    has_viewport = 'name="viewport"' in lower_html or "name='viewport'" in lower_html
    has_modern_signal = any(sig in lower_html for sig in _MODERN_HTML_SIGNALS)
    if has_viewport and has_modern_signal:
        return Stage1Status.REJECTED
    return Stage1Status.AMBIGUOUS


def _check_website(
    website: str,
    user_agent: str,
    http_client: Optional[Any] = None,
) -> Stage1Result:
    url = (website or "").strip()
    if not url:
        return Stage1Result(
            status=Stage1Status.VERIFIED_READY,
            reason="no_website",
            detail="Candidate has no website",
            proof={"website_status": "no_website"},
        )

    is_social_or_dir, _ = is_allowed_discovery_website(url)
    if is_social_or_dir:
        return Stage1Result(
            status=Stage1Status.VERIFIED_READY,
            reason="social_or_directory",
            detail=f"Social or directory-only URL: {url}",
            proof={"website_status": "social_or_directory", "url": url},
        )

    normalized_url = url if url.startswith(("http://", "https://")) else f"https://{url}"
    try:
        if http_client is not None:
            resp = http_client.get(normalized_url, timeout=8.0, follow_redirects=True)
        else:
            resp = httpx.get(
                normalized_url,
                headers={"User-Agent": user_agent},
                timeout=8.0,
                follow_redirects=True,
            )
    except httpx.HTTPError as exc:
        return Stage1Result(
            status=Stage1Status.VERIFIED_READY,
            reason="dead_website",
            detail=f"Website unreachable: {exc}",
            proof={"website_status": "dead_website", "url": normalized_url, "error": str(exc)},
        )

    if resp.status_code >= 400:
        return Stage1Result(
            status=Stage1Status.VERIFIED_READY,
            reason="dead_website",
            detail=f"Website returned HTTP {resp.status_code}",
            proof={"website_status": "dead_website", "url": normalized_url, "status_code": resp.status_code},
        )

    html_status = _classify_html(resp.text or "")
    if html_status == Stage1Status.REJECTED:
        return Stage1Result(
            status=Stage1Status.REJECTED,
            reason="modern_website",
            detail="Live HTTP 200 website has clearly modern HTML signals",
            proof={"website_status": "modern_website", "url": normalized_url, "status_code": resp.status_code},
        )

    return Stage1Result(
        status=Stage1Status.AMBIGUOUS,
        reason="ambiguous_website",
        detail="Live HTTP 200 website requires Stage 2 AI verification",
        proof={"website_status": "ambiguous", "url": normalized_url, "status_code": resp.status_code},
    )


def verify_stage1(
    candidate: Candidate,
    settings: Optional[AutopilotSettings] = None,
    http_client: Optional[Any] = None,
) -> Stage1Result:
    """
    Run deterministic, $0-AI Stage 1 Verification on a candidate.
    """
    cfg = settings or get_autopilot_settings()

    matched_kw = _match_exclusion_keyword(candidate.name, cfg.exclusion_keywords)
    if matched_kw:
        return Stage1Result(
            status=Stage1Status.REJECTED,
            reason="exclusion_keyword",
            detail=f"Matched exclusion keyword: {matched_kw}",
        )

    if not _matches_locality(candidate, cfg.target_locality):
        return Stage1Result(
            status=Stage1Status.REJECTED,
            reason="out_of_locality",
            detail=f"Candidate locality '{candidate.locality or candidate.address}' does not match '{cfg.target_locality}'",
        )

    norm_phone = _normalize_mobile(candidate.phone, cfg.country_mobile_prefix)
    if not norm_phone:
        return Stage1Result(
            status=Stage1Status.REJECTED,
            reason="invalid_mobile",
            detail=f"Invalid or non-matching mobile number: {candidate.phone or 'none'}",
        )

    website_result = _check_website(
        website=candidate.website,
        user_agent=cfg.contact_user_agent,
        http_client=http_client,
    )
    website_result.normalized_phone = norm_phone
    return website_result
