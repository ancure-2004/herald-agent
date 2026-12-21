"""Property-based fuzz tests for phone/URL normalization, lead scoring, and outreach auditing."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from hypothesis import given
from hypothesis import strategies as st


@given(raw=st.text(max_size=64))
def test_normalize_indian_mobile_contract(raw: str) -> None:
    from app.autopilot.utils.phone import (
        check_phone_is_valid_indian_mobile,
        extract_last_10_digits,
        normalize_indian_mobile,
    )

    norm = normalize_indian_mobile(raw)
    is_valid, checked_norm, ten_digit = check_phone_is_valid_indian_mobile(raw)

    assert is_valid == (norm is not None)
    assert checked_norm == norm

    if norm is None:
        assert ten_digit == ""
    else:
        assert len(norm) == 13
        assert norm.startswith("+91")
        assert norm[3] in "6789"
        assert norm[3:].isdigit()
        assert ten_digit == norm[-10:]
        # Idempotent: normalizing an already normalized number yields the same value.
        assert normalize_indian_mobile(norm) == norm

    last_10 = extract_last_10_digits(raw)
    assert last_10 == "" or (len(last_10) == 10 and last_10.isdigit())


@given(url=st.text(max_size=100))
def test_registered_host_is_idempotent_and_lowercase(url: str) -> None:
    from app.autopilot.utils.hosts import is_allowed_discovery_website, registered_host

    host = registered_host(url)
    assert host == host.lower()
    assert not host.startswith("www.")
    # Idempotent: normalizing a normalized host returns itself.
    assert registered_host(host) == host

    allowed, returned_host = is_allowed_discovery_website(url)
    assert isinstance(allowed, bool)
    if returned_host is not None:
        assert returned_host == host


@given(
    domain=st.sampled_from(["clinic.example", "walmart.com", "www.drsharma.in", "practo.com"]),
    scheme=st.sampled_from(["http://", "https://", ""]),
    path=st.sampled_from(["", "/", "/contact?ref=1", "/about#team"]),
)
def test_registered_host_preserves_domain_and_strips_scheme(
    domain: str, scheme: str, path: str
) -> None:
    from app.autopilot.utils.hosts import registered_host

    host = registered_host(f"{scheme}{domain}{path}")
    assert host == domain.lower().removeprefix("www.")


@given(
    num_facts=st.integers(min_value=0, max_value=5),
    verified_count=st.integers(min_value=0, max_value=5),
    has_doctor_name=st.booleans(),
    has_phone=st.booleans(),
    has_ig=st.booleans(),
    multi_doctor=st.booleans(),
)
def test_compute_fit_score_bounded_and_deterministic(
    num_facts: int,
    verified_count: int,
    has_doctor_name: bool,
    has_phone: bool,
    has_ig: bool,
    multi_doctor: bool,
) -> None:
    from app.utils.lead_scoring import compute_fit_score

    facts = [
        SimpleNamespace(verified_by_two_sources=(i < verified_count))
        for i in range(num_facts)
    ]
    ai_fields = {"multi_doctor_or_implant_center": multi_doctor}

    score, reasons = compute_fit_score(
        facts=facts,
        has_doctor_name=has_doctor_name,
        has_phone=has_phone,
        has_ig=has_ig,
        ai_fields=ai_fields,
    )
    assert 0 <= score <= 100
    assert isinstance(reasons, list)


@given(
    event_types=st.lists(
        st.sampled_from(["page_view", "design_choice", "whatsapp_tap"]),
        max_size=6,
    ),
    is_bot_flags=st.lists(st.booleans(), min_size=6, max_size=6),
    dwell_seconds=st.integers(min_value=0, max_value=300),
    days_ago=st.integers(min_value=0, max_value=60),
    ai_label=st.sampled_from([None, "interested", "price_question", "other", "stop"]),
)
def test_compute_intent_score_bounded_and_stop_zeros_score(
    event_types: list[str],
    is_bot_flags: list[bool],
    dwell_seconds: int,
    days_ago: int,
    ai_label: str | None,
) -> None:
    from app.utils.lead_scoring import compute_intent_score

    ts = datetime.now(timezone.utc) - timedelta(days=days_ago)
    events = [
        SimpleNamespace(
            event_type=et,
            is_bot=is_bot_flags[i],
            duration_seconds=dwell_seconds,
            design_chosen="modern",
            created_at=ts,
        )
        for i, et in enumerate(event_types)
    ]
    messages = (
        [SimpleNamespace(direction="inbound", ai_label=ai_label)]
        if ai_label is not None
        else []
    )

    score, reasons = compute_intent_score(events, messages)
    assert 0 <= score <= 100
    assert isinstance(reasons, list)
    if ai_label == "stop":
        assert score == 0


@given(
    body=st.text(min_size=1, max_size=120).filter(lambda s: s.strip() != ""),
    placeholder=st.sampled_from(["", " {{name}}", " {clinic_name}"]),
    url_live=st.booleans(),
)
def test_audit_outreach_message_fails_closed_on_placeholders_and_dead_urls(
    body: str, placeholder: str, url_live: bool
) -> None:
    from app.autopilot.adapters.outreach import audit_outreach_message

    full_body = f"{body}{placeholder}"
    result = audit_outreach_message(
        full_body,
        preview_url="https://demo.example/clinic",
        url_checker=lambda _url: url_live,
    )

    has_braces = "{" in full_body and "}" in full_body
    if has_braces and placeholder:
        assert not result.passed
        assert "broken_placeholder" in result.reasons
    if not url_live:
        assert not result.passed
        assert "preview_url_not_live" in result.reasons


@given(
    name=st.text(min_size=1, max_size=40).filter(
        lambda s: s.strip() != "" and "{" not in s and "}" not in s
    ),
    doc_name=st.one_of(
        st.none(),
        st.text(min_size=1, max_size=30).filter(lambda s: "{" not in s and "}" not in s),
    ),
    rating=st.one_of(st.none(), st.floats(min_value=1.0, max_value=5.0, allow_nan=False)),
)
def test_generate_whatsapp_pitch_passes_audit_when_inputs_have_no_braces(
    name: str, doc_name: str | None, rating: float | None
) -> None:
    from app.autopilot.adapters.outreach import (
        audit_outreach_message,
        generate_whatsapp_pitch,
    )

    clinic = {
        "name": name,
        "doc_name": doc_name,
        "locality": "Indiranagar",
        "rating": f"{rating:.1f}" if rating is not None else None,
        "review_count": 42 if rating is not None else None,
    }
    pitch = generate_whatsapp_pitch(clinic, base_url="https://demo.example")
    audit = audit_outreach_message(
        pitch["full_text"],
        preview_url="https://demo.example/modern/test",
        url_checker=lambda _url: True,
    )
    assert audit.passed, f"Unexpected audit failure: {audit.reasons}"


def test_hypothesis_profiles_are_registered() -> None:
    from hypothesis import settings

    fast_profile = settings.get_profile("fast")
    ci_profile = settings.get_profile("ci")
    assert fast_profile.max_examples == 25
    assert ci_profile.max_examples == 1000

