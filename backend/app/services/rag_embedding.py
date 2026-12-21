import gc
import logging
import os
import threading
import time
from typing import List, Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger("personal_os.rag")

settings = get_settings()

DEFAULT_DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "rag_index.db",
)


class EmbeddingService:
    """Lazy-loaded, idle-unloading Embedding Service.
    Guarantees that embedding models (ONNX/fastembed) are ONLY resident in RAM
    when actively needed, releasing memory via gc.collect() after a 60s TTL or
    explicitly upon batch completion.
    """

    _lock = threading.RLock()
    _model_instance = None
    _last_accessed_at: float = 0.0
    _timer: Optional[threading.Timer] = None
    IDLE_TTL_SECONDS: float = 60.0

    @classmethod
    def _schedule_unload(cls):
        with cls._lock:
            if cls._timer:
                cls._timer.cancel()
            cls._timer = threading.Timer(cls.IDLE_TTL_SECONDS, cls._auto_unload_check)
            cls._timer.daemon = True
            cls._timer.start()

    @classmethod
    def _auto_unload_check(cls):
        with cls._lock:
            if cls._model_instance is not None:
                elapsed = time.time() - cls._last_accessed_at
                if elapsed >= cls.IDLE_TTL_SECONDS:
                    cls.unload_model()
                else:
                    remaining = max(1.0, cls.IDLE_TTL_SECONDS - elapsed)
                    cls._timer = threading.Timer(remaining, cls._auto_unload_check)
                    cls._timer.daemon = True
                    cls._timer.start()

    @classmethod
    def get_fastembed_model(cls):
        with cls._lock:
            cls._last_accessed_at = time.time()
            if cls._model_instance is None:
                try:
                    from fastembed import TextEmbedding

                    cls._model_instance = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
                    logger.info("Lazy-loaded BAAI/bge-small-en-v1.5 fastembed model into memory.")
                except Exception as e:
                    logger.warning(f"Failed to load fastembed model: {e}")
                    return None
            cls._schedule_unload()
            return cls._model_instance

    @classmethod
    def unload_model(cls):
        with cls._lock:
            if cls._model_instance is not None:
                cls._model_instance = None
                gc.collect()
                logger.info("Unloaded embedding model from memory and ran gc.collect().")
            if cls._timer:
                cls._timer.cancel()
                cls._timer = None

    @classmethod
    def embed_texts(cls, texts: List[str], api_key: Optional[str] = None) -> List[Optional[List[float]]]:
        if not texts:
            return []

        # 1. Try fastembed
        try:
            model = cls.get_fastembed_model()
            if model is not None:
                embeddings_gen = model.embed(texts)
                return [list(map(float, emb)) for emb in embeddings_gen]
        except Exception as e:
            logger.warning(f"fastembed generation failed, falling back: {e}")

        # 2. Try Gemini text-embedding-004 fallback
        key = api_key or os.getenv("GEMINI_API_KEY", "").strip()
        if key:
            try:
                gemini_res = cls._embed_gemini(texts, key)
                if gemini_res:
                    return gemini_res
            except Exception as e:
                logger.warning(f"Gemini text-embedding-004 failed: {e}")

        # 3. Graceful fallback: return None for vector embeddings (FTS5 BM25 only)
        return [None for _ in texts]

    @classmethod
    def embed_query(cls, query: str, api_key: Optional[str] = None) -> Optional[List[float]]:
        results = cls.embed_texts([query], api_key=api_key)
        return results[0] if results else None

    @classmethod
    def _embed_gemini(cls, texts: List[str], api_key: str) -> Optional[List[List[float]]]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:batchEmbedContents?key={api_key}"
        requests = [{"model": "models/text-embedding-004", "content": {"parts": [{"text": t}]}} for t in texts]
        payload = {"requests": requests}
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(url, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                embeddings = []
                for item in data.get("embeddings", []):
                    embeddings.append(item.get("values", []))
                if len(embeddings) == len(texts):
                    return embeddings
        return None


