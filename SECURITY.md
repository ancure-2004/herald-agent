# Security Policy

## Supported Versions

Herald is currently in pre-release beta. Security updates are applied to the latest active branch:

| Version | Supported |
| :--- | :--- |
| `beta-v0.1` (`main`) | Yes |
| Older snapshots | No |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

If you discover a security issue in Herald (including outreach safety guardrails, **Do-Not-Contact (DNC)** bypasses, daily limit enforcement, credential handling, or MCP/API access controls):

1. Use GitHub's private **Security Advisories** feature on this repository, or contact the repository maintainers directly.
2. Include a clear description of the issue, reproduction steps, and potential impact.
3. Allow reasonable time for triage and a fix before public disclosure.

## Safety Invariants

Herald enforces core safety rules in `backend/app/safety.py`:
- Daily channel rate limits for WhatsApp, Instagram, and Email.
- Immediate **Do-Not-Contact (DNC)** opt-out activation and **Outbox** purge on stop intent.
- Idempotent delivery keys to prevent duplicate outbound messages.
- Single-flight locking on the `runs` table for concurrent discovery or build batches.

For additional details, see [docs/guides/backend-security.md](docs/guides/backend-security.md) and [docs/guides/frontend-security.md](docs/guides/frontend-security.md).
