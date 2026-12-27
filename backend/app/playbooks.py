"""Playbook YAML schema, loader, and `herald playbook` CLI subcommands."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, Field, ValidationError


class PlaybookError(Exception):
    """Structured error raised when loading or validating a Playbook."""

    def __init__(self, message: str, code: str = "playbook_error") -> None:
        super().__init__(message)
        self.message = message
        self.code = code


class DiscoveryConfig(BaseModel):
    query: str
    query_template: str
    city: str
    country: str
    localities: list[str]
    filters: dict[str, Any] = Field(default_factory=dict)


class DemoConfig(BaseModel):
    engine: str
    accent_color: str
    accent_palette: dict[str, str] = Field(default_factory=dict)
    service_highlights: list[str] = Field(default_factory=list)


class FollowupStep(BaseModel):
    day_offset: int
    step: str
    label: str


class OutreachConfig(BaseModel):
    default_channel: str
    allowed_channels: list[str]
    draft_templates: dict[str, str] = Field(default_factory=dict)
    followup_cadence: list[FollowupStep] = Field(default_factory=list)


class SafetyConfig(BaseModel):
    dry_mode: bool = True
    daily_caps: dict[str, int] = Field(default_factory=dict)
    respect_dnc: bool = True


class Playbook(BaseModel):
    name: str
    description: str = ""
    discovery: DiscoveryConfig
    demo: DemoConfig
    outreach: OutreachConfig
    safety: SafetyConfig


def default_playbooks_dir() -> Path:
    """Return the default repository `playbooks/` directory."""
    return Path(__file__).resolve().parents[2] / "playbooks"


def load_playbook(path: str | Path) -> Playbook:
    """Load and validate a 4-section Playbook YAML file."""
    target = Path(path)
    if not target.exists():
        raise PlaybookError(f"Playbook file not found: {target}", code="not_found")
    try:
        raw_text = target.read_text(encoding="utf-8")
        data = yaml.safe_load(raw_text)
    except yaml.YAMLError as exc:
        raise PlaybookError(f"Invalid YAML in {target}: {exc}", code="invalid_yaml") from exc
    if not isinstance(data, dict):
        raise PlaybookError(
            f"Playbook YAML in {target} must be a mapping at the root level",
            code="validation_error",
        )
    try:
        return Playbook.model_validate(data)
    except ValidationError as exc:
        raise PlaybookError(f"Invalid playbook {target}: {exc}", code="validation_error") from exc


def resolve_playbook_path(name_or_path: str, playbooks_dir: Path | None = None) -> Path:
    """Resolve a Playbook name or explicit file path."""
    candidate = Path(name_or_path)
    if candidate.exists():
        return candidate
    base = playbooks_dir or default_playbooks_dir()
    for suffix in (".yaml", ".yml"):
        resolved = base / f"{name_or_path}{suffix}"
        if resolved.exists():
            return resolved
    raise PlaybookError(f"Playbook not found: {name_or_path}", code="not_found")


def list_playbooks(playbooks_dir: Path | None = None) -> list[dict[str, Any]]:
    """List available Playbooks in the playbooks directory."""
    base = playbooks_dir or default_playbooks_dir()
    if not base.exists():
        return []
    entries: list[dict[str, Any]] = []
    for path in sorted(list(base.glob("*.yaml")) + list(base.glob("*.yml"))):
        pb = load_playbook(path)
        entries.append(
            {
                "name": pb.name,
                "description": pb.description,
                "path": str(path),
            }
        )
    return entries


def _cli_error(message: str, code: str = "cli_error", exit_code: int = 1) -> Exception:
    main_mod = sys.modules.get("__main__")
    if main_mod is not None and hasattr(main_mod, "CLIError"):
        return main_mod.CLIError(message=message, code=code, exit_code=exit_code)
    from app.cli import CLIError

    return CLIError(message=message, code=code, exit_code=exit_code)


def _handle_playbook_list(_args: argparse.Namespace) -> dict[str, Any]:
    try:
        return {"ok": True, "playbooks": list_playbooks()}
    except PlaybookError as exc:
        raise _cli_error(message=exc.message, code=exc.code, exit_code=1) from exc


def _handle_playbook_show(args: argparse.Namespace) -> dict[str, Any]:
    try:
        path = resolve_playbook_path(args.target)
        pb = load_playbook(path)
        return {"ok": True, "path": str(path), "playbook": pb.model_dump()}
    except PlaybookError as exc:
        raise _cli_error(message=exc.message, code=exc.code, exit_code=1) from exc


def _handle_playbook_validate(args: argparse.Namespace) -> dict[str, Any]:
    try:
        path = Path(args.path)
        pb = load_playbook(path)
        return {"ok": True, "path": str(path), "playbook": pb.model_dump()}
    except PlaybookError as exc:
        raise _cli_error(message=exc.message, code=exc.code, exit_code=1) from exc


def register_playbook_subcommand(
    subparsers: Any,
    add_json_flag: Callable[[argparse.ArgumentParser], None],
) -> None:
    """Register `herald playbook list|show|validate` subcommands."""
    playbook = subparsers.add_parser("playbook", help="Manage Playbook YAML recipes")
    playbook_sub = playbook.add_subparsers(dest="subcommand", required=True)

    pb_list = playbook_sub.add_parser("list", help="List available Playbooks")
    add_json_flag(pb_list)
    pb_list.set_defaults(handler=_handle_playbook_list)

    pb_show = playbook_sub.add_parser("show", help="Show a parsed Playbook by name or path")
    pb_show.add_argument("target", help="Playbook name or YAML file path")
    add_json_flag(pb_show)
    pb_show.set_defaults(handler=_handle_playbook_show)

    pb_validate = playbook_sub.add_parser("validate", help="Validate a Playbook YAML file")
    pb_validate.add_argument("path", help="Path to Playbook YAML file")
    add_json_flag(pb_validate)
    pb_validate.set_defaults(handler=_handle_playbook_validate)
