from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.services.data_mesh_service import data_mesh_service

router = APIRouter()

class PublishProductRequest(BaseModel):
    domain_id: str
    name: str
    version: str = "v1.0.0"
    owner_team: str
    description: str
    format: str = "Iceberg"
    slo_freshness_min: int = Field(default=30, ge=1)
    access_tier: str = "INTERNAL_OPEN"

@router.get("/domains")
def get_domains(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List business domains, domain owners, SLO scores, and product counts."""
    return data_mesh_service.list_domains()

@router.get("/products")
def get_data_products(
    domain_id: Optional[str] = None,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List self-serve published data products and consumer contracts."""
    return data_mesh_service.list_data_products(domain_id)

@router.post("/products")
def publish_data_product(
    req: PublishProductRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Publish a new enterprise data product with contract agreements."""
    return data_mesh_service.publish_data_product(req.model_dump())
