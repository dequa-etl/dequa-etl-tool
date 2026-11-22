"""
Data Contracts API Endpoints
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from datetime import datetime
from pydantic.config import ConfigDict
from pydantic import field_serializer

from app.database.session import get_db
from app.database import models
from app.api import deps
from app.services.data_contract_service import (
    get_data_contract_service,
    ContractStatus,
    BreakingChangePolicy,
)

router = APIRouter()


class DataContractCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    dataset_name: str = Field(..., min_length=1, max_length=255)
    contract_definition: Dict[str, Any]
    description: Optional[str] = None
    owner_email: Optional[str] = None
    owner_team: Optional[str] = None
    freshness_sla_hours: Optional[int] = None
    quality_rules: Optional[List[Dict[str, Any]]] = None
    breaking_change_policy: str = Field(default="BLOCK")
    parent_contract_id: Optional[int] = None


class DataContractUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    owner_email: Optional[str] = None
    owner_team: Optional[str] = None
    freshness_sla_hours: Optional[int] = None
    quality_rules: Optional[List[Dict[str, Any]]] = None
    breaking_change_policy: Optional[str] = None


class DataContractResponse(BaseModel):
    id: int
    name: str
    dataset_name: str
    version: int
    description: Optional[str]
    owner_email: Optional[str]
    owner_team: Optional[str]
    status: str
    freshness_sla_hours: Optional[int]
    quality_rules: Optional[List[Dict[str, Any]]]
    breaking_change_policy: str
    parent_contract_id: Optional[int]
    created_at: datetime
    updated_at: datetime
    activated_at: Optional[datetime] = None
    deprecated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)

    @field_serializer('created_at', 'updated_at', 'activated_at', 'deprecated_at')
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        return dt.isoformat() if dt else None


class ContractValidateRequest(BaseModel):
    contract_id: int
    connection_id: Optional[int] = None
    table_name: Optional[str] = None


class NewVersionRequest(BaseModel):
    new_definition: Dict[str, Any]
    changelog: str


@router.post("", response_model=DataContractResponse, status_code=status.HTTP_201_CREATED, include_in_schema=False)
@router.post("/", response_model=DataContractResponse, status_code=status.HTTP_201_CREATED)
def create_data_contract(
    contract_data: DataContractCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Create a new data contract."""
    service = get_data_contract_service()
    
    try:
        policy_str = (contract_data.breaking_change_policy or "BLOCK").strip().upper()
        breaking_change_policy = BreakingChangePolicy(policy_str)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=400, detail="Invalid breaking_change_policy")
    
    contract, result = service.create_contract(
        db=db,
        tenant_id=current_user.tenant_id,
        name=contract_data.name,
        dataset_name=contract_data.dataset_name,
        contract_definition=contract_data.contract_definition,
        owner_email=contract_data.owner_email,
        owner_team=contract_data.owner_team,
        description=contract_data.description,
        freshness_sla_hours=contract_data.freshness_sla_hours,
        quality_rules=contract_data.quality_rules,
        breaking_change_policy=breaking_change_policy,
        parent_contract_id=contract_data.parent_contract_id,
        created_by=current_user.email,
    )
    
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result.get("message", "Creation failed"))
    
    return contract


@router.get("/tenant/{tenant_id}", response_model=List[DataContractResponse])
def list_data_contracts(
    tenant_id: int,
    status: Optional[str] = None,
    dataset_name: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all data contracts for a tenant."""
    deps.require_tenant_access(tenant_id, current_user)
    
    service = get_data_contract_service()
    
    contract_status = ContractStatus(status) if status else None
    contracts = service.list_contracts(db, tenant_id, status=contract_status, dataset_name=dataset_name)
    
    return contracts


@router.get("/{contract_id}", response_model=DataContractResponse)
def get_data_contract(
    contract_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get a data contract by ID."""
    service = get_data_contract_service()
    contract = service.get_contract(db, contract_id)
    
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    deps.require_resource_tenant(contract.tenant_id, current_user)
    return contract


@router.get("/dataset/{dataset_name}", response_model=DataContractResponse)
def get_contract_by_dataset(
    dataset_name: str,
    version: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get the latest (or specific version) contract for a dataset."""
    service = get_data_contract_service()
    contract = service.get_contract_by_dataset(db, current_user.tenant_id, dataset_name, version)
    
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    return contract


@router.get("/{contract_id}/versions", response_model=List[DataContractResponse])
def get_contract_versions(
    contract_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get all versions of a contract."""
    service = get_data_contract_service()
    contract = service.get_contract(db, contract_id)
    
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    deps.require_resource_tenant(contract.tenant_id, current_user)
    versions = service.get_contract_versions(db, contract.tenant_id, contract.dataset_name)
    
    return versions


@router.put("/{contract_id}", response_model=DataContractResponse)
def update_data_contract(
    contract_id: int,
    contract_update: DataContractUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Update a data contract (only draft contracts)."""
    service = get_data_contract_service()
    contract = service.get_contract(db, contract_id)
    
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    deps.require_resource_tenant(contract.tenant_id, current_user)
    
    if contract.status != ContractStatus.DRAFT.value:
        raise HTTPException(status_code=400, detail="Only draft contracts can be updated")
    
    update_data = contract_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        if key == "breaking_change_policy" and value:
            try:
                value = BreakingChangePolicy(str(value).strip().upper()).value
            except (ValueError, AttributeError):
                raise HTTPException(status_code=400, detail="Invalid breaking_change_policy")
        setattr(contract, key, value)
    
    db.commit()
    db.refresh(contract)
    return contract


@router.post("/{contract_id}/activate")
def activate_contract(
    contract_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Activate a draft contract."""
    service = get_data_contract_service()
    result = service.activate_contract(db, contract_id, current_user.email)
    
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result["message"])
    
    return result


@router.post("/{contract_id}/deprecate")
def deprecate_contract(
    contract_id: int,
    reason: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Deprecate an active contract."""
    service = get_data_contract_service()
    result = service.deprecate_contract(db, contract_id, reason)
    
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result["message"])
    
    return result


@router.post("/{contract_id}/new-version", response_model=DataContractResponse)
def create_new_version(
    contract_id: int,
    request: NewVersionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Create a new version of an existing contract."""
    service = get_data_contract_service()
    contract, result = service.create_new_version(
        db=db,
        contract_id=contract_id,
        new_definition=request.new_definition,
        changelog=request.changelog,
        created_by=current_user.email,
    )
    
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result.get("message", "Version creation failed"))
    
    return contract


@router.delete("/{contract_id}")
def delete_contract(
    contract_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Delete a data contract."""
    contract = db.query(models.DataContract).filter(models.DataContract.id == contract_id).first()
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    deps.require_resource_tenant(contract.tenant_id, current_user)
    db.delete(contract)
    db.commit()
    return {"detail": "Contract deleted successfully"}



@router.post("/validate", response_model=Dict[str, Any])
def validate_contract(
    request: ContractValidateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Validate a contract against live database schema."""
    service = get_data_contract_service()
    
    contract = service.get_contract(db, request.contract_id)
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    deps.require_resource_tenant(contract.tenant_id, current_user)
    
    result = service.validate_against_database(
        db=db,
        contract_id=request.contract_id,
        connection_id=request.connection_id,
        table_name=request.table_name,
    )
    
    return {
        "is_valid": result.is_valid,
        "contract_id": result.contract_id,
        "contract_version": result.contract_version,
        "violations": result.violations,
        "warnings": result.warnings,
        "quality_score": result.quality_score,
        "freshness_check": result.freshness_check,
    }


@router.get("/{contract_id}/export")
def export_contract_yaml(
    contract_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Export contract as YAML."""
    service = get_data_contract_service()
    contract = service.get_contract(db, contract_id)
    
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    deps.require_resource_tenant(contract.tenant_id, current_user)
    
    yaml_content = service.export_contract_yaml(db, contract_id)
    
    if not yaml_content:
        raise HTTPException(status_code=500, detail="Failed to export contract")
    
    return {"yaml": yaml_content}


@router.get("/active/list", response_model=List[DataContractResponse])
def list_active_contracts(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all active contracts for the current tenant."""
    service = get_data_contract_service()
    contracts = service.get_active_contracts(db, current_user.tenant_id)
    return contracts