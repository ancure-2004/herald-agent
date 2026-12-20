import sqlite3

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


def _make_fresh_app_client(tmp_path):
    from app.db.session import Base, get_db
    from app.main import app

    db_path = tmp_path / "fresh_cockpit.sqlite3"
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app), app, engine, db_path


def _snapshot_row_counts(db_path):
    conn = sqlite3.connect(str(db_path))
    try:
        tables = [
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
            ).fetchall()
        ]
        return {
            table: conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
            for table in tables
        }
    finally:
        conn.close()


def _get_total_changes(engine):
    with engine.connect() as conn:
        raw = conn.connection.driver_connection
        return raw.total_changes


def test_cockpit_get_endpoints_are_readonly_on_fresh_db(tmp_path):
    client, app, engine, db_path = _make_fresh_app_client(tmp_path)
    try:
        before_counts = _snapshot_row_counts(db_path)
        before_changes = _get_total_changes(engine)

        # 1. /api/autopilot/cockpit-state
        resp_state = client.get("/api/autopilot/cockpit-state")
        assert resp_state.status_code == 200
        state_data = resp_state.json()
        assert isinstance(state_data["is_running"], bool)
        assert isinstance(state_data["nodes"], list)
        assert len(state_data["nodes"]) == 6
        assert isinstance(state_data["metrics"], dict)

        # 2. /api/autopilot/status
        resp_status = client.get("/api/autopilot/status")
        assert resp_status.status_code == 200
        status_data = resp_status.json()
        assert len(status_data["nodes"]) == 6

        # 3. /api/cockpit/attention
        resp_attention = client.get("/api/cockpit/attention")
        assert resp_attention.status_code == 200
        att_data = resp_attention.json()
        assert att_data == {
            "followup_required": [],
            "unreplied_messages": [],
            "todays_actions": [],
            "call_preparation": [],
        }

        # 4. /api/batch
        resp_batch = client.get("/api/batch")
        assert resp_batch.status_code == 200
        batch_data = resp_batch.json()
        assert isinstance(batch_data, dict)

        after_counts = _snapshot_row_counts(db_path)
        after_changes = _get_total_changes(engine)

        assert after_changes == before_changes, (
            f"SQLite total_changes increased from {before_changes} to {after_changes}"
        )
        assert after_counts == before_counts, (
            f"Row counts changed: before={before_counts}, after={after_counts}"
        )
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_cockpit_batch_get_is_readonly_with_unbatched_lead(tmp_path):
    from app.models.entities import Hustle, Lead, Stage

    client, app, engine, db_path = _make_fresh_app_client(tmp_path)
    try:
        from app.db.session import get_db

        session_gen = app.dependency_overrides[get_db]()
        db = next(session_gen)
        try:
            hustle = Hustle(id=1, name="Test Hustle", slug="test-hustle")
            stage = Stage(id=1, hustle_id=1, name="Discovered", slug="discovered")
            lead = Lead(
                hustle_id=1,
                stage_id=1,
                name="Unbatched Clinic",
                slug="unbatched-clinic",
                status="NEW",
                custom_fields={},
            )
            db.add_all([hustle, stage, lead])
            db.commit()
        finally:
            db.close()

        before_counts = _snapshot_row_counts(db_path)
        before_changes = _get_total_changes(engine)

        resp_batch = client.get("/api/batch?hustle_id=1")
        assert resp_batch.status_code == 200
        assert isinstance(resp_batch.json(), dict)

        after_counts = _snapshot_row_counts(db_path)
        after_changes = _get_total_changes(engine)

        assert after_changes == before_changes, (
            f"SQLite total_changes increased from {before_changes} to {after_changes}"
        )
        assert after_counts == before_counts, (
            f"Row counts changed: before={before_counts}, after={after_counts}"
        )
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
