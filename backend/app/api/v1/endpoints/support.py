from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime
from app.api import deps
from app.database import models
from app.database.session import get_db

router = APIRouter()

class TicketCreate(BaseModel):
    subject: str
    severity: str
    description: str
    diagnostics: Optional[Dict[str, Any]] = None

class TicketResponse(BaseModel):
    id: int
    subject: str
    severity: str
    description: str
    diagnostics: Optional[Dict[str, Any]] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True

@router.post("/tickets", response_model=TicketResponse)
def create_support_ticket(
    body: TicketCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    ticket = models.SupportTicket(
        tenant_id=tenant_id,
        subject=body.subject,
        severity=body.severity,
        description=body.description,
        diagnostics=body.diagnostics,
        status="Open",
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    
    # Log the support request
    import logging
    logger = logging.getLogger("fastapi")
    logger.warning(
        f"[Support] New support ticket #{ticket.id} submitted for tenant {tenant_id} "
        f"by {current_user.email} (Severity: {body.severity})"
    )
    
    return ticket

@router.get("/tickets", response_model=List[TicketResponse])
def get_support_tickets(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    tickets = db.query(models.SupportTicket).filter(models.SupportTicket.tenant_id == tenant_id).order_by(models.SupportTicket.id.desc()).all()
    return tickets
