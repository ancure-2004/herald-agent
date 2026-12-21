"""Stateful Hypothesis RuleBasedStateMachine tests for DemoBuilder and OutboxDispatcher invariants."""

from __future__ import annotations

from typing import Any

from hypothesis import strategies as st
from hypothesis.stateful import RuleBasedStateMachine, invariant, rule
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


class _FakeDemoEngine:
    def generate_demo(self, lead: Any, *, hustle: Any = None) -> dict[str, Any]:
        return {
            "preview_urls": {
                "modern": f"https://demo.example/modern/lead-{lead.id}",
                "premium": f"https://demo.example/premium/lead-{lead.id}",
                "warm": f"https://demo.example/warm/lead-{lead.id}",
            },
            "payload": {"name": lead.name},
            "verified_sources": ["google_places"],
        }


class _FakeLinkVerifier:
    def __init__(self, should_pass: bool = True) -> None:
        self.should_pass = should_pass

    def verify_links(self, preview_urls: dict[str, str]) -> tuple[bool, list[str]]:
        if self.should_pass:
            return True, []
        return False, list(preview_urls.values())


class _FakeWalkthroughRecorder:
    def __init__(self, should_pass: bool = True) -> None:
        self.should_pass = should_pass

    def record_walkthrough(self, lead: Any, preview_urls: dict[str, str]) -> str | None:
        if not self.should_pass:
            return None
        return f"/tmp/walkthrough-lead-{lead.id}.mp4"


class HeraldLifecycleMachine(RuleBasedStateMachine):
    """Randomized state machine proving DNC, Dry Mode, video failure, and idempotency invariants."""

    def __init__(self, dry_mode: bool = False) -> None:
        super().__init__()
        from app.db.session import Base
        from app.models.entities import Hustle, Lead, Stage
        from app.outbox import OutboxDispatcher

        self._dry_mode = dry_mode
        self._engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        self._SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self._engine)
        Base.metadata.create_all(bind=self._engine)

        self._db = self._SessionLocal()
        hustle = Hustle(name="Dental Clinics", slug="dental-clinics", description="Test hustle")
        self._db.add(hustle)
        self._db.commit()
        self._db.refresh(hustle)
        self._hustle_id = hustle.id

        stage = Stage(hustle_id=hustle.id, slug="verified-ready", name="Verified Ready", order=1)
        self._db.add(stage)
        self._db.commit()
        self._db.refresh(stage)
        self._stage_id = stage.id

        self._leads: dict[int, Lead] = {}
        self._dnc_lead_ids: set[int] = set()
        self._video_failed_lead_ids: set[int] = set()
        self._transport_log: list[Any] = []
        self._dispatcher = OutboxDispatcher(
            transport=self._transport_log.append,
            url_checker=lambda _url: True,
            dry_mode=dry_mode,
        )

    def teardown(self) -> None:
        self._db.close()
        self._engine.dispose()

    def _ensure_lead(self, slot: int) -> Any:
        from app.models.entities import Lead

        if slot not in self._leads:
            lead = Lead(
                hustle_id=self._hustle_id,
                stage_id=self._stage_id,
                slug=f"clinic-{slot}",
                name=f"Clinic {slot}",
                status="VERIFIED_READY",
                do_not_contact=False,
            )
            self._db.add(lead)
            self._db.commit()
            self._db.refresh(lead)
            self._leads[slot] = lead
        return self._leads[slot]

    @rule(
        slot=st.integers(min_value=1, max_value=4),
        video_ok=st.booleans(),
        links_ok=st.booleans(),
    )
    def build_demo(self, slot: int, video_ok: bool, links_ok: bool) -> None:
        from app.autopilot.build import DemoBuilder
        from app.autopilot.recording.video_verifier import VideoVerificationResult

        lead = self._ensure_lead(slot)
        builder = DemoBuilder(
            demo_engine=_FakeDemoEngine(),
            link_verifier=_FakeLinkVerifier(should_pass=links_ok),
            walkthrough_recorder=_FakeWalkthroughRecorder(should_pass=video_ok),
            self_check_fn=lambda _payload, _sources: (True, {"ok": True}),
            video_verifier=lambda _path: VideoVerificationResult(ok=True, size_bytes=1024),
        )
        result = builder.build_for_lead(self._db, lead)
        if result.status == "preview_ready_video_failed":
            self._video_failed_lead_ids.add(lead.id)
        elif result.status == "DEMO_READY":
            self._video_failed_lead_ids.discard(lead.id)

    @rule(slot=st.integers(min_value=1, max_value=4))
    def mark_dnc(self, slot: int) -> None:
        lead = self._ensure_lead(slot)
        lead.do_not_contact = True
        self._db.commit()
        self._dnc_lead_ids.add(lead.id)

    @rule(
        slot=st.integers(min_value=1, max_value=4),
        channel=st.sampled_from(["whatsapp", "email", "instagram"]),
        step=st.sampled_from(["initial_outreach", "follow_up_1", "follow_up_2"]),
        use_stage=st.booleans(),
    )
    def attempt_outbox_action(
        self, slot: int, channel: str, step: str, use_stage: bool
    ) -> None:
        from app.outbox import OutboundMessage

        lead = self._ensure_lead(slot)
        msg = OutboundMessage(
            lead_id=lead.id,
            channel=channel,
            stage_or_step=step,
            body=f"Hello from Herald for {lead.name}.",
            is_dnc=bool(lead.do_not_contact),
            preview_url=f"https://demo.example/modern/lead-{lead.id}",
            lead_status=lead.status,
        )
        result = self._dispatcher.stage(msg) if use_stage else self._dispatcher.dispatch(msg)

        if lead.do_not_contact:
            assert result.status == "rejected"
            assert result.reason == "do_not_contact"
        elif lead.status == "preview_ready_video_failed":
            assert result.status == "rejected"
            assert result.reason == "preview_ready_video_failed"

    @invariant()
    def dry_mode_never_calls_transport(self) -> None:
        if self._dry_mode:
            assert self._transport_log == []

    @invariant()
    def dnc_and_video_failed_messages_never_sent(self) -> None:
        for msg in self._transport_log:
            assert not msg.is_dnc
            assert msg.lead_status != "preview_ready_video_failed"

    @invariant()
    def idempotency_keys_delivered_at_most_once(self) -> None:
        keys = [msg.idempotency_key for msg in self._transport_log]
        assert len(keys) == len(set(keys))


TestHeraldLifecycle = HeraldLifecycleMachine.TestCase


def test_dry_mode_stateful_lifecycle() -> None:
    from hypothesis.stateful import run_state_machine_as_test

    class DryModeLifecycleMachine(HeraldLifecycleMachine):
        def __init__(self) -> None:
            super().__init__(dry_mode=True)

    run_state_machine_as_test(DryModeLifecycleMachine)
