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
from datetime import datetime, timedelta, timezone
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

from app.schemas.lead import LeadCreate
from app.services.agent_tools import AgentTools
from app.services.lead_service import LeadService


def handle_write_tool(name: str, args: Dict[str, Any], db: Session, hustle_id: int) -> Optional[Dict[str, Any]]:
    if name == "add_lead":
        hustle_id = int(args.get("hustle_id") or 1)
        clinic_name = (args.get("name") or "").strip()
        if not clinic_name:
            return {"error": "Lead 'name' is required."}

        doc_name = (args.get("doctor_name") or "Doctor In-Charge").strip()
        locality = (args.get("locality") or "Delhi NCR").strip()
        city = (args.get("city") or "Delhi").strip()
        address = (args.get("address") or f"{locality}, {city}").strip()
        primary_phone = (args.get("primary_phone") or "").strip() or None
        email = (args.get("email") or "").strip() or None
        ig_handle = (args.get("instagram_handle") or "").strip().lstrip("@") or None
        pref_channel = (args.get("preferred_channel") or "whatsapp").strip().lower()
        next_action = (args.get("next_action") or "Review lead and prepare pitch").strip()
        deal_val = int(args.get("deal_value_inr") or 25000)

        default_due = datetime.now(timezone.utc) + timedelta(days=2)
        payload = LeadCreate(
            hustle_id=hustle_id,
            name=clinic_name,
            doctor_name=doc_name,
            locality=locality,
            city=city,
            address=address,
            primary_phone=primary_phone,
            email=email,
            instagram_handle=ig_handle,
            preferred_channel=pref_channel,
            next_action=next_action,
            next_action_due_at=default_due,
            deal_value_inr=deal_val,
            automation_enabled=True,
        )

        lead = LeadService.create_lead(db, payload)
        db.commit()
        db.refresh(lead)

        return {
            "ok": True,
            "lead_id": lead.id,
            "name": lead.name,
            "slug": lead.slug,
            "doctor_name": lead.doctor_name,
            "locality": lead.locality,
            "primary_phone": lead.primary_phone,
            "status": lead.status,
            "stage_id": lead.stage_id,
            "demo_url": f"http://localhost:3001/demo/{lead.slug}",
        }

    if name == "bulk_add_leads":
        hustle_id = int(args.get("hustle_id") or 1)
        raw_leads = args.get("leads") or []
        if not isinstance(raw_leads, list) or len(raw_leads) == 0:
            return {"error": "'leads' must be a non-empty list of lead objects."}

        created_leads = []
        skipped_leads = []

        for idx, item in enumerate(raw_leads):
            clinic_name = (item.get("name") or "").strip()
            if not clinic_name:
                skipped_leads.append({"index": idx, "reason": "Missing 'name'"})
                continue

            doc_name = (item.get("doctor_name") or "Doctor In-Charge").strip()
            locality = (item.get("locality") or "Delhi NCR").strip()
            city = (item.get("city") or "Delhi").strip()
            address = (item.get("address") or f"{locality}, {city}").strip()
            phone = (item.get("primary_phone") or "").strip() or None
            email = (item.get("email") or "").strip() or None
            ig = (item.get("instagram_handle") or "").strip().lstrip("@") or None
            pref_ch = (item.get("preferred_channel") or "whatsapp").strip().lower()
            next_act = (item.get("next_action") or "Review lead and prepare pitch").strip()
            deal_val = int(item.get("deal_value_inr") or 25000)

            default_due = datetime.now(timezone.utc) + timedelta(days=2)
            payload = LeadCreate(
                hustle_id=hustle_id,
                name=clinic_name,
                doctor_name=doc_name,
                locality=locality,
                city=city,
                address=address,
                primary_phone=phone,
                email=email,
                instagram_handle=ig,
                preferred_channel=pref_ch,
                next_action=next_act,
                next_action_due_at=default_due,
                deal_value_inr=deal_val,
                automation_enabled=True,
            )

            try:
                lead = LeadService.create_lead(db, payload)
                db.commit()
                db.refresh(lead)
                created_leads.append({
                    "lead_id": lead.id,
                    "name": lead.name,
                    "slug": lead.slug,
                    "primary_phone": lead.primary_phone,
                })
            except Exception as ex:
                db.rollback()
                skipped_leads.append({
                    "index": idx,
                    "name": clinic_name,
                    "reason": str(ex),
                })

        return {
            "ok": True,
            "total_input": len(raw_leads),
            "created_count": len(created_leads),
            "skipped_count": len(skipped_leads),
            "created": created_leads,
            "skipped": skipped_leads,
        }

    # ---------------------------------------------------------------------
    # 2. Lead Communications
    # ---------------------------------------------------------------------
    if name == "send_message":
        lead_id = int(args["lead_id"])
        text = str(args["text"])
        channel = str(args.get("channel") or "whatsapp")
        confirmed = bool(args.get("confirmed", False))

        return AgentTools.draft_or_send_message(
            db=db,
            lead_id=lead_id,
            text=text,
            channel=channel,
            confirmed=confirmed,
        )

    if name == "log_call":
        lead_id = int(args["lead_id"])
        raw_text = str(args["raw_text"])
        duration_s = int(args.get("duration_seconds") or 120)
        outcome = str(args.get("outcome") or "connected")

        return AgentTools.log_call(
            db=db,
            lead_id=lead_id,
            raw_text=raw_text,
            duration_seconds=duration_s,
            outcome=outcome,
        )

    # ---------------------------------------------------------------------
    # 3. Batch Autopilot Execution
    # ---------------------------------------------------------------------
    return None
