# CLI Live Sync and WhatsApp Live Outreach

## Problem Statement

1. `herald-cli` and the Herald UI currently execute separate workflow code paths, so starting a workflow from the CLI does not block a duplicate start in the UI and does not stream live status/logs (such as `"Outreach Sending"`) to `LiveLogTerminal`.
2. `herald outbox send` is currently hardcoded to **Dry Mode** with no `--live` flag and no built-in **Channel Transport**.
3. `cli_runs.py` is unclaimed in `verifier/feature-map.json`, and `cli_leads.py` `_handle_leads_update` does not filter out archived leads.

## Solution

Deliver a single shared workflow entrypoint (`ADR 0007`) and pluggable live outreach (`ADR 0006`) across 7 small child tickets:
1. Shared `backend/app/services/workflow_runner.py` with cross-process DB single-flight lock on `runs`.
2. Wire FastAPI `/api/v1/autopilot/*` routes to `workflow_runner.py` and add `backend/app/cli_proxy.py` (forwards to `:8000` when reachable, falls back locally when offline).
3. Wire `herald discover`, `demo`, and `record` CLI commands to the single entrypoint with live `run_events`.
4. Add `ChannelTransport` protocol + built-in Playwright WhatsApp Web adapter + optional `.env` webhook/command adapter in `backend/app/outbox/transports.py`.
5. Add `--live` opt-in flag to `herald outbox send` (Dry Mode default, Live Mode opt-in through `workflow_runner` + `ChannelTransport`).
6. Wire frontend SSE listener (`useRunEventStream.ts`) into `LiveLogTerminal.tsx` to display active running badges and live CLI logs.
7. Chief cleanup: claim `backend/app/cli_runs.py` in `verifier/feature-map.json` and filter `Lead.is_archived.is_(False)` in `backend/app/cli_leads.py`.
