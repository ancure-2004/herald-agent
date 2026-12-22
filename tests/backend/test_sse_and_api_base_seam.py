from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_SRC = REPO_ROOT / "frontend" / "src"


def test_sse_provider_mounted_in_layout():
    layout = (FRONTEND_SRC / "app" / "layout.tsx").read_text(encoding="utf-8")
    assert "SSEProvider" in layout, "SSEProvider must be imported and mounted in app/layout.tsx"
    assert "<SSEProvider>" in layout or "<SSEProvider " in layout, (
        "layout.tsx must wrap the app in <SSEProvider>"
    )


def test_sse_context_exports_provider_and_hook():
    ctx_path = FRONTEND_SRC / "context" / "SSEContext.tsx"
    assert ctx_path.is_file(), "frontend/src/context/SSEContext.tsx must exist"
    content = ctx_path.read_text(encoding="utf-8")
    assert "export function SSEProvider" in content or "export const SSEProvider" in content
    assert "export function useSSEEvent" in content or "export const useSSEEvent" in content
    assert "NEXT_PUBLIC_API_BASE_URL" in content
    assert "/api/events" in content


def test_multi_device_preview_drawer_no_hardcoded_localhost():
    drawer = (
        FRONTEND_SRC / "features" / "cockpit" / "demo-factory" / "MultiDevicePreviewDrawer.tsx"
    ).read_text(encoding="utf-8")
    assert "http://localhost:8000" not in drawer, (
        "MultiDevicePreviewDrawer.tsx must not hardcode http://localhost:8000"
    )


def test_no_hardcoded_localhost_8000_outside_env_config():
    offenders: list[str] = []
    allowed = {
        (FRONTEND_SRC / "config" / "env.ts").resolve(),
        (FRONTEND_SRC / "lib" / "api.ts").resolve(),
    }
    for path in sorted(FRONTEND_SRC.rglob("*")):
        if not path.is_file():
            continue
        if path.suffix not in {".ts", ".tsx", ".js", ".jsx", ".mjs"}:
            continue
        if path.resolve() in allowed:
            continue
        text = path.read_text(encoding="utf-8")
        if "http://localhost:8000" in text:
            offenders.append(str(path.relative_to(REPO_ROOT)))
    assert not offenders, (
        f"Hardcoded http://localhost:8000 found outside config/env.ts: {offenders}"
    )
