# Epic 3: Agent-First CLI, Slack Approvals & Outreach Audit

## Problem Statement

AI agents currently face heavy MCP tool schema loading, operators must open the web UI to approve **Outbox** messages, and **Demo Build** outreach lacks a verified 9:16 mobile walkthrough video and message quality audit.

## Solution

Expose an agent-first `herald` CLI with compact `--json` output and a progressive-disclosure skill, add Slack Socket Mode 1-tap Approve/Skip **Outbox** approvals and reply alerts behind a pluggable **Notification Channel** interface, and audit outreach messages with 9:16 mobile walkthrough video verification.

## User Stories

1. As an AI agent, I want a `herald` CLI entry point with compact `--json` output, so that I can trigger a **Discovery Run**, inspect **Lead**s, and manage **Outbox** items with minimal token overhead.
2. As an AI agent, I want a progressive-disclosure skill document, so that I only read the command details I need for the current task.
3. As an operator, I want **Outbox** approval requests delivered to Slack via Socket Mode without configuring ngrok or public webhooks, so that setup stays local-first.
4. As an operator, I want 1-tap Approve and Skip buttons on Slack **Outbox** notifications and instant reply alerts, so that I can manage outreach from anywhere.
5. As a developer, I want Slack isolated behind a pluggable **Notification Channel** interface, so that Telegram or Discord can be added later without touching core outreach logic.
6. As an operator, I want every **Demo Build** outreach message audited and paired with a verified 9:16 mobile walkthrough video, so that prospects receive a clear, high-converting preview.

## Implementation Decisions

- **Deep DemoBuilder Module**: Unify **Demo Build** generation, self-check, dossier persistence, link verification, and 9:16 mobile walkthrough video recording into one **deep** `DemoBuilder` **module** with **Hustle**-ready engine and recorder **adapter** **seam**s. Preserve working preview URLs on partial recording failure (`preview_ready_video_failed`) and remove dead stub **module**s.
- Add a `herald` CLI entry point supporting compact `--json` output across discovery, **Lead**, **Demo Build**, and **Outbox** commands, paired with a progressive-disclosure skill.
- Retain the legacy MCP server only as an optional **adapter** without loading it by default.
- Define a pluggable **Notification Channel** **interface** and implement Slack Socket Mode for 1-tap Approve/Skip **Outbox** actions and reply alerts.
- Audit outreach message copy and verify 9:16 mobile walkthrough video recording on the existing Playwright outreach automation, respecting **Dry Mode** and **Do-Not-Contact (DNC)** rules.
- **In-process CLI & pre-verified import**: The `herald` CLI runs in-process via the Session Factory **seam** (no running web server required) and includes `herald leads import <file.json|csv> --pre-verified --json` (and `herald leads add --pre-verified`) to ingest externally discovered **Lead**s straight as **Verified Ready** while still enforcing **Do-Not-Contact (DNC)** and phone deduplication.
- **Batch-first Slack approval**: Stage daily outreach in batches (default 25 from the weekly **Verified Ready** pool) and post one Batch Summary Card in Slack (count/mix, 3 sample previews, UI link, 1-tap `Approve & Send Batch` and `Hold Batch` buttons) triggering sequential Playwright dispatch with time gaps; keep single-item Approve/Skip for individual replies/follow-ups.
- **9:16 video & customized outreach audit**: 9:16 mobile walkthrough video verification enforces WhatsApp-compatible H.264 `.mp4` (<5 MB, ~10-15s, non-empty); outreach copy is customized per **Lead** (template substitution or small-model personalization via `LLMClient`) and audited for zero broken placeholders and verified live preview URLs.

## Testing Decisions

- **Seams**: Test CLI commands via subprocess/CLI runner seams with `--json` output assertions; test **Notification Channel** and Slack Socket Mode handlers with mocked Slack client events; test outreach video/message audit via Playwright automation in **Dry Mode**.
- **External behavior**: Assert valid compact JSON schemas, idempotent **Outbox** state transitions on Approve/Skip, and presence of valid 9:16 video artifacts.
- **Prior art**: Existing CLI/API tests and Playwright outreach tests.

## Out of Scope

- Telegram and Discord **Notification Channel** implementations (deferred).
- Baileys two-way WhatsApp integration (deferred to v0.1.5+).

## Further Notes

- See `docs/adr/0001-cli-and-skill-as-primary-agent-interface.md` and `docs/adr/0003-slack-socket-mode-behind-notification-channel.md`.
