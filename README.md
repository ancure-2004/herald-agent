```
 _   _ _____ ____      _    _     ____
| | | | ____|  _ \    / \  | |   |  _ \
| |_| |  _| | |_) |  / _ \ | |   | | | |
|  _  | |___|  _ <  / ___ \| |___| |_| |
|_| |_|_____|_| \_\/_/   \_\_____|____/
```

# Herald - Local-First Outreach & Multi-Agent Operations Engine

> **Everything, handled automatically.**
> Herald discovers local businesses without a working website, builds tailored **Demo Build** previews, and manages human-approved outreach with native CLI, Slack, and Model Context Protocol (MCP) support.

- [Quickstart Guide](docs/guides/quickstart.md)
- [Long-Term Vision](docs/vision.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [License](LICENSE)

---

## Demo Video

> **Placeholder:** A 2-minute walkthrough demo video showing a full **Discovery Run**, **Demo Build** generation, and **Outbox** approval flow is coming soon.

---

## Screenshots

> Screenshot assets are captured during UI verification passes (`tests/ui_pass/screens/`). Add or update images in `tests/ui_pass/screens/` and link them here:

| View | Preview |
| :--- | :--- |
| Executive Dashboard | `tests/ui_pass/screens/dashboard.png` *(coming soon)* |
| Discovery Console | `tests/ui_pass/screens/discovery.png` *(coming soon)* |
| Demo Factory & Walkthrough | `tests/ui_pass/screens/demo-factory.png` *(coming soon)* |
| Outreach Outbox | `tests/ui_pass/screens/outbox.png` *(coming soon)* |

---

## Key Workflows

### 1. Discovery (`Discovery Run`)
- Single-flight **Target-Seeking Loop** searches target localities and categories across waterfall providers (Google Places, OpenStreetMap Overpass, local cache).
- **Stage 1 Verification** performs deterministic, zero-AI checks on category, locality, WhatsApp-capable mobile number, and website reachability.
- **Stage 2 AI Verification** resolves ambiguous **Lead**s into either **Verified Ready** or **Rejected**, leaving zero human quarantine.
- Protected by a cross-process lock on the `runs` table (concurrent triggers receive HTTP `409 Conflict`).

### 2. Demo Build
- Generates tailored website preview templates for **Verified Ready** **Lead**s.
- Records sequential (1-by-1) mobile walkthrough videos with Playwright and FFmpeg so assets stay glitch-free.
- Preview across mobile, tablet, and desktop viewport shells in the UI.

### 3. Outreach (`Outbox`)
- Database-persisted **Dry Mode** prevents accidental live sends even across restarts.
- Daily channel limits enforced for WhatsApp, Instagram, and Email (`backend/app/safety.py`).
- **Do-Not-Contact (DNC)** guard immediately flips `do_not_contact = True` and purges pending **Outbox** items on stop/opt-out intent.
- Idempotent delivery keys (`lead_id + channel + stage_or_step`) prevent duplicate messages.

### 4. CLI, Slack & MCP
- **CLI**: Drive discovery, demo builds, and outreach queues directly from the terminal.
- **Slack Notification Channel**: Pluggable Socket Mode integration sends outreach approval requests and reply alerts for 1-tap human-in-the-loop control.
- **MCP v2.0.0 Server** (`backend/mcp_server.py`): Exposes 11 tools to external AI agents (Claude Desktop, Cursor, AGY) for managing **Lead**s, drafting outreach, and triggering runs.

---

## Project Structure

```
herald-agent/
├── backend/
│   ├── app/
│   │   ├── api/             # REST API routers & endpoint definitions
│   │   ├── autopilot/       # Discovery, verification, and recording engines
│   │   ├── controllers/     # Business logic controllers
│   │   ├── models/          # SQLAlchemy database entities
│   │   ├── repositories/    # Data access layer
│   │   ├── schemas/         # Pydantic validation schemas
│   │   ├── services/        # Pipeline, RAG, agent tools, and safety services
│   │   └── safety.py        # Daily limits, DNC guard, and safety invariants
│   ├── tests/               # Backend unit & integration tests
│   └── mcp_server.py        # Model Context Protocol (MCP v2.0.0) server
├── frontend/
│   ├── src/
│   │   ├── app/             # Next.js App Router layout & views
│   │   ├── components/      # Reusable UI components & modals
│   │   ├── context/         # State & real-time telemetry providers
│   │   └── features/        # Dashboard, Discovery, Inbox, and Settings views
│   ├── package.json
│   └── tailwind.config.ts
├── docs/
│   ├── adr/                 # Architecture Decision Records
│   ├── guides/              # Quickstart, backend, and frontend guides
│   ├── specs/               # Epic & feature specifications
│   └── vision.md            # Long-term Herald Agent roadmap
├── tests/                   # Unified backend, E2E, and UI test suites
├── start.sh                 # One-command backend + frontend launcher
├── CODE_OF_CONDUCT.md       # Contributor Covenant Code of Conduct
├── SECURITY.md              # Vulnerability reporting policy
├── LICENSE                  # MIT License
└── README.md
```

---

## Quickstart

See the full step-by-step guide in [docs/guides/quickstart.md](docs/guides/quickstart.md).

### Prerequisites
- Node.js 18+ (Node 20+ recommended)
- Python 3.10+ (Python 3.12+ recommended)

### One-Command Launch
```bash
git clone https://github.com/ancure-2004/herald-agent.git
cd herald-agent
chmod +x start.sh
./start.sh
```

- **Frontend Application**: `http://localhost:3000`
- **Backend API**: `http://localhost:8000`
- **Interactive API Docs (Swagger)**: `http://localhost:8000/docs`

### Docker Quickstart
Run the full backend and frontend stack in one command with Docker Compose:
```bash
git clone https://github.com/ancure-2004/herald-agent.git
cd herald-agent
cp .env.example .env
docker compose up -d --build
```

To also start the optional SearXNG research service:
```bash
docker compose --profile research up -d --build
```

Stop and clean up containers:
```bash
docker compose down
```

- **Frontend Application**: `http://localhost:3000`
- **Backend API**: `http://localhost:8000`
- **Interactive API Docs (Swagger)**: `http://localhost:8000/docs`

### Manual Setup
```bash
# Backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Frontend (in a second terminal)
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

---

## Testing & Quality

```bash
# Backend test suite
cd backend && .venv/bin/python3 -m pytest -v

# Frontend typecheck
cd frontend && npx tsc --noEmit
```

---

## Community & License

- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- Licensed under the [MIT License](LICENSE).
