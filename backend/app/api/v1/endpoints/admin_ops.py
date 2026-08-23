"""Admin operations — diagnostics, backup export, SMTP test, and the global audit log.

Self-hosted customers need these on day one: "is my install healthy", "how do I
back it up", and "why aren't alert emails arriving".
"""
import io
import json
import shutil
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import text, func
from pydantic import BaseModel, EmailStr
from typing import Optional, List

from app.api import deps
from app.database import models
from app.database.session import get_db, engine

router = APIRouter()


# ── Diagnostics ─────────────────────────────────────────────────────────────

@router.get("/diagnostics")
def get_diagnostics(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    """Real system health for admins: DB size, disk, queue depth, table counts."""
    diag: dict = {"generated_at": datetime.now(tz=timezone.utc).isoformat()}

    # Database size (Postgres) — falls back gracefully on SQLite
    try:
        row = db.execute(text("SELECT pg_database_size(current_database())")).scalar()
        diag["db_size_bytes"] = int(row)
    except Exception:
        diag["db_size_bytes"] = None

    # Disk usage of the app volume
    try:
        usage = shutil.disk_usage("/")
        diag["disk"] = {"total_bytes": usage.total, "used_bytes": usage.used, "free_bytes": usage.free}
    except Exception:
        diag["disk"] = None

    # Job queue depth
    tenant_filter = models.ValidationJob.tenant_id == current_user.tenant_id
    diag["job_queue"] = {
        "pending": db.query(models.ValidationJob).filter(tenant_filter, models.ValidationJob.status == "pending").count(),
        "running": db.query(models.ValidationJob).filter(tenant_filter, models.ValidationJob.status == "running").count(),
        "total": db.query(models.ValidationJob).filter(tenant_filter).count(),
    }

    # Row counts of the core tables
    diag["table_counts"] = {
        "pipelines": db.query(models.Pipeline).filter(models.Pipeline.tenant_id == current_user.tenant_id).count(),
        "connections": db.query(models.DataConnection).filter(models.DataConnection.tenant_id == current_user.tenant_id).count(),
        "users": db.query(models.User).filter(models.User.tenant_id == current_user.tenant_id).count(),
        "incidents": db.query(models.Incident).filter(models.Incident.tenant_id == current_user.tenant_id).count(),
        "audit_entries": db.query(models.GlobalAuditLog).filter(models.GlobalAuditLog.tenant_id == current_user.tenant_id).count(),
    }
    return diag


# ── Backup export ───────────────────────────────────────────────────────────

# Tables included in the JSON export. Credentials columns are EncryptedString —
# they export encrypted, so the archive is safe to store but only restorable
# into an install with the same SECRET_KEY.
_BACKUP_MODELS = [
    ("tenants", models.Tenant),
    ("users", models.User),
    ("data_connections", models.DataConnection),
    ("pipelines", models.Pipeline),
    ("notification_channels", models.NotificationChannel),
    ("custom_agents", models.CustomAgent),
    ("glossary_terms", models.GlossaryTerm),
    ("pii_tag_overrides", models.PiiTagOverride),
    ("incidents", models.Incident),
    ("scheduled_reports", models.ScheduledReport),
]


def _row_to_dict(obj) -> dict:
    out = {}
    for col in obj.__table__.columns:
        val = getattr(obj, col.name, None)
        if isinstance(val, datetime):
            val = val.isoformat()
        elif hasattr(val, "value"):  # Enum
            val = val.value
        out[col.name] = val
    return out


@router.get("/backup")
def export_backup(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    """Download a JSON archive of the tenant's configuration.
    For a full binary backup use: docker exec dequa-postgres pg_dump -U <user> <db> > backup.sql
    """
    archive = {
        "format": "dequa-backup-v1",
        "exported_at": datetime.now(tz=timezone.utc).isoformat(),
        "tenant_id": current_user.tenant_id,
        "tables": {},
    }
    for name, model in _BACKUP_MODELS:
        q = db.query(model)
        if hasattr(model, "tenant_id") and name != "tenants":
            q = q.filter(model.tenant_id == current_user.tenant_id)
        elif name == "tenants":
            q = q.filter(model.id == current_user.tenant_id)
        try:
            archive["tables"][name] = [_row_to_dict(r) for r in q.all()]
        except Exception as e:
            archive["tables"][name] = {"error": str(e)}

    payload = json.dumps(archive, indent=2, default=str)
    stamp = datetime.now(tz=timezone.utc).strftime("%Y%m%d-%H%M%S")
    return StreamingResponse(
        io.BytesIO(payload.encode("utf-8")),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="dequa-backup-{stamp}.json"'},
    )


# ── SMTP test ───────────────────────────────────────────────────────────────

class SmtpTestRequest(BaseModel):
    to_address: EmailStr


@router.post("/smtp-test")
def send_test_email(
    body: SmtpTestRequest,
    current_user: models.User = Depends(deps.require_admin),
):
    """Send a test email using the configured SMTP settings — surfaces misconfig
    immediately instead of alerts silently failing later."""
    from app.services.alert_service import _send_smtp_email
    try:
        _send_smtp_email(
            to_addresses=[body.to_address],
            subject="Dequa ETL — SMTP test",
            html_body=(
                "<h3>SMTP is configured correctly 🎉</h3>"
                "<p>This test email was sent from your Dequa ETL instance by "
                f"<strong>{current_user.email}</strong> at "
                f"{datetime.now(tz=timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}.</p>"
                "<p>Alert and report emails will be delivered with these settings.</p>"
            ),
        )
        return {"status": "sent", "to": body.to_address}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"SMTP send failed: {e}")


# ── Global audit log ────────────────────────────────────────────────────────

class AuditLogResponse(BaseModel):
    id: int
    entity_type: str
    entity_id: Optional[int]
    action: str
    actor_email: str
    changes: Optional[dict]
    created_at: datetime

    class Config:
        from_attributes = True


@router.get("/audit-logs", response_model=List[AuditLogResponse])
def list_audit_logs(
    limit: int = 200,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    return db.query(models.GlobalAuditLog).filter(
        models.GlobalAuditLog.tenant_id == current_user.tenant_id
    ).order_by(models.GlobalAuditLog.created_at.desc()).limit(min(limit, 1000)).all()
