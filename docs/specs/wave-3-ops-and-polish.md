# Wave 3 - Ops, Config & Product Polish

## Problem Statement

Five queued product and ops requests remain outside Wave 2 (`onboarding-wave2`):
1. AI model defaults (`GEMINI_DEFAULT_MODEL`, `GROQ_DEFAULT_MODEL`, `LOCAL_CLI_DEFAULT_MODEL`) are duplicated across 6 separate backend files instead of living in one central config.
2. There is no automated release workflow (`.github/workflows/release.yml`) to build/push Docker images to GHCR and create GitHub Releases on `v*` tags.
3. `frontend/src/features/dashboard/DashboardKpiRow.tsx` hardcodes fake `"vs last month"` trend percentages (`12%`, `27%`, `8%`, `25%`).
4. Opening demo links on the owner's own laptop/devices can inflate demo views or move unsent leads into `Viewed Demo` (`rq-add-a-tracking-exclusion-list-setting-ip-5f`).
5. Herald has no working `"Report a problem"` flow (the old unused `ProblemReportModal` was removed).

## Solution

Ship all five improvements cleanly as Wave 3 (`wave3-ops-polish`), either right after Wave 2 or before `2027-01-05` if schedule allows.

## Decisions

### 1. Centralized AI Model & Local CLI Config (`rq-model-selection-is-done-in-files-seperat-6d`)
- Single source of truth in `backend/app/core/config.py` backed by `.env`:
  - `HERALD_AI_PROVIDER`
  - `HERALD_GEMINI_MODEL`
  - `HERALD_GROQ_MODEL`
  - `HERALD_LOCAL_CLI_BIN` (e.g., `agy`, `claude`, `codex`, `gemini`)
  - `HERALD_LOCAL_CLI_MODEL`
- Remove duplicated constants across `ai_providers/base.py`, `gemini.py`, `groq.py`, `local_cli.py`, `ai_service.py`, and `ai_workflows.py`.

### 2. Automated Release Workflow (`rq-add-automated-ci-release-workflow-github-05`)
- Add `.github/workflows/release.yml` triggered on `v*` tags.
- Build and push all 3 Docker images (`backend`, `frontend`, `demo-engine`) to GHCR (`ghcr.io/ancure-2004/herald-*`) tagged with both the release version and `latest`.
- Auto-create a GitHub Release with auto-generated release notes.

### 3. Real Dashboard KPI Trend Deltas (`rq-replace-hardcoded-vs-last-month-kpi-tren-e7`)
- Replace hardcoded `12%`, `27%`, `8%`, `25%` in `frontend/src/features/dashboard/DashboardKpiRow.tsx` with real **last 30 days vs previous 30 days** deltas computed from actual timestamps.
- Show a red `↓` arrow when negative, and `"—"` / `"New"` when the previous 30-day baseline has `0` records.

### 4. Tracking Exclusion List & Owner Preview Protection (`rq-add-a-tracking-exclusion-list-setting-ip-5f`)
- Three layers:
  1. Auto-ignore `localhost`, `127.0.0.1`, `::1`, and `?preview=1` URLs.
  2. Configurable `TRACKING_EXCLUDED_IPS` and `TRACKING_EXCLUDED_FINGERPRINTS` in Settings / `.env`, with a one-click **"Exclude this device"** toggle in Settings.
  3. Unsent-lead guard: never auto-promote an unsent lead into `Viewed Demo`.

### 5. "Report a problem" Feature (`rq-herald-needs-a-report-a-problem-feature-3a`)
- Entry point: sidebar profile menu (`frontend/src/components/layout/SidebarProfilePopover.tsx`), accessible from any page.
- Form: user enters *"What happened?"* (required) and optional *"Steps to reproduce"*.
- Auto-captured sanitized diagnostics (with a collapsible preview): Herald version, current route, OS/browser, last failed API call (endpoint + status only), and last UI error message. Never includes API keys, `.env` values, or lead/client PII.
- Actions: primary **"Open GitHub Issue"** button (pre-filled `github.com/ancure-2004/herald-agent/issues/new`) and secondary **"Copy report"** button (copies clean Markdown to clipboard).

## Testing Decisions
- Central AI config: unit/seam test asserting provider defaults read from `config.py` / env overrides with no duplicated constants.
- KPI deltas: pure helper unit tests covering positive, negative, zero-delta, and zero-baseline (`"—"` / `"New"`) cases.
- Tracking exclusion: backend seam test verifying `localhost`, `?preview=1`, excluded IP/fingerprint, and unsent leads are ignored, while real external views on sent leads are counted.
- Report a problem: unit test verifying diagnostic sanitization strips secrets/PII and formats a valid GitHub issue URL + Markdown body.
