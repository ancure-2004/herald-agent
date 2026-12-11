# Epic 2: Two-Stage Lead Discovery

## Problem Statement

Raw local business scrapes contain chains, hospitals, wrong localities, landline numbers, and businesses that already have working websites. Without strict verification, either bad **Lead**s reach **Demo Build** and **Outbox**, or ambiguous **Lead**s pile up in a human quarantine queue.

## Solution

Enforce a strict Lead Quality Contract using **Stage 1 Verification** (deterministic, zero-AI checks) followed by **Stage 2 AI Verification** (a cheap, capped AI deep-check) inside a **Target-Seeking Loop** bounded by daily quota. Every candidate resolves to either **Verified Ready** or **Rejected** with saved proof, leaving zero human quarantine.

## User Stories

1. As an operator, I want a **Discovery Run** to reject chains, hospitals, and out-of-locality businesses automatically, so that only relevant local businesses enter my pipeline.
2. As an operator, I want **Stage 1 Verification** to require a WhatsApp-capable mobile number, so that **Outbox** outreach can actually be delivered.
3. As an operator, I want **Stage 1 Verification** to check website reachability deterministically, so that businesses with healthy websites are **Rejected** without spending AI tokens.
4. As an operator, I want ambiguous **Lead**s (such as parked domains, broken templates, or social-only links) to be resolved by **Stage 2 AI Verification** into **Verified Ready** or **Rejected**, so that there is zero human quarantine.
5. As an operator, I want saved proof attached to every **Verified Ready** **Lead** explaining why it qualified (no website, dead, broken, or outdated), so that I can trust the **Discovery Run** blindly.
6. As an operator, I want the **Target-Seeking Loop** to keep fetching and verifying candidates until it reaches my requested count of **Verified Ready** **Lead**s or hits the daily quota, so that one **Discovery Run** delivers a predictable batch.

## Implementation Decisions

- **Deep DiscoveryEngine Module**: Collapse the split discovery and verification loops into one **deep** `DiscoveryEngine` **module** behind injected discovery provider, web search, **Stage 2 AI Verification** (via `LLMClient`), and lead store **adapter**s, removing mutable provider globals and deprecated shims for high **leverage** and **locality**.
- Define the Lead Quality Contract: active local business (not chain or hospital), exact target locality, WhatsApp-capable mobile number, and either no real website or a dead/broken/outdated website with saved proof.
- Implement **Stage 1 Verification** as fast, deterministic checks with zero AI calls.
- Implement **Stage 2 AI Verification** as a cheap, token-capped AI deep-verifier (through `LLMClient`) that resolves every ambiguous **Lead** from **Stage 1 Verification** into final **Verified Ready** or **Rejected** status.
- Remove any human quarantine state or queue; every **Lead** exits discovery as **Verified Ready** or **Rejected**.
- Wrap discovery in a **Target-Seeking Loop** that continues until N **Verified Ready** **Lead**s are found or the daily quota is reached, respecting single-flight run locking.
- **Config-driven targeting**: Target niche, locality, exclusion keywords, and country mobile prefix are driven by configuration (no hardcoded dental/India defaults).
- **Stage 1 Option A (deterministic HTML filter)**: Cheap deterministic HTML signals filter clearly modern HTTP 200 websites at $0; only suspicious/outdated live sites go to **Stage 2 AI Verification**.
- **Configurable batch composition priority and cap**: Enforce `max_outdated_ratio` (default 20%) so at least 80% of every **Verified Ready** batch is high-converting no-website, dead-website, or social/directory-only **Lead**s, prioritized first.

## Testing Decisions

- **Seams**: Test the **Discovery Run** pipeline at the discovery service and HTTP API seams using mocked external search/AI responses and an isolated database.
- **External behavior**: Verify that **Verified Ready** **Lead**s satisfy the contract with saved proof, **Rejected** **Lead**s record reasons, zero **Lead**s enter quarantine, and the **Target-Seeking Loop** stops at N **Verified Ready** **Lead**s or daily quota.
- **Prior art**: Existing discovery and run-locking tests in the backend test suite.

## Out of Scope

- Multi-**Hustle** discovery templates (deferred to v0.2).
- **Demo Build** generation and **Outbox** dispatch (covered in Epic 3).

## Further Notes

- See `docs/adr/0002-two-stage-deterministic-and-ai-lead-discovery.md` for the architectural trade-offs.
