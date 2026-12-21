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
from typing import Any, Dict, List

# Ensure backend root is on sys.path and load environment variables
_BACKEND_DIR = Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

try:
    from dotenv import load_dotenv
    load_dotenv(_BACKEND_DIR / ".env", override=False)
except Exception:
    pass



TOOLS: List[Dict[str, Any]] = [
    # -------------------------------------------------------------------------
    # 1. Direct Lead Ingestion
    # -------------------------------------------------------------------------
    {
        "name": "add_lead",
        "description": "Ingest a single new lead directly into CRM with duplicate contact checks (phone/IG) and auto-slugging.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {"type": "string", "description": "Clinic or company name"},
                "doctor_name": {"type": "string", "description": "Doctor or contact person name (defaults to 'Doctor In-Charge')"},
                "locality": {"type": "string", "description": "Locality/neighborhood (e.g. 'Rohini', 'Hauz Khas')"},
                "city": {"type": "string", "description": "City (defaults to 'Delhi')"},
                "address": {"type": "string", "description": "Street address"},
                "primary_phone": {"type": "string", "description": "Primary phone number"},
                "email": {"type": "string", "description": "Contact email address"},
                "instagram_handle": {"type": "string", "description": "Instagram handle (without @)"},
                "preferred_channel": {"type": "string", "description": "Preferred channel: 'whatsapp', 'instagram', 'email' (default 'whatsapp')"},
                "next_action": {"type": "string", "description": "Mandatory next action note (default 'Review lead and prepare pitch')"},
                "deal_value_inr": {"type": "integer", "description": "Estimated deal value in INR (default 25000)"},
                "hustle_id": {"type": "integer", "description": "Hustle ID (default 1)"},
            },
            "required": ["name"],
        },
    },
    {
        "name": "bulk_add_leads",
        "description": "Bulk ingest multiple leads with deduplication, atomic database commit, and per-lead success/skip reporting.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "leads": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {"type": "string"},
                            "doctor_name": {"type": "string"},
                            "locality": {"type": "string"},
                            "city": {"type": "string"},
                            "address": {"type": "string"},
                            "primary_phone": {"type": "string"},
                            "email": {"type": "string"},
                            "instagram_handle": {"type": "string"},
                            "preferred_channel": {"type": "string"},
                            "next_action": {"type": "string"},
                            "deal_value_inr": {"type": "integer"},
                        },
                        "required": ["name"],
                    },
                    "description": "List of lead objects to ingest",
                },
                "hustle_id": {"type": "integer", "description": "Hustle ID (default 1)"},
            },
            "required": ["leads"],
        },
    },

    # -------------------------------------------------------------------------
    # 2. Lead Communications
    # -------------------------------------------------------------------------
    {
        "name": "send_message",
        "description": "Draft or send an external outreach message with explicit safety check (requires confirmed=True to transmit).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "lead_id": {"type": "integer", "description": "Target lead database ID"},
                "text": {"type": "string", "description": "Message body to send"},
                "channel": {"type": "string", "description": "Channel: 'whatsapp', 'instagram', or 'email' (default 'whatsapp')"},
                "confirmed": {"type": "boolean", "description": "Safety gate: False returns pending confirmation draft, True sends immediately (default False)"},
            },
            "required": ["lead_id", "text"],
        },
    },
    {
        "name": "log_call",
        "description": "Log a completed call note for a lead, automatically generating structured summaries and next steps.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "lead_id": {"type": "integer", "description": "Database ID of the lead"},
                "raw_text": {"type": "string", "description": "Call notes / transcript or summary of conversation"},
                "duration_seconds": {"type": "integer", "description": "Call duration in seconds (default 120)"},
                "outcome": {"type": "string", "description": "Outcome: 'connected', 'busy', 'no_answer', 'voicemail', 'completed' (default 'connected')"},
            },
            "required": ["lead_id", "raw_text"],
        },
    },

    # -------------------------------------------------------------------------
    # 3. Batch Autopilot Execution
    # -------------------------------------------------------------------------
    {
        "name": "run_discovery",
        "description": "Run lead discovery waterfall (Google Places -> Serper -> Brave -> Playwright) with locality/query targeting and stop_after stages.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "locality": {"type": "string", "description": "Target locality, preset zone, or search query (e.g. 'Rohini', 'Hauz Khas', 'Gurugram')"},
                "limit": {"type": "integer", "description": "Target count of new verified leads to discover (default 2)"},
                "stop_after": {"type": "string", "description": "Optional stage to stop after ('discovery', 'enrichment', 'build')"},
                "hustle_id": {"type": "integer", "description": "Hustle ID (default 1)"},
            },
        },
    },
    {
        "name": "run_demo_factory",
        "description": "Trigger the Autopilot Demo Factory to scaffold websites, validate gates, and record Playwright demo videos for staged leads.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "batch_id": {"type": "string", "description": "Optional batch identifier (e.g. 'BATCH-01'); defaults to active batch"},
                "batch_size": {"type": "integer", "description": "Number of leads to process in batch (default 5, max 30)"},
                "testing_mode": {"type": "boolean", "description": "Run in fast mock/testing mode without real Playwright recording (default False)"},
                "hustle_id": {"type": "integer", "description": "Hustle ID (default 1)"},
            },
        },
    },
    {
        "name": "run_batch_outreach",
        "description": "Execute batch outreach across WhatsApp, Instagram, or Email with dry_run safety verification.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "channel": {"type": "string", "description": "Channel: 'whatsapp', 'instagram', or 'email' (default 'whatsapp')"},
                "batch_id": {"type": "string", "description": "Optional batch ID; defaults to active outreach batch"},
                "dry_run": {"type": "boolean", "description": "True for dry-run simulation and preview, False for live sending (default True)"},
                "clinic_id": {"type": "integer", "description": "Optional single lead ID to target specifically"},
                "hustle_id": {"type": "integer", "description": "Hustle ID (default 1)"},
            },
        },
    },

    # -------------------------------------------------------------------------
    # 4. Read & History Tools
    # -------------------------------------------------------------------------
    {
        "name": "list_leads",
        "description": "List CRM leads with stage_id, locality, or text search filters ordered by intent and fit scores.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "stage_id": {"type": "integer", "description": "Optional stage_id filter"},
                "locality": {"type": "string", "description": "Optional locality filter"},
                "search": {"type": "string", "description": "Substring filter on clinic name, doctor, or locality"},
                "limit": {"type": "integer", "description": "Maximum leads to return (default 20)"},
                "hustle_id": {"type": "integer", "description": "Hustle ID (default 1)"},
            },
        },
    },
    {
        "name": "get_lead_dossier",
        "description": "Retrieve comprehensive lead details including verified facts, packages, commitments, and demo URLs.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "lead_id": {"type": "integer", "description": "Database ID of the lead"},
            },
            "required": ["lead_id"],
        },
    },
    {
        "name": "move_lead_stage",
        "description": "Move a lead to a new Kanban stage with strict SSOT stage/status syncing and optional next action update.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "lead_id": {"type": "integer", "description": "Database ID of the lead"},
                "stage_id": {"type": "integer", "description": "Target stage ID"},
                "next_action": {"type": "string", "description": "Optional updated next action note"},
            },
            "required": ["lead_id", "stage_id"],
        },
    },
    {
        "name": "get_lead_activity",
        "description": "Retrieve full activity timeline and audit log for a lead: past call logs, message history, tracking events, and terminal logs.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "lead_id": {"type": "integer", "description": "Database ID of the lead"},
                "limit": {"type": "integer", "description": "Maximum records to return per activity stream (default 25)"},
            },
            "required": ["lead_id"],
        },
    },
]


