# Herald Agent - Long-Term Vision

**Everything, handled automatically.**

For Herald, "everything, handled automatically" means your small-business and solo-builder growth stack - outbound client acquisition and social media presence - not a general daily-life personal assistant. Herald is an open-source growth and social operations engine that plans, executes, observes, and adapts across your outbound pipeline and social channels with minimal friction.

---

## 1. Autonomous Growth Core & Agent Compatibility

Instead of waiting for manual triggers, Herald operates on a continuous **Plan -> Act -> Observe** loop:

- **Proactive Heartbeat & Event Wakeups**: Scheduled heartbeats and real-time event listeners (inbound messages, pipeline state changes, webhook signals) wake the engine when action is needed.
- **Persistent Episodic Memory**: Long-term memory of past runs, client interactions, preferences, and outcomes so every decision compounds over time.
- **1-Tap Human-in-the-Loop Approval**: High-stakes actions (outbound sends, deployments, campaign launches) pause for instant 1-tap approval via Slack or chat, keeping you in control without micromanagement.
- **Agent-First Compatibility**: Rather than competing with general-purpose personal assistants (such as OpenClaw, Hermes, Claude Code, or Cursor), Herald exposes a clean `herald` CLI, `SKILL.md`, and MCP interface so any agent can drive your growth stack directly.

## 2. Multi-Side-Hustle Pluggable Niche Packs

Herald's core engine - discovery, demo generation, outreach, and pipeline tracking - is designed to be **niche-agnostic**:

- **Pluggable Niche Packs**: Drop in a new vertical pack (e.g., dental clinics, real estate agencies, SaaS founders, local fitness studios) with custom discovery queries, multi-template demos, scoring rubrics, and outreach sequences.
- **Isolated Hustle Workspaces**: Run multiple side hustles or client verticals concurrently with separate leads, KPIs, and budgets from one unified operations engine.

## 3. Social Media & Video Content Automation (Phase 2)

Validated after Beta v0.1, Herald expands beyond 1-to-1 outbound acquisition into **1-to-many distribution**:

- **Automated Content Pipelines**: Turn product updates, case studies, and live demos into short-form video scripts, 9:16 walkthrough recordings, and social posts.
- **Multi-Platform Scheduling & Engagement**: Publish across YouTube, Instagram, X, and LinkedIn, monitor replies, and route warm inbound interest directly into the CRM pipeline so small businesses and solo founders stay socially active without manual grind.

## 4. Free-to-Scale Pluggable Network & Transport Architecture

Herald follows an open-core **Free Local Drivers -> Official/Scale Network** model. Core features remain the same on the free, self-hosted tier, while paid/scale tiers upgrade the underlying network, enrichment, and infrastructure:

- **Free / Self-Hosted Drivers**:
  - Local scrapers, local SQLite storage, and bring-your-own-agent orchestration.
  - **`WhatsAppTransport` (Local Baileys WebSocket Sidecar)**: Scan QR once, ~50 MB RAM footprint, real-time incoming webhooks for two-way replies, safe daily caps with warm-up, jittered pacing, and unique phrasing per message.
- **Official / Scale Network Connectors**:
  - **`WhatsAppTransport` (Official Meta WhatsApp Business Cloud API)**: Zero ban risk at scale with the official 24-hour free reply window.
  - **Paid Enrichment & Official Social APIs**: Pluggable enrichment waterfalls (e.g., Clay, Apollo, Google Places), official social posting APIs, hosted ephemeral demo links, and managed cloud hosting.
