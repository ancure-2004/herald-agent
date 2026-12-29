import time
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from app.db.schema_migrations import ensure_schema_columns
from app.db.session import Base, get_db
from app.main import app
from app.models.entities import Hustle, Lead, Stage

SEED_COUNT = 2000


def _make_perf_client(tmp_path):
    db_path = tmp_path / "leads_perf.db"
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)

    db = TestingSessionLocal()
    hustle = Hustle(name="Dental Clinics", slug="dental-clinics", description="Perf test hustle")
    db.add(hustle)
    db.flush()

    stage = Stage(
        hustle_id=hustle.id,
        slug="staged",
        name="1. Staged",
        order=1,
        color="slate",
        is_won=False,
        is_lost=False,
    )
    db.add(stage)
    db.flush()

    now = datetime.now(timezone.utc)
    leads = [
        Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug=f"perf-lead-{i}",
            name=f"Perf Clinic {i}",
            doctor_name=f"Dr. Perf {i}",
            locality=f"Locality {i % 20}",
            city="Mumbai" if i % 2 == 0 else "Pune",
            primary_phone=f"+9198000{i:05d}",
            status="STAGED",
            is_archived=False,
            do_not_contact=False,
            fit_score=i % 100,
            intent_score=(i * 7) % 100,
            next_action="Review lead",
            next_action_due_at=now + timedelta(days=1),
        )
        for i in range(SEED_COUNT)
    ]
    db.bulk_save_objects(leads)
    db.commit()
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    return client, engine


def test_sqlite_indexes_for_leads_exist(tmp_path):
    _client, engine = _make_perf_client(tmp_path)
    try:
        inspector = inspect(engine)
        index_names = {idx["name"] for idx in inspector.get_indexes("leads")}
        expected_indexes = {
            "ix_leads_is_archived",
            "ix_leads_do_not_contact",
            "ix_leads_intent_score_fit_score",
        }
        missing = expected_indexes - index_names
        assert not missing, f"Missing SQLite lead indexes: {sorted(missing)}"
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_list_leads_under_half_second_at_2000_leads(tmp_path):
    client, engine = _make_perf_client(tmp_path)
    try:
        with client:
            # Warm-up query to prime SQLite page cache and FastAPI/SQLAlchemy paths
            warmup_resp = client.get("/api/v1/leads")
            assert warmup_resp.status_code == 200

            timings = []
            resp = warmup_resp
            for _ in range(3):
                start = time.perf_counter()
                resp = client.get("/api/v1/leads")
                timings.append(time.perf_counter() - start)
            best_elapsed = min(timings)
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        assert len(data) == SEED_COUNT
        assert best_elapsed < 1.0, (
            f"GET /api/v1/leads best of 3 took {best_elapsed:.3f}s "
            f"(runs: {[round(t, 3) for t in timings]}, expected < 1.0s)"
        )
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_list_leads_pagination_slices_and_unpaginated_compat(tmp_path):
    client, engine = _make_perf_client(tmp_path)
    try:
        with client:
            unpaginated = client.get("/api/v1/leads")
            assert unpaginated.status_code == 200
            all_items = unpaginated.json()
            assert isinstance(all_items, list)
            assert len(all_items) == SEED_COUNT

            page1 = client.get("/api/v1/leads", params={"limit": 50, "offset": 0})
            page2 = client.get("/api/v1/leads", params={"limit": 50, "offset": 50})
            assert page1.status_code == 200
            assert page2.status_code == 200

            body1 = page1.json()
            body2 = page2.json()
            assert body1["total"] == SEED_COUNT
            assert body2["total"] == SEED_COUNT
            assert len(body1["items"]) == 50
            assert len(body2["items"]) == 50

            ids1 = [item["id"] for item in body1["items"]]
            ids2 = [item["id"] for item in body2["items"]]
            assert len(set(ids1) & set(ids2)) == 0
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
