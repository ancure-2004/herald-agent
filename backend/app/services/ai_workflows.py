import json
import logging
from typing import Any, Dict, List, Optional

from app.core.exceptions import AIProviderError
from app.services.ai_providers.base import (
    GEMINI_DEFAULT_MODEL as GEMINI_DEFAULT_MODEL,
)
from app.services.ai_providers.base import (
    GROQ_DEFAULT_MODEL as GROQ_DEFAULT_MODEL,
)
from app.services.ai_providers.base import (
    LOCAL_CLI_DEFAULT_MODEL as LOCAL_CLI_DEFAULT_MODEL,
)
from app.services.ai_providers.base import LLMProvider

logger = logging.getLogger("personal_os.ai_service")



def _get_provider(db=None):
    from app.services.ai_service import AIService
    return AIService.get_provider(db)


def generate_reply_suggestions(
    lead: Any,
    messages: List[Any],
    db: Optional[Any] = None,
    provider: Optional[LLMProvider] = None,
) -> List[Dict[str, str]]:
    """Analyzes recent chronological message thread history and the last inbound reply to generate
    exactly 3 distinct reply options:
      1. Direct Answer
      2. Value Reframe
      3. Quick OPD Check-in

    Raises AINotConfiguredError or AIProviderError if AI is unavailable.
    """
    doctor_name = getattr(lead, "doctor_name", "") or (lead.get("doctor_name") if isinstance(lead, dict) else "")
    doctor_clean = doctor_name.replace("Dr.", "").strip() if doctor_name else "Doctor"
    clinic_name = getattr(lead, "name", "") or (lead.get("name") if isinstance(lead, dict) else "your clinic")
    locality = getattr(lead, "locality", "") or (lead.get("locality") if isinstance(lead, dict) else "Delhi NCR")

    # Sort messages chronologically by created_at
    def get_msg_time(m: Any) -> str:
        val = getattr(m, "created_at", None) or (m.get("created_at") if isinstance(m, dict) else None)
        return str(val or "")

    sorted_messages = sorted(messages or [], key=get_msg_time)
    recent_thread = sorted_messages[-20:]

    thread_lines = []
    last_inbound_text = ""
    for m in recent_thread:
        direction = getattr(m, "direction", None) or (m.get("direction") if isinstance(m, dict) else "")
        text = getattr(m, "text", None) or (m.get("text") if isinstance(m, dict) else "")
        role = "Lead/Doctor" if direction == "inbound" else "Herald/Outreach"
        t_str = get_msg_time(m)
        thread_lines.append(f"[{t_str}] {role}: {text}")
        if direction == "inbound":
            last_inbound_text = text

    thread_history_block = "\n".join(thread_lines) if thread_lines else "No previous messages."

    prompt = (
        f"You are Herald AI copilot for dental clinic outreach in Delhi NCR.\n"
        f"Lead Profile: {clinic_name} in {locality}. Doctor: Dr. {doctor_clean}.\n"
        f"Recent Conversation Thread (Chronological):\n{thread_history_block}\n\n"
        f"Latest Inbound Reply From Doctor: '{last_inbound_text}'\n\n"
        "Generate JSON with an object having key 'suggestions' containing exactly 3 suggestions with keys 'category', 'text', 'tone':\n"
        "1. 'Direct Answer' (professional, answers their question directly)\n"
        "2. 'Value Reframe' (consultative, patient trust, direct WhatsApp booking vs Practo)\n"
        "3. 'Quick OPD Check-in' (polite_brief, acknowledges OPD hours, offers quick 2-min video)\n"
        "Output JSON object with 'suggestions' key."
    )

    schema = {
        "type": "object",
        "properties": {
            "suggestions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "category": {"type": "string"},
                        "text": {"type": "string"},
                        "tone": {"type": "string"},
                    },
                    "required": ["category", "text", "tone"],
                },
            }
        },
        "required": ["suggestions"],
    }

    active_provider = provider or _get_provider(db)
    result = active_provider.generate_json(prompt, json_schema=schema)

    # Standardize return format
    if isinstance(result, dict) and "suggestions" in result:
        result = result["suggestions"]
    elif isinstance(result, dict) and "reply" in result and isinstance(result["reply"], list):
        result = result["reply"]

    if isinstance(result, list) and len(result) >= 3:
        return [
            {
                "category": str(item.get("category", "Direct Answer")),
                "text": str(item.get("text", "")).strip(),
                "tone": str(item.get("tone", "professional")).strip(),
            }
            for item in result[:3]
        ]

    raise AIProviderError(
        "AI provider returned an invalid reply suggestions format.",
        details={"raw_output": str(result)[:300]},
    )

def structure_raw_call_notes(
    lead: Any,
    raw_text: str,
    db: Optional[Any] = None,
    provider: Optional[LLMProvider] = None,
) -> Dict[str, Any]:
    """Structures raw call transcript into 5 sections + prep brief.

    Raises AINotConfiguredError or AIProviderError if AI is unavailable.
    """
    doctor_name = getattr(lead, "doctor_name", "") or (lead.get("doctor_name") if isinstance(lead, dict) else "")
    doctor_clean = doctor_name.replace("Dr.", "").strip() if doctor_name else "Doctor"
    clinic_name = getattr(lead, "name", "") or (lead.get("name") if isinstance(lead, dict) else "clinic")
    locality = getattr(lead, "locality", "") or (lead.get("locality") if isinstance(lead, dict) else "Delhi NCR")

    prompt = (
        f"You are Herald AI structuring a phone call with Dr. {doctor_clean} of {clinic_name} in {locality}.\n"
        f"Raw Transcript:\n'''\n{raw_text[:2000]}\n'''\n\n"
        "Return a JSON object with exactly these keys:\n"
        "1. 'summary': string (2-3 sentences summary of the call)\n"
        "2. 'interests': array of strings (features or topics doctor was interested in)\n"
        "3. 'objections': array of strings (concerns or hesitation raised)\n"
        "4. 'commitments': array of objects { 'who_owes_it': 'us'|'them', 'what': string, 'due_phrase': string }\n"
        "5. 'next_steps': array of strings (clear concrete action items)\n"
        "6. 'prep_brief': string (brief bullet points for next touchpoint)\n"
        "Output JSON object only."
    )

    schema = {
        "type": "object",
        "properties": {
            "summary": {"type": "string"},
            "interests": {"type": "array", "items": {"type": "string"}},
            "objections": {"type": "array", "items": {"type": "string"}},
            "commitments": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "who_owes_it": {"type": "string"},
                        "what": {"type": "string"},
                        "due_phrase": {"type": "string"},
                    },
                    "required": ["who_owes_it", "what", "due_phrase"],
                },
            },
            "next_steps": {"type": "array", "items": {"type": "string"}},
            "prep_brief": {"type": "string"},
        },
        "required": ["summary", "interests", "objections", "commitments", "next_steps", "prep_brief"],
    }

    active_provider = provider or _get_provider(db)
    parsed = active_provider.generate_json(prompt, json_schema=schema)

    if (
        isinstance(parsed, dict)
        and "summary" in parsed
        and "interests" in parsed
        and "objections" in parsed
        and "commitments" in parsed
        and "next_steps" in parsed
    ):
        return {
            "summary": str(parsed.get("summary", "")).strip(),
            "interests": list(parsed.get("interests", [])),
            "objections": list(parsed.get("objections", [])),
            "commitments": list(parsed.get("commitments", [])),
            "next_steps": list(parsed.get("next_steps", [])),
            "prep_brief": str(parsed.get("prep_brief", "")).strip(),
        }

    raise AIProviderError(
        "AI provider returned an invalid call structuring format.",
        details={"raw_output": str(parsed)[:300]},
    )

def generate_call_prep_brief(
    lead: Any,
    calls: List[Any],
    messages: List[Any],
    db: Optional[Any] = None,
    provider: Optional[LLMProvider] = None,
) -> Dict[str, Any]:
    """Combines past call history and recent thread history into a concise 'what to talk about' brief
    for lead follow-up. If no past calls exist, generates a tailored first-time discovery call script.

    Raises AINotConfiguredError or AIProviderError if AI is unavailable.
    """
    lead_id = getattr(lead, "id", None) or (lead.get("id") if isinstance(lead, dict) else 0)
    doctor_name = getattr(lead, "doctor_name", "") or (lead.get("doctor_name") if isinstance(lead, dict) else "")
    doctor_clean = doctor_name.replace("Dr.", "").strip() if doctor_name else "Doctor"
    clinic_name = getattr(lead, "name", "") or (lead.get("name") if isinstance(lead, dict) else "clinic")
    locality = getattr(lead, "locality", "") or (lead.get("locality") if isinstance(lead, dict) else "Delhi NCR")

    # Sort calls chronologically by created_at
    def get_item_time(item: Any) -> str:
        val = getattr(item, "created_at", None) or (item.get("created_at") if isinstance(item, dict) else None)
        return str(val or "")

    sorted_calls = sorted(calls or [], key=get_item_time)

    past_commitments = []
    key_objections = []
    chronological_call_summaries = []

    for idx, c in enumerate(sorted_calls, start=1):
        c_date = get_item_time(c)
        c_brief = getattr(c, "prep_brief", "") or (c.get("prep_brief") if isinstance(c, dict) else "")
        c_summary = getattr(c, "summary", "") or (c.get("summary") if isinstance(c, dict) else "")
        c_outcome = getattr(c, "outcome", "") or (c.get("outcome") if isinstance(c, dict) else "")
        entry_text = f"Call #{idx} ({c_date}, outcome: {c_outcome}): {c_summary or c_brief}"
        chronological_call_summaries.append(entry_text)

        c_comms = getattr(c, "commitments", []) or (c.get("commitments") if isinstance(c, dict) else [])
        if isinstance(c_comms, list):
            past_commitments.extend(c_comms)
        c_objs = getattr(c, "objections", []) or (c.get("objections") if isinstance(c, dict) else [])
        if isinstance(c_objs, list):
            key_objections.extend(c_objs)

    # De-duplicate objections
    key_objections = list(dict.fromkeys(key_objections))

    if sorted_calls:
        prompt = (
            f"You are Herald AI generating an ongoing pre-call follow-up brief for Dr. {doctor_clean} of {clinic_name} in {locality}.\n"
            f"Past Calls History (Chronological):\n{chr(10).join(chronological_call_summaries)}\n\n"
            f"Known Doctor Objections Across Calls: {json.dumps(key_objections)}\n"
            f"Past Commitments Across Calls: {json.dumps(past_commitments)}\n\n"
            "Return JSON object with exactly these keys:\n"
            "1. 'prep_brief': string (clear bullet points outlining prior call continuity, key objections to address, commitments owed, and concrete talking points for what to discuss next)\n"
            "2. 'past_commitments': array of commitments\n"
            "3. 'key_objections': array of string objections\n"
            "Output JSON object only."
        )
    else:
        prompt = (
            f"You are Herald AI generating a tailored first-time discovery call script for Dr. {doctor_clean} of {clinic_name} in {locality}.\n"
            "There are no prior phone calls logged with this clinic yet.\n\n"
            "Return JSON object with exactly these keys:\n"
            "1. 'prep_brief': string (structured first-time discovery call script: 1) Warm doctor-centric opener acknowledging OPD hours, 2) Hook on patient acquisition & direct WhatsApp OPD booking vs Practo cuts, 3) 2-minute demo offer of the 3 custom clinic sites already built, 4) Closing question to confirm mutual fit)\n"
            "2. 'past_commitments': empty array []\n"
            "3. 'key_objections': array of likely first-call objections to anticipate (e.g. ['Already on Practo', 'Busy in OPD', 'Has an existing website'])\n"
            "Output JSON object only."
        )

    schema = {
        "type": "object",
        "properties": {
            "prep_brief": {"type": "string"},
            "past_commitments": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "who_owes_it": {"type": "string"},
                        "what": {"type": "string"},
                        "due_phrase": {"type": "string"},
                    },
                },
            },
            "key_objections": {"type": "array", "items": {"type": "string"}},
        },
        "required": ["prep_brief", "past_commitments", "key_objections"],
    }

    active_provider = provider or _get_provider(db)
    parsed = active_provider.generate_json(prompt, json_schema=schema)

    if isinstance(parsed, dict) and "prep_brief" in parsed:
        return {
            "lead_id": lead_id,
            "clinic_name": clinic_name,
            "doctor_name": doctor_name,
            "prep_brief": str(parsed.get("prep_brief", "")).strip(),
            "past_commitments": list(parsed.get("past_commitments", past_commitments)),
            "key_objections": list(parsed.get("key_objections", key_objections)),
        }

    raise AIProviderError(
        "AI provider returned an invalid call prep brief format.",
        details={"raw_output": str(parsed)[:300]},
    )
