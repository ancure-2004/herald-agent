import json
import logging
import os
import shutil
import subprocess
from typing import Any, Dict, Iterator, Optional

from app.core.exceptions import AINotConfiguredError, AIProviderError
from app.services.ai_providers.base import LLMProvider

# Default models
GEMINI_DEFAULT_MODEL = "gemini-2.5-flash"
GROQ_DEFAULT_MODEL = "llama-3.3-70b-versatile"
LOCAL_CLI_DEFAULT_MODEL = "gemini-3.8-flash-low"




logger = logging.getLogger("personal_os.ai_service")


class LocalCLIProvider(LLMProvider):
    """Personal mode provider executing the authenticated `agy` CLI bridge with isolated HOME and cwd=/tmp."""

    def __init__(self, model: str = LOCAL_CLI_DEFAULT_MODEL):
        self.model = model

    @classmethod
    def is_available(cls) -> bool:
        return shutil.which("agy") is not None

    def _get_isolated_env(self) -> Dict[str, str]:
        env = os.environ.copy()
        sandbox_home = os.path.expanduser("~/.herald-agy-sandbox")
        os.makedirs(sandbox_home, exist_ok=True)
        env["HOME"] = sandbox_home
        return env

    def generate_json(
        self,
        prompt: str,
        json_schema: Optional[Dict[str, Any]] = None,
        timeout_seconds: float = 45.0,
    ) -> Any:
        if not self.is_available():
            raise AINotConfiguredError(
                "Local CLI 'agy' is not available in PATH.",
                details={"provider": "local_cli"},
            )

        cmd = [
            "agy",
            "--model",
            self.model,
            "--effort",
            "low",
            "--disable-slash-commands",
            "--dangerously-skip-permissions",
            "--output-format",
            "json",
        ]
        if json_schema:
            cmd.extend(["--json-schema", json.dumps(json_schema)])
        cmd.append(f"--print={prompt}")

        env = self._get_isolated_env()

        try:
            res = subprocess.run(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                cwd="/tmp",
                env=env,
                timeout=timeout_seconds,
                check=False,
            )
        except subprocess.TimeoutExpired as e:
            raise AIProviderError(
                f"Local CLI 'agy' timed out after {timeout_seconds}s.",
                details={"provider": "local_cli", "timeout": timeout_seconds},
            ) from e
        except Exception as e:
            raise AIProviderError(
                f"Failed to invoke local CLI 'agy': {e}",
                details={"provider": "local_cli", "error": str(e)},
            ) from e

        if res.returncode != 0:
            err_msg = res.stderr.decode("utf-8", errors="replace").strip()
            raise AIProviderError(
                f"Local CLI 'agy' failed with exit code {res.returncode}: {err_msg}",
                details={"provider": "local_cli", "stderr": err_msg, "code": res.returncode},
            )

        stdout_text = res.stdout.decode("utf-8", errors="replace").strip()
        try:
            envelope = json.loads(stdout_text)
        except Exception as e:
            raise AIProviderError(
                f"Failed to parse outer JSON envelope from agy: {e}",
                details={"provider": "local_cli", "raw": stdout_text[:500]},
            ) from e

        if envelope.get("status") != "SUCCESS":
            raise AIProviderError(
                f"agy returned unsuccessful status: {envelope.get('status')}",
                details={"provider": "local_cli", "envelope": envelope},
            )

        # If --json-schema was passed, agy places the validated output in structured_output
        if "structured_output" in envelope and envelope["structured_output"] is not None:
            return envelope["structured_output"]

        # Otherwise parse from response field
        resp_text = envelope.get("response", "").strip()
        if "```json" in resp_text:
            resp_text = resp_text.split("```json")[1].split("```")[0].strip()
        elif "```" in resp_text:
            resp_text = resp_text.split("```")[1].split("```")[0].strip()

        try:
            return json.loads(resp_text)
        except Exception as e:
            raise AIProviderError(
                f"Failed to parse inner response JSON from agy: {e}",
                details={"provider": "local_cli", "response": resp_text[:500]},
            ) from e

    def test_connection(self) -> Dict[str, Any]:
        """Fast 0-token connection test checking CLI availability and running `agy --version`."""
        if not self.is_available():
            raise AINotConfiguredError("Local CLI 'agy' not found in PATH.", details={"provider": "local_cli"})

        env = self._get_isolated_env()
        try:
            res = subprocess.run(
                ["agy", "--version"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                cwd="/tmp",
                env=env,
                timeout=5.0,
                check=False,
            )
            version_str = res.stdout.decode("utf-8", errors="replace").strip()
            if res.returncode != 0:
                err_msg = res.stderr.decode("utf-8", errors="replace").strip()
                raise AIProviderError(
                    f"agy check failed with exit code {res.returncode}: {err_msg}",
                    details={"provider": "local_cli", "stderr": err_msg},
                )
        except subprocess.TimeoutExpired as e:
            raise AIProviderError("agy --version check timed out.", details={"provider": "local_cli"}) from e
        except Exception as e:
            raise AIProviderError(f"Failed to run agy --version: {e}", details={"provider": "local_cli"}) from e

        return {
            "ok": True,
            "provider": "local_cli",
            "model": self.model,
            "message": f"Connected to local agy CLI bridge (v{version_str}).",
            "sample_response": {"version": version_str, "status": "ok"},
        }

    def generate_stream(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        timeout_seconds: float = 45.0,
    ) -> Iterator[str]:
        if not self.is_available():
            raise AINotConfiguredError(
                "Local CLI 'agy' is not available in PATH.",
                details={"provider": "local_cli"},
            )

        cmd = [
            "agy",
            "--model",
            self.model,
            "--effort",
            "low",
            "--disable-slash-commands",
            "--dangerously-skip-permissions",
        ]
        full_prompt = f"{system_instruction}\n\n{prompt}" if system_instruction else prompt
        cmd.append(f"--print={full_prompt}")

        env = self._get_isolated_env()
        try:
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                cwd="/tmp",
                env=env,
                text=True,
                bufsize=1,
            )
            if proc.stdout:
                for line in iter(proc.stdout.readline, ""):
                    if line:
                        yield line
            proc.wait(timeout=timeout_seconds)
        except Exception as e:
            raise AIProviderError(f"Failed to stream from local CLI 'agy': {e}") from e


