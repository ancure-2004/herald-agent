# ruff: noqa: E402
#!/usr/bin/env python3
"""
Herald - Multi-Agent Operations Engine - Model Context Protocol (MCP) Server
Protocol Version: 2024-11-05 (JSON-RPC 2.0 over stdio)

Exposes production CRM intelligence, direct lead ingestion, lead communications,
batch autopilot execution, and full read/audit trails cleanly mapped to
FastAPI backend single-source-of-truth (SSOT) services.
"""

import json
import sys
import traceback
from pathlib import Path
from typing import Any, Dict, Optional

# Ensure backend root is on sys.path and load environment variables
_BACKEND_DIR = Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

try:
    from dotenv import load_dotenv
    load_dotenv(_BACKEND_DIR / ".env", override=False)
except Exception:
    pass

from app.database import SessionLocal
from mcp_handlers_ops import handle_ops_tool
from mcp_handlers_write import handle_write_tool
from mcp_tools import TOOLS


def execute_tool(name: str, args: Dict[str, Any]) -> Dict[str, Any]:
    db = SessionLocal()
    try:
        hustle_id = int(args.get("hustle_id", 1))
        res = handle_write_tool(name, args, db, hustle_id)
        if res is not None:
            return res
        return handle_ops_tool(name, args, db, hustle_id) or {"error": f"Unknown tool: {name}"}
    finally:
        db.close()


def handle_request(req: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    method = req.get("method")
    req_id = req.get("id")

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "herald-mcp", "version": "2.0.0"},
            },
        }
    if method == "notifications/initialized":
        return None
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        params = req.get("params") or {}
        tool_name = params.get("name", "")
        tool_args = params.get("arguments") or {}
        try:
            payload = execute_tool(tool_name, tool_args)
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(payload, indent=2, default=str)}],
                    "isError": False if not (isinstance(payload, dict) and "error" in payload) else True,
                },
            }
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": f"Error: {exc}\n{traceback.format_exc()}"}],
                    "isError": True,
                },
            }

    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


def main() -> None:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            resp = handle_request(req)
            if resp is not None:
                sys.stdout.write(json.dumps(resp) + "\n")
                sys.stdout.flush()
        except Exception as exc:
            err = {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": f"Parse error: {exc}"},
            }
            sys.stdout.write(json.dumps(err) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
