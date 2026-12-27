"""Hybrid SQLite WAL run event log with optional non-blocking SSE notify."""

import json
import os
import sqlite3
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

_DEFAULT_NOTIFY_TIMEOUT = 0.2
_MAX_NOTIFY_TIMEOUT = 0.2


def _resolve_db_path(db_path: Optional[str] = None) -> Path:
    if db_path:
        return Path(db_path)

    env_path = os.environ.get("HERALD_RUN_EVENTS_DB")
    if env_path:
        return Path(env_path)

    database_url = os.environ.get("DATABASE_URL", "")
    if database_url.startswith("sqlite:///"):
        return Path(database_url[len("sqlite:///") :])

    return Path(__file__).resolve().parents[3] / "herald.db"


def _connect(db_path: Optional[str] = None) -> sqlite3.Connection:
    path = _resolve_db_path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute("PRAGMA busy_timeout=5000")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS run_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id TEXT,
            event_type TEXT NOT NULL,
            status TEXT NOT NULL,
            payload_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_run_events_run_id ON run_events(run_id)"
    )
    return conn


def init_run_events_db(db_path: Optional[str] = None) -> Path:
    """Ensure the SQLite WAL run_events table exists and return the DB path."""
    path = _resolve_db_path(db_path)
    conn = _connect(str(path))
    try:
        conn.commit()
    finally:
        conn.close()
    return path


def _notify_backend(
    event: Dict[str, Any],
    api_url: Optional[str] = None,
    timeout: float = _DEFAULT_NOTIFY_TIMEOUT,
) -> None:
    url = api_url if api_url is not None else os.environ.get("HERALD_API_URL")
    if not url:
        return

    endpoint = f"{url.rstrip('/')}/api/events/notify"
    data = json.dumps(event).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    bounded_timeout = max(0.01, min(timeout, _MAX_NOTIFY_TIMEOUT))
    try:
        with urllib.request.urlopen(req, timeout=bounded_timeout):
            pass
    except Exception:
        # Fire-and-forget: CLI must stay standalone when backend is offline.
        return


def emit_run_event(
    event_type: str,
    status: str,
    run_id: Optional[str] = None,
    payload: Optional[Dict[str, Any]] = None,
    *,
    db_path: Optional[str] = None,
    api_url: Optional[str] = None,
    notify_timeout: float = _DEFAULT_NOTIFY_TIMEOUT,
) -> Dict[str, Any]:
    """Persist a run event to SQLite WAL and optionally ping the backend SSE endpoint."""
    event_payload = payload or {}
    created_at = datetime.now(timezone.utc).isoformat()
    payload_json = json.dumps(event_payload)

    conn = _connect(db_path)
    try:
        cursor = conn.execute(
            """
            INSERT INTO run_events (run_id, event_type, status, payload_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (run_id, event_type, status, payload_json, created_at),
        )
        conn.commit()
        row_id = int(cursor.lastrowid) if cursor.lastrowid is not None else 0
    finally:
        conn.close()

    event: Dict[str, Any] = {
        "id": row_id,
        "run_id": run_id,
        "event_type": event_type,
        "status": status,
        "payload": event_payload,
        "created_at": created_at,
    }
    _notify_backend(event, api_url=api_url, timeout=notify_timeout)
    return event


def list_run_events(
    run_id: Optional[str] = None,
    since_id: Optional[int] = None,
    limit: int = 100,
    *,
    db_path: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Return persisted run events ordered by insertion id."""
    clauses: List[str] = []
    params: List[Any] = []
    if run_id is not None:
        clauses.append("run_id = ?")
        params.append(run_id)
    if since_id is not None:
        clauses.append("id > ?")
        params.append(since_id)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = (
        f"SELECT id, run_id, event_type, status, payload_json, created_at "
        f"FROM run_events {where_sql} ORDER BY id ASC LIMIT ?"
    )
    params.append(limit)

    conn = _connect(db_path)
    try:
        rows = conn.execute(sql, params).fetchall()
    finally:
        conn.close()

    events: List[Dict[str, Any]] = []
    for row in rows:
        try:
            parsed_payload = json.loads(row["payload_json"])
        except (TypeError, json.JSONDecodeError):
            parsed_payload = {}
        events.append(
            {
                "id": row["id"],
                "run_id": row["run_id"],
                "event_type": row["event_type"],
                "status": row["status"],
                "payload": parsed_payload,
                "created_at": row["created_at"],
            }
        )
    return events
