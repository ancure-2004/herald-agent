import contextlib
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.autopilot.recording import walkthrough
from app.autopilot.recording.naming import recording_name
from app.db.session import Base
from app.models.entities import Lead, Package


class _FakeProc:
    pid = 12345
    stdout = None

    def poll(self):
        return 0

    def terminate(self):
        pass


def test_record_walkthrough_batch_closes_tx_before_recorder(tmp_path: Path, monkeypatch):
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()

    try:
        lead = Lead(
            id=1,
            hustle_id=1,
            stage_id=1,
            slug="tx-test-clinic",
            name="Tx Test Clinic",
            primary_phone="+919811000777",
            city="Delhi NCR",
            locality="Rohini",
        )
        db.add(lead)
        db.flush()

        pkg = Package(
            lead_id=lead.id,
            version=1,
            asset_links={"choice_page": f"http://localhost:3001/demo/{lead.slug}"},
            video_file_path="",
            status="video_pending",
        )
        db.add(pkg)
        db.commit()

        item_name = recording_name(lead)
        recordings_dir = tmp_path / "recordings"
        recordings_dir.mkdir(parents=True, exist_ok=True)
        (tmp_path / "record-batch.mjs").write_text("// fake recorder\n", encoding="utf-8")

        monkeypatch.setattr(walkthrough, "DENTAL_RECORDER_DIR", tmp_path)

        saw_recorder = False
        tx_open_during_recorder = None

        @contextlib.contextmanager
        def _fake_managed_recorder_process(cmd, cwd=None, timeout_seconds=None):
            nonlocal saw_recorder, tx_open_during_recorder
            saw_recorder = True
            tx_open_during_recorder = db.in_transaction()
            mp4_path = recordings_dir / f"{item_name}.mp4"
            mp4_path.write_bytes(b"\x00\x00\x00\x18ftypisom" + b"0" * 1500)
            yield _FakeProc()

        from app.autopilot.adapters import recorder as recorder_mod

        monkeypatch.setattr(recorder_mod, "managed_recorder_process", _fake_managed_recorder_process)
        monkeypatch.setattr(recorder_mod.default_recorder, "cleanup_corrupted_recordings", lambda: None)

        result = walkthrough.record_walkthrough_batch(
            db=db,
            leads=[lead],
            base_url="http://localhost:3001",
            testing_mode=False,
        )

        assert saw_recorder is True
        assert tx_open_during_recorder is False, "DB transaction must not be open while recorder runs"
        assert result["recorded_count"] == 1

        db.expire_all()
        updated_lead = db.query(Lead).filter(Lead.id == 1).first()
        updated_pkg = db.query(Package).filter(Package.lead_id == 1).first()
        assert updated_lead is not None
        assert updated_lead.status == "DEMO_READY"
        assert updated_pkg is not None
        assert updated_pkg.video_file_path == str(recordings_dir / f"{item_name}.mp4")
        assert updated_pkg.status == "ready_for_review"
    finally:
        db.close()
        engine.dispose()
