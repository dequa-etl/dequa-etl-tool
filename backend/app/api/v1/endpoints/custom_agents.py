from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.api import deps

router = APIRouter()


def _to_response(agent: models.CustomAgent) -> schemas.CustomAgentResponse:
    return schemas.CustomAgentResponse(
        id=agent.id,
        tenant_id=agent.tenant_id,
        name=agent.name,
        role=agent.role,
        goal=agent.goal,
        backstory=agent.backstory,
        llm_provider=agent.llm_provider,
        model_name=agent.model_name,
        is_active=agent.is_active,
        is_deployed=bool(getattr(agent, "is_deployed", False)),
        has_api_key=bool(agent.api_key),
        created_at=agent.created_at,
    )


@router.get("/", response_model=List[schemas.CustomAgentResponse])
def list_custom_agents(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    agents = db.query(models.CustomAgent).filter(
        models.CustomAgent.tenant_id == current_user.tenant_id
    ).order_by(models.CustomAgent.name.asc()).all()
    return [_to_response(a) for a in agents]

@router.post("/", response_model=schemas.CustomAgentResponse, status_code=status.HTTP_201_CREATED)
def create_custom_agent(
    agent_in: schemas.CustomAgentBase,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin)
):
    db_agent = models.CustomAgent(
        name=agent_in.name,
        role=agent_in.role,
        goal=agent_in.goal,
        backstory=agent_in.backstory,
        llm_provider=agent_in.llm_provider,
        model_name=agent_in.model_name,
        api_key=agent_in.api_key or None,
        is_active=agent_in.is_active if agent_in.is_active is not None else True,
        tenant_id=current_user.tenant_id
    )
    db.add(db_agent)
    db.commit()
    db.refresh(db_agent)
    return _to_response(db_agent)

@router.get("/{agent_id}", response_model=schemas.CustomAgentResponse)
def get_custom_agent(
    agent_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    db_agent = db.query(models.CustomAgent).filter(
        models.CustomAgent.id == agent_id,
        models.CustomAgent.tenant_id == current_user.tenant_id
    ).first()
    if not db_agent:
        raise HTTPException(status_code=404, detail="Custom agent not found.")
    return _to_response(db_agent)

@router.put("/{agent_id}", response_model=schemas.CustomAgentResponse)
def update_custom_agent(
    agent_id: int,
    agent_in: schemas.CustomAgentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin)
):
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
    # Empty string clears the key; any non-empty value replaces it; None means "no change"
    if agent_in.api_key is not None:
        db_agent.api_key = agent_in.api_key or None

    db.commit()
    db.refresh(db_agent)
    return _to_response(db_agent)

@router.patch("/{agent_id}/deploy", response_model=schemas.CustomAgentResponse)
def set_agent_deployed(
    agent_id: int,
    deployed: bool = True,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Toggle whether the agent is deployed (visible in the chat playground).
    Persisted server-side so the state follows the tenant, not the browser."""
    db_agent = db.query(models.CustomAgent).filter(
        models.CustomAgent.id == agent_id,
        models.CustomAgent.tenant_id == current_user.tenant_id
    ).first()
    if not db_agent:
        raise HTTPException(status_code=404, detail="Custom agent not found.")
    db_agent.is_deployed = deployed
    db.commit()
    db.refresh(db_agent)
    return _to_response(db_agent)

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
