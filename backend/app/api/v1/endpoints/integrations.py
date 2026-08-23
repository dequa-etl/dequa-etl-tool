import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from app.core.config import settings
from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.api import deps
from app.services import ticket_sync

router = APIRouter()


def _get_tenant_integration(integration_id: int, db: Session, current_user: models.User) -> models.TicketIntegration:
    integration = db.query(models.TicketIntegration).filter(
        models.TicketIntegration.id == integration_id,
        models.TicketIntegration.tenant_id == current_user.tenant_id,
    ).first()
    if not integration:
        raise HTTPException(status_code=404, detail="Ticket integration not found.")
    return integration


def _to_response(integration: models.TicketIntegration) -> schemas.TicketIntegrationResponse:
    return schemas.TicketIntegrationResponse(
        id=integration.id,
        name=integration.name,
        provider=integration.provider,
        base_url=integration.base_url,
        project_key=integration.project_key,
        email=integration.email,
        issue_type=integration.issue_type or "Bug",
        is_active=bool(integration.is_active),
        auto_create=bool(integration.auto_create),
        has_token=bool(integration.api_token),
        status_mapping=integration.status_mapping,
        sync_status=bool(integration.sync_status),
        sync_comments=bool(integration.sync_comments),
        sync_assignee=bool(integration.sync_assignee),
        webhook_path=f"{settings.API_V1_STR}/integrations/tickets/webhook/{integration.webhook_secret}"
        if integration.webhook_secret else None,
        created_at=integration.created_at,
        updated_at=integration.updated_at,
    )


@router.get("/", response_model=List[schemas.TicketIntegrationResponse])
def list_ticket_integrations(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List the tenant's external ticketing integrations (credentials never returned)."""
    integrations = db.query(models.TicketIntegration).filter(
        models.TicketIntegration.tenant_id == current_user.tenant_id
    ).order_by(models.TicketIntegration.created_at.desc()).all()
    return [_to_response(i) for i in integrations]


@router.post("/", response_model=schemas.TicketIntegrationResponse, status_code=status.HTTP_201_CREATED)
def create_ticket_integration(
    integration_in: schemas.TicketIntegrationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    """Register a Jira / Azure DevOps connection. Admin only."""
    if integration_in.provider not in ticket_sync.PROVIDERS:
        raise HTTPException(status_code=422, detail=f"Provider must be one of: {', '.join(ticket_sync.PROVIDERS)}.")
    if integration_in.provider in ("jira", "servicenow") and not integration_in.email:
        raise HTTPException(status_code=422, detail="Jira/ServiceNow integrations require the account email (ServiceNow: username).")

    # Only one auto-create integration per tenant to avoid double filing.
    if integration_in.auto_create:
        db.query(models.TicketIntegration).filter(
            models.TicketIntegration.tenant_id == current_user.tenant_id,
            models.TicketIntegration.auto_create == True,
        ).update({"auto_create": False}, synchronize_session=False)

    integration = models.TicketIntegration(
        tenant_id=current_user.tenant_id,
        name=integration_in.name,
        provider=integration_in.provider,
        base_url=integration_in.base_url.strip(),
        project_key=integration_in.project_key.strip(),
        email=integration_in.email,
        api_token=integration_in.api_token,
        issue_type=integration_in.issue_type or "Bug",
        is_active=bool(integration_in.is_active),
        auto_create=bool(integration_in.auto_create),
        status_mapping=integration_in.status_mapping,
        sync_status=integration_in.sync_status if integration_in.sync_status is not None else True,
        sync_comments=integration_in.sync_comments if integration_in.sync_comments is not None else True,
        sync_assignee=integration_in.sync_assignee if integration_in.sync_assignee is not None else True,
        webhook_secret=secrets.token_urlsafe(24),
    )
    db.add(integration)
    db.commit()
    db.refresh(integration)
    return _to_response(integration)


@router.put("/{integration_id}", response_model=schemas.TicketIntegrationResponse)
def update_ticket_integration(
    integration_id: int,
    integration_in: schemas.TicketIntegrationUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    """Update an integration. Omitting api_token keeps the stored credential. Admin only."""
    integration = _get_tenant_integration(integration_id, db, current_user)

    data = integration_in.model_dump(exclude_unset=True)
    if "provider" in data and data["provider"] not in ticket_sync.PROVIDERS:
        raise HTTPException(status_code=422, detail=f"Provider must be one of: {', '.join(ticket_sync.PROVIDERS)}.")

    if data.get("auto_create"):
        db.query(models.TicketIntegration).filter(
            models.TicketIntegration.tenant_id == current_user.tenant_id,
            models.TicketIntegration.id != integration.id,
            models.TicketIntegration.auto_create == True,
        ).update({"auto_create": False}, synchronize_session=False)

    for field, value in data.items():
        setattr(integration, field, value)
    db.commit()
    db.refresh(integration)
    return _to_response(integration)


@router.delete("/{integration_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ticket_integration(
    integration_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    """Remove an integration. Already-linked tickets stay linked (keys/URLs are kept). Admin only."""
    integration = _get_tenant_integration(integration_id, db, current_user)
    db.delete(integration)
    db.commit()
    return None


@router.post("/{integration_id}/test")
def test_ticket_integration(
    integration_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Verify credentials and project access without creating a ticket."""
    integration = _get_tenant_integration(integration_id, db, current_user)
    result = ticket_sync.test_integration(integration)
    return {"status": "success" if result["success"] else "error", **result}


@router.post("/webhook/{secret}")
def ticket_webhook(
    secret: str,
    payload: dict,
    db: Session = Depends(get_db),
):
    """
    E14 Phase 2: Inbound sync endpoint for Jira webhooks / Azure DevOps service hooks.
    Authenticated by the unguessable path secret (register this URL in the tracker).
    Applies remote status changes and comments to linked incidents. Never echoes back.
    """
    integration = db.query(models.TicketIntegration).filter(
        models.TicketIntegration.webhook_secret == secret,
        models.TicketIntegration.is_active == True,
    ).first()
    if not integration:
        raise HTTPException(status_code=404, detail="Unknown webhook secret.")

    if not isinstance(payload, dict):
        raise HTTPException(status_code=422, detail="Expected a JSON object payload.")

    try:
        result = ticket_sync.handle_webhook(db, integration, payload)
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Webhook processing failed: {exc}")
    return result


@router.post("/{integration_id}/rotate-secret", response_model=schemas.TicketIntegrationResponse)
def rotate_webhook_secret(
    integration_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    """Regenerate the inbound webhook secret (invalidates the old URL). Admin only."""
    integration = _get_tenant_integration(integration_id, db, current_user)
    integration.webhook_secret = secrets.token_urlsafe(24)
    db.commit()
    db.refresh(integration)
    return _to_response(integration)
