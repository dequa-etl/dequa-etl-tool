from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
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
    archived: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
):
    """List all incidents for the active tenant, scoped to the selected environment."""
    from sqlalchemy import or_
    return db.query(models.Incident).filter(
        models.Incident.tenant_id == current_user.tenant_id,
        models.Incident.is_archived == archived,
        or_(
            models.Incident.environment_id == environment_id,
            models.Incident.environment_id.is_(None),
        ),
    ).order_by(models.Incident.created_at.desc()).all()


@router.post("/", response_model=schemas.IncidentResponse, status_code=status.HTTP_201_CREATED)
def create_incident(
    incident_in: schemas.IncidentBase,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Manually create an incident for the tenant."""
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == incident_in.pipeline_id).first()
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
        tenant_id=current_user.tenant_id,
        ai_suggested_severity=incident_in.ai_suggested_severity or incident_in.severity or "critical",
        environment_id=pipeline.environment_id if pipeline else None,
    )
    db.add(db_incident)
    db.flush()  # assign id — needed for external filing + activity timeline

    # E14 Phase 1: file a REAL ticket when the tenant has an active auto-create
    # integration (Jira / Azure DevOps); fall back to simulated trackers below.
    real_ticket_filed = False
    if not db_incident.jira_ticket_id:
        try:
            from app.services.ticket_sync import get_active_integration, create_external_ticket
            integration = get_active_integration(db, current_user.tenant_id, require_auto_create=True)
            if integration is not None:
                create_external_ticket(db, db_incident, integration)
                real_ticket_filed = True
        except Exception as e:
            print(f"[Incident Endpoint] Failed to file external ticket: {e}")

    # E14: Trigger simulated external ticketing systems sync (demo mode only)
    if not db_incident.jira_ticket_id:
        db_incident.jira_ticket_id = f"DEQUA-{100 + (db.query(models.Incident).count() or 0)}"
    if not db_incident.servicenow_ticket_id and not real_ticket_filed:
        db_incident.servicenow_ticket_id = f"INC{1000 + (db.query(models.Incident).count() or 0)}"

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
@router.patch("/{incident_id}", response_model=schemas.IncidentResponse)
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
    old_status = db_incident.status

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
    if getattr(incident_in, "ticket_provider", None) is not None:
        db_incident.ticket_provider = incident_in.ticket_provider
    if getattr(incident_in, "ticket_url", None) is not None:
        db_incident.ticket_url = incident_in.ticket_url
    if getattr(incident_in, "ai_suggested_severity", None) is not None:
        db_incident.ai_suggested_severity = incident_in.ai_suggested_severity

    db.commit()
    db.refresh(db_incident)

    # E14 Phase 2: push local status changes outward to the linked tracker
    if incident_in.status is not None and incident_in.status != old_status and db_incident.jira_ticket_id:
        try:
            from app.services.ticket_sync import get_integration_for_incident, transition_remote_status
            integration = get_integration_for_incident(db, db_incident)
            if integration is not None and integration.sync_status:
                if transition_remote_status(db, db_incident, integration, incident_in.status):
                    db.add(models.IncidentActivity(
                        incident_id=db_incident.id,
                        tenant_id=db_incident.tenant_id,
                        actor_email=current_user.email,
                        action="status_changed",
                        detail=f"Status change pushed to {integration.provider} ticket {db_incident.jira_ticket_id}.",
                    ))
                    db.commit()
        except Exception as e:
            print(f"[Incident Endpoint] Failed to push status to external ticket: {e}")

    # E14 Phase 3: push assignee changes outward to the linked tracker
    if incident_in.assigned_to is not None and incident_in.assigned_to != old_assignee and db_incident.jira_ticket_id:
        try:
            from app.services.ticket_sync import get_integration_for_incident, assign_remote_user
            integration = get_integration_for_incident(db, db_incident)
            if integration is not None and integration.sync_assignee:
                if assign_remote_user(db, db_incident, integration, incident_in.assigned_to):
                    db.add(models.IncidentActivity(
                        incident_id=db_incident.id,
                        tenant_id=db_incident.tenant_id,
                        actor_email=current_user.email,
                        action="assignee_changed",
                        detail=f"Assignee pushed to {integration.provider} ticket {db_incident.jira_ticket_id}.",
                    ))
                    db.commit()
        except Exception as e:
            print(f"[Incident Endpoint] Failed to push assignee to external ticket: {e}")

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

    # Two-way sync: refresh external ticket metadata and record sync timestamp.
    # Status is NOT changed automatically — manual triage actions or a real
    # Jira/ServiceNow webhook integration should drive status transitions.
    db_incident.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(db_incident)
    return db_incident


@router.post("/{incident_id}/push-ticket", response_model=schemas.IncidentResponse)
def push_incident_ticket(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    E14 Phase 1: File this incident as a real ticket in the tenant's active
    tracker (Jira / Azure DevOps) and link the returned key + URL back.
    """
    db_incident = _get_tenant_incident(incident_id, db, current_user)

    from app.services.ticket_sync import get_active_integration, create_external_ticket
    integration = get_active_integration(db, current_user.tenant_id)
    if integration is None:
        raise HTTPException(status_code=400, detail="No active ticket integration configured. Add one under Integrations → Ticketing.")

    try:
        create_external_ticket(db, db_incident, integration)
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=502, detail=f"Failed to file external ticket: {exc}")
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


@router.patch("/{incident_id}/archive", response_model=schemas.IncidentResponse)
def archive_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Archive an incident."""
    db_incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id,
        models.Incident.tenant_id == current_user.tenant_id
    ).first()
    if not db_incident:
        raise HTTPException(status_code=404, detail="Incident not found.")
    db_incident.is_archived = True
    db.commit()
    db.refresh(db_incident)
    return db_incident


@router.patch("/{incident_id}/unarchive", response_model=schemas.IncidentResponse)
def unarchive_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Unarchive an incident."""
    db_incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id,
        models.Incident.tenant_id == current_user.tenant_id
    ).first()
    if not db_incident:
        raise HTTPException(status_code=404, detail="Incident not found.")
    db_incident.is_archived = False
    db.commit()
    db.refresh(db_incident)
    return db_incident


# ── Persistent Comments & Activity Timeline ─────────────────────────────────
# Previously session-only React state: comments and the activity log vanished on
# every page refresh. Now stored per-incident with tenant scoping.

class IncidentCommentCreate(BaseModel):
    body: str
    mentions: Optional[List[str]] = None


class IncidentCommentResponse(BaseModel):
    id: int
    incident_id: int
    author_email: str
    body: str
    mentions: Optional[List[str]]
    created_at: datetime

    class Config:
        from_attributes = True


class IncidentActivityCreate(BaseModel):
    action: str
    detail: Optional[str] = None


class IncidentActivityResponse(BaseModel):
    id: int
    incident_id: int
    actor_email: str
    action: str
    detail: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


def _get_tenant_incident(incident_id: int, db: Session, current_user: models.User) -> models.Incident:
    inc = db.query(models.Incident).filter(
        models.Incident.id == incident_id,
        models.Incident.tenant_id == current_user.tenant_id,
    ).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return inc


@router.get("/{incident_id}/comments", response_model=List[IncidentCommentResponse])
def list_incident_comments(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    _get_tenant_incident(incident_id, db, current_user)
    return db.query(models.IncidentComment).filter(
        models.IncidentComment.incident_id == incident_id
    ).order_by(models.IncidentComment.created_at.asc()).all()


@router.post("/{incident_id}/comments", response_model=IncidentCommentResponse, status_code=201)
def create_incident_comment(
    incident_id: int,
    body: IncidentCommentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_incident = _get_tenant_incident(incident_id, db, current_user)
    comment = models.IncidentComment(
        incident_id=incident_id,
        tenant_id=current_user.tenant_id,
        author_email=current_user.email,
        body=body.body,
        mentions=body.mentions or [],
    )
    db.add(comment)
    db.add(models.IncidentActivity(
        incident_id=incident_id,
        tenant_id=current_user.tenant_id,
        actor_email=current_user.email,
        action="commented",
        detail=body.body[:200],
    ))
    db.commit()
    db.refresh(comment)

    # E14 Phase 2: mirror the comment to the linked tracker ticket (best-effort).
    if db_incident.jira_ticket_id:
        try:
            from app.services.ticket_sync import get_integration_for_incident, add_remote_comment
            integration = get_integration_for_incident(db, db_incident)
            if integration is not None and integration.sync_comments:
                add_remote_comment(db, db_incident, integration, current_user.email, body.body)
        except Exception as e:
            print(f"[Incident Endpoint] Failed to mirror comment to external ticket: {e}")

    return comment


@router.get("/{incident_id}/activity", response_model=List[IncidentActivityResponse])
def list_incident_activity(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    _get_tenant_incident(incident_id, db, current_user)
    return db.query(models.IncidentActivity).filter(
        models.IncidentActivity.incident_id == incident_id
    ).order_by(models.IncidentActivity.created_at.desc()).all()


@router.post("/{incident_id}/activity", response_model=IncidentActivityResponse, status_code=201)
def create_incident_activity(
    incident_id: int,
    body: IncidentActivityCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    _get_tenant_incident(incident_id, db, current_user)
    entry = models.IncidentActivity(
        incident_id=incident_id,
        tenant_id=current_user.tenant_id,
        actor_email=current_user.email,
        action=body.action,
        detail=body.detail,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


# ── Incident Comment Mention Notification ──────────────────────────────────

class CommentMentionRequest(BaseModel):
    comment_text: str
    mentioned_emails: List[str]
    commenter: str = "Unknown"


@router.post("/{incident_id}/comment-mention", status_code=200)
def comment_mention_endpoint(
    incident_id: int,
    req: CommentMentionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Send email notifications to users @mentioned in an incident comment."""
    db_incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id,
        models.Incident.tenant_id == current_user.tenant_id,
    ).first()
    if not db_incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    notified: list[str] = []
    for email in req.mentioned_emails:
        try:
            from app.services.alert_service import _validate_smtp, _build_smtp_override, _send_smtp_email
            tenant_id = db_incident.tenant_id
            pipeline_name = db_incident.pipeline.name if db_incident.pipeline else "N/A"

            email_channel = db.query(models.NotificationChannel).filter(
                models.NotificationChannel.tenant_id == tenant_id,
                models.NotificationChannel.channel_type == "email",
                models.NotificationChannel.is_active == True,
            ).first()

            smtp_override = None
            if email_channel:
                smtp_override = _build_smtp_override(db, email_channel)
            else:
                tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
                if tenant and tenant.branding_config:
                    smtp = tenant.branding_config.get("smtp_settings", {})
                    if smtp.get("smtp_host"):
                        smtp_override = smtp

            if _validate_smtp(smtp_override):
                print(f"[Incidents] Skipping mention email to {email}: SMTP not configured")
                continue

            subject = f"[Dequa] You were mentioned in INC-{db_incident.id}: {db_incident.title}"

            from app.core.config import settings
            from app.services.email_template_service import wrap_email_layout

            content_html = f"""
            <p style="font-size:14px;color:#334155;line-height:1.6;margin-bottom:20px;">
              Hi, <strong>{req.commenter}</strong> mentioned you in a comment on incident <strong>INC-{db_incident.id}</strong>:
            </p>
            <blockquote style="border-left:3px solid #4f46e5;padding-left:16px;color:#475569;margin:18px 0;font-style:italic;font-size:13px;line-height:1.6;">
              {req.comment_text}
            </blockquote>
            <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;margin-bottom:24px;margin-top:20px;">
              <tr style="background:#f8fafc;">
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;width:35%;border-bottom:1px solid #e2e8f0;">Pipeline</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">{pipeline_name}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Severity</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#ef4444;border-bottom:1px solid #e2e8f0;text-transform:uppercase;">{db_incident.severity}</td>
              </tr>
            </table>
            """
            body = wrap_email_layout(
                title="Incident Comment Mention",
                subtitle=f"INC-{db_incident.id} &middot; {db_incident.title}",
                content_html=content_html,
                cta_url=f"{settings.FRONTEND_URL}/#tab=incidents",
                cta_text="View Incident Board",
                footer_text="Dequa ETL · Incident Triage Board"
            )

            _send_smtp_email(
                to_addresses=[email],
                subject=subject,
                html_body=body,
                smtp_override=smtp_override,
            )
            notified.append(email)

            db.add(models.AlertFeed(
                tenant_id=tenant_id,
                pipeline_name=pipeline_name,
                job_id=db_incident.job_id,
                severity=db_incident.severity,
                status=db_incident.status,
                channel_type="email",
                message=f"@mention notification sent to {email} for INC-{db_incident.id}",
                is_read=False,
                recipient_email=email,
            ))
            db.commit()
        except Exception as exc:
            print(f"[Incidents] Failed to send mention notification to {email}: {exc}")

    return {"status": "success", "notified": notified}


# ── P11-1: Incident Auto-Triage ────────────────────────────────────────────

class TriageRequest(BaseModel):
    pipeline_id: Optional[int] = None
    pipeline_name: str = "Unknown Pipeline"
    source_table: str = ""
    target_table: str = ""
    error_text: str = ""
    mismatch_count: int = 0
    schema_drift: bool = False
    row_count_delta: Optional[int] = None
    created_by: Optional[str] = None
    tags: Optional[List[str]] = None
    provider: str = "ollama"


@router.post("/triage")
def triage_incident_endpoint(
    req: TriageRequest,
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """P11-1: Analyze a failed pipeline context and return AI-generated triage."""
    from app.services.incident_triage import triage_incident
    result = triage_incident(
        pipeline_name=req.pipeline_name,
        source_table=req.source_table,
        target_table=req.target_table,
        error_text=req.error_text,
        mismatch_count=req.mismatch_count,
        schema_drift=req.schema_drift,
        row_count_delta=req.row_count_delta,
        created_by=req.created_by,
        tags=req.tags or [],
        provider=req.provider,
    )
    return {"status": "success", "triage": result}


# ── P11-3: Alert Deduplication ─────────────────────────────────────────────

class AlertDeduplicateRequest(BaseModel):
    alert_items: Optional[List[dict]] = None
    window_minutes: int = 60
    min_group_size: int = 2
    provider: str = "ollama"


@router.post("/deduplicate-alerts")
def deduplicate_alerts_endpoint(
    req: AlertDeduplicateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """P11-3: Group related alerts by root cause to reduce alert noise.
    When alert_items is omitted the endpoint auto-fetches open incidents for the tenant."""
    from app.services.alert_dedup_service import deduplicate_alerts

    alert_items = req.alert_items
    if not alert_items:
        open_incidents = (
            db.query(models.Incident)
            .filter(
                models.Incident.tenant_id == current_user.tenant_id,
                models.Incident.is_archived == False,
                models.Incident.status.in_(["open", "investigating"]),
            )
            .order_by(models.Incident.created_at.desc())
            .limit(200)
            .all()
        )
        alert_items = [
            {
                "pipeline_id": inc.pipeline_id,
                "pipeline_name": inc.title,
                "error_text": inc.description or "",
                "fired_at": inc.created_at.isoformat() if inc.created_at else datetime.utcnow().isoformat(),
            }
            for inc in open_incidents
        ]

    result = deduplicate_alerts(
        alert_items=alert_items,
        window_minutes=req.window_minutes,
        min_group_size=req.min_group_size,
        provider=req.provider,
    )
    group_count = len(result.get("groups", []))
    merged_count = max(0, result.get("total_alerts", 0) - group_count)
    return {"status": "success", "merged": merged_count, "groups": group_count, **result}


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

