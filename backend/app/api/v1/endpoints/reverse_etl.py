"""
Reverse ETL API Endpoints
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
from app.services.reverse_etl_service import get_reverse_etl_service, DestinationType, SyncMode, SyncStatus

router = APIRouter()


class ReverseEtlSyncCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    source_connection_id: int
    source_query: str
    source_schedule_cron: Optional[str] = None
    destination_type: str
    destination_connection_id: Optional[int] = None
    destination_config: Dict[str, Any]
    sync_mode: str = Field(default="upsert")
    primary_key_columns: List[str] = Field(default_factory=list)
    cursor_field: Optional[str] = None
    field_mapping: Dict[str, str] = Field(default_factory=dict)
    transformation_sql: Optional[str] = None
    batch_size: int = Field(default=1000, ge=1, le=100000)
    rate_limit_rps: Optional[int] = None


class ReverseEtlSyncUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    source_query: Optional[str] = None
    source_schedule_cron: Optional[str] = None
    destination_config: Optional[Dict[str, Any]] = None
    sync_mode: Optional[str] = None
    primary_key_columns: Optional[List[str]] = None
    cursor_field: Optional[str] = None
    field_mapping: Optional[Dict[str, str]] = None
    transformation_sql: Optional[str] = None
    batch_size: Optional[int] = None
    rate_limit_rps: Optional[int] = None
    enabled: Optional[bool] = None


class ReverseEtlSyncResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    source_connection_id: int
    source_query: str
    source_schedule_cron: Optional[str]
    destination_type: str
    destination_connection_id: Optional[int]
    destination_config: Dict[str, Any]
    sync_mode: str
    primary_key_columns: List[str]
    cursor_field: Optional[str]
    cursor_value: Optional[str]
    field_mapping: Dict[str, str]
    transformation_sql: Optional[str]
    enabled: bool
    status: str
    last_run_at: Optional[datetime] = None
    last_run_status: Optional[str]
    last_run_records: int
    last_error: Optional[str]
    batch_size: int
    rate_limit_rps: Optional[int]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    # Custom serialization for datetime fields
    @field_serializer('created_at', 'updated_at', 'last_run_at')
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        return dt.isoformat() if dt else None


class ReverseEtlSyncLogResponse(BaseModel):
    id: int
    sync_id: int
    status: str
    records_processed: int
    records_succeeded: int
    records_failed: int
    error_details: Optional[List[Dict[str, Any]]]
    started_at: datetime
    completed_at: Optional[datetime] = None
    cursor_value: Optional[str]

    model_config = ConfigDict(from_attributes=True)

    @field_serializer('started_at', 'completed_at')
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        return dt.isoformat() if dt else None


class TestConnectionRequest(BaseModel):
    destination_type: str
    config: Dict[str, Any]


@router.post("/", response_model=ReverseEtlSyncResponse, status_code=status.HTTP_201_CREATED)
def create_reverse_etl_sync(
    sync_data: ReverseEtlSyncCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Create a new Reverse ETL sync configuration."""
    # Validate destination type
    try:
        DestinationType(sync_data.destination_type)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid destination_type. Must be one of: {[dt.value for dt in DestinationType]}")
    
    # Validate sync mode
    try:
        SyncMode(sync_data.sync_mode)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid sync_mode. Must be one of: {[sm.value for sm in SyncMode]}")
    
    # Validate source connection
    source_conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == sync_data.source_connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id,
    ).first()
    if not source_conn:
        raise HTTPException(status_code=404, detail="Source connection not found")
    
    # Validate destination connection if provided
    if sync_data.destination_connection_id:
        dest_conn = db.query(models.DataConnection).filter(
            models.DataConnection.id == sync_data.destination_connection_id,
            models.DataConnection.tenant_id == current_user.tenant_id,
        ).first()
        if not dest_conn:
            raise HTTPException(status_code=404, detail="Destination connection not found")
    
    sync = models.ReverseEtlSync(
        tenant_id=current_user.tenant_id,
        name=sync_data.name,
        description=sync_data.description,
        source_connection_id=sync_data.source_connection_id,
        source_query=sync_data.source_query,
        source_schedule_cron=sync_data.source_schedule_cron,
        destination_type=sync_data.destination_type,
        destination_connection_id=sync_data.destination_connection_id,
        destination_config=sync_data.destination_config,
        sync_mode=sync_data.sync_mode,
        primary_key_columns=sync_data.primary_key_columns,
        cursor_field=sync_data.cursor_field,
        field_mapping=sync_data.field_mapping,
        transformation_sql=sync_data.transformation_sql,
        batch_size=sync_data.batch_size,
        rate_limit_rps=sync_data.rate_limit_rps,
        enabled=True,
        status=SyncStatus.CREATED.value,
        created_by=current_user.email,
    )
    
    db.add(sync)
    db.commit()
    db.refresh(sync)
    
    return sync


@router.get("/tenant/{tenant_id}", response_model=List[ReverseEtlSyncResponse])
def list_reverse_etl_syncs(
    tenant_id: int,
    status: Optional[str] = None,
    destination_type: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all Reverse ETL syncs for a tenant."""
    deps.require_tenant_access(tenant_id, current_user)
    
    query = db.query(models.ReverseEtlSync).filter(
        models.ReverseEtlSync.tenant_id == tenant_id,
    )
    
    if status:
        query = query.filter(models.ReverseEtlSync.status == status)
    
    if destination_type:
        query = query.filter(models.ReverseEtlSync.destination_type == destination_type)
    
    return query.order_by(models.ReverseEtlSync.created_at.desc()).all()


@router.post("/test-connection")
def test_destination_connection(
    request: TestConnectionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Test connection to a destination system."""
    reverse_etl = get_reverse_etl_service()

    try:
        dest_type = DestinationType(request.destination_type)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid destination_type: {request.destination_type}")

    result = reverse_etl.test_destination_connection(dest_type, request.config)
    return result


@router.get("/destination-types")
def list_destination_types():
    """List all supported destination types."""
    return {
        "destination_types": [
            {"value": dt.value, "label": dt.value.replace("_", " ").title()}
            for dt in DestinationType
        ],
        "sync_modes": [
            {"value": sm.value, "label": sm.value.title()}
            for sm in SyncMode
        ],
    }


@router.get("/{sync_id}", response_model=ReverseEtlSyncResponse)
def get_reverse_etl_sync(
    sync_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get a Reverse ETL sync by ID."""
    sync = db.query(models.ReverseEtlSync).filter(models.ReverseEtlSync.id == sync_id).first()
    if not sync:
        raise HTTPException(status_code=404, detail="Sync not found")
    
    deps.require_resource_tenant(sync.tenant_id, current_user)
    return sync


@router.put("/{sync_id}", response_model=ReverseEtlSyncResponse)
def update_reverse_etl_sync(
    sync_id: int,
    sync_update: ReverseEtlSyncUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Update a Reverse ETL sync configuration."""
    sync = db.query(models.ReverseEtlSync).filter(models.ReverseEtlSync.id == sync_id).first()
    if not sync:
        raise HTTPException(status_code=404, detail="Sync not found")
    
    deps.require_resource_tenant(sync.tenant_id, current_user)
    
    update_data = sync_update.model_dump(exclude_unset=True)
    
    if "sync_mode" in update_data:
        try:
            SyncMode(update_data["sync_mode"])
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid sync_mode")
    
    if "destination_type" in update_data:
        try:
            DestinationType(update_data["destination_type"])
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid destination_type")
    
    for key, value in update_data.items():
        setattr(sync, key, value)
    
    db.commit()
    db.refresh(sync)
    return sync


@router.delete("/{sync_id}")
def delete_reverse_etl_sync(
    sync_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Delete a Reverse ETL sync."""
    sync = db.query(models.ReverseEtlSync).filter(models.ReverseEtlSync.id == sync_id).first()
    if not sync:
        raise HTTPException(status_code=404, detail="Sync not found")
    
    deps.require_resource_tenant(sync.tenant_id, current_user)
    
    # Delete associated logs first
    db.query(models.ReverseEtlSyncLog).filter(models.ReverseEtlSyncLog.sync_id == sync_id).delete()
    
    db.delete(sync)
    db.commit()
    
    return {"detail": "Sync deleted successfully"}


@router.post("/{sync_id}/execute")
def execute_reverse_etl_sync(
    sync_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Execute a Reverse ETL sync manually."""
    reverse_etl = get_reverse_etl_service()
    result = reverse_etl.execute_sync(db, sync_id)
    
    if not result.success and result.errors:
        raise HTTPException(status_code=400, detail={"message": "Sync failed", "errors": result.errors})
    
    return {
        "success": result.success,
        "records_processed": result.records_processed,
        "records_succeeded": result.records_succeeded,
        "records_failed": result.records_failed,
        "errors": result.errors,
        "cursor_value": result.cursor_value,
    }


@router.post("/{sync_id}/pause")
def pause_reverse_etl_sync(
    sync_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Pause a Reverse ETL sync."""
    reverse_etl = get_reverse_etl_service()
    result = reverse_etl.pause_sync(db, sync_id)
    
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result["message"])
    
    return result


@router.post("/{sync_id}/resume")
def resume_reverse_etl_sync(
    sync_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Resume a paused Reverse ETL sync."""
    reverse_etl = get_reverse_etl_service()
    result = reverse_etl.resume_sync(db, sync_id)
    
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result["message"])
    
    return result


@router.get("/{sync_id}/logs", response_model=List[ReverseEtlSyncLogResponse])
def get_reverse_etl_logs(
    sync_id: int,
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get execution logs for a Reverse ETL sync."""
    reverse_etl = get_reverse_etl_service()
    logs = reverse_etl.get_sync_logs(db, sync_id, limit)
    return logs