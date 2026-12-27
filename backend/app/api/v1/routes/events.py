import json
from typing import Any, Dict, Optional

from fastapi import APIRouter, Body, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.autopilot.runs.run_events import list_run_events
from app.controllers.events_controller import EventsController
from app.services import broadcast_sse

router = APIRouter(tags=["Events & Telemetry"])


def _event_stream(since_event_id: Optional[int] = None):
    gen = EventsController.subscribe_sse()
    try:
        yield next(gen)
    except StopIteration:
        return
    for row in list_run_events(since_id=since_event_id):
        yield f"event: run_event\ndata: {json.dumps(row)}\n\n"
    yield from gen


@router.get("/events")
@router.get("/events/stream")
def stream_events(since_event_id: Optional[int] = Query(None)):
    """Server-Sent Events endpoint streaming pipeline progress, run events, and agent logs."""
    return StreamingResponse(
        _event_stream(since_event_id=since_event_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.post("/events/notify")
def notify_run_event(event: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Receive an optional non-blocking run event ping and broadcast it to SSE subscribers."""
    broadcast_sse("run_event", event)
    return {"status": "notified", "event_id": event.get("id")}


@router.post("/terminal/clear")
@router.post("/events/clear")
@router.delete("/events")
def clear_terminal_logs_endpoint(
    service: Optional[str] = Query(None),
    db: Session = Depends(get_db),
) -> Any:
    """Clears the terminal replay for a service (or all): older lines are ignored on reload."""
    from app.services import clear_terminal_logs

    return clear_terminal_logs(db, service)


@router.get("/terminal/logs")
def get_terminal_logs_endpoint(
    service: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    lead_id: Optional[int] = Query(None),
    since_seq: Optional[int] = Query(None),
    limit: int = Query(100),
    db: Session = Depends(get_db),
) -> Any:
    """Returns terminal logs. When since_seq is provided, returns {'logs': [...], 'latest_seq': N}."""
    return EventsController.get_terminal_logs(
        db=db,
        service=service,
        level=level,
        lead_id=lead_id,
        since_seq=since_seq,
        limit=limit,
    )
