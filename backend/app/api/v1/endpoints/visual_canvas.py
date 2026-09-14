from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.services.visual_canvas_service import visual_canvas_service

router = APIRouter()

class RunVisualPipelineRequest(BaseModel):
    dag_id: str
    nodes: List[Dict[str, Any]]
    edges: List[Dict[str, Any]]

@router.get("/templates")
def get_visual_pipeline_templates(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List pre-configured visual pipeline canvas DAG templates."""
    return visual_canvas_service.list_templates()

@router.post("/run")
def run_visual_pipeline(
    req: RunVisualPipelineRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Execute interactive visual pipeline DAG nodes."""
    return visual_canvas_service.execute_visual_pipeline(req.dag_id, req.nodes, req.edges)
