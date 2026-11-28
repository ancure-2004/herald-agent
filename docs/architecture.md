# Project Architecture Overview

Herald is an autonomous Multi-Agent Operations Engine combining an executive command center, automated client acquisition factory, live template demo engines, and native Model Context Protocol (MCP v2.0.0) agent coordination.

- **Backend (`backend/`)**:
  - Python 3.12+ / FastAPI / SQLAlchemy ORM / SQLite (`personal_os.db`) or PostgreSQL.
  - Layered architecture: `app/api/` (routers), `app/controllers/` (business logic), `app/services/` (pipeline, RAG, AI, messaging), `app/autopilot/` (waterfall discovery, verification, and recording).
  - MCP Server: `backend/mcp_server.py` exposing 11 native tools with single-flight DB lock (`runs` table).
- **Frontend (`frontend/`)**:
  - Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Lucide icons.
  - Single-viewport fixed shell (`h-full w-full overflow-hidden`), high-density Obsidian Flight Deck theme.
  - Real-time Server-Sent Events (SSE) telemetry, Command Palette (`⌘K`), unified CRM context.
- **Engines (`engines/`)**:
  - `engines/dental-clinic-engine`: Next.js 3-design demo engine (`Modern`, `Premium`, `Warm`).
  - `engines/dental-batch-recorder`: Sequential 1-by-1 Playwright walkthrough recorder.
- **Unified Tests (`tests/`)**:
  - `tests/backend/`: Backend unit, integration, and service tests.
  - `tests/e2e/`: 4-tier independent opaque-box E2E test suite (72 scenarios).
  - `tests/ui_pass/`: UI accessibility, design token audits, and automated probe scripts.
