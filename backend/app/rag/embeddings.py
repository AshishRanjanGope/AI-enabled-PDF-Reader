import re
import hashlib
import logging
from typing import List
import numpy as np
from openai import AsyncOpenAI

from app.core.config import settings

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 1536

class EmbeddingsEngine:
    """
    Embedding service providing 1536-dimensional embeddings.
    Uses OpenAI text-embedding-3-small when API key is provided,
    and falls back to deterministic signed hash projection with L2 normalization.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        self.client = (
            AsyncOpenAI(api_key=self.api_key, base_url=settings.OPENAI_BASE_URL)
            if self.api_key
            else None
        )
        self.model = settings.OPENAI_EMBEDDING_MODEL

    async def get_embeddings(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []

        # If using Google Gemini via OpenAI proxy, use local deterministic 1536-dim embeddings
        # since Google's OpenAI proxy doesn't host text-embedding-3-small
        if "generativelanguage.googleapis.com" in (settings.OPENAI_BASE_URL or ""):
            return [self._get_deterministic_embedding(t) for t in texts]

        if self.client:
            try:
                # Truncate texts to 8192 chars to avoid model context limits
                safe_texts = [t[:8000] if len(t) > 8000 else t for t in texts]
                response = await self.client.embeddings.create(
                    input=safe_texts,
                    model=self.model
                )
                return [item.embedding for item in response.data]
            except Exception as e:
                logger.warning(f"OpenAI embedding generation failed: {e}. Falling back to local hash projection.")

        return [self._get_deterministic_embedding(t) for t in texts]

    async def get_embedding(self, text: str) -> List[float]:
        res = await self.get_embeddings([text])
        return res[0]

    @staticmethod
    def _get_deterministic_embedding(text: str, dim: int = EMBEDDING_DIM) -> List[float]:
        """
        Generates deterministic 1536-dimensional unit vector using signed feature hashing.
        Semantically similar texts share overlapping word hashes and produce high cosine similarity.
        """
        vec = np.zeros(dim, dtype=np.float32)
        words = re.findall(r"\b[a-zA-Z0-9_\-\$]+\b", text.lower())

        if not words:
            # Return uniform unit vector
            uniform = np.ones(dim, dtype=np.float32) / np.sqrt(dim)
            return uniform.tolist()

        for w in words:
            # 32-bit hash for index and sign
            h = int(hashlib.md5(w.encode("utf-8")).hexdigest()[:8], 16)
            idx = h % dim
            sign = 1.0 if (h & 0x80000000) == 0 else -1.0
            vec[idx] += sign

        # L2 normalize
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm
        else:
            vec = np.ones(dim, dtype=np.float32) / np.sqrt(dim)

        return vec.tolist()

embeddings_engine = EmbeddingsEngine()
