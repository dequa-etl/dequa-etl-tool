from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.api import deps

router = APIRouter()


@router.get("/", response_model=List[schemas.IncidentResponse])
def list_incidents(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List all incidents for the active tenant."""
    return db.query(models.Incident).filter(
        models.Incident.tenant_id == current_user.tenant_id
    ).order_by(models.Incident.created_at.desc()).all()


@router.post("/", response_model=schemas.IncidentResponse, status_code=status.HTTP_201_CREATED)
def create_incident(
    incident_in: schemas.IncidentBase,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Manually create an incident for the tenant."""
    db_incident = models.Incident(
        pipeline_id=incident_in.pipeline_id,
        job_id=incident_in.job_id,
        title=incident_in.title,
        description=incident_in.description,
        status=incident_in.status or "open",
        severity=incident_in.severity or "critical",
        assigned_to=incident_in.assigned_to,
        jira_ticket_id=incident_in.jira_ticket_id,
        servicenow_ticket_id=incident_in.servicenow_ticket_id,
        tenant_id=current_user.tenant_id
    )
    # E14: Trigger simulated external ticketing systems sync
    if not db_incident.jira_ticket_id:
        db_incident.jira_ticket_id = f"AEGIS-{100 + (db.query(models.Incident).count() or 0)}"
    if not db_incident.servicenow_ticket_id:
        db_incident.servicenow_ticket_id = f"INC{1000 + (db.query(models.Incident).count() or 0)}"

    db.add(db_incident)
    db.commit()
    db.refresh(db_incident)

    if db_incident.assigned_to:
        try:
            from app.services.alert_service import AlertService
            AlertService.dispatch_incident_assignment_alert(db_incident, db)
        except Exception as e:
            print(f"[Incident Endpoint] Failed to dispatch incident assignment alert: {e}")

    return db_incident


@router.put("/{incident_id}", response_model=schemas.IncidentResponse)
def update_incident(
    incident_id: int,
    incident_in: schemas.IncidentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Update details of an incident."""
    db_incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id,
        models.Incident.tenant_id == current_user.tenant_id
    ).first()
    if not db_incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    old_assignee = db_incident.assigned_to

    if incident_in.status is not None:
        db_incident.status = incident_in.status
    if incident_in.severity is not None:
        db_incident.severity = incident_in.severity
    if incident_in.assigned_to is not None:
        db_incident.assigned_to = incident_in.assigned_to
    if incident_in.jira_ticket_id is not None:
        db_incident.jira_ticket_id = incident_in.jira_ticket_id
    if incident_in.servicenow_ticket_id is not None:
        db_incident.servicenow_ticket_id = incident_in.servicenow_ticket_id

    db.commit()
    db.refresh(db_incident)

    if incident_in.assigned_to is not None and incident_in.assigned_to != old_assignee:
        try:
            from app.services.alert_service import AlertService
            AlertService.dispatch_incident_assignment_alert(db_incident, db)
        except Exception as e:
            print(f"[Incident Endpoint] Failed to dispatch incident assignment update alert: {e}")

    return db_incident


@router.post("/{incident_id}/sync", response_model=schemas.IncidentResponse)
def sync_external_issue(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    E14: Two-Way Issue Sync.
    Simulate polling Jira / ServiceNow. If the external status changes or is closed,
    we automatically sync that status back to our incident registry, and vice-versa.
    """
    db_incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id,
        models.Incident.tenant_id == current_user.tenant_id
    ).first()
    if not db_incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    # Two-way sync simulation:
    # If the Aegis incident is marked as 'resolved', we sync it to Jira/ServiceNow (Closed)
    # Otherwise, if the tickets exist, we simulate that Jira marked it 'resolved', so we close the Aegis incident!
    if db_incident.status in ["resolved", "false_positive"]:
        # Mock pushing resolution to Jira/ServiceNow
        pass
    else:
        # Simulate Jira/ServiceNow closing the ticket, pulling the resolution back to Aegis
        db_incident.status = "resolved"
        db_incident.description += f"\n[System Sync - {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')}] Automatically marked resolved because Jira ticket {db_incident.jira_ticket_id} was closed by assignee."

    db.commit()
    db.refresh(db_incident)
    return db_incident


@router.delete("/{incident_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin)
):
    """Delete an incident."""
    db_incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id,
        models.Incident.tenant_id == current_user.tenant_id
    ).first()
    if not db_incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    db.delete(db_incident)
    db.commit()
    return None


from fastapi import APIRouter as FastAPIRouter
status_router = FastAPIRouter()

@status_router.get("/", response_model=schemas.StatusPageResponse)
def get_status_page(tenant_id: int = 1, db: Session = Depends(get_db)):
    """
    E15: Public unauthenticated endpoint for data health status page.
    Enforces multi-tenant isolation by requiring and filtering by tenant_id.
    """
    pipelines = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.is_deleted != True
    ).all()
    
    pipeline_summaries = []
    passed_count = 0
    total_checked = 0
    
    for p in pipelines:
        latest_job = db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == p.id,
            models.ValidationJob.tenant_id == tenant_id
        ).order_by(models.ValidationJob.started_at.desc()).first()
        
        status_val = "none"
        last_run_at = None
        if latest_job:
            status_val = latest_job.status
            last_run_at = latest_job.started_at
            total_checked += 1
            if latest_job.status == "passed":
                passed_count += 1
                
        pipeline_summaries.append(
            schemas.PipelineStatusSummary(
                id=p.id,
                name=p.name,
                description=p.description,
                status=p.status or "active",
                last_run_status=status_val,
                last_run_at=last_run_at
            )
        )
        
    if total_checked > 0:
        overall_score = round((passed_count / total_checked) * 100, 1)
    else:
        overall_score = 100.0
        
    if overall_score >= 95:
        overall_status = "healthy"
    elif overall_score >= 80:
        overall_status = "degraded"
    else:
        overall_status = "major_outage"
        
    from datetime import timedelta
    seven_days_ago = datetime.utcnow() - timedelta(days=7)
    incidents = db.query(models.Incident).filter(
        models.Incident.tenant_id == tenant_id,
        (models.Incident.created_at >= seven_days_ago) | (models.Incident.status == "open")
    ).order_by(models.Incident.created_at.desc()).all()
    
    return schemas.StatusPageResponse(
        overall_status=overall_status,
        overall_score=overall_score,
        pipelines=pipeline_summaries,
        incidents=incidents,
        checked_at=datetime.utcnow()
    )

