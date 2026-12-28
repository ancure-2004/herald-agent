# Single Workflow Entrypoint for UI and CLI

Previously, FastAPI `/api/v1/autopilot/*` routes and `herald-cli` ran separate workflow implementations, so a run started in the CLI could collide with a run started in the UI and would not stream live status or logs to the open dashboard. We decided to extract one shared `backend/app/services/workflow_runner.py` guarded by a cross-process single-flight lock on the `runs` table: the UI always calls this runner via FastAPI, and `herald-cli` forwards to the running `:8000` backend when reachable (for immediate SSE live sync) and falls back to the exact same local `workflow_runner.py` when the server is offline.

## Considered Options

- **HTTP-only CLI (require backend always running):** Rejected because `herald-cli` must remain local-first and usable when the UI/API server is stopped.
- **Separate CLI handlers + best-effort event pings:** Rejected because it leaves UI and CLI free to run duplicate workflows concurrently.
