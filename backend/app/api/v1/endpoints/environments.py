"""
Environment CRUD endpoints — tenant-scoped deployment environments
(e.g. Production, Staging) that pipelines/connections/jobs/incidents/
alerts/reports are scoped to.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.database import models
from app.schemas.core import EnvironmentCreate, EnvironmentResponse, EnvironmentUpdate
from app.api import deps

router = APIRouter()

ENV_SCOPED_MODELS = [
    models.DataConnection,
    models.Pipeline,
    models.ValidationJob,
    models.Incident,
    models.AlertFeed,
    models.ScheduledReport,
]


@router.get("/", response_model=List[EnvironmentResponse])
def list_environments(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    envs = db.query(models.Environment).filter(
        models.Environment.tenant_id == current_user.tenant_id
    ).order_by(models.Environment.created_at.asc()).all()
    if not envs:
        envs = [deps.get_or_create_default_environment(db, current_user.tenant_id)]
    return envs


@router.post("/", response_model=EnvironmentResponse, status_code=status.HTTP_201_CREATED)
def create_environment(
    payload: EnvironmentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    existing = db.query(models.Environment).filter(
        models.Environment.tenant_id == current_user.tenant_id,
        models.Environment.name == payload.name,
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"An environment named '{payload.name}' already exists.")

    has_any = db.query(models.Environment).filter(
        models.Environment.tenant_id == current_user.tenant_id
    ).first() is not None
    make_default = payload.is_default or not has_any

    if make_default:
        db.query(models.Environment).filter(
            models.Environment.tenant_id == current_user.tenant_id
        ).update({"is_default": False})

    env = models.Environment(
        tenant_id=current_user.tenant_id,
        name=payload.name,
        label=payload.label,
        color=payload.color or "blue",
        description=payload.description,
        is_prod=payload.is_prod or False,
        is_default=make_default,
    )
    db.add(env)
    db.commit()
    db.refresh(env)
    return env


@router.put("/{environment_id}", response_model=EnvironmentResponse)
def update_environment(
    environment_id: int,
    payload: EnvironmentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    env = db.query(models.Environment).filter(models.Environment.id == environment_id).first()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    deps.require_resource_tenant(env.tenant_id, current_user)

    updates = payload.model_dump(exclude_unset=True)
    if updates.get("is_default"):
        db.query(models.Environment).filter(
            models.Environment.tenant_id == env.tenant_id,
            models.Environment.id != env.id,
        ).update({"is_default": False})

    for field, value in updates.items():
        setattr(env, field, value)
    db.commit()
    db.refresh(env)
    return env


@router.delete("/{environment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_environment(
    environment_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    env = db.query(models.Environment).filter(models.Environment.id == environment_id).first()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    deps.require_resource_tenant(env.tenant_id, current_user)

    if env.is_default:
        raise HTTPException(status_code=400, detail="Cannot delete the default environment.")

    blockers = {}
    for model in ENV_SCOPED_MODELS:
        count = db.query(model).filter(model.environment_id == environment_id).count()
        if count:
            blockers[model.__tablename__] = count
    if blockers:
        detail = ", ".join(f"{count} {name}" for name, count in blockers.items())
        raise HTTPException(status_code=409, detail=f"Cannot delete: environment still has {detail} assigned to it.")

    db.delete(env)
    db.commit()
