# ADR 0004: Trust Pyramid Verification and Deep Module Boundaries

## Status
Accepted (2026-12-20)

## Context
Herald's MVP is feature-complete, but before open-sourcing we found:
- 35 files exceed 420 lines (11 Python, 24 TypeScript/TSX), with no frontend file-size lint.
- External callers bypass deep module entry points (`DiscoveryEngine`, `DemoBuilder`) to import internal submodules, and legacy shims (`models.py`, `schemas.py`, `database.py`, `safety.py`) still exist.
- `pre-commit` is fast (seconds) because it only runs Ruff/ESLint on staged files, but Python has no type checker (`pyright`), `pre-push` has no fast test gate, and there is no GitHub Actions CI.
- We want high-signal pre-production verification (inspired by `@copyconstruct` and Lauren Tan's Trust Pyramid) without slowing down local commits.

## Decision
1. **3-Tier Trust Pyramid:**
   - `pre-commit` (seconds): Ruff, `pyright`, `lint-python-size`, `lint-boundaries` (Python); ESLint, `tsc --noEmit`, `lint-ts-size` (Frontend) on staged files.
   - `pre-push` (~15-20s): Fast sociable unit, OpenAPI contract, invariant, `Hypothesis` (`HYPOTHESIS_PROFILE=fast`, `max_examples=25`), and FastAPI startup smoke tests.
   - GitHub Actions CI (`.github/workflows/ci.yml`): Parallel `backend-checks` (`HYPOTHESIS_PROFILE=ci`, `max_examples=500`), `frontend-checks`, `security-and-audit` (`gitleaks`, `pip-audit`, `npm audit`), and `ui-journeys` (Playwright + screenshots).
2. **Mechanical Deep-Module Boundaries:** Enforce 420-line limits on both Python and TypeScript/TSX, enforce import boundaries via `checks/lint-boundaries` and ESLint rules, and remove legacy duplicate shims.
3. **`Hypothesis` Stateful Model Checking Now, TLA+ Later, Skip Lean:**
   - Use `Hypothesis` `RuleBasedStateMachine` directly on real Python `DemoBuilder` and `OutboxDispatcher` code now (zero spec-to-code drift, no Java/TLC CI overhead).
   - Defer formal `.tla` TLA+ specs (TLC in CI) to v0.2+ when parallel multi-Hustle workers and social media/video workflows are added (`rq-add-tla-formal-specifications-checked-wi-81`).
   - Skip Lean theorem proving as unnecessary for application-level Python/TypeScript code.

## Consequences
- Local `git commit` stays fast while blocking crashes, type errors, bloat, and boundary leaks.
- `git push` catches contract and state-machine regressions in ~15-20s.
- CI runs deep fuzzing, security audits, and full Playwright UI journeys on every PR.
