# Herald Quickstart Guide

Get Herald running locally in a few minutes with safe **Dry Mode** enabled by default.

---

## Prerequisites

- **Python**: 3.10+ (3.12+ recommended)
- **Node.js**: 18+ (20+ recommended) and `npm`
- **Git**

Optional (for full **Demo Build** walkthrough recording and live integrations):
- Playwright & FFmpeg
- Slack app credentials (for the Socket Mode **Notification Channel**)
- Google Places API key (Overpass OpenStreetMap works without a key)

---

## 1. Clone and Install

```bash
git clone https://github.com/ancure-2004/herald-agent.git
cd herald-agent
```

### Option A: Automated Setup

If you are using the repository verification environment:

```bash
./setup
```

### Option B: Manual Backend & Frontend Install

#### Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e ".[dev]"
```

#### Frontend
```bash
cd frontend
npm install
```

---

## 2. Environment Setup

Copy the example environment files for both services:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Review `backend/.env` and configure any optional provider keys:
- `DATABASE_URL` - defaults to local SQLite for development.
- Keep **Dry Mode** enabled while testing so **Outbox** dispatches are simulated locally.

For detailed backend and frontend environment variables, see:
- [docs/guides/backend-environment.md](backend-environment.md)
- [docs/guides/frontend-environment.md](frontend-environment.md)

---

## 3. First Run

Start both backend and frontend with the root launcher:

```bash
chmod +x start.sh
./start.sh
```

Or run each service in its own terminal:

```bash
# Terminal 1: Backend API
cd backend
source .venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2: Frontend UI
cd frontend
npm run dev
```

Open:
- **Frontend UI**: `http://localhost:3000`
- **Backend API**: `http://localhost:8000`
- **Swagger API Docs**: `http://localhost:8000/docs`

---

## 4. Next Steps

- Create a **Hustle** workspace and run a small **Discovery Run** in **Dry Mode**.
- Inspect **Verified Ready** and **Rejected** **Lead**s in the dashboard.
- Generate a **Demo Build** preview and review pending items in the **Outbox**.
- Explore the backend guide in [docs/guides/backend-development.md](backend-development.md).
