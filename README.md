<div align="center">
  <h1>Herald</h1>
  <h3>Local-First Outreach & Multi-Agent Operations Engine</h3>

  <p>
    Discover local businesses without a working website, build tailored <strong>Demo Build</strong> previews with automated 9:16 mobile walkthroughs, and run human-approved outreach with native <strong>CLI</strong>, <strong>Ask & Do AI</strong>, <strong>Slack</strong>, and <strong>MCP v2.0.0</strong> support.
  </p>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3B82F6?style=for-the-badge" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/python-3.14-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.14" />
    <img src="https://img.shields.io/badge/next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/docker-compose-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Compose" />
    <img src="https://img.shields.io/badge/MCP-v2.0.0-10B981?style=for-the-badge" alt="MCP v2.0.0" />
    <a href="https://github.com/ancure-2004/herald-agent/actions"><img src="https://img.shields.io/github/actions/workflow/status/ancure-2004/herald-agent/ci.yml?style=for-the-badge&label=CI" alt="CI" /></a>
  </p>

  <p>
    <a href="#quick-setup">Quick Setup</a> ·
    <a href="#why-herald--vision">Vision</a> ·
    <a href="#screenshots">Screenshots</a> ·
    <a href="#how-it-works">Workflows</a> ·
    <a href="#herald-cli-mcp--safety">CLI & MCP</a> ·
    <a href="#project-structure">Architecture</a> ·
    <a href="#contributing--license">Contributing</a>
  </p>
</div>

<!-- Paste Product Launch Demo Video URL here (GitHub drag-and-drop asset link) -->
> **Product Launch Demo:** *Video coming soon - paste GitHub release/launch video link here.*

---

## Why Herald & Vision

Local service businesses lose high-intent customers every day because they have no working website. Herald turns that entire prospecting-to-demo-to-outreach loop into a **local-first, deterministic, human-in-the-loop operations engine** that runs on your own machine with your own keys.

Our long-term vision ([docs/vision.md](docs/vision.md)) is a **zero-lock-in autonomous growth cockpit**:
- **Local-first by default:** SQLite persistence, local Playwright + FFmpeg video rendering, and BYOK / local CLI AI (`agy`, Gemini, Groq) with zero mandatory cloud SaaS.
- **Proof before pitch:** Every prospect gets 3 tailored live demo themes + a 9:16 mobile walkthrough video before a single message is queued.
- **Human-in-the-loop safety:** Database-persisted Dry Mode, per-channel daily caps, Do-Not-Contact (DNC) guards, and 1-tap approval in the UI, Slack, or Ask & Do AI.

| Capability | What it gives you |
| --- | --- |
| **Waterfall Discovery** | Single-flight target-seeking loop across Google Places, OpenStreetMap Overpass, and local cache with Stage 1 deterministic + Stage 2 AI verification. |
| **Demo Factory** | Generates tailored `/modern`, `/premium`, and `/warm` previews, verifies HTTP 200 routes, and records 1-by-1 Playwright 9:16 MP4 walkthroughs. |
| **Outreach & Safety** | Idempotent delivery keys (`lead_id + channel + stage`), persistent Dry Mode, daily channel limits, and instant DNC purge on opt-out. |
| **Ask & Do AI + MCP** | Natural-language CRM assistant in the UI plus an 11-tool `stdio` MCP v2.0.0 server (`backend/mcp_server.py`) for external AI agents. |

---

## Quick Setup

### Option 1: Docker Compose (Recommended)

```bash
git clone https://github.com/ancure-2004/herald-agent.git
cd herald-agent
cp .env.example .env
docker compose up -d --build
```

- **Frontend UI:** `http://localhost:3000`
- **Backend API:** `http://localhost:8000`
- **Swagger Docs:** `http://localhost:8000/docs`

Optional SearXNG research profile:
```bash
docker compose --profile research up -d --build
```

### Option 2: Local One-Command Launch

Requires **Node.js 20+** and **Python 3.14** (or 3.12+):

```bash
git clone https://github.com/ancure-2004/herald-agent.git
cd herald-agent
chmod +x start.sh
./start.sh
```

<details>
<summary>Manual local setup (separate terminals)</summary>

```bash
# 1. Backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# 2. Frontend (in a second terminal)
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

</details>

---

## Full End-to-End Walkthrough

<!-- Paste Full Walkthrough Video URL here (GitHub drag-and-drop asset link) -->
> **Full App Walkthrough:** *Video coming soon - paste full end-to-end walkthrough link here.*

---

## Screenshots

| View | Preview |
| --- | --- |
| **Management Dashboard** | ![Management Dashboard](docs/assets/screenshots/management-dashboard.jpg) |
| **Cockpit Overview** | ![Cockpit Overview](docs/assets/screenshots/cockpit-overview.jpg) |
| **Kanban Pipeline (Hybrid Batches)** | ![Kanban Board](docs/assets/screenshots/kanban-board.png) |
| **WhatsApp Inbox & AI Replies** | ![WhatsApp Inbox](docs/assets/screenshots/whatsapp-inbox.jpg) |
| **Discovery Engine** | ![Discovery Engine](docs/assets/screenshots/discovery-engine.jpg) |
| **Demo Factory** | ![Demo Factory](docs/assets/screenshots/demo-factory.jpg) |
| **Outreach Automation & Walkthrough** | ![Outreach Automation](docs/assets/screenshots/outreach-automation.jpg) |
| **Settings (MCP & AI Providers)** | ![Settings MCP](docs/assets/screenshots/settings-mcp.jpg) |

---

## How It Works

### Autonomous Pipeline

```mermaid
flowchart LR
  D["1. Discovery Engine<br/>(Google Places / OSM)"] --> V["2. Two-Stage Verification<br/>(Deterministic + AI)"]
  V --> F["3. Demo Factory<br/>(3 Themes + HTTP 200 Audit)"]
  F --> R["4. Playwright 9:16<br/>(MP4 Walkthrough)"]
  R --> G["5. Safety Guards<br/>(Dry Mode + Daily Caps + DNC)"]
  G --> O["6. Outreach & Inbox<br/>(WhatsApp + AI Replies + Calls)"]
```

### Multi-Interface Architecture

```mermaid
flowchart TB
  UI["Next.js 16 UI<br/>(Management + Cockpit + Ask & Do AI)"] --> API["FastAPI Backend<br/>(SQLite + SSE Telemetry)"]
  CLI["Herald CLI"] --> API
  MCP["MCP v2.0.0 Server<br/>(11 Tools via stdio)"] --> API
  SLACK["Slack Socket Mode<br/>(1-Tap Approvals)"] --> API
```

---

## Herald CLI, MCP & Safety

- **Herald CLI:** Drive discovery runs, demo builds, and outbox queues directly from the terminal.
- **MCP v2.0.0 (`backend/mcp_server.py`):** Exposes 11 structured tools (`add_lead`, `bulk_add_leads`, `send_message`, and more) to Antigravity, Claude Code, and Cursor.
- **Safety Invariants (`backend/app/safety.py`):**
  - Cross-process single-flight lock on `runs` (concurrent triggers return `409 Conflict`).
  - Database-persisted **Dry Mode** survives restarts so live messages never fire accidentally.
  - **DNC Guard** immediately sets `do_not_contact = True` and purges pending outbox items on opt-out.

---

## Project Structure

```text
herald-agent/
├── backend/
│   ├── app/
│   │   ├── api/             # REST routers & SSE telemetry
│   │   ├── autopilot/       # Discovery, verification & Playwright recording
│   │   ├── controllers/     # Business logic controllers
│   │   ├── models/          # SQLAlchemy entities
│   │   ├── repositories/    # Data access layer
│   │   ├── schemas/         # Pydantic validation schemas
│   │   ├── services/        # Pipeline, RAG, AI providers & safety
│   │   └── safety.py        # Daily limits, DNC guard & invariants
│   └── mcp_server.py        # MCP v2.0.0 stdio server
├── frontend/
│   └── src/
│       ├── app/             # Next.js App Router views
│       ├── components/      # Shared UI & modals
│       └── features/        # Management, Cockpit, Inbox & Settings
├── engines/                 # Next.js demo site template engine
├── docker/                  # Backend & Frontend Dockerfiles
├── docs/                    # Architecture, guides & vision
├── tests/                   # Backend, E2E & UI verification suites
├── docker-compose.yml       # Full-stack local container setup
└── start.sh                 # One-command local launcher
```

---

## Contributing & License

- **Contributing:** Read [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, lint/typecheck rules, and PR guidelines.
- **Quickstart & Vision:** See [docs/guides/quickstart.md](docs/guides/quickstart.md) and [docs/vision.md](docs/vision.md).
- **Community & Security:** Follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and report vulnerabilities via [SECURITY.md](SECURITY.md).
- **License:** Licensed under the [MIT License](LICENSE).
