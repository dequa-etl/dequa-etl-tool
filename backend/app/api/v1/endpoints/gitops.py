from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from app.api import deps
from app.database import models
from app.database.session import get_db
from app.services import git_service

router = APIRouter()

class GitCommitRequest(BaseModel):
    message: str

class GitPushRequest(BaseModel):
    remote_url: str

class GitPullRequest(BaseModel):
    remote_url: str

@router.get("/status")
def get_git_status(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_view_access),
):
    """Get the comparison status between Database pipelines and Git JSON configurations."""
    tenant_id = current_user.tenant_id
    try:
        return git_service.get_gitops_status(db, tenant_id, environment_id)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get git status: {str(e)}"
        )

@router.post("/commit")
def commit_changes(
    req: GitCommitRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_write_access),
):
    """Write all database pipelines to Git configurations and commit them."""
    tenant_id = current_user.tenant_id
    try:
        return git_service.commit_gitops_changes(
            db, tenant_id, environment_id, req.message, current_user.email
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to commit changes: {str(e)}"
        )

@router.post("/push")
def push_changes(
    req: GitPushRequest,
    current_user: models.User = Depends(deps.require_data_engineer),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_write_access),
):
    """Push Git committed pipeline configurations to remote repository."""
    tenant_id = current_user.tenant_id
    try:
        return git_service.push_gitops_changes(tenant_id, environment_id, req.remote_url)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to push changes: {str(e)}"
        )

@router.post("/pull")
def pull_changes(
    req: GitPullRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_write_access),
):
    """Pull pipeline configurations from remote repository and sync them with Database."""
    tenant_id = current_user.tenant_id
    try:
        return git_service.pull_gitops_changes(
            db, tenant_id, environment_id, req.remote_url, current_user.email, current_user.id
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to pull changes: {str(e)}"
        )
