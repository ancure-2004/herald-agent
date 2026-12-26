# ADR 0005: Onboarding Parity, `npx` Lifecycle CLI, and Playbook-Driven Niches

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

An independent code audit of `herald-agent` (`main`, commit `985dd32`) against `https://heraldagent.vercel.app/` revealed concrete onboarding gaps for fresh clones: a `==3.14.*` Python pin, missing `npm install` and silent port kills in `./start.sh`, missing MCP sibling modules in `docker/backend.Dockerfile`, missing Demo Engine and Slack env vars in `docker-compose.yml`, stubbed `"queued"` CLI handlers for `discover run` and `demo build`, and hardcoded dental-only discovery queries. We also need a clean path to the **2027-01-05 `npx` launch** without turning Herald into a bloated monolith or SaaS.

## Decisions

1. **Python Floor (`>=3.12,<3.15`):** Loosen `backend/pyproject.toml` from `==3.14.*` to `>=3.12,<3.15` and test both `3.12` and `3.14` in CI so manual installs succeed on standard developer environments.
2. **Synchronous Real CLI Execution:** Wire `herald discover run` and `herald demo build` to execute `DiscoveryEngine` and `DemoBuilder` directly (preserving Single-Flight Run Lock, `DRY MODE` defaults, and `--json` output) rather than inserting orphaned `"queued"` rows.
3. **Thin Lifecycle `npx herald-agent` CLI:** Ship `npx herald-agent` as a lightweight lifecycle manager (`init`, `start`, `update`, `doctor`) rather than bundling Python, Playwright, and FFmpeg inside an npm tarball. Updates run via `git pull --ff-only`, dep refreshes, and safe DB migrations.
4. **4-Section Playbook YAML + Pluggable Template Interface:** Represent each Hustle/niche with a 4-section YAML file (`discovery`, `demo`, `outreach`, `safety`). Ship `playbooks/dental-ncr.yaml` as default and add a `generic-local` fallback template behind a pluggable folder interface, keeping the architecture open for Post-Jan 5 downloadable templates and a BYO-AI template builder.
5. **Automated Website-to-Repo Parity & Fresh-Clone Onboarding CI:** Add `.github/workflows/onboarding-e2e.yml` running both a clean-runner onboarding check (`./start.sh`, `docker compose`, MCP 11 tools, `DRY MODE` CLI) and a live parity check against `https://heraldagent.vercel.app/` with a time-boxed `.github/parity-allowlist.json` expiring `2027-01-05` strictly for Wave 2 items.

## Consequences

- Fresh-clone developers can install and boot Herald reliably across Python 3.12-3.14, `./start.sh`, Docker Compose, and (in Wave 2) `npx herald-agent`.
- Website-to-repo drift is caught automatically by CI instead of by public launch visitors.
- Multi-niche playbooks cleanly separate niche configuration from core Python code, making Phase A (Multi-Hustle UI) and Phase B (Template Gallery + BYO-AI Template Builder) additive instead of rewrites.
- Full Wave 1 fixes require diagnosing and resolving the 4 failing backend tests and passing the new `onboarding-e2e.yml` workflow.
