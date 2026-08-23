"""Data Catalog persistence — business glossary and PII tag overrides.

Both were localStorage-only in the UI, which meant a cleared browser lost
compliance work and teammates never saw each other's tags.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, Dict, List
from datetime import datetime

from app.api import deps
from app.database import models
from app.database.session import get_db

router = APIRouter()


# ── Glossary ────────────────────────────────────────────────────────────────

class GlossaryTermCreate(BaseModel):
    term: str
    definition: str
    category: Optional[str] = None
    owner: Optional[str] = None
    status: Optional[str] = "approved"


class GlossaryTermUpdate(BaseModel):
    term: Optional[str] = None
    definition: Optional[str] = None
    category: Optional[str] = None
    owner: Optional[str] = None
    status: Optional[str] = None


class GlossaryTermResponse(BaseModel):
    id: int
    term: str
    definition: str
    category: Optional[str]
    owner: Optional[str]
    status: Optional[str]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


@router.get("/glossary", response_model=List[GlossaryTermResponse])
def list_glossary(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    return db.query(models.GlossaryTerm).filter(
        models.GlossaryTerm.tenant_id == current_user.tenant_id
    ).order_by(models.GlossaryTerm.term.asc()).all()


@router.post("/glossary", response_model=GlossaryTermResponse, status_code=201)
def create_glossary_term(
    body: GlossaryTermCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    term = models.GlossaryTerm(
        term=body.term.strip(),
        definition=body.definition,
        category=body.category,
        owner=body.owner or current_user.email,
        status=body.status or "approved",
        tenant_id=current_user.tenant_id,
    )
    db.add(term)
    db.commit()
    db.refresh(term)
    return term


@router.put("/glossary/{term_id}", response_model=GlossaryTermResponse)
def update_glossary_term(
    term_id: int,
    body: GlossaryTermUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    term = db.query(models.GlossaryTerm).filter(
        models.GlossaryTerm.id == term_id,
        models.GlossaryTerm.tenant_id == current_user.tenant_id,
    ).first()
    if not term:
        raise HTTPException(status_code=404, detail="Glossary term not found")
    for field, value in body.dict(exclude_unset=True).items():
        setattr(term, field, value)
    db.commit()
    db.refresh(term)
    return term


@router.delete("/glossary/{term_id}", status_code=204)
def delete_glossary_term(
    term_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    term = db.query(models.GlossaryTerm).filter(
        models.GlossaryTerm.id == term_id,
        models.GlossaryTerm.tenant_id == current_user.tenant_id,
    ).first()
    if not term:
        raise HTTPException(status_code=404, detail="Glossary term not found")
    db.delete(term)
    db.commit()
    return None


# ── PII tag overrides ───────────────────────────────────────────────────────

class PiiOverridesPut(BaseModel):
    overrides: Dict[str, str]  # {column_name: tag}


@router.get("/pii-overrides/{connection_id}/{table_name}")
def get_pii_overrides(
    connection_id: int,
    table_name: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    rows = db.query(models.PiiTagOverride).filter(
        models.PiiTagOverride.tenant_id == current_user.tenant_id,
        models.PiiTagOverride.connection_id == connection_id,
        models.PiiTagOverride.table_name == table_name,
    ).all()
    return {"overrides": {r.column_name: r.tag for r in rows}}


@router.put("/pii-overrides/{connection_id}/{table_name}")
def put_pii_overrides(
    connection_id: int,
    table_name: str,
    body: PiiOverridesPut,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Replace-all semantics: the payload is the full set of overrides for the table."""
    db.query(models.PiiTagOverride).filter(
        models.PiiTagOverride.tenant_id == current_user.tenant_id,
        models.PiiTagOverride.connection_id == connection_id,
        models.PiiTagOverride.table_name == table_name,
    ).delete()
    for column_name, tag in body.overrides.items():
        db.add(models.PiiTagOverride(
            tenant_id=current_user.tenant_id,
            connection_id=connection_id,
            table_name=table_name,
            column_name=column_name,
            tag=tag,
            updated_by=current_user.email,
        ))
    db.commit()
    return {"overrides": body.overrides}
