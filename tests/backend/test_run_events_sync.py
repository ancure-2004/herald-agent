import json
import queue
import sqlite3
import time
from pathlib import Path

from fastapi.testclient import TestClient

from app.autopilot.runs.run_events import emit_run_event, list_run_events
from app.main import app
from app.services import SSE_SUBSCRIBERS


def test_emit_run_event_persists_wal_and_ignores_unreachable_api(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "run_events_test.db"
    monkeypatch.setenv("HERALD_API_URL", "http://127.0.0.1:1")

    start = time.monotonic()
    event = emit_run_event(
        event_type="outreach_status",
        status="Outreach Sending",
        run_id="run-123",
        payload={"lead_id": 42},
        db_path=str(db_path),
    )
    elapsed_ms = (time.monotonic() - start) * 1000

    assert elapsed_ms < 200, f"emit_run_event took {elapsed_ms:.1f}ms (must be <200ms)"
    assert event["status"] == "Outreach Sending"
    assert event["run_id"] == "run-123"
    assert event["payload"] == {"lead_id": 42}

    conn = sqlite3.connect(str(db_path))
    try:
        mode = conn.execute("PRAGMA journal_mode").fetchone()[0]
        assert mode.lower() == "wal"
    finally:
        conn.close()

    rows = list_run_events(run_id="run-123", db_path=str(db_path))
    assert len(rows) == 1
    assert rows[0]["status"] == "Outreach Sending"
    assert rows[0]["event_type"] == "outreach_status"
    assert rows[0]["payload"] == {"lead_id": 42}


def test_notify_endpoint_broadcasts_to_sse_subscribers(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "sse_test.db"
    monkeypatch.setenv("HERALD_RUN_EVENTS_DB", str(db_path))

    emit_run_event(
        event_type="outreach_status",
        status="Outreach Sending",
        run_id="run-sse-1",
        payload={"step": "send"},
        db_path=str(db_path),
    )

    sub_q: queue.Queue = queue.Queue(maxsize=20)
    SSE_SUBSCRIBERS.append(sub_q)
    try:
        client = TestClient(app)
        resp = client.post(
            "/api/events/notify",
            json={
                "id": 99,
                "run_id": "run-sse-1",
                "event_type": "outreach_status",
                "status": "Outreach Sending",
                "payload": {"step": "notify"},
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "notified"

        frame = sub_q.get(timeout=1.0)
        assert "event: run_event" in frame
        data_line = next(line for line in frame.splitlines() if line.startswith("data: "))
        parsed = json.loads(data_line[len("data: ") :])
        assert parsed["status"] == "Outreach Sending"
        assert parsed["run_id"] == "run-sse-1"
    finally:
        if sub_q in SSE_SUBSCRIBERS:
            SSE_SUBSCRIBERS.remove(sub_q)
