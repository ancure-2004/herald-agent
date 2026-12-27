# herald-agent

Thin lifecycle CLI for [Herald](https://github.com/ancure-2004/herald-agent) - a local-first outreach engine that discovers local businesses without a working website, builds tailored **Demo Build** previews, and manages human-approved **Outbox** outreach.

Zero runtime dependencies. Requires Node.js `>=20`.

## Quickstart

```bash
# 1. Check prerequisites, scaffold .env (Dry Mode enabled by default), and prepare your install
npx herald-agent init

# 2. Launch an existing Herald install without re-cloning
npx herald-agent start

# 3. Pull updates (git pull --ff-only), refresh deps, and check DB migrations
npx herald-agent update

# 4. Run a health check (Node, Python, Docker, .env, ports, MCP)
npx herald-agent doctor
```

## Commands

| Command | Description |
| --- | --- |
| `init` | Auto-detect Docker or local Python/Node and scaffold `.env` with `DRY_MODE=true`. |
| `start` | Launch an existing Herald install without re-cloning. |
| `update` | Pull latest changes (`git pull --ff-only`), refresh deps or rebuild Docker, and check DB migrations. |
| `doctor` | Check Node, Python, Docker, `.env` keys, ports, and MCP presence. |

## Options

| Flag | Description |
| --- | --- |
| `--dir <path>` | Target Herald directory (defaults to current directory). |
| `--non-interactive` | Run `init` without interactive prompts. |
| `--json` | Output the `doctor` report as JSON. |
| `--dry-run` | Show planned actions without executing them. |
| `-h, --help` | Show help message. |

## Safety Default

`init` always writes `DRY_MODE=true` to `.env` so **Outbox** dispatch runs in **Dry Mode** until you explicitly opt in to live sending.

## Prerequisites

- **Docker mode (recommended):** Docker and Docker Compose.
- **Local mode:** Python `3.12`-`3.14` and Node.js `22`.

## License

MIT
