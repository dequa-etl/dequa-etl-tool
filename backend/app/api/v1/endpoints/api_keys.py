from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api import deps
from app.core import security
from app.database import models
from app.database.session import get_db

router = APIRouter()


class ApiKeyCreate(BaseModel):
    name: str
    expires_days: Optional[int] = None  # None = no expiry


class ApiKeyResponse(BaseModel):
    id: int
    name: str
    key_prefix: str
    is_active: bool
    created_at: datetime
    last_used_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ApiKeyCreatedResponse(ApiKeyResponse):
    raw_key: str  # returned ONCE on creation; never stored


@router.post("/", response_model=ApiKeyCreatedResponse, status_code=status.HTTP_201_CREATED)
def create_api_key(
    payload: ApiKeyCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Generate a new API key for programmatic access. The raw key is returned once."""
    raw_key, prefix, key_hash = security.generate_api_key()

    expires_at = None
    if payload.expires_days:
        expires_at = datetime.utcnow() + __import__("datetime").timedelta(days=payload.expires_days)

    db_key = models.ApiKey(
        user_id=current_user.id,
        tenant_id=current_user.tenant_id,
        name=payload.name,
        key_prefix=prefix,
        key_hash=key_hash,
        is_active=True,
        expires_at=expires_at,
    )
    db.add(db_key)
    db.commit()
    db.refresh(db_key)

    return ApiKeyCreatedResponse(
        id=db_key.id,
        name=db_key.name,
        key_prefix=db_key.key_prefix,
        is_active=db_key.is_active,
        created_at=db_key.created_at,
        last_used_at=db_key.last_used_at,
        expires_at=db_key.expires_at,
        raw_key=raw_key,
    )


@router.get("/", response_model=list[ApiKeyResponse])
def list_api_keys(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all API keys belonging to the current user."""
    return db.query(models.ApiKey).filter(
        models.ApiKey.user_id == current_user.id
    ).order_by(models.ApiKey.created_at.desc()).all()


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_api_key(
    key_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Permanently revoke (delete) an API key."""
    db_key = db.query(models.ApiKey).filter(
        models.ApiKey.id == key_id,
        models.ApiKey.user_id == current_user.id,
    ).first()
    if not db_key:
        raise HTTPException(status_code=404, detail="API key not found")
    db.delete(db_key)
    db.commit()
