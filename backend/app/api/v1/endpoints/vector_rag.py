from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional

from app.api import deps
from app.database import models
from app.services.vector_rag_service import vector_rag_service

router = APIRouter()

class DriftInspectRequest(BaseModel):
    collection_name: str
    baseline_window_days: int = Field(default=30, ge=1, le=180)

class SemanticQueryRequest(BaseModel):
    query: str
    collection_name: str = "enterprise_docs_v3"
    top_k: int = Field(default=5, ge=1, le=20)

class HallucinationGuardRequest(BaseModel):
    context_chunks: List[str]
    generated_answer: str

@router.get("/collections")
def get_vector_collections(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List all connected Vector DB collections and health status."""
    return vector_rag_service.list_collections()

@router.post("/inspect-drift")
def inspect_vector_drift(
    req: DriftInspectRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Calculate temporal embedding drift and cosine distance distribution."""
    return vector_rag_service.calculate_drift(req.collection_name, req.baseline_window_days)

@router.post("/test-query")
def test_semantic_query(
    req: SemanticQueryRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Run semantic search evaluation, NDCG and MRR quality scoring."""
    return vector_rag_service.evaluate_semantic_query(req.query, req.collection_name, req.top_k)

@router.post("/hallucination-guard")
def check_hallucination_guard(
    req: HallucinationGuardRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Score factual grounding of generated LLM answer against context."""
    return vector_rag_service.guard_hallucination(req.context_chunks, req.generated_answer)
