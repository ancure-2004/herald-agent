import logging
import os
from typing import Any, Dict, Optional

from app.core.config import get_settings
from app.services.rag_embedding import EmbeddingService
from app.services.rag_store import HybridRetriever, RAGStore

logger = logging.getLogger("personal_os.rag")

settings = get_settings()

DEFAULT_DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "rag_index.db",
)




class RAGIndexingService:
    """Incremental indexing hooks and full database reindexing/backfill service."""

    @classmethod
    def index_lead(cls, lead: Any, store: Optional[RAGStore] = None):
        s = store or RAGStore(db_path=DEFAULT_DB_PATH)
        lead_id = getattr(lead, "id", None) or (lead.get("id") if isinstance(lead, dict) else 0)
        hustle_id = getattr(lead, "hustle_id", None) or (lead.get("hustle_id") if isinstance(lead, dict) else 1)
        name = getattr(lead, "name", "") or (lead.get("name") if isinstance(lead, dict) else "")
        doctor_name = getattr(lead, "doctor_name", "") or (lead.get("doctor_name") if isinstance(lead, dict) else "")
        locality = getattr(lead, "locality", "") or (lead.get("locality") if isinstance(lead, dict) else "")
        city = getattr(lead, "city", "") or (lead.get("city") if isinstance(lead, dict) else "")
        phone = getattr(lead, "primary_phone", "") or (lead.get("primary_phone") if isinstance(lead, dict) else "")
        stage = getattr(lead, "status", "") or (lead.get("status") if isinstance(lead, dict) else "STAGED")

        content = (
            f"Lead Profile: {name} located in {locality}, {city}.\n"
            f"Doctor / Contact: {doctor_name}. Phone: {phone}.\n"
            f"Current Pipeline Stage / Status: {stage}."
        )

        chunk_id = f"lead_{lead_id}"
        emb = EmbeddingService.embed_query(content)
        s.upsert_chunk(
            chunk_id=chunk_id,
            lead_id=lead_id,
            hustle_id=hustle_id,
            stage=stage,
            doc_type="lead",
            source_id=f"lead_{lead_id}",
            content=content,
            metadata={"name": name, "doctor_name": doctor_name, "locality": locality, "phone": phone},
            embedding=emb,
        )

    @classmethod
    def index_call(cls, call: Any, lead: Optional[Any] = None, store: Optional[RAGStore] = None):
        s = store or RAGStore(db_path=DEFAULT_DB_PATH)
        call_id = getattr(call, "id", None) or (call.get("id") if isinstance(call, dict) else 0)
        lead_id = getattr(call, "lead_id", None) or (call.get("lead_id") if isinstance(call, dict) else 0)
        hustle_id = getattr(lead, "hustle_id", 1) if lead else 1
        stage = getattr(lead, "status", "") if lead else ""
        summary = getattr(call, "summary", "") or (call.get("summary") if isinstance(call, dict) else "")
        outcome = getattr(call, "outcome", "") or (call.get("outcome") if isinstance(call, dict) else "")
        prep_brief = getattr(call, "prep_brief", "") or (call.get("prep_brief") if isinstance(call, dict) else "")
        raw_text = getattr(call, "raw_text", "") or (call.get("raw_text") if isinstance(call, dict) else "")

        content = (
            f"Call Record #{call_id} for Lead {lead_id} (Outcome: {outcome}).\n"
            f"Summary: {summary}\n"
            f"Next Prep Brief: {prep_brief}\n"
            f"Raw Transcript Excerpt: {raw_text[:500]}"
        )

        chunk_id = f"call_{call_id}"
        emb = EmbeddingService.embed_query(content)
        s.upsert_chunk(
            chunk_id=chunk_id,
            lead_id=lead_id,
            hustle_id=hustle_id,
            stage=stage,
            doc_type="call",
            source_id=f"call_{call_id}",
            content=content,
            metadata={"call_id": call_id, "outcome": outcome, "summary": summary},
            embedding=emb,
        )

    @classmethod
    def index_message(cls, message: Any, lead: Optional[Any] = None, store: Optional[RAGStore] = None):
        s = store or RAGStore(db_path=DEFAULT_DB_PATH)
        msg_id = getattr(message, "id", None) or (message.get("id") if isinstance(message, dict) else 0)
        lead_id = getattr(message, "lead_id", None) or (message.get("lead_id") if isinstance(message, dict) else 0)
        hustle_id = getattr(lead, "hustle_id", 1) if lead else 1
        stage = getattr(lead, "status", "") if lead else ""
        direction = getattr(message, "direction", "") or (message.get("direction") if isinstance(message, dict) else "")
        text = getattr(message, "text", "") or (message.get("text") if isinstance(message, dict) else "")

        content = f"Message #{msg_id} ({direction}) for Lead {lead_id}:\n{text}"

        chunk_id = f"msg_{msg_id}"
        emb = EmbeddingService.embed_query(content)
        s.upsert_chunk(
            chunk_id=chunk_id,
            lead_id=lead_id,
            hustle_id=hustle_id,
            stage=stage,
            doc_type="message",
            source_id=f"msg_{msg_id}",
            content=content,
            metadata={"msg_id": msg_id, "direction": direction},
            embedding=emb,
        )

    @classmethod
    def reindex_all(cls, db: Any, store: Optional[RAGStore] = None) -> Dict[str, int]:
        """Backfills and indexes all Leads, Calls, and Messages from CRM DB.
        Immediately unloads the embedding model when completed to preserve RAM.
        """
        from app.models.entities import Call, Lead, Message

        s = store or RAGStore(db_path=DEFAULT_DB_PATH)
        counts = {"leads": 0, "calls": 0, "messages": 0}

        try:
            leads = db.query(Lead).all()
            for l in leads:
                cls.index_lead(l, store=s)
                counts["leads"] += 1

            calls = db.query(Call).all()
            for c in calls:
                l = db.query(Lead).filter(Lead.id == c.lead_id).first()
                cls.index_call(c, lead=l, store=s)
                counts["calls"] += 1

            messages = db.query(Message).all()
            for m in messages:
                l = db.query(Lead).filter(Lead.id == m.lead_id).first()
                cls.index_message(m, lead=l, store=s)
                counts["messages"] += 1
        finally:
            # Guarantee memory unload immediately after batch processing
            EmbeddingService.unload_model()

        return counts

__all__ = ["EmbeddingService", "RAGStore", "HybridRetriever", "RAGIndexingService"]
