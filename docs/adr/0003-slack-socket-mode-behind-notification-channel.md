# Slack Socket Mode Behind NotificationChannel

Operator notifications and 1-tap Approve/Skip **Outbox** approvals use Slack Socket Mode behind a pluggable **Notification Channel** interface. Socket Mode works out of the box on a local machine without exposing public webhooks or running ngrok, while the **Notification Channel** abstraction keeps Slack-specific payloads isolated from core outreach logic.

## Considered Options

- **Slack Events API over public webhooks**: Rejected because requiring a public URL or tunnel adds setup friction for a local-first open-source tool.
- **Telegram or Discord first**: Deferred because Slack Socket Mode provides native interactive 1-tap Block Kit buttons with minimal local setup; additional channels can implement **Notification Channel** later.
