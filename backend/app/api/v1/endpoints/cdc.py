"""
CDC API Endpoints
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database.session import get_db
from app.database import models
from app.api import deps
from app.core.error_handling import public_error_detail
from app.services.cdc_service import get_cdc_manager, CdcConnectorStatus, CdcConnectorType

router = APIRouter()


class CdcConnectorCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    source_connection_id: int
    target_connection_id: Optional[int] = None
    connector_type: str = Field(default="debezium")
    database_host: Optional[str] = None
    database_port: Optional[int] = None
    database_user: Optional[str] = None
    database_password: Optional[str] = None
    database_name: Optional[str] = None
    database_server_name: Optional[str] = None
    table_include_list: Optional[List[str]] = None
    table_exclude_list: Optional[List[str]] = None
    column_include_list: Optional[List[str]] = None
    column_exclude_list: Optional[List[str]] = None
    kafka_bootstrap_servers: Optional[str] = None
    kafka_topic_prefix: Optional[str] = None
    kafka_schema_registry_url: Optional[str] = None
    transforms: Optional[Dict[str, Any]] = None
    snapshot_mode: str = Field(default="initial")


class CdcConnectorUpdate(BaseModel):
    name: Optional[str] = None
    table_include_list: Optional[List[str]] = None
    table_exclude_list: Optional[List[str]] = None
    column_include_list: Optional[List[str]] = None
    column_exclude_list: Optional[List[str]] = None
    transforms: Optional[Dict[str, Any]] = None
    snapshot_mode: Optional[str] = None


from datetime import datetime
from pydantic.config import ConfigDict
from pydantic import field_serializer

class CdcConnectorResponse(BaseModel):
    id: int
    name: str
    source_connection_id: int
    target_connection_id: Optional[int] = None
    connector_type: str
    status: str
    database_host: Optional[str] = None
    database_port: Optional[int] = None
    database_name: Optional[str] = None
    database_server_name: Optional[str] = None
    table_include_list: Optional[List[str]] = None
    table_exclude_list: Optional[List[str]] = None
    kafka_bootstrap_servers: Optional[str] = None
    kafka_topic_prefix: Optional[str] = None
    snapshot_mode: str
    last_error: Optional[str] = None
    events_processed: int
    started_at: Optional[datetime] = None
    stopped_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_serializer('created_at', 'updated_at', 'started_at', 'stopped_at')
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        return dt.isoformat() if dt else None



@router.post("/", response_model=CdcConnectorResponse, status_code=status.HTTP_201_CREATED)
def create_cdc_connector(
    connector_data: CdcConnectorCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_write_access),
):
    """Create a new CDC connector configuration."""
    cdc_manager = get_cdc_manager()

    connector = cdc_manager.create_cdc_connector(
        db=db,
        tenant_id=current_user.tenant_id,
        name=connector_data.name,
        source_connection_id=connector_data.source_connection_id,
        target_connection_id=connector_data.target_connection_id,
        connector_type=connector_data.connector_type,
        config_overrides=connector_data.model_dump(exclude={"name", "source_connection_id", "target_connection_id", "connector_type"}),
    )

    return connector


@router.get("/tenant/{tenant_id}", response_model=List[CdcConnectorResponse])
def list_cdc_connectors(
    tenant_id: int,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_view_access),
):
    """List all CDC connectors for a tenant."""
    deps.require_tenant_access(tenant_id, current_user)

    cdc_manager = get_cdc_manager()
    connectors = cdc_manager.list_tenant_connectors(db, tenant_id)

    if status:
        connectors = [c for c in connectors if c.status == status]

    return connectors


@router.get("/{connector_id}", response_model=CdcConnectorResponse)
def get_cdc_connector(
    connector_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get a CDC connector by ID."""
    connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()
    if not connector:
        raise HTTPException(status_code=404, detail="Connector not found")

    deps.require_resource_tenant(connector.tenant_id, current_user)
    return connector


@router.put("/{connector_id}", response_model=CdcConnectorResponse)
def update_cdc_connector(
    connector_id: int,
    connector_update: CdcConnectorUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Update a CDC connector configuration."""
    connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()
    if not connector:
        raise HTTPException(status_code=404, detail="Connector not found")

    deps.require_resource_tenant(connector.tenant_id, current_user)

    update_data = connector_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(connector, key, value)

    db.commit()
    db.refresh(connector)
    return connector


@router.delete("/{connector_id}")
def delete_cdc_connector(
    connector_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Delete (stop and remove) a CDC connector."""
    cdc_manager = get_cdc_manager()
    result = cdc_manager.stop_connector(db, connector_id)

    if result["status"] == "error":
        raise HTTPException(
            status_code=400,
            detail=public_error_detail(log_message="CDC connector deletion failed"),
        )

    return {"detail": "Connector deleted successfully"}


@router.post("/{connector_id}/deploy")
def deploy_cdc_connector(
    connector_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Deploy a CDC connector to Kafka Connect."""
    cdc_manager = get_cdc_manager()
    result = cdc_manager.deploy_connector(db, connector_id)

    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=public_error_detail(log_message="CDC connector deployment failed"))

    return result


@router.post("/{connector_id}/pause")
def pause_cdc_connector(
    connector_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Pause a running CDC connector."""
    cdc_manager = get_cdc_manager()
    result = cdc_manager.pause_connector(db, connector_id)

    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=public_error_detail(log_message="CDC connector pause failed"))

    return result


@router.post("/{connector_id}/resume")
def resume_cdc_connector(
    connector_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Resume a paused CDC connector."""
    cdc_manager = get_cdc_manager()
    result = cdc_manager.resume_connector(db, connector_id)

    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=public_error_detail(log_message="CDC connector resume failed"))

    return result


@router.get("/{connector_id}/status")
def get_cdc_connector_status(
    connector_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get CDC connector status from Kafka Connect."""
    cdc_manager = get_cdc_manager()
    result = cdc_manager.get_connector_status(db, connector_id)

    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=public_error_detail(log_message="CDC connector status check failed"))

    return result


@router.get("/{connector_id}/offsets")
def get_cdc_connector_offsets(
    connector_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get current offsets for a CDC connector."""
    cdc_manager = get_cdc_manager()
    connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()

    if not connector:
        raise HTTPException(status_code=404, detail="Connector not found")

    deps.require_resource_tenant(connector.tenant_id, current_user)

    result = cdc_manager.cdc_service.get_topic_offsets(connector.name)
    return result


@router.post("/sync-all")
def sync_all_connectors(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Sync status of all connectors for the current tenant."""
    cdc_manager = get_cdc_manager()
    result = cdc_manager.sync_all_connectors(db, current_user.tenant_id)
    return result
