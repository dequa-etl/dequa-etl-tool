"""
Schema Registry API Endpoints
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database.session import get_db
from app.database import models
from app.api import deps
from app.services.schema_registry_service import (
    get_schema_registry_service,
    SchemaType,
    CompatibilityLevel,
)

router = APIRouter()


class SchemaRegisterRequest(BaseModel):
    subject: str = Field(..., min_length=1, max_length=255)
    schema_type: str = Field(default="avro")  # avro, json_schema, protobuf
    schema_definition: str = Field(..., min_length=1)
    compatibility_level: str = Field(default="BACKWARD")
    description: Optional[str] = None


class SchemaUpdateRequest(BaseModel):
    compatibility_level: Optional[str] = None


from datetime import datetime
from pydantic.config import ConfigDict
from pydantic import field_serializer

class SchemaResponse(BaseModel):
    id: int
    subject: str
    schema_type: str
    schema_definition: str
    schema_hash: str
    version: int
    compatibility_level: str
    description: Optional[str] = None
    is_deleted: bool
    created_at: datetime
    created_by: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

    @field_serializer('created_at')
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        return dt.isoformat() if dt else None



class CompatibilityCheckRequest(BaseModel):
    new_schema: str
    existing_schema: str
    schema_type: str = Field(default="avro")
    compatibility_level: str = Field(default="BACKWARD")


class SchemaInferRequest(BaseModel):
    schema_type: str = Field(default="avro")
    sample_data: List[Dict[str, Any]]


@router.post("/register", response_model=Dict[str, Any])
def register_schema(
    request: SchemaRegisterRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Register a new schema version."""
    schema_registry = get_schema_registry_service()
    
    try:
        schema_type = SchemaType(request.schema_type)
        compatibility_level = CompatibilityLevel(request.compatibility_level)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid enum value: {str(e)}")
    
    entry, result = schema_registry.register_schema(
        db=db,
        tenant_id=current_user.tenant_id,
        subject=request.subject,
        schema_type=schema_type,
        schema_definition=request.schema_definition,
        compatibility_level=compatibility_level,
        description=request.description,
        created_by=current_user.email,
    )
    
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result.get("message", "Registration failed"))
    
    return result


@router.get("/subjects", response_model=List[str])
def list_subjects(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all registered subjects."""
    schema_registry = get_schema_registry_service()
    subjects = schema_registry.get_subjects(db, current_user.tenant_id)
    return subjects


@router.get("/subjects/{subject}/versions", response_model=List[SchemaResponse])
def list_subject_versions(
    subject: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all versions of a subject."""
    schema_registry = get_schema_registry_service()
    entries = schema_registry.list_schemas(db, current_user.tenant_id, subject=subject)
    return entries


@router.get("/subjects/{subject}/versions/{version}", response_model=SchemaResponse)
def get_schema_version(
    subject: str,
    version: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get a specific schema version."""
    schema_registry = get_schema_registry_service()
    entry = schema_registry.get_schema(db, current_user.tenant_id, subject, version)
    
    if not entry:
        raise HTTPException(status_code=404, detail="Schema version not found")
    
    return entry


@router.get("/subjects/{subject}/versions/latest", response_model=SchemaResponse)
def get_latest_schema(
    subject: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get the latest schema version for a subject."""
    schema_registry = get_schema_registry_service()
    entry = schema_registry.get_schema(db, current_user.tenant_id, subject)
    
    if not entry:
        raise HTTPException(status_code=404, detail="Schema not found")
    
    return entry


@router.get("/schemas/{schema_id}", response_model=SchemaResponse)
def get_schema_by_id(
    schema_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get a schema by ID."""
    schema_registry = get_schema_registry_service()
    entry = schema_registry.get_schema_by_id(db, current_user.tenant_id, schema_id)
    
    if not entry:
        raise HTTPException(status_code=404, detail="Schema not found")
    
    return entry


@router.delete("/subjects/{subject}/versions/{version}")
def delete_schema_version(
    subject: str,
    version: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Soft delete a specific schema version."""
    schema_registry = get_schema_registry_service()
    result = schema_registry.delete_schema(db, current_user.tenant_id, subject, version)
    
    if result["status"] == "error":
        raise HTTPException(status_code=404, detail=result["message"])
    
    return result


@router.delete("/subjects/{subject}")
def delete_subject(
    subject: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Soft delete all versions of a subject."""
    schema_registry = get_schema_registry_service()
    result = schema_registry.delete_schema(db, current_user.tenant_id, subject)
    
    if result["status"] == "error":
        raise HTTPException(status_code=404, detail=result["message"])
    
    return result


@router.post("/compatibility/check")
def check_compatibility(
    request: CompatibilityCheckRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Check compatibility between two schemas."""
    schema_registry = get_schema_registry_service()
    
    try:
        schema_type = SchemaType(request.schema_type)
        compatibility_level = CompatibilityLevel(request.compatibility_level)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid enum value: {str(e)}")
    
    result = schema_registry.check_compatibility(
        schema_type=schema_type,
        new_schema=request.new_schema,
        existing_schema=request.existing_schema,
        compatibility_level=compatibility_level,
    )
    
    return {
        "is_compatible": result.is_compatible,
        "compatibility_level": result.compatibility_level.value,
        "violations": result.violations,
        "summary": result.summary,
    }


@router.put("/subjects/{subject}/compatibility")
def set_subject_compatibility(
    subject: str,
    request: SchemaUpdateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Set compatibility level for a subject."""
    schema_registry = get_schema_registry_service()
    
    if not request.compatibility_level:
        raise HTTPException(status_code=400, detail="compatibility_level required")
    
    try:
        compatibility_level = CompatibilityLevel(request.compatibility_level)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid compatibility level")
    
    result = schema_registry.set_compatibility_level(
        db=db,
        tenant_id=current_user.tenant_id,
        subject=subject,
        level=compatibility_level,
    )
    
    if result["status"] == "error":
        raise HTTPException(status_code=404, detail=result["message"])
    
    return result


@router.post("/infer")
def infer_schema(
    request: SchemaInferRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Infer schema from sample data."""
    schema_registry = get_schema_registry_service()
    
    try:
        schema_type = SchemaType(request.schema_type)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid schema type")
    
    if not request.sample_data:
        raise HTTPException(status_code=400, detail="sample_data cannot be empty")
    
    try:
        schema = schema_registry.infer_schema_from_data(schema_type, request.sample_data)
        return {"schema": schema}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Schema inference failed: {str(e)}")


@router.post("/validate")
def validate_schema(
    schema_type: str,
    schema_definition: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Validate a schema definition."""
    schema_registry = get_schema_registry_service()
    
    try:
        schema_type_enum = SchemaType(schema_type)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid schema type")
    
    result = schema_registry.validate_schema(schema_type_enum, schema_definition)
    
    return {
        "is_valid": result.is_valid,
        "errors": result.errors,
        "warnings": result.warnings,
    }