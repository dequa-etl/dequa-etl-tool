"""
#104 Scheduled Reports — weekly/daily pipeline health email digests.
"""
import smtplib
import logging
from datetime import datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api import deps
from app.core.config import settings
from app.database import models
from app.database.session import get_db

logger = logging.getLogger(__name__)
router = APIRouter()


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class ScheduledReportCreate(BaseModel):
    name: str
    frequency: str = "weekly"       # "daily" | "weekly"
    recipients: List[str]
    include_failed_only: bool = False
    tenant_id: int


class ScheduledReportUpdate(BaseModel):
    name: Optional[str] = None
    frequency: Optional[str] = None
    recipients: Optional[List[str]] = None
    include_failed_only: Optional[bool] = None
    is_active: Optional[bool] = None


class ScheduledReportResponse(BaseModel):
    id: int
    name: str
    frequency: str
    recipients: List[str]
    is_active: bool
    include_failed_only: bool
    created_at: datetime
    last_sent_at: Optional[datetime] = None
    next_send_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _next_send(frequency: str) -> datetime:
    now = datetime.utcnow()
    if frequency == "daily":
        return (now + timedelta(days=1)).replace(hour=8, minute=0, second=0, microsecond=0)
    # weekly — next Monday at 08:00 UTC
    days_until_monday = (7 - now.weekday()) % 7 or 7
    return (now + timedelta(days=days_until_monday)).replace(hour=8, minute=0, second=0, microsecond=0)


def _build_report_html(pipelines, jobs, include_failed_only: bool) -> str:
    rows = ""
    for p in pipelines:
        pipeline_jobs = [j for j in jobs if j.pipeline_id == p.id]
        last_job = pipeline_jobs[0] if pipeline_jobs else None
        status_str = last_job.status if last_job else "never_run"
        if include_failed_only and status_str not in ("failed", "never_run"):
            continue
        color = {"passed": "#10b981", "failed": "#f43f5e", "running": "#6366f1", "pending": "#f59e0b"}.get(status_str, "#64748b")
        rows += (
            f"<tr>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #1e293b'>{p.name}</td>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #1e293b;color:{color};font-weight:bold'>{status_str.upper()}</td>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #1e293b'>"
            f"{last_job.started_at.strftime('%Y-%m-%d %H:%M') if last_job and last_job.started_at else '—'}"
            f"</td></tr>"
        )
    if not rows:
        rows = "<tr><td colspan='3' style='padding:12px;text-align:center;color:#64748b'>No pipelines to report.</td></tr>"

    passed = sum(1 for j in jobs if j.status == "passed")
    failed = sum(1 for j in jobs if j.status == "failed")
    total = len(jobs)

    return f"""
    <div style='font-family:sans-serif;max-width:680px;margin:0 auto;background:#0b0f19;color:#e2e8f0;padding:32px;border-radius:16px'>
      <h2 style='color:#6366f1;margin:0 0 8px'>Aegis ETL — Pipeline Health Report</h2>
      <p style='color:#64748b;font-size:13px;margin:0 0 24px'>{datetime.utcnow().strftime('%A, %B %d %Y')}</p>
      <div style='display:flex;gap:16px;margin-bottom:24px'>
        <div style='flex:1;background:#0f172a;padding:16px;border-radius:12px;text-align:center'>
          <div style='font-size:28px;font-weight:bold;color:#10b981'>{passed}</div>
          <div style='font-size:12px;color:#64748b;margin-top:4px'>PASSED</div>
        </div>
        <div style='flex:1;background:#0f172a;padding:16px;border-radius:12px;text-align:center'>
          <div style='font-size:28px;font-weight:bold;color:#f43f5e'>{failed}</div>
          <div style='font-size:12px;color:#64748b;margin-top:4px'>FAILED</div>
        </div>
        <div style='flex:1;background:#0f172a;padding:16px;border-radius:12px;text-align:center'>
          <div style='font-size:28px;font-weight:bold;color:#6366f1'>{total}</div>
          <div style='font-size:12px;color:#64748b;margin-top:4px'>TOTAL RUNS</div>
        </div>
      </div>
      <table style='width:100%;border-collapse:collapse;background:#0f172a;border-radius:12px;overflow:hidden'>
        <thead>
          <tr style='background:#1e293b'>
            <th style='padding:10px 12px;text-align:left;font-size:11px;text-transform:uppercase;color:#94a3b8'>Pipeline</th>
            <th style='padding:10px 12px;text-align:left;font-size:11px;text-transform:uppercase;color:#94a3b8'>Status</th>
            <th style='padding:10px 12px;text-align:left;font-size:11px;text-transform:uppercase;color:#94a3b8'>Last Run</th>
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
      <p style='color:#475569;font-size:11px;margin-top:24px;text-align:center'>
        You are receiving this because you are subscribed to Aegis ETL scheduled reports.<br>
        To unsubscribe, remove your email from the report settings in the platform.
      </p>
    </div>"""


def send_report(report: models.ScheduledReport, db: Session) -> None:
    """Generate and dispatch the health digest email for a scheduled report."""
    pipelines = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == report.tenant_id,
        models.Pipeline.is_deleted == False,
    ).all()
    jobs = db.query(models.ValidationJob).filter(
        models.ValidationJob.tenant_id == report.tenant_id,
    ).order_by(models.ValidationJob.started_at.desc()).limit(200).all()

    html = _build_report_html(pipelines, jobs, report.include_failed_only)
    subject = f"Aegis ETL — {'Daily' if report.frequency == 'daily' else 'Weekly'} Pipeline Health Report"

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = ", ".join(report.recipients)
        msg.attach(MIMEText(html, "html"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as smtp:
            if settings.SMTP_USE_TLS:
                smtp.starttls()
            if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            smtp.sendmail(settings.SMTP_FROM_EMAIL, report.recipients, msg.as_string())

        report.last_sent_at = datetime.utcnow()
        report.next_send_at = _next_send(report.frequency)
        db.commit()
        logger.info("Scheduled report '%s' sent to %s", report.name, report.recipients)
    except Exception as e:
        logger.error("Failed to send scheduled report '%s': %s", report.name, e)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/", response_model=ScheduledReportResponse, status_code=status.HTTP_201_CREATED)
def create_report(
    payload: ScheduledReportCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(payload.tenant_id, current_user)
    db_report = models.ScheduledReport(
        name=payload.name,
        frequency=payload.frequency,
        recipients=payload.recipients,
        include_failed_only=payload.include_failed_only,
        is_active=True,
        tenant_id=payload.tenant_id,
        next_send_at=_next_send(payload.frequency),
    )
    db.add(db_report)
    db.commit()
    db.refresh(db_report)
    return db_report


@router.get("/tenant/{tenant_id}", response_model=List[ScheduledReportResponse])
def list_reports(
    tenant_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)
    return db.query(models.ScheduledReport).filter(
        models.ScheduledReport.tenant_id == tenant_id
    ).order_by(models.ScheduledReport.created_at.desc()).all()


@router.put("/{report_id}", response_model=ScheduledReportResponse)
def update_report(
    report_id: int,
    payload: ScheduledReportUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_report = db.query(models.ScheduledReport).filter(models.ScheduledReport.id == report_id).first()
    if not db_report:
        raise HTTPException(status_code=404, detail="Scheduled report not found")
    deps.require_resource_tenant(db_report.tenant_id, current_user)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(db_report, key, value)
    if payload.frequency:
        db_report.next_send_at = _next_send(db_report.frequency)
    db.commit()
    db.refresh(db_report)
    return db_report


@router.delete("/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_report = db.query(models.ScheduledReport).filter(models.ScheduledReport.id == report_id).first()
    if not db_report:
        raise HTTPException(status_code=404, detail="Scheduled report not found")
    deps.require_resource_tenant(db_report.tenant_id, current_user)
    db.delete(db_report)
    db.commit()


@router.post("/{report_id}/send-now")
def send_report_now(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Trigger an immediate out-of-schedule send."""
    db_report = db.query(models.ScheduledReport).filter(models.ScheduledReport.id == report_id).first()
    if not db_report:
        raise HTTPException(status_code=404, detail="Scheduled report not found")
    deps.require_resource_tenant(db_report.tenant_id, current_user)
    send_report(db_report, db)
    return {"detail": f"Report '{db_report.name}' dispatched to {len(db_report.recipients)} recipient(s)"}
