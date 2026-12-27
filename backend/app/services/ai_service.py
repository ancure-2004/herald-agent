import logging
import os
from typing import Any, Dict, Iterator, List, Optional

from pydantic import BaseModel

from app.core.exceptions import AINotConfiguredError, AIProviderError
from app.llm import FakeLLMClient
from app.models.entities import AppSetting
from app.services.ai_providers import (  # noqa: F401
    GeminiProvider,
    GroqProvider,
    LLMProvider,
    LocalCLIProvider,
)
from app.services.ai_providers.base import (
    GEMINI_DEFAULT_MODEL as GEMINI_DEFAULT_MODEL,
)
from app.services.ai_providers.base import (
    GROQ_DEFAULT_MODEL as GROQ_DEFAULT_MODEL,
)
from app.services.ai_providers.base import (
    LOCAL_CLI_DEFAULT_MODEL as LOCAL_CLI_DEFAULT_MODEL,
)

logger = logging.getLogger("personal_os.ai_service")


class _FakeLLMProvider:
    """Adapter bridging FakeLLMClient to the LLMProvider interface."""

    def __init__(self) -> None:
        self._client = FakeLLMClient()

    def test_connection(self) -> Dict[str, Any]:
        return {"ok": True, "provider": "fake", "message": "FakeLLMClient ready"}

    def generate_stream(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        timeout_seconds: float = 30.0,
    ) -> Iterator[str]:
        yield "FakeLLMClient stream response."

    def generate_json(
        self,
        prompt: str,
        json_schema: Optional[Dict[str, Any]] = None,
        **kwargs: Any,
    ) -> Dict[str, Any]:
        class _FakeResponse(BaseModel):
            payload: Dict[str, Any] = {}

        try:
            res = self._client.generate_structured(prompt, _FakeResponse, **kwargs)
        except Exception as exc:
            raise AIProviderError(
                f"FakeLLMClient error: {exc}",
                details={"provider": "fake"},
            ) from exc

        if isinstance(res, _FakeResponse) and res.payload:
            return res.payload

        props = (json_schema or {}).get("properties", {})
        if "suggestions" in props:
            return {
                "suggestions": [
                    {
                        "category": "Direct Answer",
                        "text": "Happy to share a quick overview of how we help clinics.",
                        "tone": "professional",
                    },
                    {
                        "category": "Value Reframe",
                        "text": "A direct WhatsApp booking flow helps patients reach your clinic without Practo cuts.",
                        "tone": "consultative",
                    },
                    {
                        "category": "Quick OPD Check-in",
                        "text": "I know OPD hours are busy - can I send a 2-minute walkthrough link?",
                        "tone": "polite_brief",
                    },
                ]
            }
        if "commitments" in props and "summary" in props:
            return {
                "summary": "Discussed clinic website needs and patient booking flow.",
                "interests": ["Direct WhatsApp booking"],
                "objections": ["Busy in OPD"],
                "commitments": [
                    {
                        "who_owes_it": "us",
                        "what": "Send 2-minute demo link",
                        "due_phrase": "today",
                    }
                ],
                "next_steps": ["Share demo link on WhatsApp"],
                "prep_brief": "Follow up on demo link and OPD availability.",
            }
        if "prep_brief" in props:
            return {
                "prep_brief": "1) Warm opener acknowledging OPD hours. 2) Highlight direct WhatsApp booking. 3) Offer 2-minute demo.",
                "past_commitments": [],
                "key_objections": ["Busy in OPD"],
            }
        return {}


class AIService:
    """Unified AI Service supporting local_cli, gemini, groq, and auto routing.

    Zero silent hardcoded fallbacks: when no provider is configured or an
    error occurs, structured exceptions (AINotConfiguredError, AIProviderError)
    are raised.
    """

    @classmethod
    def get_provider(cls, db: Optional[Any] = None, force_provider: Optional[str] = None) -> LLMProvider:
        """Resolves the active LLMProvider based on DB app_settings and environment variables."""
        settings_dict = cls.get_ai_settings(db)
        provider_mode = (force_provider or settings_dict.get("provider", "auto")).lower().strip()

        gemini_key = settings_dict.get("gemini_api_key") or os.getenv("GEMINI_API_KEY", "").strip()
        groq_key = settings_dict.get("groq_api_key") or os.getenv("GROQ_API_KEY", "").strip()

        if provider_mode == "fake":
            return _FakeLLMProvider()

        if provider_mode == "local_cli":
            if not LocalCLIProvider.is_available():
                raise AINotConfiguredError(
                    "Local CLI 'agy' is not available in PATH.",
                    details={"provider": "local_cli"},
                )
            return LocalCLIProvider()

        elif provider_mode == "gemini":
            if not gemini_key:
                raise AINotConfiguredError(
                    "Gemini API key is not configured.",
                    details={"provider": "gemini"},
                )
            return GeminiProvider(api_key=gemini_key)

        elif provider_mode == "groq":
            if not groq_key:
                raise AINotConfiguredError(
                    "Groq API key is not configured.",
                    details={"provider": "groq"},
                )
            return GroqProvider(api_key=groq_key)

        elif provider_mode == "auto":
            if os.getenv("HERALD_LLM_PROVIDER", "").strip().lower() == "fake":
                return _FakeLLMProvider()
            # 1. Prefer Gemini BYOK if key exists
            if gemini_key:
                return GeminiProvider(api_key=gemini_key)
            # 2. Prefer Groq BYOK if key exists
            if groq_key:
                return GroqProvider(api_key=groq_key)
            # 3. Prefer Local CLI if agy exists
            if LocalCLIProvider.is_available():
                return LocalCLIProvider()
            # 4. Nothing configured
            raise AINotConfiguredError(
                "No AI provider or API key configured. Please configure an AI provider in Settings.",
                details={"provider": "auto"},
            )

        raise AINotConfiguredError(
            f"Unknown AI provider mode '{provider_mode}'.",
            details={"provider": provider_mode},
        )

    @classmethod
    def get_ai_settings(cls, db: Optional[Any] = None) -> Dict[str, Any]:
        """Loads AI settings from the app_settings table with env var defaults."""
        data: Dict[str, Any] = {
            "provider": "auto",
            "gemini_api_key": "",
            "groq_api_key": "",
        }
        if db is not None:
            try:
                rows = db.query(AppSetting).filter(AppSetting.key.like("ai.%")).all()
                for r in rows:
                    field = r.key[len("ai."):]
                    data[field] = r.value
            except Exception as e:
                logger.warning(f"Failed to query app_settings for ai.*: {e}")

        # Env var fallbacks for unconfigured keys
        if not data["gemini_api_key"]:
            data["gemini_api_key"] = os.getenv("GEMINI_API_KEY", "").strip()
        if not data["groq_api_key"]:
            data["groq_api_key"] = os.getenv("GROQ_API_KEY", "").strip()

        return data

    @classmethod
    def save_ai_settings(cls, db: Any, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Saves AI provider settings to app_settings table."""
        for field in ("provider", "gemini_api_key", "groq_api_key"):
            if field in updates and updates[field] is not None:
                val = str(updates[field]).strip()
                # If masked key was sent back, don't overwrite
                if "api_key" in field and val.startswith("••••") or val == "********":
                    continue
                key = f"ai.{field}"
                row = db.query(AppSetting).filter(AppSetting.key == key).first()
                if row:
                    row.value = val
                else:
                    db.add(AppSetting(key=key, value=val))
        db.commit()
        return cls.get_masked_ai_settings(db)

    @classmethod
    def mask_key(cls, key: str) -> str:
        if not key:
            return ""
        if len(key) <= 8:
            return "••••••••"
        return f"{key[:4]}••••••••{key[-4:]}"

    @classmethod
    def get_masked_ai_settings(cls, db: Optional[Any] = None) -> Dict[str, Any]:
        raw = cls.get_ai_settings(db)
        return {
            "provider": raw.get("provider", "auto"),
            "gemini_api_key": cls.mask_key(raw.get("gemini_api_key", "")),
            "groq_api_key": cls.mask_key(raw.get("groq_api_key", "")),
            "has_gemini_key": bool(raw.get("gemini_api_key")),
            "has_groq_key": bool(raw.get("groq_api_key")),
            "has_local_cli": LocalCLIProvider.is_available(),
        }

    @classmethod
    def test_connection(
        cls,
        db: Optional[Any] = None,
        provider: Optional[str] = None,
        api_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Runs test connection for a specific provider or current active settings."""
        settings_dict = cls.get_ai_settings(db)
        target_provider = (provider or settings_dict.get("provider", "auto")).lower().strip()

        if target_provider == "local_cli":
            p = LocalCLIProvider()
            return p.test_connection()

        elif target_provider == "gemini":
            key = api_key or settings_dict.get("gemini_api_key") or os.getenv("GEMINI_API_KEY", "").strip()
            if not key or key.startswith("••••"):
                key = settings_dict.get("gemini_api_key") or os.getenv("GEMINI_API_KEY", "").strip()
            p = GeminiProvider(api_key=key)
            return p.test_connection()

        elif target_provider == "groq":
            key = api_key or settings_dict.get("groq_api_key") or os.getenv("GROQ_API_KEY", "").strip()
            if not key or key.startswith("••••"):
                key = settings_dict.get("groq_api_key") or os.getenv("GROQ_API_KEY", "").strip()
            p = GroqProvider(api_key=key)
            return p.test_connection()

        elif target_provider == "auto":
            active_p = cls.get_provider(db)
            return active_p.test_connection()

        raise AINotConfiguredError(f"Unsupported provider: {target_provider}")

    @classmethod
    def generate_stream(
        cls,
        prompt: str,
        db: Optional[Any] = None,
        system_instruction: Optional[str] = None,
        provider: Optional[LLMProvider] = None,
        timeout_seconds: float = 30.0,
    ) -> Iterator[str]:
        """Resolves the active AI provider and yields streaming token chunks."""
        active_provider = provider or cls.get_provider(db)
        return active_provider.generate_stream(
            prompt=prompt,
            system_instruction=system_instruction,
            timeout_seconds=timeout_seconds,
        )

    # -----------------------------------------------------------------------
    # Application AI Features (Zero Fallbacks)
    # -----------------------------------------------------------------------

    @classmethod
    def generate_reply_suggestions(
        cls,
        lead: Any,
        messages: List[Any],
        db: Optional[Any] = None,
        provider: Optional[LLMProvider] = None,
    ) -> List[Dict[str, str]]:
        from app.services import ai_workflows

        return ai_workflows.generate_reply_suggestions(lead, messages, db, provider)

    @classmethod
    def structure_raw_call_notes(
        cls,
        lead: Any,
        raw_text: str,
        db: Optional[Any] = None,
        provider: Optional[LLMProvider] = None,
    ) -> Dict[str, Any]:
        from app.services import ai_workflows

        return ai_workflows.structure_raw_call_notes(lead, raw_text, db, provider)

    @classmethod
    def generate_call_prep_brief(
        cls,
        lead: Any,
        calls: List[Any],
        messages: List[Any],
        db: Optional[Any] = None,
        provider: Optional[LLMProvider] = None,
    ) -> Dict[str, Any]:
        from app.services import ai_workflows

        return ai_workflows.generate_call_prep_brief(lead, calls, messages, db, provider)
