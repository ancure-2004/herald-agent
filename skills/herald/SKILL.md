---
name: herald
description: Manage Herald Discovery Runs, Leads, Demo Builds, and Outbox outreach via the in-process `herald` CLI with compact `--json` output.
---

# Herald CLI Skill

Use the `herald` CLI as the primary interface for Herald operations. Every command accepts `--json` for compact, single-line structured JSON output. Errors return `{"ok":false,"error":"...","code":"..."}` with a non-zero exit code.

## Quick Reference

| Group | Subcommands |
| --- | --- |
| `herald discover` | `run`, `status` |
| `herald leads` | `list`, `show`, `add`, `import`, `dnc` |
| `herald demo` | `build`, `status` |
| `herald outbox` | `list`, `stage-batch`, `approve`, `skip`, `send` |

## 1. Discovery Runs (`herald discover`)

Queue a single-flight Discovery Run or inspect recent runs:

```bash
herald discover run --query "dentists in South Delhi" --json
herald discover status --json
```

If another Discovery Run is already running, `run` fails with `code: "conflict"`.

## 2. Leads (`herald leads`)

List, inspect, add, bulk-import, or mark a Lead as Do-Not-Contact (DNC):

```bash
herald leads list --json
herald leads list --status verified_ready --json
herald leads show 42 --json
herald leads add --name "Bright Dental" --phone "+919876543210" --locality "Hauz Khas" --pre-verified --json
herald leads import leads.csv --pre-verified --json
herald leads dnc 42 --json
```

Use `--pre-verified` with `herald leads import` (`.csv` or `.json`) or `herald leads add` to set imported Leads directly to `verified_ready`. Duplicate phones and existing DNC numbers are automatically skipped and reported in `skipped_reasons`. Marking a Lead as DNC purges its pending Outbox items.

## 3. Demo Builds (`herald demo`)

Queue a Demo Build for a Lead or check its package status:

```bash
herald demo build 42 --json
herald demo status 42 --json
```

## 4. Outbox (`herald outbox`)

Review, stage, approve, skip, and dispatch Outbox messages:

```bash
herald outbox list --status draft --json
herald outbox stage-batch --limit 25 --json
herald outbox approve 101 --json
herald outbox skip 102 --json
herald outbox send --id 101 --json
herald outbox send --json
```

`send` without `--id` dispatches all `approved` Outbox items. DNC guards and daily channel limits are enforced by the dispatcher.

## Notes

- `backend/mcp_server.py` is retained only as an optional legacy adapter and is not imported by `app.main` by default.
- Use `herald <group> <subcommand> --help` to inspect exact flags on demand.
