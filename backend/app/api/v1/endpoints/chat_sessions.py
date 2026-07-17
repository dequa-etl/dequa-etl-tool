"""AI chat playground session persistence — replaces localStorage-only history
so conversations follow the user across browsers and devices."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List, Any
from datetime import datetime

from app.api import deps
from app.database import models
from app.database.session import get_db

router = APIRouter()

MAX_SESSIONS_PER_USER = 100


class ChatSessionCreate(BaseModel):
    title: Optional[str] = "New chat"
    messages: List[Any] = []


class ChatSessionUpdate(BaseModel):
    title: Optional[str] = None
    messages: Optional[List[Any]] = None


class ChatSessionResponse(BaseModel):
    id: int
    title: str
    messages: List[Any]
    is_shared: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


@router.get("/", response_model=List[ChatSessionResponse])
def list_sessions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    return db.query(models.ChatSession).filter(
        models.ChatSession.user_id == current_user.id
    ).order_by(models.ChatSession.updated_at.desc()).limit(MAX_SESSIONS_PER_USER).all()


@router.post("/", response_model=ChatSessionResponse, status_code=201)
def create_session(
    body: ChatSessionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    session = models.ChatSession(
        user_id=current_user.id,
        tenant_id=current_user.tenant_id,
        title=(body.title or "New chat")[:200],
        messages=body.messages or [],
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.put("/{session_id}", response_model=ChatSessionResponse)
def update_session(
    session_id: int,
    body: ChatSessionUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    session = db.query(models.ChatSession).filter(
        models.ChatSession.id == session_id,
        models.ChatSession.user_id == current_user.id,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")
    if body.title is not None:
        session.title = body.title[:200]
    if body.messages is not None:
        session.messages = body.messages
    db.commit()
    db.refresh(session)
    return session


@router.delete("/{session_id}", status_code=204)
def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    session = db.query(models.ChatSession).filter(
        models.ChatSession.id == session_id,
        models.ChatSession.user_id == current_user.id,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")
    db.delete(session)
    db.commit()
    return None


@router.post("/{session_id}/share", response_model=ChatSessionResponse)
def share_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    session = db.query(models.ChatSession).filter(
        models.ChatSession.id == session_id,
        models.ChatSession.user_id == current_user.id,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")
    session.is_shared = not session.is_shared  # toggle share state
    db.commit()
    db.refresh(session)
    return session


@router.get("/public/{session_id}", response_model=ChatSessionResponse)
def get_public_session(
    session_id: int,
    db: Session = Depends(get_db),
):
    session = db.query(models.ChatSession).filter(
        models.ChatSession.id == session_id,
        models.ChatSession.is_shared == True,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Public chat session not found or access expired")
    return session
