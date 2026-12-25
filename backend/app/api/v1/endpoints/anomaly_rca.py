from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.services.anomaly_rca_service import anomaly_rca_service

router = APIRouter()

class ClusterRequest(BaseModel):
    incident_id: str

@router.get("/incidents")
def get_rca_incidents(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List data quality incidents eligible for multi-dimensional root cause analysis."""
    return anomaly_rca_service.list_incidents()

@router.post("/cluster")
def cluster_anomaly_dimensions(
    req: ClusterRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Isolate the primary dimensional driver (OS, region, API) responsible for the anomaly."""
    return anomaly_rca_service.get_cluster_breakdown(req.incident_id)

@router.get("/timeline")
def get_event_correlation_timeline(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Retrieve correlated time-series timeline of deployments, schema changes, and error bursts."""
    return anomaly_rca_service.get_timeline_events()
