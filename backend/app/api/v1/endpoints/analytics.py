from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.services.analytics_service import analytics_service

router = APIRouter()

class EventPayload(BaseModel):
    event: str
    properties: Optional[Dict[str, Any]] = None
    persona: Optional[str] = None

class BatchEventsRequest(BaseModel):
    events: List[EventPayload]

@router.post("/events")
def record_usage_event(
    payload: EventPayload,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Record an individual platform adoption & usage telemetry event."""
    return analytics_service.record_event(
        event_name=payload.event,
        tenant_id=current_user.tenant_id,
        user_email=current_user.email,
        persona=payload.persona,
        properties=payload.properties
    )

@router.post("/events/batch")
def record_batch_usage_events(
    payload: BatchEventsRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Batch ingest user telemetry events buffered on client."""
    count = analytics_service.record_batch(
        tenant_id=current_user.tenant_id,
        user_email=current_user.email,
        events=[e.model_dump() for e in payload.events]
    )
    return {"status": "success", "recorded_count": count}

@router.get("/overview")
def get_analytics_overview(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Retrieve DAU/WAU, feature adoption metrics, AI acceptance rate, and funnels."""
    return analytics_service.get_overview(tenant_id=current_user.tenant_id)
