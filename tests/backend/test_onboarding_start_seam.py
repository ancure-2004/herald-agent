"""Seam tests for Python >=3.12 floor and ./start.sh fresh-clone safety."""

from __future__ import annotations

import os
import socket
import subprocess
import sys
import time
import tomllib
from pathlib import Path

from packaging.specifiers import SpecifierSet
from packaging.version import Version

REPO_ROOT = Path(__file__).resolve().parents[2]
PYPROJECT_PATH = REPO_ROOT / "backend" / "pyproject.toml"
START_SH_PATH = REPO_ROOT / "start.sh"


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def test_pyproject_requires_python_accepts_312_313_314() -> None:
    data = tomllib.loads(PYPROJECT_PATH.read_text(encoding="utf-8"))
    spec_str = data["project"]["requires-python"]
    spec = SpecifierSet(spec_str)

    assert Version("3.12.0") in spec, f"{spec_str} must accept Python 3.12"
    assert Version("3.13.0") in spec, f"{spec_str} must accept Python 3.13"
    assert Version("3.14.0") in spec, f"{spec_str} must accept Python 3.14"
    assert Version("3.11.9") not in spec, f"{spec_str} must reject Python 3.11"
    assert Version("3.15.0") not in spec, f"{spec_str} must reject Python 3.15"


def test_start_sh_exports_telemetry_disabled_and_installs_missing_node_modules() -> None:
    content = START_SH_PATH.read_text(encoding="utf-8")
    assert "export NEXT_TELEMETRY_DISABLED=1" in content
    assert "node_modules" in content
    assert "npm install" in content
    assert "FRONTEND_DIR" in content
    assert "ENGINE_DIR" in content


def test_start_sh_refuses_busy_port_non_interactively_without_killing_listener() -> None:
    port = _free_port()
    listener = subprocess.Popen(
        [
            sys.executable,
            "-c",
            (
                "import socket, time; "
                "s = socket.socket(); "
                "s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); "
                f"s.bind(('127.0.0.1', {port})); "
                "s.listen(1); "
                "time.sleep(30)"
            ),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        # Wait until port is accepting connections
        deadline = time.time() + 5.0
        while time.time() < deadline:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
                if probe.connect_ex(("127.0.0.1", port)) == 0:
                    break
            time.sleep(0.05)

        env = os.environ.copy()
        env["ENGINE_PORT"] = str(port)
        result = subprocess.run(
            ["bash", str(START_SH_PATH)],
            cwd=REPO_ROOT,
            env=env,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )

        assert result.returncode != 0, (
            f"start.sh must exit non-zero when port {port} is busy in non-interactive mode. "
            f"stdout={result.stdout!r} stderr={result.stderr!r}"
        )
        assert listener.poll() is None, "start.sh must NOT kill the busy port listener without --force"
        combined = result.stdout + result.stderr
        assert str(port) in combined
        assert "--force" in combined
    finally:
        if listener.poll() is None:
            listener.terminate()
            listener.wait(timeout=5)


def test_start_sh_monitors_child_pids_on_startup() -> None:
    content = START_SH_PATH.read_text(encoding="utf-8")
    assert "kill -0" in content, "start.sh must check child PID liveness on startup"
    assert "Herald Engine is running" in content
