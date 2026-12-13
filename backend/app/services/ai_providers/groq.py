import json
import logging
import time
from typing import Any, Dict, Iterator, Optional

import httpx

from app.core.exceptions import AINotConfiguredError, AIProviderError
from app.services.ai_providers.base import LLMProvider

# Default models
GEMINI_DEFAULT_MODEL = "gemini-2.5-flash"
GROQ_DEFAULT_MODEL = "llama-3.3-70b-versatile"
LOCAL_CLI_DEFAULT_MODEL = "gemini-3.8-flash-low"




logger = logging.getLogger("personal_os.ai_service")


class GroqProvider(LLMProvider):
    """Groq BYOK provider via OpenAI-compatible REST API."""

    BASE_URL = "https://api.groq.com/openai/v1/chat/completions"

    def __init__(self, api_key: str, model: str = GROQ_DEFAULT_MODEL):
        self.api_key = api_key.strip()
        self.model = model.strip() or GROQ_DEFAULT_MODEL

    def generate_json(
        self,
        prompt: str,
        json_schema: Optional[Dict[str, Any]] = None,
        timeout_seconds: float = 30.0,
    ) -> Any:
        if not self.api_key:
            raise AINotConfiguredError(
                "Groq API key is not configured.",
                details={"provider": "groq"},
            )

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        system_content = "You are an AI assistant that only outputs valid JSON."
        if json_schema:
            system_content += f" Output must strictly match this JSON schema: {json.dumps(json_schema)}"

        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_content},
                {"role": "user", "content": prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
        }

        explicit_timeout = httpx.Timeout(
            timeout=timeout_seconds,
            connect=10.0,
            read=timeout_seconds,
            write=10.0,
        )
        max_attempts = 3
        backoffs = [1.0, 2.0, 4.0]
        last_error: Optional[Exception] = None

        for attempt in range(max_attempts):
            try:
                with httpx.Client(timeout=explicit_timeout) as client:
                    resp = client.post(self.BASE_URL, headers=headers, json=payload)
                    if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_attempts - 1:
                        retry_after_str = resp.headers.get("Retry-After")
                        delay = float(retry_after_str) if retry_after_str and retry_after_str.isdigit() else backoffs[attempt]
                        logger.warning(
                            "Groq API returned status %d. Backing off for %.1fs (attempt %d/%d)...",
                            resp.status_code,
                            delay,
                            attempt + 1,
                            max_attempts,
                        )
                        time.sleep(delay)
                        continue

                    if resp.status_code != 200:
                        err_body = resp.text
                        raise AIProviderError(
                            f"Groq API error (status {resp.status_code}): {err_body}",
                            details={"provider": "groq", "status_code": resp.status_code, "body": err_body[:500]},
                        )
                    data = resp.json()
                    choices = data.get("choices") or []
                    if not choices:
                        raise AIProviderError("Groq returned empty choices.", details={"provider": "groq"})
                    content = choices[0].get("message", {}).get("content", "").strip()
                    return json.loads(content)
            except (AINotConfiguredError, AIProviderError):
                raise
            except json.JSONDecodeError as e:
                raise AIProviderError(
                    f"Failed to parse Groq response as JSON: {e}",
                    details={"provider": "groq"},
                ) from e
            except (httpx.TimeoutException, httpx.NetworkError) as e:
                last_error = e
                if attempt < max_attempts - 1:
                    delay = backoffs[attempt]
                    logger.warning(
                        "Groq API network/timeout failure (%s). Retrying in %.1fs (attempt %d/%d)...",
                        e,
                        delay,
                        attempt + 1,
                        max_attempts,
                    )
                    time.sleep(delay)
                    continue
                raise AIProviderError(
                    f"Groq API request timed out or network failed after {max_attempts} attempts: {e}",
                    details={"provider": "groq", "error": str(e)},
                ) from e
            except Exception as e:
                raise AIProviderError(
                    f"Groq API request failed: {e}",
                    details={"provider": "groq", "error": str(e)},
                ) from e

        if last_error:
            raise AIProviderError(
                f"Groq API request failed after {max_attempts} attempts: {last_error}",
                details={"provider": "groq", "error": str(last_error)},
            ) from last_error

    def test_connection(self) -> Dict[str, Any]:
        if not self.api_key:
            raise AINotConfiguredError("Groq API key is missing.", details={"provider": "groq"})
        test_schema = {
            "type": "object",
            "properties": {"status": {"type": "string"}},
            "required": ["status"],
        }
        res = self.generate_json("Respond with JSON status ok", json_schema=test_schema, timeout_seconds=15.0)
        return {
            "ok": True,
            "provider": "groq",
            "model": self.model,
            "message": "Successfully connected to Groq API.",
            "sample_response": res,
        }

    def generate_stream(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        timeout_seconds: float = 30.0,
    ) -> Iterator[str]:
        if not self.api_key:
            raise AINotConfiguredError(
                "Groq API key is not configured.",
                details={"provider": "groq"},
            )

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        messages = []
        if system_instruction:
            messages.append({"role": "system", "content": system_instruction})
        messages.append({"role": "user", "content": prompt})

        payload = {
            "model": self.model,
            "messages": messages,
            "stream": True,
            "temperature": 0.2,
        }

        explicit_timeout = httpx.Timeout(
            timeout=timeout_seconds,
            connect=10.0,
            read=timeout_seconds,
            write=10.0,
        )

        try:
            with httpx.Client(timeout=explicit_timeout) as client:
                with client.stream("POST", self.BASE_URL, headers=headers, json=payload) as resp:
                    if resp.status_code != 200:
                        err_body = resp.read().decode("utf-8", errors="replace")
                        raise AIProviderError(
                            f"Groq API stream error (status {resp.status_code}): {err_body}",
                            details={"provider": "groq", "status_code": resp.status_code},
                        )

                    for line in resp.iter_lines():
                        if not line:
                            continue
                        line_str = line.strip()
                        if line_str.startswith("data:"):
                            data_str = line_str[5:].strip()
                            if data_str == "[DONE]":
                                break
                            try:
                                chunk = json.loads(data_str)
                                choices = chunk.get("choices") or []
                                if choices:
                                    delta = choices[0].get("delta") or {}
                                    delta_text = delta.get("content", "")
                                    if delta_text:
                                        yield delta_text
                            except Exception:
                                continue
        except (AINotConfiguredError, AIProviderError):
            raise
        except Exception as e:
            raise AIProviderError(f"Groq streaming request failed: {e}") from e


# ---------------------------------------------------------------------------
# High-Level AIService
# ---------------------------------------------------------------------------

