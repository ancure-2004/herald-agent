# Epic 1: Safety & Privacy Baseline

## Problem Statement

The repository currently has failing **Do-Not-Contact (DNC)** and known-failure workarounds, hardcoded operator names, hard-delete paths, tests that can touch live databases or external agents, a non-executable setup script, and repository hygiene issues. These block both safe open-source contributions and reliable CI.

## Solution

Establish a clean, isolated, privacy-safe baseline where all safety rules hold, tests run in full isolation without touching live state, setup works out of the box, and the test suite is green with zero known-failure bypasses.

## User Stories

1. As an operator, I want incoming stop/opt-out messages to immediately set **Do-Not-Contact (DNC)** and purge pending **Outbox** items, so that opted-out **Lead**s are never contacted again.
2. As an operator, I want **Lead**s to be archived rather than hard-deleted, so that audit trails and **Do-Not-Contact (DNC)** history are preserved.
3. As an open-source user, I want zero hardcoded operator names in the codebase, so that my own business identity is used instead.
4. As a developer, I want tests to run against isolated temporary databases and mocked external agents, so that running tests never mutates live data or tracked files.
5. As a new contributor, I want the setup script to be executable and handle read-only virtual environments cleanly, so that `./setup` succeeds on the first try.
6. As a maintainer, I want clean gitignore rules, zero deprecation warnings, and an empty known-failures list, so that CI signals are trustworthy.

## Implementation Decisions

- **Composition and Session Factory Seam**: Delete the shallow controller tier and unify application composition around an injected session factory **seam** shared by HTTP routes, startup lifespan, and background workers, eliminating live database leakage in tests and improving **locality**.
- **Deep OutboxDispatcher Module**: Consolidate **Outbox** dispatch, **Dry Mode**, daily IST channel caps, idempotency keys, and **Do-Not-Contact (DNC)** enforcement into one **deep** `OutboxDispatcher` **module** with injected outreach transport and **Notification Channel** **adapter**s. Raise domain errors instead of HTTP exceptions, and replace any hard-delete paths on **Lead**s with soft-archival.
- **LLMClient Package**: Extract a dedicated `LLMClient` package with a narrow **interface** (`generate_json` and `generate_text`) and four swappable **adapter**s (Gemini, Groq, Local CLI, and Fake for tests). Remove duplicate Gemini client logic and move AI provider configuration out of message handling to startup composition.
- Remove all hardcoded operator names and source operator identity from configuration.
- Isolate test fixtures from the live database, real external agent CLI calls, and tracked repository files.
- Ensure the setup script has the executable bit set and handles read-only virtual environments gracefully.
- Clean up gitignore entries, resolve deprecation warnings, and eliminate the known-failures list.

## Testing Decisions

- **Seams**: Test **Do-Not-Contact (DNC)** and archival through the backend API and safety module boundaries using isolated temporary SQLite databases.
- **External behavior**: Assert observable state transitions (flag set, **Outbox** purged, **Lead** archived) rather than internal query shapes.
- **Prior art**: Existing backend pytest suite and Verifier journey tests.

## Out of Scope

- New **Discovery Run** logic (covered in Epic 2).
- CLI or Slack **Notification Channel** features (covered in Epic 3).

## Further Notes

- This epic is a prerequisite for all subsequent Beta v0.1 epics.
