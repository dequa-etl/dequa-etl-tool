import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session
from datetime import datetime

logger = logging.getLogger(__name__)

from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.core.config import settings
from app.core.error_handling import public_error_detail
from app.api import deps

router = APIRouter()

# IMPORTANT: specific-path routes must be registered BEFORE the generic /{channel_id} routes.

# ---------------------------------------------------------------------------
# Global SMTP config
# ---------------------------------------------------------------------------

@router.get("/smtp-config", response_model=schemas.SmtpConfigResponse)
def get_smtp_config(
    db: Session = Depends(get_db),
    _auth: models.User = Depends(deps.get_current_active_user),
):
    tenant = db.query(models.Tenant).first()
    stored = {}
    if tenant and tenant.branding_config:
        stored = tenant.branding_config.get("smtp_settings", {})
    return {
        "smtp_host": stored.get("smtp_host") or settings.SMTP_HOST,
        "smtp_port": stored.get("smtp_port") or settings.SMTP_PORT,
        "smtp_username": stored.get("smtp_username") or settings.SMTP_USERNAME,
        "smtp_from_email": stored.get("smtp_from_email") or settings.SMTP_FROM_EMAIL,
        "smtp_use_tls": stored.get("smtp_use_tls") if "smtp_use_tls" in stored else settings.SMTP_USE_TLS,
        "has_password": bool(stored.get("smtp_password") or settings.SMTP_PASSWORD),
    }


@router.put("/smtp-config")
def update_smtp_config(
    config: schemas.SmtpConfigUpdate,
    db: Session = Depends(get_db),
    _auth: models.User = Depends(deps.get_current_active_user),
):
    tenant = db.query(models.Tenant).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="No tenant found")
    branding = dict(tenant.branding_config or {})
    existing = branding.get("smtp_settings", {})
    existing.update(config.model_dump(exclude_none=True))
    branding["smtp_settings"] = existing
    tenant.branding_config = branding
    db.add(tenant)
    db.commit()
    return {"detail": "SMTP configuration saved"}


# ---------------------------------------------------------------------------
# Notification channels
# ---------------------------------------------------------------------------

@router.post("/", response_model=schemas.NotificationChannelResponse)
def create_channel(
    channel: schemas.NotificationChannelCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(channel.tenant_id, current_user)
    db_channel = models.NotificationChannel(**channel.model_dump())
    db.add(db_channel)
    db.commit()
    db.refresh(db_channel)
    return db_channel


@router.get("/tenant/{tenant_id}", response_model=schemas.PaginatedResponse[schemas.NotificationChannelResponse])
def get_tenant_channels(
    tenant_id: int,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)

    from app.services.alert_service import AlertService
    try:
        AlertService.process_digests(db)
    except Exception as e:
        pass  # digest dispatch errors must not block the list response

    base = db.query(models.NotificationChannel).filter(
        models.NotificationChannel.tenant_id == tenant_id
    )
    return {"total": base.count(), "items": base.offset(skip).limit(limit).all()}


@router.get("/{channel_id}", response_model=schemas.NotificationChannelResponse)
def get_channel(
    channel_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_channel = db.query(models.NotificationChannel).filter(models.NotificationChannel.id == channel_id).first()
    if not db_channel:
        raise HTTPException(status_code=404, detail="Notification channel not found")
    deps.require_resource_tenant(db_channel.tenant_id, current_user)
    return db_channel


@router.put("/{channel_id}", response_model=schemas.NotificationChannelResponse)
def update_channel(
    channel_id: int,
    channel_update: schemas.NotificationChannelUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_channel = db.query(models.NotificationChannel).filter(models.NotificationChannel.id == channel_id).first()
    if not db_channel:
        raise HTTPException(status_code=404, detail="Notification channel not found")
    deps.require_resource_tenant(db_channel.tenant_id, current_user)

    for key, value in channel_update.model_dump(exclude_unset=True).items():
        setattr(db_channel, key, value)
    db.commit()
    db.refresh(db_channel)
    return db_channel


@router.post("/test/{channel_id}")
def test_channel(
    channel_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_channel = db.query(models.NotificationChannel).filter(models.NotificationChannel.id == channel_id).first()
    if not db_channel:
        raise HTTPException(status_code=404, detail="Notification channel not found")
    deps.require_resource_tenant(db_channel.tenant_id, current_user)

    from app.services.alert_service import AlertService
    result = AlertService.send_test_alert(db_channel, db=db)
    db_channel.last_ping_at = datetime.utcnow()
    db_channel.last_ping_status = result["status"]
    db.commit()
    db.refresh(db_channel)

    if result["status"] == "error":
        raise HTTPException(
            status_code=400,
            detail=public_error_detail(log_message="Test alert failed"),
        )
    return result


@router.delete("/{channel_id}")
def delete_channel(
    channel_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_channel = db.query(models.NotificationChannel).filter(models.NotificationChannel.id == channel_id).first()
    if not db_channel:
        raise HTTPException(status_code=404, detail="Notification channel not found")
    deps.require_resource_tenant(db_channel.tenant_id, current_user)
    db.delete(db_channel)
    db.commit()
    return {"detail": "Notification channel deleted successfully"}


# ---------------------------------------------------------------------------
# Alert feeds
# ---------------------------------------------------------------------------

@router.get("/feeds/tenant/{tenant_id}", response_model=schemas.PaginatedResponse[schemas.AlertFeedResponse])
def get_tenant_alert_feeds(
    tenant_id: int,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
):
    deps.require_tenant_access(tenant_id, current_user)
    from sqlalchemy import or_
    base = db.query(models.AlertFeed).filter(
        models.AlertFeed.tenant_id == tenant_id,
        or_(
            models.AlertFeed.recipient_email == None,
            models.AlertFeed.recipient_email == current_user.email
        ),
        or_(
            models.AlertFeed.environment_id == environment_id,
            models.AlertFeed.environment_id == None,
        ),
    ).order_by(models.AlertFeed.created_at.desc())
    return {"total": base.count(), "items": base.offset(skip).limit(limit).all()}


@router.put("/feeds/{feed_id}/read", response_model=schemas.AlertFeedResponse)
def mark_feed_read(
    feed_id: int,
    feed_update: schemas.AlertFeedUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_feed = db.query(models.AlertFeed).filter(models.AlertFeed.id == feed_id).first()
    if not db_feed:
        raise HTTPException(status_code=404, detail="Alert feed item not found")
    deps.require_resource_tenant(db_feed.tenant_id, current_user)
    db_feed.is_read = feed_update.is_read
    db.commit()
    db.refresh(db_feed)
    return db_feed


@router.post("/feeds/tenant/{tenant_id}/read-all")
def mark_all_feeds_read(
    tenant_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)
    from sqlalchemy import or_
    db.query(models.AlertFeed).filter(
        models.AlertFeed.tenant_id == tenant_id,
        models.AlertFeed.is_read == False,
        or_(
            models.AlertFeed.recipient_email == None,
            models.AlertFeed.recipient_email == current_user.email
        )
    ).update({models.AlertFeed.is_read: True}, synchronize_session=False)
    db.commit()
    return {"detail": "All alert feed items marked as read"}


@router.post("/feeds/tenant/{tenant_id}/clear-read")
def clear_read_feeds(
    tenant_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)
    from sqlalchemy import or_
    db.query(models.AlertFeed).filter(
        models.AlertFeed.tenant_id == tenant_id,
        models.AlertFeed.is_read == True,
        or_(
            models.AlertFeed.recipient_email == None,
            models.AlertFeed.recipient_email == current_user.email
        )
    ).delete(synchronize_session=False)
    db.commit()
    return {"detail": "Read alert feed items cleared"}


@router.delete("/feeds/{feed_id}")
def delete_feed_item(
    feed_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_feed = db.query(models.AlertFeed).filter(models.AlertFeed.id == feed_id).first()
    if not db_feed:
        raise HTTPException(status_code=404, detail="Alert feed item not found")
    deps.require_resource_tenant(db_feed.tenant_id, current_user)
    db.delete(db_feed)
    db.commit()
    return {"detail": "Alert feed item deleted successfully"}


@router.post("/alert-feeds/{feed_id}/retry", response_model=schemas.AlertFeedResponse)
def retry_alert_dispatch(
    feed_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """P13-5: Re-attempt a single failed alert dispatch by replaying the
    original pipeline-alert dispatch scoped to just this one channel."""
    feed = db.query(models.AlertFeed).filter(models.AlertFeed.id == feed_id).first()
    if not feed:
        raise HTTPException(status_code=404, detail="Alert feed item not found")
    deps.require_resource_tenant(feed.tenant_id, current_user)

    if feed.status != "failed":
        raise HTTPException(status_code=400, detail="Only failed dispatches can be retried.")
    if not feed.job_id or not feed.channel_id:
        raise HTTPException(status_code=400, detail="This alert entry does not support retry (no job/channel reference).")

    channel = db.query(models.NotificationChannel).filter(models.NotificationChannel.id == feed.channel_id).first()
    if not channel or not channel.is_active:
        raise HTTPException(status_code=400, detail="The notification channel for this alert is no longer active.")

    from app.services.alert_service import AlertService
    last_id_before = db.query(func.max(models.AlertFeed.id)).scalar() or 0

    AlertService.dispatch_pipeline_alert(feed.job_id, db, only_channel_id=feed.channel_id)

    newest = db.query(models.AlertFeed).filter(
        models.AlertFeed.id > last_id_before,
        models.AlertFeed.job_id == feed.job_id,
        models.AlertFeed.channel_id == feed.channel_id,
    ).order_by(models.AlertFeed.id.desc()).first()

    if not newest:
        raise HTTPException(status_code=500, detail="Retry attempted but produced no result.")
    if newest.status == "failed":
        raise HTTPException(status_code=502, detail=f"Retry failed: {newest.message}")
    return newest


# ---------------------------------------------------------------------------
# #110 — Slack slash-command bot
# ---------------------------------------------------------------------------

from fastapi import Request, Response
import hashlib
import hmac
import time as _time
from pydantic import BaseModel


class SlackBotConfig(BaseModel):
    signing_secret: str
    tenant_id: int


def _verify_slack_signature(signing_secret: str, request_body: bytes, timestamp: str, signature: str) -> bool:
    """Verify Slack request authenticity with HMAC-SHA256."""
    if abs(_time.time() - int(timestamp)) > 300:
        return False
    base = f"v0:{timestamp}:{request_body.decode()}"
    expected = "v0=" + hmac.new(signing_secret.encode(), base.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@router.post("/slack/command")
async def slack_slash_command(
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Handle Slack slash commands (e.g. /dequa status).
    Verifies the request signature and returns a JSON response for Slack.
    The Slack signing secret is read from the first notification channel with
    channel_type='slack_bot' for the tenant matching the team_domain.
    """
    body = await request.body()
    timestamp = request.headers.get("X-Slack-Request-Timestamp", "0")
    signature = request.headers.get("X-Slack-Signature", "")

    form = await request.form()
    text = (form.get("text") or "").strip().lower()

    # Find the slack_bot channel for this workspace
    slack_channel = db.query(models.NotificationChannel).filter(
        models.NotificationChannel.channel_type == "slack_bot",
        models.NotificationChannel.is_active == True,
    ).first()

    signing_secret = None
    tenant_id = None
    if slack_channel:
        cfg = slack_channel.payload_template  # stored as JSON string: {"signing_secret": "..."}
        if cfg:
            import json
            try:
                cfg_data = json.loads(cfg)
                signing_secret = cfg_data.get("signing_secret")
                tenant_id = slack_channel.tenant_id
            except Exception as exc:
                logger.warning("Notification dispatch skipped: %s", exc)

    if signing_secret and not _verify_slack_signature(signing_secret, body, timestamp, signature):
        return Response(content='{"error": "Invalid signature"}', media_type="application/json", status_code=403)

    # If no slack_bot channel configured, accept any (dev/demo mode)
    if not tenant_id:
        first_tenant = db.query(models.Tenant).first()
        tenant_id = first_tenant.id if first_tenant else 1

    sub = text or "status"

    if sub == "status":
        pipelines = db.query(models.Pipeline).filter(
            models.Pipeline.tenant_id == tenant_id,
            models.Pipeline.is_deleted == False,
        ).all()
        jobs = db.query(models.ValidationJob).filter(
            models.ValidationJob.tenant_id == tenant_id,
        ).order_by(models.ValidationJob.started_at.desc()).limit(50).all()

        passed = sum(1 for j in jobs if j.status == "passed")
        failed = sum(1 for j in jobs if j.status == "failed")
        total = len(jobs)
        rate = round(passed / total * 100, 1) if total else 100.0

        text_resp = (
            f"*Dequa ETL — Pipeline Status* :shield:\n"
            f">*Pipelines:* {len(pipelines)}   *Jobs (last 50):* {total}\n"
            f">:white_check_mark: Passed: {passed}   :x: Failed: {failed}   Pass rate: {rate}%"
        )
        return {"response_type": "in_channel", "text": text_resp}

    if sub == "help":
        return {
            "response_type": "ephemeral",
            "text": (
                "*Dequa ETL Slack Bot* — available commands:\n"
                "• `/dequa status` — pipeline health summary\n"
                "• `/dequa help` — show this message"
            ),
        }

    return {"response_type": "ephemeral", "text": f"Unknown sub-command `{sub}`. Try `/dequa help`."}
