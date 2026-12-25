from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.services.data_sla_service import data_sla_service

router = APIRouter()

class CreateSLAContractRequest(BaseModel):
    table_name: str
    tier: str = "Tier-1 (Mission Critical)"
    freshness_threshold_minutes: int = Field(default=30, ge=1)
    min_accuracy_percent: float = Field(default=99.9, ge=50.0, le=100.0)
    owner: str = "data-eng@dequa.io"
    business_impact_usd_per_hour: float = Field(default=5000.0, ge=0.0)

@router.get("/dashboard")
def get_sla_dashboard(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Retrieve SLA reliability metrics, MTTR, MTTD, and downtime stats."""
    return data_sla_service.get_dashboard_summary()

@router.get("/contracts")
def get_sla_contracts(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List all table-level SLA definitions and live compliance states."""
    return data_sla_service.list_contracts()

@router.post("/contracts")
def create_sla_contract(
    req: CreateSLAContractRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Register a new table-level Data SLA contract."""
    return data_sla_service.create_contract(req.model_dump())

@router.get("/breaches")
def get_sla_breaches(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Retrieve historical SLA breach incident logs and financial impact."""
    return data_sla_service.list_breaches()
