from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.main import create_app
from app.models.entities import Hustle


def test_separate_app_instances_isolate_writes(tmp_path):
    db1 = f"sqlite:///{tmp_path / 'app1.db'}"
    db2 = f"sqlite:///{tmp_path / 'app2.db'}"

    app1 = create_app(database_url=db1)
    app2 = create_app(database_url=db2)

    @app1.post("/_test/hustles")
    def create_hustle_1(db: Session = Depends(get_db)):
        hustle = Hustle(name="isolated-hustle-1", slug="isolated-hustle-1")
        db.add(hustle)
        db.commit()
        return {"id": hustle.id}

    @app1.get("/_test/hustles")
    def list_hustles_1(db: Session = Depends(get_db)):
        return [h.slug for h in db.query(Hustle).all()]

    @app2.get("/_test/hustles")
    def list_hustles_2(db: Session = Depends(get_db)):
        return [h.slug for h in db.query(Hustle).all()]

    with TestClient(app1) as client1, TestClient(app2) as client2:
        resp = client1.post("/_test/hustles")
        assert resp.status_code == 200

        slugs1 = client1.get("/_test/hustles").json()
        slugs2 = client2.get("/_test/hustles").json()

        assert "isolated-hustle-1" in slugs1
        assert "isolated-hustle-1" not in slugs2


def test_exception_rolls_back_session_cleanly(tmp_path):
    db_url = f"sqlite:///{tmp_path / 'rollback.db'}"
    app = create_app(database_url=db_url)

    @app.post("/_test/fail")
    def fail_route(db: Session = Depends(get_db)):
        hustle = Hustle(name="should-rollback", slug="should-rollback")
        db.add(hustle)
        db.flush()
        raise RuntimeError("simulated request failure")

    @app.get("/_test/hustles")
    def list_hustles(db: Session = Depends(get_db)):
        return [h.slug for h in db.query(Hustle).all()]

    with TestClient(app, raise_server_exceptions=False) as client:
        fail_resp = client.post("/_test/fail")
        assert fail_resp.status_code == 500

        ok_resp = client.get("/_test/hustles")
        assert ok_resp.status_code == 200
        assert "should-rollback" not in ok_resp.json()
