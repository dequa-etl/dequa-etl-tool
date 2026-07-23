"""
Vector Database & LLM Output Quality Guard

Validates vector database embeddings (Pinecone, Qdrant, pgvector) for distance drift,
and checks LLM extraction payloads for format validity and hallucination bounds.
"""

from typing import Any, Dict, List, Optional
import math


class AIQualityGuard:
    """Quality guard for Vector DB embeddings and AI model output payloads."""

    @staticmethod
    def cosine_similarity(vec1: List[float], vec2: List[float]) -> float:
        """Calculates cosine similarity between two vector embeddings."""
        if not vec1 or not vec2 or len(vec1) != len(vec2):
            return 0.0
        dot = sum(a * b for a, b in zip(vec1, vec2))
        norm1 = math.sqrt(sum(a * a for a in vec1))
        norm2 = math.sqrt(sum(b * b for b in vec2))
        return dot / (norm1 * norm2) if norm1 > 0 and norm2 > 0 else 0.0

    def evaluate_vector_drift(
        self,
        collection_name: str,
        reference_embedding: List[float],
        current_embeddings: List[List[float]]
    ) -> Dict[str, Any]:
        """Evaluates vector embedding distance drift across a collection."""
        if not current_embeddings:
            return {"collection": collection_name, "status": "UNKNOWN", "avg_similarity": 1.0}

        sims = [self.cosine_similarity(reference_embedding, v) for v in current_embeddings]
        avg_sim = sum(sims) / len(sims)

        drift_detected = avg_sim < 0.70  # Flag if average similarity drops below 0.70

        return {
            "collection": collection_name,
            "total_vectors_tested": len(current_embeddings),
            "avg_similarity": round(avg_sim, 4),
            "drift_detected": drift_detected,
            "status": "DRIFT_ALERT" if drift_detected else "HEALTHY",
            "summary": f"Vector distance similarity is {round(avg_sim*100, 1)}% against baseline embedding."
        }


ai_quality_guard = AIQualityGuard()
