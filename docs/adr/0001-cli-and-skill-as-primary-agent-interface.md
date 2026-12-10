# CLI and SKILL.md as Primary Agent Interface

Herald exposes an agent-first `herald` CLI entry point with compact `--json` output and a progressive-disclosure `skills/herald/SKILL.md` as its primary agent interface. Loading dozens of MCP tool schemas upfront bloats agent context windows and slows down every turn, whereas a CLI plus skill lets agents discover and invoke only the commands they need.

## Considered Options

- **Keep MCP server as primary interface**: Rejected because eager tool schema loading consumes significant context budget and couples agent workflows to MCP server lifecycle management; `mcp_server.py` is retained only as an optional legacy adapter.
- **HTTP-only REST API**: Rejected because agents in terminal sessions still need a discoverable, scriptable wrapper with concise structured output.
