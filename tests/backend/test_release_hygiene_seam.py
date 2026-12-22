from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

ROOT = Path(__file__).resolve().parents[2]


def test_dead_files_are_deleted():
    dead_files = [
        ROOT / "backend" / "app" / "models.py",
        ROOT / "backend" / "app" / "schemas.py",
        ROOT / "frontend" / "src" / "lib" / "api.ts",
        ROOT / "frontend" / "src" / "features" / "board" / "kanban_collapse_verifier.mjs",
    ]
    for path in dead_files:
        assert not path.exists(), f"Dead file should be deleted: {path.relative_to(ROOT)}"


def test_license_has_no_template_placeholders():
    license_file = ROOT / "LICENSE"
    assert license_file.exists(), "LICENSE file is missing"
    text = license_file.read_text(encoding="utf-8")
    assert "{{" not in text, "LICENSE must not contain '{{' template placeholders"
    assert "Copyright (c) 2026 ancure-2004" in text


def test_copy_lead_video_rejects_path_outside_recordings_root(tmp_path):
    from app.controllers.lead_controller import LeadController

    outside_file = tmp_path / "secret.mp4"
    outside_file.write_bytes(b"fake video data")

    fake_db = MagicMock()
    with patch(
        "app.controllers.lead_controller.LeadService.find_lead_recording_path",
        return_value=str(outside_file),
    ), patch("subprocess.Popen") as mock_popen:
        with pytest.raises(HTTPException) as exc_info:
            LeadController.copy_lead_video(fake_db, lead_id=1)

        assert exc_info.value.status_code == 400
        mock_popen.assert_not_called()


def test_start_sh_honors_engine_port_and_user_scoped_venv():
    start_sh = ROOT / "start.sh"
    assert start_sh.exists(), "start.sh is missing"
    text = start_sh.read_text(encoding="utf-8")
    assert "ENGINE_PORT" in text, "start.sh must allow ENGINE_PORT env override"
    assert "/tmp/crm_backend_venv" not in text, (
        "start.sh must not use hardcoded /tmp/crm_backend_venv"
    )


def test_frontend_env_uses_only_next_public_api_base_url():
    env_ts = ROOT / "frontend" / "src" / "config" / "env.ts"
    assert env_ts.exists(), "frontend/src/config/env.ts is missing"
    text = env_ts.read_text(encoding="utf-8")
    assert "NEXT_PUBLIC_API_BASE_URL" in text
    assert "NEXT_PUBLIC_API_URL" not in text, (
        "frontend/src/config/env.ts must remove undocumented NEXT_PUBLIC_API_URL fallback"
    )
