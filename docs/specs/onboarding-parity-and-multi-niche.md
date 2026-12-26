# Onboarding Parity, `npx` Lifecycle CLI, and Multi-Niche Playbooks

## Problem Statement

A developer who visits `https://heraldagent.vercel.app/` and clones `herald-agent` today hits immediate onboarding failures and claim-vs-code gaps:
- `backend/pyproject.toml` pins `requires-python = "==3.14.*"`, while docs state `Python 3.12+`.
- `./start.sh` force-kills ports `8000`, `3000`, and `3001` without asking, never runs `npm install` when `node_modules` is missing, does not disable Next.js telemetry, and prints `"Herald Engine is running"` even when child processes crash on boot.
- `docker/backend.Dockerfile` omits `mcp_handlers_ops.py`, `mcp_handlers_write.py`, and `mcp_tools.py`, causing `ModuleNotFoundError` when running `backend/mcp_server.py` inside Docker.
- `docker-compose.yml` omits the Demo Engine service (`port 3001`) and passes Telegram env vars instead of Slack tokens (`SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`, `SLACK_CHANNEL_ID`).
- `herald discover run` and `herald demo build` in `backend/app/cli.py` only insert `status="queued"` rows without executing the underlying services.
- Discovery hardcodes `"dental clinic in {locality}, Delhi NCR, India"`, and there is no YAML playbook loader or generic non-dental demo fallback template yet.
- 4 backend tests failed in a fresh-clone `pytest` run (397 passed, 4 failed).
- There is no CI workflow that tests real-user fresh-clone onboarding or checks website-to-repo parity.

## Solution

Deliver the fix and launch roadmap in two pre-launch waves tied to the milestones in `business/herald/STATE.md` (**2026-12-28 X launch** and **2027-01-05 `npx` CLI + landing page launch**):
- **Wave 1 (Before 2026-12-28 X Launch):** Fresh-clone onboarding fixes, real CLI execution, green backend test suite, and a new **Real-User Onboarding & Website-Parity CI** (`.github/workflows/onboarding-e2e.yml`).
- **Wave 2 (Before 2027-01-05 Launch):** 4-section Playbook YAML schema (`playbooks/*.yaml`), `--playbook` / `--query` / `--city` overrides, a pluggable template folder interface with a `generic-local` fallback demo template, and a thin lifecycle npm CLI (`npx herald-agent` with `init`, `start`, `update`, `doctor`).

Post-Jan 5 work is sequenced explicitly out of scope below (Phase A: Multi-Hustle + OpenBot-style Agent-Native UI overhaul; Phase B: Downloadable Template Gallery + BYO-AI Template Builder).

## User Stories

1. As a new open-source developer on Python 3.12, 3.13, or 3.14, I want manual installation to succeed cleanly without version mismatches.
2. As a developer running `./start.sh` on a fresh clone, I want missing `node_modules` installed automatically, telemetry disabled, busy ports confirmed before killing, and clear non-zero exit failures if any service crashes.
3. As a Docker user, I want `docker compose up -d --build` to boot Backend (`8000`), Frontend (`3000`), Demo Engine (`3001`), Slack env wiring, and a working 11-tool MCP stdio server out of the box.
4. As an operator or AI agent, I want `herald discover run` and `herald demo build` to actually run the pipeline (respecting the Single-Flight Run Lock and `DRY MODE` by default) instead of leaving orphaned `"queued"` rows.
5. As a maintainer, I want CI to walk through Herald like a real new user on every PR and verify that `https://heraldagent.vercel.app/` never drifts from what the repo actually ships.
6. As a user targeting a non-dental niche, I want to pass a Playbook YAML file (`--playbook <path>`) or `--query` / `--city` overrides and generate a clean local-business demo site without editing Python code.
7. As a user installing or updating Herald via npm, I want `npx herald-agent init`, `start`, `update`, and `doctor` to handle setup, daily runs, safe updates, and health checks in one tool.

## Implementation Decisions

### Wave 1 - Fresh-Clone Onboarding, CLI Truth & Onboarding CI (Before 2026-12-28)

1. **Python Compatibility (`>=3.12,<3.15`):**
   - Update `requires-python` in `backend/pyproject.toml` from `==3.14.*` to `>=3.12,<3.15`.
   - Test both Python `3.12` and `3.14` in CI matrix.

2. **`./start.sh` Reliability & Port Safety:**
   - Auto-run `npm install` in `frontend/` and `engines/dental-clinic-engine/` whenever `node_modules` is missing.
   - Export `NEXT_TELEMETRY_DISABLED=1` before launching Next.js processes.
   - Check whether ports `8000`, `3000`, and `3001` are occupied before killing: print the owning PID/process and prompt `[y/N]` interactively, or require `--force` in non-interactive/CI mode.
   - Monitor child PIDs on startup and exit non-zero loudly if Backend, Frontend, or Demo Engine crashes instead of printing `"Herald Engine is running"`.

3. **Docker Compose & MCP Packaging:**
   - Copy `backend/mcp_handlers_ops.py`, `backend/mcp_handlers_write.py`, and `backend/mcp_tools.py` into `docker/backend.Dockerfile` so `python mcp_server.py` works inside Docker with zero `ModuleNotFoundError`.
   - Add a `demo-engine` service (`docker/engine.Dockerfile`, port `3001`) to `docker-compose.yml`, wiring internal `DEMO_ENGINE_BASE_URL` cleanly (`http://demo-engine:3001` inside Compose, `http://localhost:3001` for host previews).
   - Pass `SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`, `SLACK_CHANNEL_ID`, and `NEXT_TELEMETRY_DISABLED=1` through `docker-compose.yml` and `.env.example`.

4. **Real CLI Execution (`backend/app/cli.py`):**
   - Wire `herald discover run` to execute the real `DiscoveryEngine` synchronously rather than only inserting a `RunLog(status="queued")` row.
   - Wire `herald demo build` to execute the real `DemoBuilder` synchronously rather than only inserting a `Package(status="queued")` row.
   - Preserve the Single-Flight Run Lock (exit non-zero with `conflict` when a run is already active), default to `DRY MODE` safety rules, and emit structured `--json` output.

5. **Backend Test Health:**
   - Diagnose and fix the 4 failing backend tests observed in the fresh-clone audit so `pytest` passes 100%.

6. **Real-User Onboarding & Website-Parity CI (`.github/workflows/onboarding-e2e.yml`):**
   - Trigger on pull requests to `main` and a nightly schedule.
   - **Fresh-Clone Onboarding Job** (clean `ubuntu-latest`, Python `3.12` + Node `22`):
     - Boots `./start.sh` on a clean checkout with no pre-installed `node_modules` or `.venv` and verifies Backend (`8000`), Frontend (`3000`), and Demo Engine (`3001`) become healthy.
     - Boots `docker compose up -d --build`, verifies Backend + Frontend + Demo Engine health, verifies `NEXT_TELEMETRY_DISABLED=1`, verifies Slack env vars pass through, and runs an MCP stdio smoke check (`initialize` + `tools/list` returning 11 tools).
     - Runs CLI smoke commands (`herald discover run`, `herald leads import`, `herald outbox stage-batch`) in `DRY MODE` against local fixtures.
   - **Website-to-Repo Parity Job:**
     - Fetches `https://heraldagent.vercel.app/` and `/docs`, extracts advertised CLI commands, Python version requirement, MCP tool count, and quickstart commands, and verifies every claim against the repository.
     - Uses a time-boxed `.github/parity-allowlist.json` expiring `2027-01-05` strictly for Wave 2 multi-niche / YAML playbook items until Wave 2 merges.

### Wave 2 - Multi-Niche Playbooks & `npx` Lifecycle CLI (Before 2027-01-05)

1. **Playbook YAML Schema (`playbooks/*.yaml`):**
   - 4-section YAML recipe representing one Hustle / niche:
     - `discovery`: default query template, city/localities, filters
     - `demo`: engine type (`dental` vs `generic-local`), accent palette, service highlights
     - `outreach`: default channel, draft templates, follow-up cadence
     - `safety`: daily caps + `dry_mode: true` default
   - Ship `playbooks/dental-ncr.yaml` as the built-in default so the existing dental pipeline continues with zero breaking changes.
   - Add `--playbook <path>`, `--query`, and `--city` CLI overrides to remove the hardcoded `"dental clinic in {locality}, Delhi NCR, India"` query in discovery runners.

2. **Pluggable Template Interface & `generic-local` Fallback:**
   - Define a clean local template folder interface inside the Demo Engine so templates are pluggable rather than hardcoded to dental clinics.
   - Add 1 clean `generic-local` fallback demo template so non-dental niches (e.g., gyms, law firms, salons) generate real, responsive preview sites.

3. **Thin Lifecycle `npx herald-agent` CLI:**
   - Build a lightweight npm package (`npx herald-agent`) instead of bundling Python/Playwright/FFmpeg inside npm.
   - Subcommands:
     - `init`: checks prerequisites (Docker or Python `>=3.12` + Node `22`), clones/scaffolds the workspace, generates `.env` interactively (`DRY MODE` on by default), and launches Herald.
     - `start`: detects the existing install and boots Herald without re-cloning.
     - `update`: runs `git pull --ff-only`, updates Python/Node deps (or rebuilds Docker), applies DB migrations safely, and restarts.
     - `doctor`: checks ports, Python/Node versions, `.env` keys, and MCP server health.

## Testing Decisions

- **Python matrix seam:** Run backend install and `pytest` on both Python `3.12` and `3.14`.
- **Fresh-clone script seam:** Test `./start.sh` from a clean checkout with no `node_modules` or `.venv`; also test busy-port refusal without `--force` and non-zero exit when a child crashes.
- **Docker + MCP seam:** Run `docker compose up -d --build` and invoke `backend/mcp_server.py` over stdio (`initialize` + `tools/list` asserting 11 tools).
- **CLI execution seam:** Invoke `herald discover run` and `herald demo build` in `DRY MODE` against an isolated SQLite DB and verify real service execution (not orphaned `"queued"` rows) plus Single-Flight Run Lock conflict handling.
- **Website-to-Repo parity seam:** Parse live `https://heraldagent.vercel.app/` and `/docs` in CI and assert every non-allowlisted claim matches the repo.

## Out of Scope / Post-Jan 5 Roadmap

Explicitly deferred beyond Wave 1 and Wave 2, sequenced in order:
1. **Phase A (v0.2 - Multi-Hustle Operations + Agent-Native UI Overhaul):** Support multiple concurrent Hustles per operator and redesign the UI for multi-hustle switching plus OpenBot-style multi-agent conversation/activity views while keeping backend scripts deterministic.
2. **Phase B (v0.3 - Downloadable Template Gallery + BYO-AI Template Builder):** Keep core installs lean and allow users to pull niche packs on demand (`herald template add <niche>`, Canva/`shadcn`-style) and generate custom templates locally using their own AI key backed by Herald's design guardrails and self-check.

## Further Notes

- Related ADR: `docs/adr/0005-onboarding-parity-npx-and-playbooks.md`.
- Milestones tracked in Guildhall `business/herald/STATE.md` (`2026-12-28` X launch, `2027-01-05` `npx` CLI + landing page launch).
