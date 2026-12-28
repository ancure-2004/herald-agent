# CI, Test Isolation, Warnings, and Repo Hygiene

## Problem Statement

Six CI, test-isolation, and warning issues remain:
1. GitHub Actions CI duplicates `docker-smoke` (`ci.yml` vs `onboarding-e2e.yml`) and re-runs full `pytest` and `tsc --noEmit` in `ui-journeys`.
2. Leftover `"Cockpit Sync Clinic"` rows were written to local Postgres, and tests lack a fail-fast guard preventing writes to a non-test Postgres database.
3. Verifier checks dirty tracked files (`engines/dental-batch-recorder/batch-pipeline-run.json`, `engines/dental-batch-recorder/batch.json`, `frontend/next-env.d.ts`).
4. `tests/backend/test_leads_performance.py::test_list_leads_under_half_second_at_2000_leads` is sensitive to CPU load during full-suite runs.
5. Pytest emits `SADeprecationWarning` (`lead_repo.py` `noload`) and `StarletteDeprecationWarning` (`httpx` testclient).
6. `frontend/package.json` omits `"type": "module"` (causing `MODULE_TYPELESS_PACKAGE_JSON`) and `CODE_OF_CONDUCT.md` has a wording repetition (`"physical or physical"`).

## Solution

Address each in its own child ticket:
1. Deduplicate `.github/workflows/ci.yml` and `.github/workflows/onboarding-e2e.yml`.
2. Add a fail-fast pytest DB guard in `tests/backend/conftest.py` and `backend/app/db/session.py` (refusing non-test Postgres when `PYTEST_CURRENT_TEST` is set).
3. Stop the offending Verifier check from modifying tracked JSON and `next-env.d.ts`.
4. Stabilize `test_list_leads_under_half_second_at_2000_leads` with warm-up and realistic margin.
5. Resolve `SADeprecationWarning` and `StarletteDeprecationWarning`.
6. Fix `frontend/package.json` warning and `CODE_OF_CONDUCT.md` typo.
