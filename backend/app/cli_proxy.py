"""Live backend proxy with fast reachability check and local workflow_runner fallback."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any, Callable, Dict, Optional, TypeVar

from app.services import WorkflowConflictError

T = TypeVar("T")

_DEFAULT_API_BASE_URL = "http://127.0.0.1:8000"
_DEFAULT_TIMEOUT = 0.2
_MAX_TIMEOUT = 0.2


def resolve_api_base_url(base_url: Optional[str] = None) -> str:
    """Resolve the backend API base URL from argument, env, or local default."""
    url = base_url if base_url is not None else os.environ.get("HERALD_API_BASE_URL")
    return (url or _DEFAULT_API_BASE_URL).rstrip("/")


def dispatch_workflow(
    endpoint: str,
    payload: Optional[Dict[str, Any]],
    local_fn: Callable[[], T],
    *,
    base_url: Optional[str] = None,
    timeout: float = _DEFAULT_TIMEOUT,
    job_type: str = "workflow",
) -> Any:
    """Forward a CLI workflow trigger to the live backend, or fall back locally if offline.

    Raises:
        WorkflowConflictError: If the live backend returns HTTP 409 Conflict.
            Does NOT fall back locally on conflict.
    """
    url = f"{resolve_api_base_url(base_url)}/{endpoint.lstrip('/')}"
    data = json.dumps(payload or {}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    bounded_timeout = max(0.01, min(timeout, _MAX_TIMEOUT))

    try:
        with urllib.request.urlopen(req, timeout=bounded_timeout) as resp:
            raw = resp.read()
            if not raw:
                return {}
            return json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 409:
            detail = f"Workflow '{job_type}' is already running on the backend (HTTP 409)"
            try:
                body = exc.read()
                if body:
                    parsed = json.loads(body.decode("utf-8"))
                    if isinstance(parsed, dict) and parsed.get("detail"):
                        detail = str(parsed["detail"])
            except (OSError, ValueError, TypeError):
                pass
            raise WorkflowConflictError(detail, job_type=job_type) from exc
        raise
    except (urllib.error.URLError, TimeoutError, OSError):
        # Backend is unreachable/offline: run the exact same local workflow_runner function.
        return local_fn()
