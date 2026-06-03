from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.api import deps

router = APIRouter()

@router.get("/", response_model=List[schemas.CustomAgentResponse])
def list_custom_agents(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Retrieve all custom AI agents for the current tenant.
    """
    return db.query(models.CustomAgent).filter(
        models.CustomAgent.tenant_id == current_user.tenant_id
    ).order_by(models.CustomAgent.name.asc()).all()

@router.post("/", response_model=schemas.CustomAgentResponse, status_code=status.HTTP_201_CREATED)
def create_custom_agent(
    agent_in: schemas.CustomAgentBase,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin)
):
    """
    Create a new custom AI agent.
    """
    db_agent = models.CustomAgent(
        name=agent_in.name,
        role=agent_in.role,
        goal=agent_in.goal,
        backstory=agent_in.backstory,
        llm_provider=agent_in.llm_provider,
        model_name=agent_in.model_name,
        is_active=agent_in.is_active if agent_in.is_active is not None else True,
        tenant_id=current_user.tenant_id
    )
    db.add(db_agent)
    db.commit()
    db.refresh(db_agent)
    return db_agent

@router.get("/{agent_id}", response_model=schemas.CustomAgentResponse)
def get_custom_agent(
    agent_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Fetch a single custom AI agent's definition.
    """
    db_agent = db.query(models.CustomAgent).filter(
        models.CustomAgent.id == agent_id,
        models.CustomAgent.tenant_id == current_user.tenant_id
    ).first()
    if not db_agent:
        raise HTTPException(status_code=404, detail="Custom agent not found.")
    return db_agent

@router.put("/{agent_id}", response_model=schemas.CustomAgentResponse)
def update_custom_agent(
    agent_id: int,
    agent_in: schemas.CustomAgentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin)
):
    """
    Update a custom AI agent's settings.
    """
    db_agent = db.query(models.CustomAgent).filter(
        models.CustomAgent.id == agent_id,
        models.CustomAgent.tenant_id == current_user.tenant_id
    ).first()
    if not db_agent:
        raise HTTPException(status_code=404, detail="Custom agent not found.")

    if agent_in.name is not None:
        db_agent.name = agent_in.name
    if agent_in.role is not None:
        db_agent.role = agent_in.role
    if agent_in.goal is not None:
        db_agent.goal = agent_in.goal
    if agent_in.backstory is not None:
        db_agent.backstory = agent_in.backstory
    if agent_in.llm_provider is not None:
        db_agent.llm_provider = agent_in.llm_provider
    if agent_in.model_name is not None:
        db_agent.model_name = agent_in.model_name
    if agent_in.is_active is not None:
        db_agent.is_active = agent_in.is_active

    db.commit()
    db.refresh(db_agent)
    return db_agent

@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_custom_agent(
    agent_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin)
):
    """
    Delete a custom AI agent.
    """
    db_agent = db.query(models.CustomAgent).filter(
        models.CustomAgent.id == agent_id,
        models.CustomAgent.tenant_id == current_user.tenant_id
    ).first()
    if not db_agent:
        raise HTTPException(status_code=404, detail="Custom agent not found.")

    db.delete(db_agent)
    db.commit()
    return None
