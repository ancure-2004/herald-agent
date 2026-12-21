# ruff: noqa: E402
#!/usr/bin/env python3
"""
Herald - Multi-Agent Operations Engine - Model Context Protocol (MCP) Server
Protocol Version: 2024-11-05 (JSON-RPC 2.0 over stdio)

Exposes production CRM intelligence, direct lead ingestion, lead communications,
batch autopilot execution, and full read/audit trails cleanly mapped to
FastAPI backend single-source-of-truth (SSOT) services.
"""

import sys
from pathlib import Path
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

# Ensure backend root is on sys.path and load environment variables
_BACKEND_DIR = Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

try:
    from dotenv import load_dotenv
    load_dotenv(_BACKEND_DIR / ".env", override=False)
except Exception:
    pass

from app.agents import run_closer_agent
from app.autopilot.build.factory_service import DemoFactoryService
from app.models.entities import (
    Call,
    Hustle,
    Lead,
    Message,
    Stage,
    TerminalLog,
    TrackingEvent,
)
from app.services.lead_service import sync_lead_stage_and_status
from app.services.pipeline_service import PipelineService, _db_assert_no_active_run


def handle_ops_tool(name: str, args: Dict[str, Any], db: Session, hustle_id: int) -> Optional[Dict[str, Any]]:
    if name == "run_discovery":
        hustle_id = int(args.get("hustle_id") or 1)
        hustle = db.query(Hustle).filter(Hustle.id == hustle_id).first()
        if not hustle:
            return {"error": f"Hustle #{hustle_id} not found"}

        limit = int(args.get("limit") or 2)
        locality = args.get("locality")
        stop_after = args.get("stop_after")

        try:
            _db_assert_no_active_run(db)
        except Exception as lock_exc:
            return {"error": str(lock_exc)}

        return PipelineService.trigger_refill(
            db=db,
            hustle_id=hustle.id,
            batch_size=limit,
            locality=locality,
            stop_after=stop_after,
            async_mode=False,
        )

    if name == "run_demo_factory":
        hustle_id = int(args.get("hustle_id") or 1)
        hustle = db.query(Hustle).filter(Hustle.id == hustle_id).first()
        if not hustle:
            return {"error": f"Hustle #{hustle_id} not found"}

        try:
            _db_assert_no_active_run(db)
        except Exception as lock_exc:
            return {"error": str(lock_exc)}

        batch_id = args.get("batch_id")
        batch_size = int(args.get("batch_size") or 5)
        testing_mode = bool(args.get("testing_mode", False))

        return DemoFactoryService.build_batch(
            db=db,
            hustle_id=hustle_id,
            batch_id=batch_id,
            batch_size=batch_size,
            testing_mode=testing_mode,
        )

    if name == "run_batch_outreach":
        hustle_id = int(args.get("hustle_id") or 1)
        hustle = db.query(Hustle).filter(Hustle.id == hustle_id).first()
        if not hustle:
            return {"error": f"Hustle #{hustle_id} not found"}

        channel = str(args.get("channel") or "whatsapp").lower().strip()
        dry_run = bool(args.get("dry_run", True))
        batch_id = args.get("batch_id")
        clinic_id = int(args["clinic_id"]) if args.get("clinic_id") else None

        return run_closer_agent(
            db=db,
            hustle=hustle,
            channel=channel,
            dry_run=dry_run,
            batch_id=batch_id,
            clinic_id=clinic_id,
        )

    # ---------------------------------------------------------------------
    # 4. Read & History Tools
    # ---------------------------------------------------------------------
    if name == "list_leads":
        hustle_id = int(args.get("hustle_id") or 1)
        q = db.query(Lead).filter(Lead.hustle_id == hustle_id)

        if args.get("stage_id"):
            q = q.filter(Lead.stage_id == int(args["stage_id"]))
        if args.get("locality"):
            q = q.filter(Lead.locality.ilike(f"%{args['locality'].strip()}%"))

        leads = q.order_by(Lead.intent_score.desc(), Lead.fit_score.desc()).all()

        search = (args.get("search") or "").strip().lower()
        if search:
            leads = [
                l for l in leads
                if search in (l.name or "").lower()
                or search in (l.doctor_name or "").lower()
                or search in (l.locality or "").lower()
                or search in (l.primary_phone or "").lower()
            ]

        limit = int(args.get("limit") or 20)
        return {
            "count": len(leads[:limit]),
            "leads": [
                {
                    "id": l.id,
                    "name": l.name,
                    "slug": l.slug,
                    "doctor_name": l.doctor_name,
                    "locality": l.locality,
                    "primary_phone": l.primary_phone,
                    "stage_id": l.stage_id,
                    "status": l.status,
                    "fit_score": l.fit_score,
                    "intent_score": l.intent_score,
                    "next_action": l.next_action,
                    "demo_url": f"http://localhost:3001/demo/{l.slug}",
                }
                for l in leads[:limit]
            ],
        }

    if name == "get_lead_dossier":
        lead_id = int(args["lead_id"])
        lead = db.query(Lead).filter(Lead.id == lead_id).first()
        if not lead:
            return {"error": f"Lead #{lead_id} not found"}

        return {
            "id": lead.id,
            "name": lead.name,
            "slug": lead.slug,
            "doctor_name": lead.doctor_name,
            "locality": lead.locality,
            "address": lead.address,
            "primary_phone": lead.primary_phone,
            "email": lead.email,
            "instagram_handle": lead.instagram_handle,
            "preferred_channel": lead.preferred_channel,
            "stage_id": lead.stage_id,
            "status": lead.status,
            "fit_score": lead.fit_score,
            "intent_score": lead.intent_score,
            "next_action": lead.next_action,
            "deal_value_inr": lead.deal_value_inr,
            "demo_url": f"http://localhost:3001/demo/{lead.slug}",
            "facts": [
                {"field": f.field, "value": f.value, "source": f.source}
                for f in lead.facts
            ],
            "packages": [
                {
                    "id": p.id,
                    "status": p.status,
                    "asset_links": p.asset_links,
                    "video_file_path": p.video_file_path,
                }
                for p in lead.packages
            ],
        }

    if name == "move_lead_stage":
        lead_id = int(args["lead_id"])
        stage_id = int(args["stage_id"])

        lead = db.query(Lead).filter(Lead.id == lead_id).first()
        if not lead:
            return {"error": f"Lead #{lead_id} not found"}

        new_stage = db.query(Stage).filter(Stage.id == stage_id).first()
        if not new_stage:
            return {"error": f"Stage #{stage_id} not found"}

        old_stage_id = lead.stage_id
        old_status = lead.status

        # Atomic SSOT helper ensuring stage_id and status stay aligned
        sync_lead_stage_and_status(db, lead, new_stage)
        if args.get("next_action"):
            lead.next_action = str(args["next_action"]).strip()

        db.commit()
        db.refresh(lead)

        return {
            "ok": True,
            "lead_id": lead.id,
            "name": lead.name,
            "old_stage_id": old_stage_id,
            "old_status": old_status,
            "new_stage_id": lead.stage_id,
            "new_status": lead.status,
            "next_action": lead.next_action,
        }

    if name == "get_lead_activity":
        lead_id = int(args["lead_id"])
        lead = db.query(Lead).filter(Lead.id == lead_id).first()
        if not lead:
            return {"error": f"Lead #{lead_id} not found"}

        rec_limit = int(args.get("limit") or 25)

        calls = (
            db.query(Call)
            .filter(Call.lead_id == lead_id)
            .order_by(Call.created_at.desc())
            .limit(rec_limit)
            .all()
        )
        messages = (
            db.query(Message)
            .filter(Message.lead_id == lead_id)
            .order_by(Message.created_at.desc())
            .limit(rec_limit)
            .all()
        )
        tracking = (
            db.query(TrackingEvent)
            .filter(TrackingEvent.lead_id == lead_id)
            .order_by(TrackingEvent.created_at.desc())
            .limit(rec_limit)
            .all()
        )
        terminal_logs = (
            db.query(TerminalLog)
            .filter(TerminalLog.lead_id == lead_id)
            .order_by(TerminalLog.created_at.desc())
            .limit(rec_limit)
            .all()
        )

        return {
            "lead_id": lead.id,
            "lead_name": lead.name,
            "counts": {
                "calls": len(calls),
                "messages": len(messages),
                "tracking_events": len(tracking),
                "terminal_logs": len(terminal_logs),
            },
            "calls": [
                {
                    "id": c.id,
                    "raw_text": c.raw_text,
                    "summary": c.summary,
                    "outcome": c.outcome,
                    "duration_seconds": c.duration_seconds,
                    "prep_brief": c.prep_brief,
                    "created_at": c.created_at.isoformat() if c.created_at else None,
                }
                for c in calls
            ],
            "messages": [
                {
                    "id": m.id,
                    "channel": m.channel,
                    "direction": m.direction,
                    "status": m.status,
                    "text": m.text,
                    "created_at": m.created_at.isoformat() if m.created_at else None,
                }
                for m in messages
            ],
            "tracking_events": [
                {
                    "id": t.id,
                    "event_type": t.event_type,
                    "payload": t.payload,
                    "created_at": t.created_at.isoformat() if t.created_at else None,
                }
                for t in tracking
            ],
            "terminal_logs": [
                {
                    "id": tl.id,
                    "service": tl.service,
                    "level": tl.level,
                    "message": tl.message,
                    "metadata": tl.metadata_json,
                    "created_at": tl.created_at.isoformat() if tl.created_at else None,
                }
                for tl in terminal_logs
            ],
        }

    return {"error": f"Unknown tool: {name}"}


