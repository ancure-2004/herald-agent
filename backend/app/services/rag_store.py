import json
import logging
import math
import os
import sqlite3
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import get_settings
from app.services.rag_embedding import EmbeddingService

logger = logging.getLogger("personal_os.rag")

settings = get_settings()

DEFAULT_DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "rag_index.db",
)




class RAGStore:
    """Manages SQLite FTS5 table and rag_chunks metadata table."""

    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or DEFAULT_DB_PATH
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._get_connection() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS rag_chunks (
                    id TEXT PRIMARY KEY,
                    lead_id INTEGER,
                    hustle_id INTEGER,
                    stage TEXT,
                    doc_type TEXT,
                    source_id TEXT,
                    content TEXT NOT NULL,
                    metadata_json TEXT DEFAULT '{}',
                    embedding_json TEXT,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS ix_rag_lead_id ON rag_chunks (lead_id)")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_rag_doc_type ON rag_chunks (doc_type)")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_rag_source_id ON rag_chunks (source_id)")

            # FTS5 Virtual Table
            conn.execute(
                """
                CREATE VIRTUAL TABLE IF NOT EXISTS rag_chunks_fts USING fts5(
                    chunk_id UNINDEXED,
                    content,
                    tokenize='porter unicode61'
                )
                """
            )
            conn.commit()

    def upsert_chunk(
        self,
        chunk_id: str,
        lead_id: Optional[int],
        hustle_id: Optional[int],
        stage: Optional[str],
        doc_type: str,
        source_id: str,
        content: str,
        metadata: Dict[str, Any],
        embedding: Optional[List[float]] = None,
    ):
        emb_json = json.dumps(embedding) if embedding else None
        meta_json = json.dumps(metadata) if metadata else "{}"

        with self._get_connection() as conn:
            # 1. Upsert metadata table
            conn.execute(
                """
                INSERT INTO rag_chunks (id, lead_id, hustle_id, stage, doc_type, source_id, content, metadata_json, embedding_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(id) DO UPDATE SET
                    lead_id=excluded.lead_id,
                    hustle_id=excluded.hustle_id,
                    stage=excluded.stage,
                    doc_type=excluded.doc_type,
                    source_id=excluded.source_id,
                    content=excluded.content,
                    metadata_json=excluded.metadata_json,
                    embedding_json=excluded.embedding_json,
                    updated_at=CURRENT_TIMESTAMP
                """,
                (chunk_id, lead_id, hustle_id, stage, doc_type, source_id, content, meta_json, emb_json),
            )

            # 2. Update FTS5 table
            conn.execute("DELETE FROM rag_chunks_fts WHERE chunk_id = ?", (chunk_id,))
            conn.execute("INSERT INTO rag_chunks_fts (chunk_id, content) VALUES (?, ?)", (chunk_id, content))
            conn.commit()

    def delete_chunks_by_source(self, source_id: str):
        with self._get_connection() as conn:
            rows = conn.execute("SELECT id FROM rag_chunks WHERE source_id = ?", (source_id,)).fetchall()
            for r in rows:
                c_id = r["id"]
                conn.execute("DELETE FROM rag_chunks_fts WHERE chunk_id = ?", (c_id,))
            conn.execute("DELETE FROM rag_chunks WHERE source_id = ?", (source_id,))
            conn.commit()

    def delete_chunks_by_lead(self, lead_id: int):
        with self._get_connection() as conn:
            rows = conn.execute("SELECT id FROM rag_chunks WHERE lead_id = ?", (lead_id,)).fetchall()
            for r in rows:
                c_id = r["id"]
                conn.execute("DELETE FROM rag_chunks_fts WHERE chunk_id = ?", (c_id,))
            conn.execute("DELETE FROM rag_chunks WHERE lead_id = ?", (lead_id,))
            conn.commit()

    def search_fts(
        self,
        query: str,
        lead_id: Optional[int] = None,
        doc_type: Optional[str] = None,
        limit: int = 20,
    ) -> List[Tuple[Dict[str, Any], float]]:
        """Searches using SQLite FTS5 BM25 ranking."""
        clean_terms = [t.strip().replace('"', "") for t in query.split() if t.strip()]
        if not clean_terms:
            return []

        fts_query = " OR ".join(f'"{term}"*' for term in clean_terms)

        sql = """
            SELECT r.id, r.lead_id, r.hustle_id, r.stage, r.doc_type, r.source_id, r.content, r.metadata_json,
                   bm25(rag_chunks_fts) as rank
            FROM rag_chunks_fts f
            JOIN rag_chunks r ON f.chunk_id = r.id
            WHERE rag_chunks_fts MATCH ?
        """
        params: List[Any] = [fts_query]

        if lead_id is not None:
            sql += " AND r.lead_id = ?"
            params.append(lead_id)
        if doc_type is not None:
            sql += " AND r.doc_type = ?"
            params.append(doc_type)

        sql += " ORDER BY rank ASC LIMIT ?"
        params.append(limit)

        with self._get_connection() as conn:
            try:
                rows = conn.execute(sql, params).fetchall()
                results = []
                for row in rows:
                    item = dict(row)
                    score = float(item.pop("rank", 0.0))
                    item["metadata"] = json.loads(item.get("metadata_json") or "{}")
                    results.append((item, score))
                return results
            except sqlite3.OperationalError as e:
                logger.warning(f"FTS5 query failed: {e}")
                return []

    def get_all_chunks_with_embeddings(
        self,
        lead_id: Optional[int] = None,
        doc_type: Optional[str] = None,
    ) -> List[Tuple[Dict[str, Any], List[float]]]:
        sql = "SELECT id, lead_id, hustle_id, stage, doc_type, source_id, content, metadata_json, embedding_json FROM rag_chunks WHERE embedding_json IS NOT NULL"
        params: List[Any] = []
        if lead_id is not None:
            sql += " AND lead_id = ?"
            params.append(lead_id)
        if doc_type is not None:
            sql += " AND doc_type = ?"
            params.append(doc_type)

        with self._get_connection() as conn:
            rows = conn.execute(sql, params).fetchall()
            results = []
            for r in rows:
                item = dict(r)
                emb_raw = item.pop("embedding_json", None)
                if emb_raw:
                    emb = json.loads(emb_raw)
                    item["metadata"] = json.loads(item.get("metadata_json") or "{}")
                    results.append((item, emb))
            return results


class HybridRetriever:
    """Combines SQLite FTS5 (BM25) and Vector Cosine Similarity via Reciprocal Rank Fusion (RRF, k=60)."""

    def __init__(self, store: Optional[RAGStore] = None):
        self.store = store or RAGStore()

    @staticmethod
    def cosine_similarity(v1: List[float], v2: List[float]) -> float:
        dot = sum(a * b for a, b in zip(v1, v2))
        norm1 = math.sqrt(sum(a * a for a in v1))
        norm2 = math.sqrt(sum(b * b for b in v2))
        if norm1 <= 0.0 or norm2 <= 0.0:
            return 0.0
        return dot / (norm1 * norm2)

    def retrieve(
        self,
        query: str,
        lead_id: Optional[int] = None,
        doc_type: Optional[str] = None,
        top_k: int = 5,
        k_rrf: int = 60,
    ) -> List[Dict[str, Any]]:
        # 1. Lexical Retrieval (BM25 via FTS5)
        fts_matches = self.store.search_fts(query, lead_id=lead_id, doc_type=doc_type, limit=30)

        # 2. Vector Retrieval (Cosine Similarity)
        query_embedding = EmbeddingService.embed_query(query)
        vector_matches: List[Tuple[Dict[str, Any], float]] = []

        if query_embedding is not None:
            chunk_vectors = self.store.get_all_chunks_with_embeddings(lead_id=lead_id, doc_type=doc_type)
            for item, emb in chunk_vectors:
                sim = self.cosine_similarity(query_embedding, emb)
                vector_matches.append((item, sim))
            vector_matches.sort(key=lambda x: x[1], reverse=True)
            vector_matches = vector_matches[:30]

        # 3. Reciprocal Rank Fusion (RRF, k=60)
        rrf_scores: Dict[str, float] = {}
        item_map: Dict[str, Dict[str, Any]] = {}

        # BM25 ranks
        for rank, (item, _) in enumerate(fts_matches, start=1):
            c_id = item["id"]
            item_map[c_id] = item
            rrf_scores[c_id] = rrf_scores.get(c_id, 0.0) + (1.0 / (k_rrf + rank))

        # Vector ranks
        for rank, (item, _) in enumerate(vector_matches, start=1):
            c_id = item["id"]
            item_map[c_id] = item
            rrf_scores[c_id] = rrf_scores.get(c_id, 0.0) + (1.0 / (k_rrf + rank))

        sorted_ids = sorted(rrf_scores.keys(), key=lambda cid: rrf_scores[cid], reverse=True)

        final_results = []
        for cid in sorted_ids[:top_k]:
            doc = item_map[cid]
            doc["rrf_score"] = rrf_scores[cid]
            final_results.append(doc)

        return final_results


