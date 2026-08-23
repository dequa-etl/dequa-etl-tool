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
from fastapi.responses import HTMLResponse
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
    environment_id: Optional[int] = None


class ScheduledReportUpdate(BaseModel):
    name: Optional[str] = None
    frequency: Optional[str] = None
    recipients: Optional[List[str]] = None
    include_failed_only: Optional[bool] = None
    is_active: Optional[bool] = None
    environment_id: Optional[int] = None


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
    environment_id: Optional[int] = None

    class Config:
        from_attributes = True


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _next_send(frequency: str) -> datetime:
    now = datetime.utcnow()
    if frequency == "daily":
        today_eight_am = now.replace(hour=8, minute=0, second=0, microsecond=0)
        if now < today_eight_am:
            return today_eight_am
        else:
            return today_eight_am + timedelta(days=1)
    
    # weekly — next Monday at 08:00 UTC
    if now.weekday() == 0:  # Monday
        today_eight_am = now.replace(hour=8, minute=0, second=0, microsecond=0)
        if now < today_eight_am:
            return today_eight_am

    days_until_monday = (0 - now.weekday()) % 7
    if days_until_monday == 0:
        days_until_monday = 7

    next_monday = now + timedelta(days=days_until_monday)
    return next_monday.replace(hour=8, minute=0, second=0, microsecond=0)


def _build_report_html(pipelines, jobs, report: models.ScheduledReport) -> str:
    from app.services.email_template_service import build_scheduled_report_html
    return build_scheduled_report_html(pipelines, jobs, report)


def send_report(report: models.ScheduledReport, db: Session, raise_on_error: bool = False) -> None:
    """Generate and dispatch the health digest email for a scheduled report."""
    pipeline_query = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == report.tenant_id,
        models.Pipeline.is_deleted == False,
    )
    job_query = db.query(models.ValidationJob).filter(
        models.ValidationJob.tenant_id == report.tenant_id,
    )
    if report.environment_id is not None:
        pipeline_query = pipeline_query.filter(models.Pipeline.environment_id == report.environment_id)
        job_query = job_query.filter(models.ValidationJob.environment_id == report.environment_id)
    pipelines = pipeline_query.all()
    jobs = job_query.order_by(models.ValidationJob.started_at.desc()).limit(200).all()

    html = _build_report_html(pipelines, jobs, report)
    subject = f"Dequa ETL — {'Daily' if report.frequency == 'daily' else 'Weekly'} Pipeline Health Report"

    # SMTP resolution order: legacy tenant-level smtp_settings (kept for
    # backward compatibility) → any active email notification channel with
    # custom SMTP configured (the supported configuration path) → env vars.
    tenant = db.query(models.Tenant).filter(models.Tenant.id == report.tenant_id).first()
    global_smtp = {}
    if tenant and tenant.branding_config:
        global_smtp = tenant.branding_config.get("smtp_settings", {})

    if not global_smtp.get("smtp_host"):
        smtp_channel = db.query(models.NotificationChannel).filter(
            models.NotificationChannel.tenant_id == report.tenant_id,
            models.NotificationChannel.channel_type == "email",
            models.NotificationChannel.is_active == True,
            models.NotificationChannel.smtp_host != None,
        ).first()
        if smtp_channel:
            global_smtp = {
                "smtp_host": smtp_channel.smtp_host,
                "smtp_port": smtp_channel.smtp_port,
                "smtp_username": smtp_channel.smtp_username,
                "smtp_password": smtp_channel.smtp_password,
                "smtp_use_tls": smtp_channel.smtp_use_tls,
            }

    smtp_host = global_smtp.get("smtp_host") or settings.SMTP_HOST
    smtp_port = global_smtp.get("smtp_port") or settings.SMTP_PORT
    smtp_username = global_smtp.get("smtp_username") or settings.SMTP_USERNAME
    smtp_password = global_smtp.get("smtp_password") or settings.SMTP_PASSWORD
    smtp_from_email = global_smtp.get("smtp_from_email") or settings.SMTP_FROM_EMAIL or "alerts@dequa-etl.io"
    smtp_use_tls = global_smtp.get("smtp_use_tls") if "smtp_use_tls" in global_smtp else settings.SMTP_USE_TLS

    send_error = None
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = smtp_from_email
        msg["To"] = ", ".join(report.recipients)
        msg.attach(MIMEText(html, "html"))

        try:
            smtp_port_int = int(smtp_port) if smtp_port else 587
        except ValueError:
            smtp_port_int = 587

        if not smtp_host:
            raise RuntimeError("SMTP host is not configured. Please configure it in SMTP settings.")

        with smtplib.SMTP(smtp_host, smtp_port_int) as smtp:
            if smtp_use_tls:
                smtp.starttls()
            if smtp_username and smtp_password:
                smtp.login(smtp_username, smtp_password)
            smtp.sendmail(smtp_from_email, report.recipients, msg.as_string())

        report.last_sent_at = datetime.utcnow()
        logger.info("Scheduled report '%s' sent to %s", report.name, report.recipients)
    except Exception as e:
        send_error = e
        logger.error("Failed to send scheduled report '%s': %s", report.name, e)
    finally:
        # Always update next_send_at so we don't get stuck in an infinite retry loop
        report.next_send_at = _next_send(report.frequency)
        db.commit()

    if send_error and raise_on_error:
        raise send_error


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/", response_model=ScheduledReportResponse, status_code=status.HTTP_201_CREATED)
def create_report(
    payload: ScheduledReportCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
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
        environment_id=payload.environment_id if payload.environment_id is not None else environment_id,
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
    try:
        send_report(db_report, db, raise_on_error=True)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to send email: {str(e)}")
    return {"detail": f"Report '{db_report.name}' dispatched to {len(db_report.recipients)} recipient(s)"}


# ── P11-4: AI Executive Summary ────────────────────────────────────────────

class ExecutiveSummaryRequest(BaseModel):
    tenant_id: int
    period_label: str = "This week"
    provider: str = "ollama"


@router.post("/generate-summary")
def generate_executive_summary(
    req: ExecutiveSummaryRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """P11-4: Generate an AI narrative executive summary from weekly pipeline metrics."""
    deps.require_tenant_access(req.tenant_id, current_user)

    from datetime import timedelta
    from app.services.summary_service import generate_executive_summary as _gen

    seven_days_ago = datetime.utcnow() - timedelta(days=7)
    fourteen_days_ago = datetime.utcnow() - timedelta(days=14)

    jobs = db.query(models.ValidationJob).filter(
        models.ValidationJob.tenant_id == req.tenant_id,
        models.ValidationJob.started_at >= seven_days_ago,
    ).all()

    prev_incidents = db.query(models.Incident).filter(
        models.Incident.tenant_id == req.tenant_id,
        models.Incident.created_at >= fourteen_days_ago,
        models.Incident.created_at < seven_days_ago,
    ).count()

    curr_incidents = db.query(models.Incident).filter(
        models.Incident.tenant_id == req.tenant_id,
        models.Incident.created_at >= seven_days_ago,
    ).count()

    total_runs = len(jobs)
    failed_runs = sum(1 for j in jobs if j.status == "failed")
    success_rate = round(((total_runs - failed_runs) / max(total_runs, 1)) * 100, 1)

    # Derive incident delta %
    incident_delta = None
    if prev_incidents > 0:
        incident_delta = round(((curr_incidents - prev_incidents) / prev_incidents) * 100, 1)

    # Top failing pipelines
    from collections import Counter
    fail_counter = Counter(j.pipeline_id for j in jobs if j.status == "failed")
    top_ids = [pid for pid, _ in fail_counter.most_common(3)]
    top_names: List[str] = []
    for pid in top_ids:
        p = db.query(models.Pipeline).filter(models.Pipeline.id == pid).first()
        if p:
            top_names.append(p.name)

    stats = {
        "success_rate": success_rate,
        "total_runs": total_runs,
        "failed_runs": failed_runs,
        "incident_count": curr_incidents,
        "incident_delta_pct": incident_delta,
        "schema_changes": 0,
        "critical_failures": sum(1 for j in jobs if j.status == "failed"),
        "top_failing_pipelines": top_names,
        "period_label": req.period_label,
    }

    result = _gen(stats=stats, provider=req.provider)
    return {"status": "success", **result}


@router.post("/{report_id}/clone", response_model=ScheduledReportResponse)
def clone_report(
    report_id: int,
    target_env_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    source = db.query(models.ScheduledReport).filter(models.ScheduledReport.id == report_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Scheduled report not found")
    deps.require_resource_tenant(source.tenant_id, current_user)

    # Enforce permissions on target env
    tgt_role = deps.get_environment_role(db, current_user, target_env_id)
    tgt_role_val = tgt_role.value if hasattr(tgt_role, 'value') else str(tgt_role)
    if tgt_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to the target environment.")

    clone = models.ScheduledReport(
        name=f"Copy of {source.name}" if target_env_id == source.environment_id else source.name,
        frequency=source.frequency,
        recipients=source.recipients,
        include_failed_only=source.include_failed_only,
        is_active=source.is_active,
        tenant_id=source.tenant_id,
        next_send_at=_next_send(source.frequency),
        environment_id=target_env_id,
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)
    return clone


@router.get("/{report_id}/download", response_class=HTMLResponse)
def download_premium_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    P13-4: Renders a print-ready, high-fidelity premium HTML layout of a scheduled report.
    """
    report = db.query(models.ScheduledReport).filter(models.ScheduledReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Scheduled report not found")
    deps.require_resource_tenant(report.tenant_id, current_user)

    from app.services.observability_intelligence import (
        calculate_fleet_dqs, calculate_sre_metrics, calculate_business_impact,
    )

    def _esc(s) -> str:
        return str(s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")

    fleet_dqs = calculate_fleet_dqs(db, report.tenant_id, report.environment_id)
    sre = calculate_sre_metrics(db, report.tenant_id, report.environment_id)
    impact = calculate_business_impact(db, report.tenant_id, report.environment_id)

    open_incidents_query = db.query(models.Incident).filter(
        models.Incident.tenant_id == report.tenant_id,
        models.Incident.status != "resolved",
    )
    if report.environment_id is not None:
        open_incidents_query = open_incidents_query.filter(models.Incident.environment_id == report.environment_id)
    open_incidents_count = open_incidents_query.count()

    sla_status_by_pipeline = {d["pipeline_id"]: d for d in sre.get("sla_details", [])}
    # Worst-performing pipelines first, capped to keep the print layout on a couple of pages
    pipeline_scores = sorted(fleet_dqs.get("pipeline_scores", []), key=lambda p: p["composite"])[:10]

    pipeline_rows_html = ""
    for ps in pipeline_scores:
        pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == ps["pipeline_id"]).first()
        target_table = pipeline.target_table if pipeline and pipeline.target_table else "—"
        sla = sla_status_by_pipeline.get(ps["pipeline_id"])
        if sla is None:
            sla_badge_class, sla_label = "badge-success", "Unscheduled"
        elif sla["status"] == "overdue":
            sla_badge_class, sla_label = "badge-danger", "Overdue"
        elif sla["status"] == "at_risk":
            sla_badge_class, sla_label = "badge-warning", "At Risk"
        else:
            sla_badge_class, sla_label = "badge-success", "On Schedule"
        dqs_badge_class = "badge-success" if ps["composite"] >= 90 else ("badge-warning" if ps["composite"] >= 75 else "badge-danger")
        pipeline_rows_html += f"""
                    <tr>
                        <td style="font-weight: 600;">{_esc(ps["pipeline_name"])}</td>
                        <td><code>{_esc(target_table)}</code></td>
                        <td><span class="badge {dqs_badge_class}">{ps["composite"]}% DQS</span></td>
                        <td><span class="badge {sla_badge_class}">{sla_label}</span></td>
                    </tr>"""
    if not pipeline_rows_html:
        pipeline_rows_html = """
                    <tr><td colspan="4" style="text-align:center; color:#94a3b8; font-style:italic;">No pipelines with run history yet.</td></tr>"""

    recipients_display = _esc(", ".join(report.recipients)) if report.recipients else "—"
    report_name_safe = _esc(report.name)

    # Gorgeous print-ready HTML
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>{report_name_safe} - Dequa Quality Report</title>
        <style>
            body {{
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
                color: #1e293b;
                margin: 0;
                padding: 40px;
                background: #ffffff;
            }}
            .header {{
                border-bottom: 2px solid #f1f5f9;
                padding-bottom: 20px;
                margin-bottom: 30px;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }}
            .logo {{
                font-size: 24px;
                font-weight: 800;
                background: linear-gradient(135deg, #a855f7, #6366f1);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
            }}
            .meta-info {{
                text-align: right;
                font-size: 12px;
                color: #64748b;
            }}
            .title {{
                font-size: 28px;
                font-weight: 900;
                margin: 0 0 5px 0;
                color: #0f172a;
            }}
            .subtitle {{
                font-size: 14px;
                color: #64748b;
                margin: 0;
            }}
            .grid {{
                display: grid;
                grid-template-columns: repeat(4, 1fr);
                gap: 20px;
                margin-bottom: 30px;
            }}
            .card {{
                border: 1px solid #e2e8f0;
                border-radius: 12px;
                padding: 16px;
                background: #f8fafc;
            }}
            .card-label {{
                font-size: 10px;
                font-weight: 700;
                text-transform: uppercase;
                color: #64748b;
                margin-bottom: 5px;
            }}
            .card-value {{
                font-size: 22px;
                font-weight: 800;
                color: #0f172a;
            }}
            .card-sub {{
                font-size: 10px;
                color: #94a3b8;
                margin-top: 5px;
            }}
            .section {{
                margin-bottom: 30px;
            }}
            .section-title {{
                font-size: 16px;
                font-weight: 805;
                margin-bottom: 15px;
                color: #1e293b;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                border-left: 3px solid #8b5cf6;
                padding-left: 10px;
            }}
            table {{
                width: 100%;
                border-collapse: collapse;
                margin-bottom: 20px;
            }}
            th {{
                background: #f8fafc;
                font-size: 10px;
                font-weight: 705;
                text-transform: uppercase;
                color: #64748b;
                padding: 10px 12px;
                text-align: left;
                border-bottom: 1px solid #e2e8f0;
            }}
            td {{
                padding: 12px;
                font-size: 12px;
                border-bottom: 1px solid #f1f5f9;
            }}
            .badge {{
                display: inline-block;
                padding: 3px 8px;
                border-radius: 9999px;
                font-size: 9px;
                font-weight: 700;
                text-transform: uppercase;
            }}
            .badge-success {{
                background: #dcfce7;
                color: #15803d;
            }}
            .badge-warning {{
                background: #fef3c7;
                color: #b45309;
            }}
            .badge-danger {{
                background: #fee2e2;
                color: #b91c1c;
            }}
            .footer {{
                text-align: center;
                font-size: 10px;
                color: #94a3b8;
                margin-top: 50px;
                border-top: 1px solid #e2e8f0;
                padding-top: 20px;
            }}
        </style>
    </head>
    <body>
        <div class="header">
            <div>
                <h1 class="title">{report_name_safe}</h1>
                <p class="subtitle">Scheduled Quality Summary Digest</p>
            </div>
            <div class="meta-info">
                <div class="logo">DEQUA</div>
                <div style="margin-top: 5px;">Generated: {datetime.utcnow().strftime("%B %d, %Y")}</div>
                <div>Frequency: {report.frequency.upper()}</div>
            </div>
        </div>

        <div class="section">
            <h3 class="section-title">Operational Health Summary</h3>
            <div class="grid">
                <div class="card">
                    <div class="card-label">Composite DQS</div>
                    <div class="card-value">{fleet_dqs.get("composite", 0.0)}%</div>
                    <div class="card-sub">Goal: &gt;95.0%</div>
                </div>
                <div class="card">
                    <div class="card-label">SLA Compliance</div>
                    <div class="card-value">{sre.get("sla_compliance_rate", 0.0)}%</div>
                    <div class="card-sub">Of scheduled pipelines on time</div>
                </div>
                <div class="card">
                    <div class="card-label">Mean Time To Resolve</div>
                    <div class="card-value">{sre.get("mttr_hours", 0.0)} hours</div>
                    <div class="card-sub">Across resolved incidents</div>
                </div>
                <div class="card">
                    <div class="card-label">Open Incidents</div>
                    <div class="card-value">{open_incidents_count} open</div>
                    <div class="card-sub">${impact.get("cost_saved_dollars", 0):,} cost prevented</div>
                </div>
            </div>
        </div>

        <div class="section">
            <h3 class="section-title">Validation Pipeline Fleet Status</h3>
            <table>
                <thead>
                    <tr>
                        <th>Pipeline Name</th>
                        <th>Target Database Table</th>
                        <th>Quality Grade</th>
                        <th>SLA Status</th>
                    </tr>
                </thead>
                <tbody>{pipeline_rows_html}
                </tbody>
            </table>
        </div>

        <div class="section">
            <h3 class="section-title">Report Metadata</h3>
            <p style="font-size: 12px; line-height: 1.6;">
                <strong>Recipients:</strong> {recipients_display}<br/>
                <strong>Status Filter:</strong> { "Only failures/warnings" if report.include_failed_only else "All verification records" }<br/>
                <strong>Active Scheduled Delivery:</strong> { "Enabled" if report.is_active else "Disabled" }
            </p>
        </div>

        <div class="footer">
            Dequa SaaS Data Quality Platform &copy; {datetime.utcnow().year}. This report is print-ready and fits standard letter/A4 formats.
        </div>
    </body>
    </html>
    """
    return HTMLResponse(content=html_content, status_code=200)

