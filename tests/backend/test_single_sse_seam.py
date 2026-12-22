from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_SRC = REPO_ROOT / "frontend" / "src"

ALLOWED_FILES = {
    FRONTEND_SRC / "context" / "SSEContext.tsx",
    FRONTEND_SRC / "hooks" / "useSSE.ts",
    FRONTEND_SRC / "components" / "ui" / "LiveLogTerminal.tsx",
}

SOURCE_SUFFIXES = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"}


def test_no_extra_event_source_instances():
    offenders: list[str] = []

    for path in sorted(FRONTEND_SRC.rglob("*")):
        if not path.is_file() or path.suffix not in SOURCE_SUFFIXES:
            continue
        if path in ALLOWED_FILES:
            continue
        text = path.read_text(encoding="utf-8")
        if "new EventSource(" in text:
            offenders.append(str(path.relative_to(REPO_ROOT)))

    assert not offenders, (
        "Direct `new EventSource(` found outside allowed SSE files: "
        + ", ".join(offenders)
    )
