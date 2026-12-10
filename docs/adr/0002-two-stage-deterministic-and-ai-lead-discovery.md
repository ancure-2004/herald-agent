# Two-Stage Deterministic and AI Lead Discovery

Every **Discovery Run** uses a two-stage pipeline: **Stage 1 Verification** (deterministic, zero-AI checks on category, locality, WhatsApp-capable mobile number, and website reachability) followed by **Stage 2 AI Verification** (a cheap, capped AI deep-check) for any ambiguous **Lead**, wrapped in a **Target-Seeking Loop** bounded by daily quota. Every candidate must resolve to either **Verified Ready** or **Rejected** with zero human quarantine, because a quarantine queue forces the operator to manually audit raw scrapes and defeats autonomous discovery.

## Considered Options

- **Deterministic-only filtering**: Rejected because real-world local business listings often have ambiguous website links (e.g., parked domains, Facebook pages, or broken templates) that deterministic rules either wrongly accept or wrongly discard.
- **Human quarantine queue for ambiguous leads**: Rejected because it shifts verification labor back onto the operator and breaks the **Target-Seeking Loop** guarantee.
