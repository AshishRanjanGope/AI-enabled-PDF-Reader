import json
import logging
from typing import List, Dict, Any, Optional
import numpy as np
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete

from app.models.document import DocumentChunk
from app.rag.chunker import ChunkItem
from app.rag.embeddings import embeddings_engine

logger = logging.getLogger(__name__)

class SearchResult(BaseModel):
    chunk_id: str
    page_number: int
    section_title: Optional[str] = None
    content: str
    score: float

class VectorStore:
    """
    Vector storage and cosine similarity retrieval engine.
    Supports SQLite (with JSON-serialized float vectors + vectorized NumPy cosine similarity)
    and pgvector natively.
    """

    async def index_chunks(
        self,
        db: AsyncSession,
        document_id: str,
        chunks: List[ChunkItem]
    ) -> int:
        """
        Embeds and stores document chunks in the database.
        Clears existing chunks for this document to ensure clean state.
        """
        if not chunks:
            return 0

        # Compute embeddings in batch
        contents = [c.content for c in chunks]
        embeddings = await embeddings_engine.get_embeddings(contents)

        # Clear existing chunks
        await db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))

        for chunk_item, emb in zip(chunks, embeddings):
            db_chunk = DocumentChunk(
                document_id=document_id,
                page_number=chunk_item.page_number,
                content=chunk_item.content,
                section_title=chunk_item.section_title,
                embedding=emb,
                extra_metadata=chunk_item.metadata
            )
            db.add(db_chunk)

        await db.commit()
        return len(chunks)

    async def search(
        self,
        db: AsyncSession,
        document_id: str,
        query: str,
        top_k: int = 4
    ) -> List[SearchResult]:
        """
        Performs semantic vector search across document chunks.
        """
        query_emb = await embeddings_engine.get_embedding(query)
        q_vec = np.array(query_emb, dtype=np.float32)
        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0:
            q_norm = 1.0

        # Query all chunks for this document
        stmt = select(DocumentChunk).where(DocumentChunk.document_id == document_id)
        res = await db.execute(stmt)
        chunks = res.scalars().all()

        if not chunks:
            return []

        scored_results: List[SearchResult] = []
        for c in chunks:
            if not c.embedding:
                continue

            c_vec = np.array(c.embedding, dtype=np.float32)
            c_norm = np.linalg.norm(c_vec)
            if c_norm == 0:
                c_norm = 1.0

            # Cosine similarity
            cosine_sim = float(np.dot(q_vec, c_vec) / (q_norm * c_norm))

            # Bonus for exact keyword matches in content
            words = query.lower().split()
            matched_words = sum(1 for w in words if len(w) > 3 and w in c.content.lower())
            keyword_bonus = min(0.15, matched_words * 0.05)

            final_score = cosine_sim + keyword_bonus

            scored_results.append(
                SearchResult(
                    chunk_id=c.id,
                    page_number=c.page_number,
                    section_title=c.section_title,
                    content=c.content,
                    score=final_score
                )
            )

        # Sort descending by score
        scored_results.sort(key=lambda x: x.score, reverse=True)
        return scored_results[:top_k]

vector_store = VectorStore()
