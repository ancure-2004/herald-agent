from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models import Hustle, Lead, OutboxItem, RunLog


def _make_session(tmp_path):
    db_path = tmp_path / "verifier_seed.db"
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return SessionLocal()


def test_seed_verifier_data_is_deterministic_and_idempotent(tmp_path):
    from app.seed import seed_verifier_data

    db = _make_session(tmp_path)
    try:
        first = seed_verifier_data(db)
        second = seed_verifier_data(db)

        assert first == second
        assert db.query(Hustle).filter(Hustle.slug == "dental-clinics").count() == 1
        assert db.query(Lead).filter(Lead.test_run_id == "verifier-seed").count() == first["leads"]
        assert first["leads"] == 5
        assert db.query(OutboxItem).filter(OutboxItem.unique_key.like("verifier-outbox-%")).count() == first["outbox"]
        assert first["outbox"] == 2
        assert db.query(RunLog).filter(RunLog.job_type == "verifier_seed_discovery").count() == first["runs"]
        assert first["runs"] == 1
    finally:
        db.close()


def test_seed_verifier_data_populates_expected_stages_and_next_actions(tmp_path):
    from app.seed import seed_verifier_data

    db = _make_session(tmp_path)
    try:
        seed_verifier_data(db)
        leads = db.query(Lead).filter(Lead.test_run_id == "verifier-seed").order_by(Lead.slug).all()

        assert len(leads) == 5
        stage_slugs = {lead.stage_slug for lead in leads}
        assert {"discovered", "package_ready", "queued", "contacted", "replied"}.issubset(stage_slugs)
        for lead in leads:
            assert lead.next_action
            assert lead.next_action_due_at is not None
    finally:
        db.close()
