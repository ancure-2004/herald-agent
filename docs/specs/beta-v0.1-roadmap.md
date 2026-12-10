# Beta v0.1 Master Roadmap

## Problem Statement

Herald has strong core pieces, but an operator or open-source contributor cannot yet install it cleanly, trust its **Discovery Run** output without manual auditing, approve **Outbox** messages from Slack, or run a single-command agent workflow. Several safety tests, privacy leaks, and performance bottlenecks also block an open-source Beta v0.1 release.

## Solution

Deliver Beta v0.1 across four focused epics - Safety and Privacy Baseline (Epic 1), Two-Stage Lead Discovery (Epic 2), Agent-First CLI and Slack Approvals (Epic 3), and Polish and Open-Source Release (Epic 4) - gated by a 5-item Open-Source Beta Ship Gate.

## User Stories

1. As a first-time open-source user, I want setup and verification to succeed on a clean machine without touching live data, so that I can evaluate Herald safely.
2. As an operator, I want every **Lead** from a **Discovery Run** to be either **Verified Ready** or **Rejected** with proof, so that I never waste time auditing a quarantine queue.
3. As an AI agent, I want a discoverable CLI with compact JSON output and a progressive-disclosure skill, so that I can drive Herald without loading heavy MCP schemas.
4. As an operator, I want 1-tap Approve and Skip buttons in Slack for **Outbox** messages, so that I can approve outreach from my phone without opening the dashboard.
5. As an operator, I want every **Demo Build** outreach message audited and paired with a 9:16 mobile walkthrough video, so that prospects see a polished preview.
6. As a maintainer, I want a clean README, quickstart guide, and 2-minute demo video backed by all 5 ship-gate checks, so that Beta v0.1 is ready for public launch.

## Implementation Decisions

- **Phase 1 - Epic 1 (Safety, Privacy & Deep Core Baseline)**: Fix **Do-Not-Contact (DNC)** and known test failures, remove hard-deletes and hardcoded operator names, isolate tests from live databases and external agents, fix setup permissions, and clean repository hygiene. Simultaneously execute three foundational architectural deepenings: unify app composition around an injected session factory **seam** (deleting the shallow controller tier), consolidate **Outbox** dispatch and safety rules into one **deep** `OutboxDispatcher` **module**, and extract a dedicated `LLMClient` package with a narrow **interface** and four swappable **adapter**s.
- **Phase 2 - Epic 2 (Deep Two-Stage Lead Discovery)**: Enforce the Lead Quality Contract with **Stage 1 Verification** and **Stage 2 AI Verification** inside a **Target-Seeking Loop** bounded by daily quota, with zero human quarantine. Collapse the split discovery and verification loops into one **deep** `DiscoveryEngine` **module** behind injected provider, web search, `LLMClient`, and lead store **adapter**s.
- **Phase 3 - Epic 3 (Deep DemoBuilder, Agent-First CLI & Slack Approvals)**: Unify **Demo Build** generation, self-check, dossier persistence, link verification, and 9:16 mobile walkthrough recording into one **deep** `DemoBuilder` **module** with **Hustle**-ready engine and recorder **adapter** **seam**s. Ship the `herald` CLI with compact JSON output and skill documentation, Slack Socket Mode behind **Notification Channel**, and outreach message audit.
- **Phase 4 - Epic 4 (Polish & Open-Source Release)**: Optimize lead listing performance, remove write-on-read side effects, wire seeded Verifier journeys and real Overview chart loading states, and publish README, quickstart, and 2-minute demo video for Beta v0.1 release.
- **5-Item Open-Source Beta Ship Gate**:
  1. Full test and lint suite green with zero known-failures workarounds and full test isolation.
  2. Zero hardcoded operator names, live database leaks, or hard-deletes.
  3. **Discovery Run** **Target-Seeking Loop** produces **Verified Ready** **Lead**s with zero human quarantine.
  4. Agent CLI + Slack Socket Mode 1-tap approval + **Dry Mode** outreach flow verified end-to-end.
  5. Clean README, quickstart guide, and 2-minute demo video published.

## Testing Decisions

- Each epic is verified at the highest available seam: CLI/HTTP/UI journey tests in the Verifier and isolated backend integration tests.
- All 5 ship-gate checks must pass on a clean checkout before tagging Beta v0.1.

## Out of Scope

- "Report a problem" in-app feedback flow (deferred to post-beta).
- Baileys two-way WhatsApp integration (deferred to v0.1.5+).
- Social Media outreach channels and Multi-**Hustle** support (deferred to v0.2).

## Further Notes

- Individual epic specifications live alongside this roadmap in `docs/specs/`.
