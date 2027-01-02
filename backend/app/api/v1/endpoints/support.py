import random
import string
import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime
from app.api import deps
from app.database import models
from app.database.session import get_db
from app.services.email_template_service import build_contact_confirmation_html
from app.services.alert_service import _send_smtp_email

logger = logging.getLogger("fastapi")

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


class ContactCreate(BaseModel):
    full_name: str
    work_email: str
    company: Optional[str] = None
    subject: str = "general"
    message: str

class ContactResponse(BaseModel):
    success: bool
    ticket_id: str
    message: str
    estimated_response_time: str
    received_at: datetime


@router.post("/contact", response_model=ContactResponse)
def submit_contact_inquiry(
    body: ContactCreate,
    db: Session = Depends(get_db),
):
    # 1. Validate inputs
    email_clean = (body.work_email or "").strip().lower()
    name_clean = (body.full_name or "").strip()
    msg_clean = (body.message or "").strip()

    if not name_clean:
        raise HTTPException(status_code=400, detail="Full name is required.")

    email_parts = email_clean.split("@")
    email_valid = (
        len(email_parts) == 2
        and bool(email_parts[0])
        and bool(email_parts[1])
        and "." in email_parts[1]
        and not any(char.isspace() for char in email_clean)
        and email_parts[1].split(".")[-1] != ""
    )
    if not email_valid:
        raise HTTPException(status_code=400, detail="Please enter a valid work email address.")

    if len(msg_clean) < 5:
        raise HTTPException(status_code=400, detail="Message must be at least 5 characters long.")

    # 2. Generate unique ticket ID
    ticket_code = "".join(random.choices(string.ascii_uppercase + string.digits, k=5))
    ticket_id = f"DEQUA-CNT-{ticket_code}"

    # Response SLA based on subject
    sla_map = {
        "sales": "Within 24 hours",
        "support": "Within 4 hours",
        "bug": "Within 2 hours",
        "security": "Within 1 hour",
        "general": "Within 24 hours",
        "partnership": "Within 24 hours"
    }
    est_sla = sla_map.get(body.subject.lower(), "Within 24 hours")

    # 3. Store inquiry in DB
    inquiry = models.ContactInquiry(
        ticket_id=ticket_id,
        full_name=name_clean,
        work_email=email_clean,
        company=(body.company or "").strip(),
        subject=body.subject.lower(),
        message=msg_clean,
        status="Received",
    )
    db.add(inquiry)
    db.commit()
    db.refresh(inquiry)

    logger.info(
        f"[Contact Form] New inquiry #{ticket_id} received from {name_clean} <{email_clean}> "
        f"for subject '{body.subject}'"
    )

    # 4. Attempt sending confirmation email via SMTP
    try:
        html_email = build_contact_confirmation_html(
            full_name=name_clean,
            work_email=email_clean,
            subject=body.subject,
            message=msg_clean,
            ticket_id=ticket_id,
            estimated_response_time=est_sla
        )
        _send_smtp_email(
            to_addresses=[email_clean],
            subject=f"Inquiry Confirmation [{ticket_id}] — Dequa ETL",
            html_body=html_email
        )
        logger.info(f"[Contact Form] Confirmation email dispatched to {email_clean} for ticket {ticket_id}")
    except Exception as exc:
        logger.warning(f"[Contact Form] SMTP email dispatch skipped/failed for {ticket_id}: {exc}")

    return ContactResponse(
        success=True,
        ticket_id=ticket_id,
        message=f"Thank you, {name_clean}! Your message has been received.",
        estimated_response_time=est_sla,
        received_at=inquiry.created_at
    )


@router.get("/contact/inquiries")
def list_contact_inquiries(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    if current_user.role not in ("superadmin", "tenant_admin"):
        raise HTTPException(status_code=403, detail="Admin permissions required.")

    inquiries = db.query(models.ContactInquiry).order_by(models.ContactInquiry.id.desc()).limit(100).all()
    return inquiries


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

