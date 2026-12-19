"""Tests for progressive-disclosure `skills/herald/SKILL.md` and optional MCP import."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SKILL_PATH = REPO_ROOT / "skills" / "herald" / "SKILL.md"


def _parse_frontmatter(text: str) -> dict[str, str]:
    lines = text.splitlines()
    assert lines and lines[0].strip() == "---", "SKILL.md must start with YAML frontmatter '---'"
    try:
        end_idx = lines[1:].index("---") + 1
    except ValueError as exc:
        raise AssertionError("SKILL.md YAML frontmatter is missing closing '---'") from exc

    data: dict[str, str] = {}
    for raw in lines[1:end_idx]:
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        assert ":" in line, f"Invalid frontmatter line: {raw!r}"
        key, value = line.split(":", 1)
        data[key.strip()] = value.strip().strip('"').strip("'")
    return data


def test_skill_exists_has_valid_frontmatter_and_is_concise() -> None:
    assert SKILL_PATH.is_file(), f"Missing {SKILL_PATH}"
    content = SKILL_PATH.read_text(encoding="utf-8")
    lines = content.splitlines()
    assert len(lines) < 150, f"SKILL.md must be under 150 lines, got {len(lines)}"

    frontmatter = _parse_frontmatter(content)
    assert frontmatter.get("name") == "herald"
    assert frontmatter.get("description"), "Frontmatter 'description' must be non-empty"


def test_skill_documents_all_cli_groups_with_json_examples() -> None:
    content = SKILL_PATH.read_text(encoding="utf-8")
    for group in ("herald discover", "herald leads", "herald demo", "herald outbox"):
        assert group in content, f"Missing CLI group documentation for {group!r}"
    assert "--json" in content, "SKILL.md must include --json examples"
    assert "--pre-verified" in content, "SKILL.md must document --pre-verified import usage"


def test_app_main_does_not_import_mcp_server_by_default() -> None:
    backend_dir = REPO_ROOT / "backend"
    proc = subprocess.run(
        [
            sys.executable,
            "-c",
            (
                "import sys; "
                "import app.main; "
                "assert 'mcp_server' not in sys.modules, 'mcp_server was eagerly imported'; "
                "assert not any(m.endswith('.mcp_server') for m in sys.modules)"
            ),
        ],
        cwd=str(backend_dir),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"Unexpected mcp_server import:\n{proc.stderr}\n{proc.stdout}"
