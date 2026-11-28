from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AGENTS_MD = ROOT / "AGENTS.md"


def test_agents_md_pointers_and_rules():
    assert AGENTS_MD.exists(), "AGENTS.md must exist at repo root"
    content = AGENTS_MD.read_text(encoding="utf-8")
    lines = content.splitlines()

    # Must be at most 60 lines
    assert len(lines) <= 60, f"AGENTS.md must be at most 60 lines, but has {len(lines)}"

    # Required pointers
    assert "./setup" in content, "AGENTS.md must name ./setup"
    assert "./verify" in content, "AGENTS.md must name ./verify"
    assert "VERIFY_JOURNEYS" in content, "AGENTS.md must name VERIFY_JOURNEYS"
    assert "checks/lint" in content, "AGENTS.md must name checks/lint"
    assert "verifier/feature-map.json" in content, "AGENTS.md must name verifier/feature-map.json"

    # Server / dev startup commands that must NOT be present
    forbidden_terms = ["./start.sh", "uvicorn", "npm run dev", "mcp_server.py"]
    for term in forbidden_terms:
        assert term not in content, f"AGENTS.md must not contain '{term}'"

    # Keeps each of the five safety rule titles
    rule_titles = [
        "Daily Channel Limits",
        "Do-Not-Contact Guard",
        "Idempotent Delivery Keys",
        "Single-Flight Run Locking",
        "Data Immutability & Audit Trails",
    ]
    for title in rule_titles:
        assert title in content, f"AGENTS.md must keep safety rule title: '{title}'"

    # docs/architecture.md holds the moved architecture text, and AGENTS.md points to it
    arch_doc = ROOT / "docs" / "architecture.md"
    assert arch_doc.exists(), "docs/architecture.md must exist"
    arch_content = arch_doc.read_text(encoding="utf-8")
    assert "Project Architecture Overview" in arch_content
    assert "docs/architecture.md" in content, "AGENTS.md must point to docs/architecture.md"

