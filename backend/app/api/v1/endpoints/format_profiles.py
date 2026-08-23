"""
Phase 8 F14 — FormatProfile CRUD endpoints.

Format profiles are reusable named sets of per-column normalization rules
(e.g. "European locale", "Legacy ERP export") that can be applied to new
pipelines in the Format Converter wizard step.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.database.models import FormatProfile
from app.schemas.core import (
    FormatProfileCreate,
    FormatProfileResponse,
    FormatProfileUpdate,
    PaginatedResponse,
)
from app.api.deps import get_current_user, require_tenant_access

router = APIRouter()


@router.get("/", response_model=PaginatedResponse[FormatProfileResponse])
def list_format_profiles(
    tenant_id: int,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    require_tenant_access(tenant_id, current_user)
    q = db.query(FormatProfile).filter(FormatProfile.tenant_id == tenant_id)
    total = q.count()
    items = q.offset(skip).limit(limit).all()
    return {"total": total, "items": items}


@router.post("/", response_model=FormatProfileResponse, status_code=201)
def create_format_profile(
    payload: FormatProfileCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    require_tenant_access(payload.tenant_id, current_user)
    profile = FormatProfile(**payload.model_dump())
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/{profile_id}", response_model=FormatProfileResponse)
def get_format_profile(
    profile_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    profile = db.query(FormatProfile).filter(FormatProfile.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Format profile not found")
    require_tenant_access(profile.tenant_id, current_user)
    return profile


@router.put("/{profile_id}", response_model=FormatProfileResponse)
def update_format_profile(
    profile_id: int,
    payload: FormatProfileUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    profile = db.query(FormatProfile).filter(FormatProfile.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Format profile not found")
    require_tenant_access(profile.tenant_id, current_user)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile


@router.delete("/{profile_id}", status_code=204)
def delete_format_profile(
    profile_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    profile = db.query(FormatProfile).filter(FormatProfile.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Format profile not found")
    require_tenant_access(profile.tenant_id, current_user)
    db.delete(profile)
    db.commit()
