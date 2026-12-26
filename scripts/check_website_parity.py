#!/usr/bin/env python3
"""Verify website claims against the Herald repository.

Fetches https://heraldagent.vercel.app/ and /docs (or reads local HTML fixtures
via --fixture-dir) and checks advertised `herald` CLI commands, Python version
requirements, and MCP tool count against the repository source of truth.
"""

from __future__ import annotations

import argparse
import ast
import html
import json
import re
import sys
import tomllib
import urllib.request
from dataclasses import dataclass
from datetime import date
from pathlib import Path

DEFAULT_URLS = (
    ("index.html", "https://heraldagent.vercel.app/"),
    ("docs.html", "https://heraldagent.vercel.app/docs"),
)


@dataclass(frozen=True)
class RepoFacts:
    cli_commands: dict[str, set[str]]
    min_python: tuple[int, int]
    max_python_exclusive: tuple[int, int] | None
    mcp_tool_count: int


def _parse_version_tuple(raw: str) -> tuple[int, int]:
    parts = raw.split(".")
    major = int(parts[0])
    minor = int(parts[1]) if len(parts) > 1 else 0
    return (major, minor)


def load_python_bounds(repo_root: Path) -> tuple[tuple[int, int], tuple[int, int] | None]:
    pyproject = tomllib.loads((repo_root / "backend" / "pyproject.toml").read_text(encoding="utf-8"))
    spec = pyproject["project"].get("requires-python", ">=3.12")
    min_match = re.search(r">=\s*(\d+\.\d+)", spec)
    max_match = re.search(r"<\s*(\d+\.\d+)", spec)
    min_ver = _parse_version_tuple(min_match.group(1)) if min_match else (3, 12)
    max_ver = _parse_version_tuple(max_match.group(1)) if max_match else None
    return min_ver, max_ver


def load_cli_commands(repo_root: Path) -> dict[str, set[str]]:
    """Extract top-level commands and their subcommands from backend/app/cli*.py."""
    commands: dict[str, set[str]] = {}
    cli_files = sorted((repo_root / "backend" / "app").glob("cli*.py"))

    for cli_file in cli_files:
        tree = ast.parse(cli_file.read_text(encoding="utf-8"), filename=str(cli_file))
        subparser_var_to_cmd: dict[str, str] = {}

        # First pass: locate `cmd = subparsers.add_parser("name", ...)`
        # and `cmd_sub = cmd.add_subparsers(...)`.
        for node in ast.walk(tree):
            if not isinstance(node, ast.Assign) or len(node.targets) != 1:
                continue
            target = node.targets[0]
            if not isinstance(target, ast.Name) or not isinstance(node.value, ast.Call):
                continue
            func = node.value.func
            if (
                isinstance(func, ast.Attribute)
                and func.attr == "add_parser"
                and isinstance(func.value, ast.Name)
                and func.value.id == "subparsers"
                and node.value.args
                and isinstance(node.value.args[0], ast.Constant)
                and isinstance(node.value.args[0].value, str)
            ):
                cmd_name = node.value.args[0].value
                commands.setdefault(cmd_name, set())
                subparser_var_to_cmd[f"{target.id}_sub"] = cmd_name

        # Second pass: locate `x = <cmd>_sub.add_parser("subcmd", ...)`.
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            func = node.func
            if (
                isinstance(func, ast.Attribute)
                and func.attr == "add_parser"
                and isinstance(func.value, ast.Name)
                and func.value.id in subparser_var_to_cmd
                and node.args
                and isinstance(node.args[0], ast.Constant)
                and isinstance(node.args[0].value, str)
            ):
                parent_cmd = subparser_var_to_cmd[func.value.id]
                commands[parent_cmd].add(node.args[0].value)

    return commands


def load_mcp_tool_count(repo_root: Path) -> int:
    """Count entries in TOOLS = [...] in backend/mcp_tools.py without importing deps."""
    mcp_path = repo_root / "backend" / "mcp_tools.py"
    tree = ast.parse(mcp_path.read_text(encoding="utf-8"), filename=str(mcp_path))
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id == "TOOLS" and isinstance(node.value, ast.List):
                    return len(node.value.elts)
        if (
            isinstance(node, ast.AnnAssign)
            and isinstance(node.target, ast.Name)
            and node.target.id == "TOOLS"
            and isinstance(node.value, ast.List)
        ):
            return len(node.value.elts)
    raise RuntimeError(f"Could not find TOOLS list literal in {mcp_path}")


def load_repo_facts(repo_root: Path) -> RepoFacts:
    min_py, max_py = load_python_bounds(repo_root)
    return RepoFacts(
        cli_commands=load_cli_commands(repo_root),
        min_python=min_py,
        max_python_exclusive=max_py,
        mcp_tool_count=load_mcp_tool_count(repo_root),
    )


def load_allowlist(allowlist_path: Path, today: date) -> tuple[set[str], list[str]]:
    errors: list[str] = []
    allowed_cli: set[str] = set()
    if not allowlist_path.exists():
        return allowed_cli, errors

    data = json.loads(allowlist_path.read_text(encoding="utf-8"))
    top_expires = data.get("expires")
    if top_expires and today > date.fromisoformat(top_expires):
        errors.append(f"Allowlist {allowlist_path} expired on {top_expires} (today: {today.isoformat()}).")

    for item in data.get("items", []):
        item_expires = item.get("expires") or top_expires
        value = item.get("value", "")
        if item_expires and today > date.fromisoformat(item_expires):
            errors.append(
                f"Allowlist entry {value!r} expired on {item_expires} (today: {today.isoformat()})."
            )
            continue
        if item.get("kind") == "cli_command":
            allowed_cli.add(value.strip())

    return allowed_cli, errors


def fetch_pages(fixture_dir: Path | None) -> list[tuple[str, str]]:
    pages: list[tuple[str, str]] = []
    if fixture_dir is not None:
        for html_file in sorted(fixture_dir.glob("*.html")):
            pages.append((html_file.name, html_file.read_text(encoding="utf-8")))
        if not pages:
            raise FileNotFoundError(f"No .html fixtures found in {fixture_dir}")
        return pages

    for name, url in DEFAULT_URLS:
        req = urllib.request.Request(url, headers={"User-Agent": "herald-parity-check/1.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            pages.append((name, resp.read().decode("utf-8", errors="replace")))
    return pages


def _strip_tags(raw_html: str) -> str:
    no_scripts = re.sub(r"<(script|style)\b[^>]*>.*?</\1>", " ", raw_html, flags=re.I | re.S)
    text = re.sub(r"<[^>]+>", " ", no_scripts)
    return html.unescape(text)


def _extract_code_blocks(raw_html: str) -> list[str]:
    blocks = re.findall(r"<code\b[^>]*>(.*?)</code>", raw_html, flags=re.I | re.S)
    return [html.unescape(re.sub(r"<[^>]+>", "", b)) for b in blocks]


def check_page(name: str, raw_html: str, facts: RepoFacts, allowed_cli: set[str]) -> list[str]:
    errors: list[str] = []
    plain_text = _strip_tags(raw_html)

    # 1. CLI commands inside <code> blocks.
    for block in _extract_code_blocks(raw_html):
        for line in block.splitlines():
            for match in re.finditer(r"\bherald\s+([a-z][a-z0-9-]*)(?:\s+([a-z][a-z0-9-]*))?", line):
                cmd, subcmd = match.group(1), match.group(2)
                full_cmd = f"herald {cmd}"
                full_sub = f"herald {cmd} {subcmd}" if subcmd else full_cmd
                if full_cmd in allowed_cli or full_sub in allowed_cli:
                    continue
                if cmd not in facts.cli_commands:
                    errors.append(f"[{name}] Unknown CLI command advertised: '{full_sub}'")
                    continue
                if subcmd and subcmd not in facts.cli_commands[cmd]:
                    errors.append(f"[{name}] Unknown CLI subcommand advertised: '{full_sub}'")

    # 2. MCP tool counts in visible text.
    mcp_patterns = (
        r"\b(\d+)\s+MCP\s+tools?\b",
        r"\bMCP\s+(?:server|stdio)[^.\n]{0,30}?\b(\d+)\s+tools?\b",
    )
    for pattern in mcp_patterns:
        for match in re.finditer(pattern, plain_text, flags=re.I):
            claimed = int(match.group(1))
            if claimed != facts.mcp_tool_count:
                errors.append(
                    f"[{name}] Advertised MCP tool count {claimed} does not match repo ({facts.mcp_tool_count})"
                )

    # 3. Python version requirement in visible text.
    for match in re.finditer(r"\bPython\s+(\d+\.\d+)(?:\+)?\b", plain_text, flags=re.I):
        claimed = _parse_version_tuple(match.group(1))
        if claimed < facts.min_python:
            errors.append(
                f"[{name}] Advertised Python {match.group(1)} is below repo minimum {facts.min_python[0]}.{facts.min_python[1]}"
            )
        elif facts.max_python_exclusive is not None and claimed >= facts.max_python_exclusive:
            errors.append(
                f"[{name}] Advertised Python {match.group(1)} is outside repo upper bound "
                f"<{facts.max_python_exclusive[0]}.{facts.max_python_exclusive[1]}"
            )

    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check Herald website claims against the repo.")
    parser.add_argument("--fixture-dir", type=Path, default=None, help="Read local *.html fixtures instead of fetching live URLs.")
    parser.add_argument("--allowlist", type=Path, default=Path(".github/parity-allowlist.json"), help="Path to time-boxed allowlist JSON.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parents[1], help="Path to repository root.")
    parser.add_argument("--today", type=str, default=None, help="Override today's date (YYYY-MM-DD) for allowlist expiry checks.")
    args = parser.parse_args(argv)

    today = date.fromisoformat(args.today) if args.today else date.today()
    facts = load_repo_facts(args.repo_root)
    allowed_cli, errors = load_allowlist(args.allowlist, today)

    pages = fetch_pages(args.fixture_dir)
    for name, raw_html in pages:
        errors.extend(check_page(name, raw_html, facts, allowed_cli))

    if errors:
        print("Website-to-repo parity check FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        f"Website-to-repo parity check PASSED "
        f"({len(pages)} pages, {len(facts.cli_commands)} CLI groups, {facts.mcp_tool_count} MCP tools)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
