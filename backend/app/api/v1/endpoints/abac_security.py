from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.services.abac_security_service import abac_security_service

router = APIRouter()

class CreatePolicyRequest(BaseModel):
    name: str
    target_table: str
    role: str
    row_filter_sql: str = "1=1"
    column_masking: Dict[str, str] = {}

class SimulateQueryRequest(BaseModel):
    table_name: str = "dim_customers"
    role: str = "marketing_analyst"
    policy_id: Optional[str] = None

@router.get("/policies")
def list_abac_policies(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List all configured ABAC and dynamic data masking policies."""
    return abac_security_service.list_policies()

@router.post("/policies")
def create_abac_policy(
    req: CreatePolicyRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Create a new row/column access control policy."""
    return abac_security_service.create_policy(req.model_dump())

@router.post("/simulate")
def simulate_policy_masking(
    req: SimulateQueryRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Simulate querying a dataset under specific role-based masking rules."""
    return abac_security_service.simulate_policy_query(
        table_name=req.table_name,
        role=req.role,
        policy_id=req.policy_id
    )
