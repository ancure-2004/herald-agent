<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.png" />
    <img src="docs/assets/banner-light.png" alt="Herald - Local-First Outreach &amp; Multi-Agent Operations Engine" width="100%" />
  </picture>

  <h3>Discover local businesses without a website, build tailored Demo Previews, and run human-approved outreach from your terminal or cockpit.</h3>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3B82F6?style=for-the-badge" alt="MIT License" /></a>
    <a href="https://www.npmjs.com/package/herald-agent"><img src="https://img.shields.io/npm/v/herald-agent?style=for-the-badge&color=CB3837&logo=npm&logoColor=white" alt="npm herald-agent" /></a>
    <img src="https://img.shields.io/badge/python-3.12%20--%203.14-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12-3.14" />
    <img src="https://img.shields.io/badge/next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/docker-compose-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Compose" />
    <img src="https://img.shields.io/badge/MCP-v2.0.0-10B981?style=for-the-badge" alt="MCP v2.0.0" />
    <a href="https://github.com/ancure-2004/herald-agent/actions"><img src="https://img.shields.io/github/actions/workflow/status/ancure-2004/herald-agent/ci.yml?style=for-the-badge&label=CI" alt="CI" /></a>
  </p>

  <p>
    <a href="#quickstart">Quickstart</a> ·
    <a href="#why-herald--vision">Vision</a> ·
    <a href="#screenshots">Screenshots</a> ·
    <a href="#workflows">Workflows</a> ·
    <a href="#herald-cli-mcp--safety">Herald CLI &amp; MCP</a> ·
    <a href="#project-structure">Architecture</a> ·
    <a href="#contributing--license">Contributing</a>
  </p>
</div>

https://github.com/user-attachments/assets/ca37f268-ffc7-4607-a097-c49944bbde23

## What is Herald?

Herald is a **CLI-first, local-first outreach and multi-agent operations engine** that finds local businesses without websites, generates 3 tailored live demo sites + a 9:16 mobile walkthrough video, and manages human-approved WhatsApp outreach. It ships with **Herald CLI**, a **Next.js 16 Management & Cockpit UI**, **Ask & Do AI**, **Slack Socket Mode**, and an 11-tool **MCP v2.0.0** server.

---

## Why Herald & Vision

Local service businesses lose high-intent customers every day because they have no working website. Herald turns that entire prospecting-to-demo-to-outreach loop into a **local-first, deterministic, human-in-the-loop operations engine** that runs on your own machine with your own keys.

Our long-term vision ([docs/vision.md](docs/vision.md)) is a **CLI-first autonomous growth engine**:
- **CLI-first by design:** Every core operation (discovery, demo builds, recording, outbox dispatch, playbooks, and diagnostics) runs cleanly from the terminal with **Herald CLI**, paired with the `npx herald-agent` lifecycle CLI (`init`, `start`, `update`, `doctor`).
- **Proof before pitch:** Every prospect gets 3 tailored live demo themes (`/modern`, `/premium`, `/warm`) from pluggable templates (`engines/`) plus a 9:16 mobile walkthrough video before a single message is queued.
- **Human-in-the-loop safety:** Database-persisted Dry Mode, per-channel daily caps, Do-Not-Contact (DNC) guards, and 1-tap approval in the UI, Slack, or Ask & Do AI.

| Capability | What it gives you |
| --- | --- |
| **Herald CLI** | Terminal-first control over discovery runs, demo factory batches, outbox queues, and pipeline status without needing the browser open. |
| **Waterfall Discovery** | Single-flight target-seeking loop across Google Places, OpenStreetMap Overpass, and local cache with Stage 1 deterministic + Stage 2 AI verification. |
| **Demo Factory** | Generates tailored `/modern`, `/premium`, and `/warm` previews, verifies HTTP 200 routes, and records 1-by-1 Playwright 9:16 MP4 walkthroughs. |
| **Outreach & Safety** | Idempotent delivery keys (`lead_id + channel + stage`), persistent Dry Mode, daily channel limits, and instant DNC purge on opt-out. |
| **Ask & Do AI + MCP** | Natural-language CRM assistant in the UI plus an 11-tool `stdio` MCP v2.0.0 server (`backend/mcp_server.py`) for external AI agents. |

---

## Quickstart

### npx CLI Quickstart (Recommended)

Requires **Node.js 20+**. `init` auto-detects Docker or local Python/Node and writes `DRY_MODE=true` to `.env` by default:

```bash
npx herald-agent init
npx herald-agent start
npx herald-agent update
npx herald-agent doctor
```

### Docker Quickstart

```bash
git clone https://github.com/ancure-2004/herald-agent.git
cd herald-agent
cp .env.example .env
docker compose up -d --build
```

- **Frontend UI:** `http://localhost:3000`
- **Backend API:** `http://localhost:8000`
- **Demo Engine:** `http://localhost:3001`
- **Swagger Docs:** `http://localhost:8000/docs`

Pre-built container images are also published to GitHub Container Registry (GHCR) via `.github/workflows/release.yml`.

Optional SearXNG research profile:
```bash
docker compose --profile research up -d --build
```

### Local One-Command Launch

Requires **Node.js 20+** and **Python 3.12-3.14**:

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
https://github.com/user-attachments/assets/ccd70e17-02bf-438a-98c6-df64457b71b4

---

## Screenshots

Herald's Next.js 16 interface pairs a **Management CRM** (drag-and-drop Kanban with Hybrid Batches, WhatsApp-style inbox, AI reply drafting, and Call Briefs) with a **Cockpit Flight Deck** featuring live streaming automation terminals, a built-in 9:16 walkthrough video player, a `Cmd+K` Command Palette, smooth Dark/Light mode transitions, and the **Ask & Do AI** assistant.

| Management Dashboard | Cockpit Overview |
| :---: | :---: |
| ![Management Dashboard](docs/assets/screenshots/management-dashboard.jpg) | ![Cockpit Overview](docs/assets/screenshots/cockpit-overview.jpg) |

| Kanban Pipeline (Hybrid Batches) | WhatsApp Inbox & AI Replies |
| :---: | :---: |
| ![Kanban Board](docs/assets/screenshots/kanban-board.png) | ![WhatsApp Inbox](docs/assets/screenshots/whatsapp-inbox.jpg) |

| Discovery Engine | Demo Factory |
| :---: | :---: |
| ![Discovery Engine](docs/assets/screenshots/discovery-engine.jpg) | ![Demo Factory](docs/assets/screenshots/demo-factory.jpg) |

| Outreach Automation & Walkthrough | Settings (MCP & AI Providers) |
| :---: | :---: |
| ![Outreach Automation](docs/assets/screenshots/outreach-automation.jpg) | ![Settings MCP](docs/assets/screenshots/settings-mcp.jpg) |

---

## Workflows

### Autonomous Pipeline

<p align="center">
  <img src="docs/assets/pipeline-workflow.svg" alt="Herald Autonomous Pipeline" width="100%" />
</p>

Each run moves leads through a strict, single-flight pipeline: **Discovery** scrapes local businesses without websites, **Two-Stage Verification** filters out bad numbers/domains, and **Demo Factory** scaffolds 3 live themes, audits HTTP 200 routes, and records sequential 9:16 MP4 walkthroughs. Finally, **Safety Guards** enforce Dry Mode, daily caps, and DNC rules before anything reaches the **Outreach & Inbox** queue.

### Multi-Interface Architecture

<p align="center">
  <img src="docs/assets/architecture.svg" alt="Herald Multi-Interface Architecture" width="100%" />
</p>

Herald is designed around one unified **FastAPI Operations Engine** backed by SQLite, SSE live telemetry, and Playwright/FFmpeg. Whether you drive it from **Herald CLI** in your terminal, the **Next.js 16 UI** in your browser, **MCP v2.0.0** from an external coding agent, or **Slack Socket Mode** on your phone, every interface shares the exact same state and safety invariants.

---

## Herald CLI, MCP & Safety

- **`npx herald-agent` (Lifecycle CLI):** Zero-dependency npm package (`packages/herald-agent`) for `init`, `start`, `update`, and `doctor` - auto-detecting Docker or local Python/Node with `DRY_MODE=true` by default.
- **`herald` CLI (Operations Surface):** Fast terminal control over `discover`, `leads`, `demo`, `record`, `outbox`, `playbook`, `runs`, and `tracking` - backed by YAML playbooks (`playbooks/`) and pluggable templates (`engines/`).
- **MCP v2.0.0 (`backend/mcp_server.py`):** Exposes 11 structured tools (`add_lead`, `bulk_add_leads`, `send_message`, and more) over `stdio` JSON-RPC 2.0 to Antigravity, Claude Code, and Cursor.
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
├── engines/                 # Pluggable demo site template engine & recorder
├── packages/herald-agent/   # Zero-dependency npx lifecycle CLI (init/start/update/doctor)
├── playbooks/               # YAML niche playbook recipes (e.g. dental-ncr.yaml)
├── docker/                  # Backend, Frontend & Demo Engine Dockerfiles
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
