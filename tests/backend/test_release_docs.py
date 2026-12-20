from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _read(rel_path: str) -> str:
    path = ROOT / rel_path
    assert path.is_file(), f"Expected file to exist: {rel_path}"
    return path.read_text(encoding="utf-8")


def test_license_remains_intact():
    content = _read("LICENSE")
    assert "Permission is hereby granted, free of charge" in content


def test_readme_contains_required_release_sections():
    content = _read("README.md")
    lower = content.lower()

    # Herald banner at the top
    first_block = "\n".join(content.splitlines()[:15])
    assert "herald" in first_block.lower()
    assert "```" in first_block or "<div" in first_block or "![" in first_block

    # Required sections
    assert "## screenshots" in lower
    assert "## project structure" in lower
    assert "## quickstart" in lower
    assert "## workflows" in lower or "## key workflows" in lower
    assert "demo video" in lower
    assert "placeholder" in lower or "coming soon" in lower

    # Core workflows covered
    for term in ("discovery", "demo build", "outreach", "cli", "slack"):
        assert term in lower, f"README.md missing workflow term: {term}"

    # Links to release documentation and community files
    for ref in ("docs/guides/quickstart.md", "CODE_OF_CONDUCT.md", "SECURITY.md", "LICENSE"):
        assert ref in content, f"README.md missing link/reference to {ref}"


def test_quickstart_guide_exists_and_is_complete():
    content = _read("docs/guides/quickstart.md")
    lower = content.lower()

    assert "prerequisites" in lower
    assert "install" in lower
    assert "environment" in lower or ".env" in lower
    assert "first" in lower and "run" in lower
    assert "./start.sh" in content or "uvicorn" in content


def test_code_of_conduct_exists_and_is_complete():
    content = _read("CODE_OF_CONDUCT.md")
    lower = content.lower()

    assert "contributor covenant" in lower
    assert "our pledge" in lower
    assert "our standards" in lower
    assert "enforcement" in lower


def test_security_policy_exists_and_is_complete():
    content = _read("SECURITY.md")
    lower = content.lower()

    assert "security policy" in lower
    assert "supported versions" in lower
    assert "reporting a vulnerability" in lower
