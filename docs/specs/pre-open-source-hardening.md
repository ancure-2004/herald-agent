# Pre-Open-Source Hardening: Deep Modules, Trust Pyramid & CI

## Problem Statement

Herald's MVP feature set is complete, but the codebase is not yet structured or mechanically protected for public open-source release:
- 35 source files exceed 420 lines (11 backend Python files and 24 frontend TS/TSX god-components), and `checks/lint-python-size` has a grandfathered allowlist while frontend has no file-size lint at all.
- Deep module boundaries (`DiscoveryEngine`, `DemoBuilder`) have internal submodule leaks, alongside legacy duplicate shims (`models.py`, `schemas.py`, `database.py`, `safety.py`, duplicate drawers).
- Python has no type checker (`pyright`) in `pre-commit` or CI, `pre-push` has no fast verification gate, and there is no GitHub Actions CI workflow (`.github/workflows/ci.yml`).
- Testing relies on unit/integration tests and 4 Playwright journeys; it lacks OpenAPI-to-frontend/CLI contract tests, `Hypothesis` property-based fuzzing, stateful model checking (`RuleBasedStateMachine`), and full-screen UI journeys with auto-captured README screenshots.

## Solution

Harden Herald across 4 tracks before open-sourcing:
1. **Track 1 - Deep Modules, Boundaries & Clean Structure:** Fix module boundary leaks, remove legacy duplicate shims, add mechanical import-boundary and 420-line size lints for both Python and TypeScript, split all 35 oversized files, and clean up Epic 4 hygiene (`LICENSE`, `CODE_OF_CONDUCT.md`).
2. **Track 2 - High-Signal Pre-Production Testing:** Add sociable integration tests, OpenAPI <-> Frontend/CLI contract tests, `Hypothesis` property-based + `RuleBasedStateMachine` stateful tests (`fast` profile locally, `ci` profile in CI), and expand `verifier/journeys/` to cover every main screen on seeded data with auto-captured screenshots.
3. **Track 3 - 3-Tier Local Hooks:** Keep `.githooks/pre-commit` fast (seconds: lint, typecheck, size, boundaries on staged files) and add `.githooks/pre-push` (~15-20s: fast unit, contract, invariant, `HYPOTHESIS_PROFILE=fast`, and FastAPI startup smoke check).
4. **Track 4 - GitHub Actions CI:** Add `.github/workflows/ci.yml` with parallel jobs (`backend-checks`, `frontend-checks`, `security-and-audit`, `ui-journeys`).

## User Stories

1. As a contributor (human or AI agent), I want clean deep modules (< 420 lines) with enforced import boundaries, so that I can navigate the codebase without touching internals or legacy shims.
2. As a developer, I want `pre-commit` to catch lint, type, size, and boundary errors in seconds and `pre-push` to run fast contract/invariant/property tests, so that broken code never lands on `main`.
3. As a maintainer, I want `Hypothesis` stateful model checking, OpenAPI contract tests, full Playwright UI journeys, and GitHub Actions CI, so that every PR is mechanically verified before merge.

## Implementation Decisions

### Track 1: Deep Modules, Boundaries & Clean Structure
- Route all external callers of `autopilot/discovery/` and `autopilot/build/` through their narrow public entry points (`DiscoveryEngine`, `DemoBuilder`), matching `OutboxDispatcher`, `LLMClient`, and `NotificationChannel`.
- Remove legacy duplicate shims (`backend/app/models.py`, `backend/app/schemas.py`, `backend/app/database.py`, `backend/app/safety.py`, duplicate assistant drawers) after migrating remaining imports.
- Add `checks/lint-boundaries` (Python) and ESLint boundary/restricted-import rules (Frontend) to block cross-module internal imports.
- Add `checks/lint-ts-size` enforcing the 420-line limit on `.ts`/`.tsx` files, split all 11 backend and 24 frontend oversized files, and empty `checks/allowed_oversized_python_files.txt`.
- Fix `LICENSE` template placeholders and minor `CODE_OF_CONDUCT.md` wording.

### Track 2: High-Signal Pre-Production Testing
- **Sociable Integration & Contract Tests:** Test real FastAPI -> Service -> SQLite seams and lock FastAPI OpenAPI schemas to frontend API clients and CLI JSON outputs.
- **Property-Based & Stateful Model Checking (`Hypothesis`):**
  - Property tests on parsers, phone/URL normalization, lead scoring, and outreach template auditing.
  - `RuleBasedStateMachine` stateful tests on `DemoBuilder` and `OutboxDispatcher` (verifying DNC, Dry Mode, `preview_ready_video_failed`, idempotent delivery keys, and single-flight run locks across randomized action sequences).
  - Configure `HYPOTHESIS_PROFILE=fast` (`max_examples=25`) for `pre-push` and `HYPOTHESIS_PROFILE=ci` (`max_examples=500`) for CI.
- **Expanded UI Journeys & Screenshots:** Expand `verifier/journeys/` to cover Overview, Kanban, Leads Table, Cockpit (Discovery, Demo Factory, Outreach), WhatsApp Inbox, Calls, and Settings on deterministic seeded data, auto-capturing screenshots into `tests/ui_pass/screens/` for `README.md`.

### Track 3: 3-Tier Local Hooks
- `.githooks/pre-commit`: Ruff + `pyright` + `lint-python-size` + `lint-boundaries` (Python); ESLint + `tsc --noEmit` + `lint-ts-size` (Frontend) on staged files.
- `.githooks/pre-push`: Fast unit + contract + invariant + `Hypothesis` (`HYPOTHESIS_PROFILE=fast`) + FastAPI startup smoke check.

### Track 4: GitHub Actions CI (`.github/workflows/ci.yml`)
- Single workflow with 4 parallel jobs on PRs and pushes to `main`:
  - `backend-checks`: Ruff, `pyright`, `lint-python-size`, `lint-boundaries`, full `pytest` (`HYPOTHESIS_PROFILE=ci`), OpenAPI contract check.
  - `frontend-checks`: ESLint, `tsc --noEmit`, `lint-ts-size`, `npm run build`.
  - `security-and-audit`: `gitleaks`, `pip-audit`, `npm audit`.
  - `ui-journeys`: Playwright journeys (`./verify`) + screenshot verification.

## Testing Decisions

- **Seams:** `checks/lint` and `checks/lint-boundaries` on intentional boundary/size violations; `pytest` with `HYPOTHESIS_PROFILE=fast` and `ci`; OpenAPI schema diff seam; Playwright UI journeys against seeded backend.
- **External behavior:** Every PR must pass all 4 CI jobs with zero grandfathered size/boundary exceptions.

## Out of Scope

- Production-only Testing in Production (canary rollouts, shadow traffic) - Herald is not yet deployed to production.
- Lean theorem proving (unnecessary ceremony for Python/Next.js app logic).
- Formal TLA+ specifications with TLC in CI - deferred to v0.2+ once social media platforms, post creation, YouTube videos, and 4-5 Hustles onboarding are added (tracked as Request `rq-add-tla-formal-specifications-checked-wi-81`).

## Further Notes

- Related ADR: `docs/adr/0004-trust-pyramid-and-deep-module-boundaries.md`.
