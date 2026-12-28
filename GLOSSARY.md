# Herald

Herald is a local-first outreach engine that discovers local businesses without a working website, builds tailored **Demo Build** previews, and manages human-approved outreach.

## Language

**Lead**:
A local business candidate tracked from discovery through **Demo Build** and **Outbox** outreach.
_Avoid_: Prospect, contact, record

**Verified Ready**:
The final passing status of a **Lead** that satisfies all **Stage 1 Verification** and **Stage 2 AI Verification** checks and is eligible for a **Demo Build**.
_Avoid_: Qualified, ready, approved

**Rejected**:
The final failing status of a **Lead** that fails **Stage 1 Verification** or **Stage 2 AI Verification**, stored with a rejection reason and excluded from outreach.
_Avoid_: Disqualified, quarantined, skipped, archived

**Discovery Run**:
A single-flight execution that searches for local businesses in a target locality and category and classifies each candidate into **Verified Ready** or **Rejected**.
_Avoid_: Scrape, search job, batch

**Target-Seeking Loop**:
The iterative **Discovery Run** cycle that keeps fetching and verifying candidates until it reaches the requested number of **Verified Ready** **Lead**s or hits the daily quota.
_Avoid_: Retry loop, pagination loop

**Stage 1 Verification**:
Deterministic, zero-AI checks on a **Lead** covering category, locality, WhatsApp-capable mobile number, and website reachability.
_Avoid_: Pre-filter, heuristic check

**Stage 2 AI Verification**:
A cheap, capped AI deep-check that resolves ambiguous **Lead**s from **Stage 1 Verification** into either **Verified Ready** or **Rejected**, leaving zero human quarantine.
_Avoid_: LLM filter, manual review

**Demo Build**:
A tailored website preview generated for a **Verified Ready** **Lead** and recorded as a mobile walkthrough before outreach.
_Avoid_: Mockup, prototype, site

**Outbox**:
The idempotent, rate-limited queue of outreach messages awaiting human approval or scheduled dispatch to a **Lead**.
_Avoid_: Message queue, drafts, pending list

**Do-Not-Contact (DNC)**:
A permanent opt-out flag on a **Lead** triggered by a stop request, which immediately purges pending **Outbox** items and blocks future outreach.
_Avoid_: Unsubscribed, blocked, muted

**Dry Mode**:
A safe execution mode that simulates **Outbox** dispatch without sending real external messages.
_Avoid_: Test mode, sandbox, mock mode

**Live Mode**:
An explicit opt-in execution mode (`--live`) that dispatches approved **Outbox** messages to real external recipients through a **Channel Transport** while enforcing daily caps and **Do-Not-Contact (DNC)** checks.
_Avoid_: Real mode, prod mode, send mode

**Channel Transport**:
A pluggable delivery adapter behind the **Outbox** that transmits an approved message over a specific channel such as WhatsApp, Email, or Instagram.
_Avoid_: Sender script, driver, webhook

**Notification Channel**:
A pluggable delivery interface (such as Slack Socket Mode) that sends outreach approval requests and reply alerts to the operator.
_Avoid_: Webhook, bot, alert service

**Hustle**:
A configured outreach vertical with its own target audience, **Demo Build** template, and **Outbox** messaging strategy.
_Avoid_: Campaign, project, vertical
