# Pluggable Channel Transport and Live Mode

We need `herald outbox send --live` to send real outreach messages without hard-coding a single external provider or risking accidental live sends from the CLI. We decided to introduce a pluggable `ChannelTransport` interface in `backend/app/outbox/transports.py` with a built-in Playwright WhatsApp Web adapter (persistent local browser session) and an optional `.env`-configured webhook/command adapter, while keeping **Dry Mode** as the strict default and requiring explicit `--live` opt-in. Unconfigured channels fail closed with a clear error rather than silently pretending to send.

## Considered Options

- **WhatsApp Cloud API only:** Rejected because it requires Meta Business approval and templates before local operators can run outreach.
- **External script only:** Rejected because `herald-agent` should work out of the box for WhatsApp outreach without requiring a separate repo script.
