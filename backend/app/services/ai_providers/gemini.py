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


class GeminiProvider(LLMProvider):
    """Google Gemini BYOK provider via direct REST API."""

    BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(self, api_key: str, model: str = GEMINI_DEFAULT_MODEL):
        self.api_key = api_key.strip()
        self.model = model.strip() or GEMINI_DEFAULT_MODEL

    def generate_json(
        self,
        prompt: str,
        json_schema: Optional[Dict[str, Any]] = None,
        timeout_seconds: float = 30.0,
    ) -> Any:
        if not self.api_key:
            raise AINotConfiguredError(
                "Gemini API key is not configured.",
                details={"provider": "gemini"},
            )

        url = f"{self.BASE_URL}/{self.model}:generateContent?key={self.api_key}"
        gen_config: Dict[str, Any] = {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        }
        if json_schema:
            gen_config["responseSchema"] = json_schema

        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": gen_config,
        }

        # Explicit timeout configuration with connect/read bounds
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
                    resp = client.post(url, json=payload)

                    # Handle transient rate limits (429) and server errors (5xx) with bounded backoff
                    if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_attempts - 1:
                        retry_after_str = resp.headers.get("Retry-After")
                        delay = float(retry_after_str) if retry_after_str and retry_after_str.isdigit() else backoffs[attempt]
                        logger.warning(
                            "Gemini API returned status %d. Backing off for %.1fs (attempt %d/%d)...",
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
                            f"Gemini API error (status {resp.status_code}): {err_body}",
                            details={"provider": "gemini", "status_code": resp.status_code, "body": err_body[:500]},
                        )

                    data = resp.json()
                    candidates = data.get("candidates") or []
                    if not candidates:
                        raise AIProviderError(
                            "Gemini returned empty candidates.",
                            details={"provider": "gemini", "response": data},
                        )
                    parts = candidates[0].get("content", {}).get("parts") or []
                    if not parts:
                        raise AIProviderError(
                            "Gemini returned no parts in response.",
                            details={"provider": "gemini", "response": data},
                        )
                    text = parts[0].get("text", "").strip()
                    return json.loads(text)
            except (AINotConfiguredError, AIProviderError):
                raise
            except json.JSONDecodeError as e:
                raise AIProviderError(
                    f"Failed to parse Gemini response as JSON: {e}",
                    details={"provider": "gemini"},
                ) from e
            except (httpx.TimeoutException, httpx.NetworkError) as e:
                last_error = e
                if attempt < max_attempts - 1:
                    delay = backoffs[attempt]
                    logger.warning(
                        "Gemini API network/timeout failure (%s). Retrying in %.1fs (attempt %d/%d)...",
                        e,
                        delay,
                        attempt + 1,
                        max_attempts,
                    )
                    time.sleep(delay)
                    continue
                raise AIProviderError(
                    f"Gemini API request timed out or network failed after {max_attempts} attempts: {e}",
                    details={"provider": "gemini", "error": str(e)},
                ) from e
            except Exception as e:
                raise AIProviderError(
                    f"Gemini API request failed: {e}",
                    details={"provider": "gemini", "error": str(e)},
                ) from e

        if last_error:
            raise AIProviderError(
                f"Gemini API request failed after {max_attempts} attempts: {last_error}",
                details={"provider": "gemini", "error": str(last_error)},
            ) from last_error

    def test_connection(self) -> Dict[str, Any]:
        if not self.api_key:
            raise AINotConfiguredError("Gemini API key is missing.", details={"provider": "gemini"})
        test_schema = {
            "type": "object",
            "properties": {"status": {"type": "string"}},
            "required": ["status"],
        }
        res = self.generate_json("Respond with JSON status ok", json_schema=test_schema, timeout_seconds=15.0)
        return {
            "ok": True,
            "provider": "gemini",
            "model": self.model,
            "message": "Successfully connected to Gemini API.",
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
                "Gemini API key is not configured.",
                details={"provider": "gemini"},
            )

        url = f"{self.BASE_URL}/{self.model}:streamGenerateContent?alt=sse&key={self.api_key}"
        gen_config: Dict[str, Any] = {"temperature": 0.2}

        payload: Dict[str, Any] = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": gen_config,
        }
        if system_instruction:
            payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        explicit_timeout = httpx.Timeout(
            timeout=timeout_seconds,
            connect=10.0,
            read=timeout_seconds,
            write=10.0,
        )

        try:
            with httpx.Client(timeout=explicit_timeout) as client:
                with client.stream("POST", url, json=payload) as resp:
                    if resp.status_code != 200:
                        err_body = resp.read().decode("utf-8", errors="replace")
                        raise AIProviderError(
                            f"Gemini API stream error (status {resp.status_code}): {err_body}",
                            details={"provider": "gemini", "status_code": resp.status_code},
                        )

                    for line in resp.iter_lines():
                        if not line:
                            continue
                        line_str = line.strip()
                        if line_str.startswith("data:"):
                            data_str = line_str[5:].strip()
                            if not data_str:
                                continue
                            try:
                                chunk = json.loads(data_str)
                                candidates = chunk.get("candidates") or []
                                if candidates:
                                    parts = candidates[0].get("content", {}).get("parts") or []
                                    for part in parts:
                                        t = part.get("text", "")
                                        if t:
                                            yield t
                            except Exception:
                                continue
        except (AINotConfiguredError, AIProviderError):
            raise
        except Exception as e:
            raise AIProviderError(f"Gemini streaming request failed: {e}") from e


