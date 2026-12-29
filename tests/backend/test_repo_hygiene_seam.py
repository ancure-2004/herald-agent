import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_frontend_package_json_is_esm() -> None:
    package_json = json.loads((REPO_ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
    assert package_json.get("type") == "module"


def test_code_of_conduct_has_no_physical_or_physical_typo() -> None:
    content = (REPO_ROOT / "CODE_OF_CONDUCT.md").read_text(encoding="utf-8")
    assert "physical or physical" not in content
