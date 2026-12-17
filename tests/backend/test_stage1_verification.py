"""
Seam tests for Stage 1 Verification ($0 AI, config-driven).
"""

from unittest.mock import MagicMock

import httpx

from app.autopilot.settings import AutopilotSettings
from app.autopilot.types import Candidate
from app.autopilot.verification.stage1 import Stage1Status, verify_stage1


def _uk_plumbing_settings() -> AutopilotSettings:
    return AutopilotSettings(
        target_niche="plumber",
        target_locality="Manchester",
        exclusion_keywords=["chain", "national", "hospital", "franchise"],
        country_mobile_prefix="+44",
    )


def test_stage1_rejects_exclusion_keywords():
    settings = _uk_plumbing_settings()
    candidate = Candidate(
        name="National Plumbing Chain Ltd",
        address="12 High St, Manchester",
        locality="Manchester",
        phone="+447700900123",
        website="",
    )
    result = verify_stage1(candidate, settings=settings)
    assert result.status == Stage1Status.REJECTED
    assert result.reason == "exclusion_keyword"
    assert result.ai_calls == 0


def test_stage1_rejects_out_of_locality():
    settings = _uk_plumbing_settings()
    candidate = Candidate(
        name="Dave's Plumbing",
        address="45 Oxford St, London",
        locality="London",
        phone="+447700900123",
        website="",
    )
    result = verify_stage1(candidate, settings=settings)
    assert result.status == Stage1Status.REJECTED
    assert result.reason == "out_of_locality"
    assert result.ai_calls == 0


def test_stage1_rejects_non_mobile_or_wrong_country_prefix():
    settings = _uk_plumbing_settings()
    # Wrong country prefix (e.g. India +91 when configured for +44)
    wrong_prefix = Candidate(
        name="Manchester Pipes",
        address="10 Deansgate, Manchester",
        locality="Manchester",
        phone="+919811122334",
        website="",
    )
    res1 = verify_stage1(wrong_prefix, settings=settings)
    assert res1.status == Stage1Status.REJECTED
    assert res1.reason == "invalid_mobile"
    assert res1.ai_calls == 0

    # Missing phone
    missing_phone = Candidate(
        name="Manchester Pipes",
        address="10 Deansgate, Manchester",
        locality="Manchester",
        phone="",
        website="",
    )
    res2 = verify_stage1(missing_phone, settings=settings)
    assert res2.status == Stage1Status.REJECTED
    assert res2.reason == "invalid_mobile"
    assert res2.ai_calls == 0


def test_stage1_passes_no_website_and_social_only_as_verified_ready():
    settings = _uk_plumbing_settings()

    no_site = Candidate(
        name="Manchester Quick Fix",
        address="22 Piccadilly, Manchester",
        locality="Manchester",
        phone="+447700900123",
        website="",
    )
    res_no_site = verify_stage1(no_site, settings=settings)
    assert res_no_site.status == Stage1Status.VERIFIED_READY
    assert res_no_site.proof["website_status"] == "no_website"
    assert res_no_site.ai_calls == 0

    social_site = Candidate(
        name="Manchester Quick Fix",
        address="22 Piccadilly, Manchester",
        locality="Manchester",
        phone="+447700900123",
        website="https://www.facebook.com/manchesterquickfix",
    )
    res_social = verify_stage1(social_site, settings=settings)
    assert res_social.status == Stage1Status.VERIFIED_READY
    assert res_social.proof["website_status"] == "social_or_directory"
    assert res_social.ai_calls == 0


def test_stage1_passes_dead_website_as_verified_ready_with_proof():
    settings = _uk_plumbing_settings()
    candidate = Candidate(
        name="Manchester Quick Fix",
        address="22 Piccadilly, Manchester",
        locality="Manchester",
        phone="+447700900123",
        website="https://manchesterquickfix.co.uk",
    )

    mock_client = MagicMock()
    mock_client.get.side_effect = httpx.ConnectError("Connection refused")

    result = verify_stage1(candidate, settings=settings, http_client=mock_client)
    assert result.status == Stage1Status.VERIFIED_READY
    assert result.proof["website_status"] == "dead_website"
    assert result.ai_calls == 0


def test_stage1_rejects_modern_http_200_website_at_zero_ai():
    settings = _uk_plumbing_settings()
    candidate = Candidate(
        name="Modern Plumbing Co",
        address="5 Market St, Manchester",
        locality="Manchester",
        phone="+447700900456",
        website="https://modernplumbing.co.uk",
    )

    modern_html = """
    <!DOCTYPE html>
    <html>
    <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <script src="/_next/static/chunks/main.js"></script>
        <link rel="stylesheet" href="https://cdn.tailwindcss.com/tailwind.min.css">
    </head>
    <body><div id="__next">Welcome to Modern Plumbing</div></body>
    </html>
    """
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = modern_html
    mock_client = MagicMock()
    mock_client.get.return_value = mock_resp

    result = verify_stage1(candidate, settings=settings, http_client=mock_client)
    assert result.status == Stage1Status.REJECTED
    assert result.reason == "modern_website"
    assert result.ai_calls == 0


def test_stage1_routes_suspicious_or_outdated_live_site_to_ambiguous():
    settings = _uk_plumbing_settings()
    candidate = Candidate(
        name="Old School Plumbing",
        address="9 Canal St, Manchester",
        locality="Manchester",
        phone="+447700900789",
        website="https://oldschoolplumbing.co.uk",
    )

    parked_html = """
    <html>
    <head><title>Domain Parked</title></head>
    <body>
        <marquee>Welcome!</marquee>
        <p>This domain is for sale. Coming soon.</p>
    </body>
    </html>
    """
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = parked_html
    mock_client = MagicMock()
    mock_client.get.return_value = mock_resp

    result = verify_stage1(candidate, settings=settings, http_client=mock_client)
    assert result.status == Stage1Status.AMBIGUOUS
    assert result.ai_calls == 0
