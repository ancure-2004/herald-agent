import logging
import os
import subprocess
import tempfile
import time
from typing import Any, Dict, List, Optional

import httpx

from app.autopilot.search.base import SearchUnavailable

logger = logging.getLogger("personal_os.autopilot.search.searxng")

DEFAULT_BASE_URL = "http://localhost:8080"
DEFAULT_CONTAINER_NAME = "herald-searxng"
DEFAULT_IMAGE = "searxng/searxng"

_SEARXNG_SETTINGS_YAML = (
    "use_default_settings: true\n"
    "server:\n"
    '  secret_key: "herald-local-searxng-secret"\n'
    "  limiter: false\n"
    "search:\n"
    "  formats:\n"
    "    - html\n"
    "    - json\n"
)


class SearXNGSession:
    """Context manager that runs a local SearXNG Docker container on demand.

    Starts the container on ``__enter__``, waits until it responds HTTP 200,
    and always stops and removes it on ``__exit__`` (even when an exception is raised).
    """

    def __init__(
        self,
        base_url: str = DEFAULT_BASE_URL,
        container_name: str = DEFAULT_CONTAINER_NAME,
        image: str = DEFAULT_IMAGE,
        port: int = 8080,
        ready_timeout: float = 15.0,
        poll_interval: float = 0.5,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.container_name = container_name
        self.image = image
        self.port = port
        self.ready_timeout = ready_timeout
        self.poll_interval = poll_interval
        self._started = False
        self._settings_path: Optional[str] = None

    def _cleanup_settings_file(self) -> None:
        if self._settings_path:
            try:
                os.remove(self._settings_path)
            except FileNotFoundError:
                pass
            self._settings_path = None

    def __enter__(self) -> "SearXNGSession":
        with tempfile.NamedTemporaryFile(
            mode="w",
            prefix="herald-searxng-",
            suffix=".yml",
            delete=False,
            encoding="utf-8",
        ) as fh:
            fh.write(_SEARXNG_SETTINGS_YAML)
            self._settings_path = fh.name
        os.chmod(self._settings_path, 0o644)

        cmd = [
            "docker",
            "run",
            "-d",
            "--rm",
            "--name",
            self.container_name,
            "-p",
            f"{self.port}:8080",
            "-v",
            f"{self._settings_path}:/etc/searxng/settings.yml:ro",
            self.image,
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        except Exception as exc:
            self._cleanup_settings_file()
            raise SearchUnavailable(f"Failed to start SearXNG container: {exc}") from exc

        if proc.returncode != 0:
            self._cleanup_settings_file()
            raise SearchUnavailable(
                f"Docker failed to start SearXNG container (exit {proc.returncode}): {proc.stderr}".strip()
            )

        self._started = True
        try:
            self._wait_until_ready()
        except Exception:
            self._stop_container()
            raise
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        if self._started:
            self._stop_container()

    def _wait_until_ready(self) -> None:
        deadline = time.monotonic() + self.ready_timeout
        while time.monotonic() < deadline:
            try:
                resp = httpx.get(self.base_url, timeout=2.0)
                if resp.status_code == 200:
                    return
            except Exception:
                pass
            time.sleep(self.poll_interval)
        raise SearchUnavailable(
            f"SearXNG at {self.base_url} did not become ready within {self.ready_timeout}s"
        )

    def _stop_container(self) -> None:
        self._started = False
        try:
            subprocess.run(
                ["docker", "rm", "-f", self.container_name],
                capture_output=True,
                text=True,
                check=False,
            )
        except Exception as exc:
            logger.warning("Failed to remove SearXNG container '%s': %s", self.container_name, exc)
        finally:
            self._cleanup_settings_file()


class SearXNGSearchProvider:
    name = "searxng"

    def __init__(self, base_url: str = DEFAULT_BASE_URL, timeout: float = 10.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def search(
        self,
        query: str,
        max_results: int = 8,
        num_results: Optional[int] = None,
        **kwargs: Any,
    ) -> List[Dict[str, Any]]:
        """Query local SearXNG JSON API and return normalized {title, link, snippet} results."""
        limit = num_results if num_results is not None else max_results
        url = f"{self.base_url}/search"
        try:
            resp = httpx.get(
                url,
                params={"format": "json", "q": query},
                timeout=self.timeout,
            )
        except Exception as exc:
            raise SearchUnavailable(f"SearXNG search failed: {exc}") from exc

        if resp.status_code != 200:
            raise SearchUnavailable(f"SearXNG returned HTTP {resp.status_code}")

        try:
            payload = resp.json()
        except Exception as exc:
            raise SearchUnavailable(f"SearXNG returned invalid JSON: {exc}") from exc

        raw_results = payload.get("results", [])[:limit]
        return [
            {
                "title": r.get("title", ""),
                "link": r.get("url") or r.get("href") or r.get("link", ""),
                "snippet": r.get("content") or r.get("snippet") or r.get("body", ""),
            }
            for r in raw_results
        ]
