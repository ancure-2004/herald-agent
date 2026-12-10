# Epic 4: Beta v0.1 Polish & Open-Source Release

## Problem Statement

Lead listing performance degrades at 2,000 **Lead**s, cockpit state reads perform hidden writes, Verifier journeys lack seeded data and real Overview chart loading states, and the repository needs a clean README, quickstart guide, and 2-minute demo video for public release.

## Solution

Optimize lead listing to under 0.5 seconds at 2,000 **Lead**s, eliminate write-on-read side effects, wire seeded Verifier journeys with real Overview chart loading states, and publish open-source release documentation and demo media.

## User Stories

1. As an operator, I want the leads list endpoint to respond in under 0.5 seconds with 2,000 **Lead**s, so that the dashboard stays snappy as my pipeline grows.
2. As a developer, I want reading cockpit state to be purely read-only, so that GET requests never cause unexpected database mutations.
3. As a maintainer, I want seeded Verifier journeys and real Overview chart loading states, so that end-to-end UI verification is deterministic and accurate.
4. As a first-time user, I want a clean README, quickstart guide, and 2-minute demo video, so that I can understand, install, and run Herald in minutes.

## Implementation Decisions

- Optimize lead listing queries and serialization to meet the under 0.5s target at 2,000 **Lead**s.
- Remove write-on-read behavior from cockpit state retrieval.
- Add seeded data fixtures for Verifier journeys and implement real loading states on the Overview chart.
- Write a clean README and quickstart guide, and record a 2-minute demo video covering the 5-item Open-Source Beta Ship Gate.

## Testing Decisions

- **Seams**: Benchmark lead listing at 2,000 seeded **Lead**s via the HTTP API seam; assert zero writes during cockpit state GET requests; run full Verifier UI journeys.
- **External behavior**: Verify response latency, read-only state invariants, and visual/functional completeness of Overview loading states.
- **Prior art**: Existing Verifier journeys and backend performance tests.

## Out of Scope

- "Report a problem" flow (deferred to post-beta).
- Multi-**Hustle** UI switching (deferred to v0.2).

## Further Notes

- Completing Epic 4 satisfies the final item of the 5-item Open-Source Beta Ship Gate in `docs/specs/beta-v0.1-roadmap.md`.
