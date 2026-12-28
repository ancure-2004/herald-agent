# Backend, Frontend, and Tracking Wiring Fixes

## Problem Statement

Six small wiring and hygiene issues remain from earlier waves:
1. `DiscoveryEngine.run()` stores `self.web_search_provider` in `__init__` but does not pass it to `verify_single_candidate`.
2. `frontend/src/api/leadsApi.ts` calls `GET /api/leads/{id}`, which is missing from the backend OpenAPI routes.
3. `TrackingService.track_demo_event` still lists `package_ready` and `queued` in its `viewed_demo` promotion condition, and `config.py` does not declare `TRACKING_EXCLUDED_IPS` or `TRACKING_EXCLUDED_FINGERPRINTS`.
4. Dashboard callers of `DashboardKpiRow` are not wired to pass real 30-day API delta counts.
5. `GET /api/batch` triggers a side-effect `db.commit()` inside `agents_closer.py` / `agents_batches.py`.
6. `SettingsModal.tsx` is at 414 lines (near the 420-line lint cap).

## Solution

Fix each issue in a focused vertical slice with clear seams:
1. Pass `self.web_search_provider` through `DiscoveryEngine.run()`.
2. Add `GET /api/leads/{lead_id}` (and `/api/v1/leads/{lead_id}`) returning `200` for active leads and `404` for missing/archived leads.
3. Tighten `tracking_service.py` promotion guard and declare `TRACKING_EXCLUDED_IPS` and `TRACKING_EXCLUDED_FINGERPRINTS` on `Settings` in `config.py`.
4. Wire real 30-day delta counts into `DashboardView.tsx` (`visual: yes`).
5. Remove the side-effect `db.commit()` from the `GET /api/batch` path.
6. Extract `TrackingExclusionSection.tsx` out of `SettingsModal.tsx` (`visual: yes`, `kind: refactor`).
