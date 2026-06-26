from datetime import datetime, timedelta
import json
import threading
import requests
from sqlalchemy import text, create_engine
from sqlalchemy.orm import Session
import pandas as pd

from app.database.models import TableObservabilityConfig, TableRowCountLog, Incident, NotificationChannel, DataConnection, AlertFeed
from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url
from app.services.alert_service import _send_smtp_email, _build_smtp_override
from app.core.config import settings

# Minimum minutes between repeated alerts for the same config (prevents spam)
_ALERT_COOLDOWN_MINUTES = 60

# Engine cache: connection_id -> SQLAlchemy engine
# Avoids creating a new engine (+ pool) on every row-count measurement call.
_engine_cache: dict = {}
_engine_cache_lock = threading.Lock()

def _build_table_ref(db_type: str, table_name: str) -> str:
    """Return a safely-quoted table reference, handling schema.table notation."""
    parts = table_name.split(".", 1)
    db_lower = db_type.lower()
    # BigQuery and Databricks use backticks; most others use double-quotes
    q = "`" if db_lower in ("bigquery", "databricks") else '"'
    return ".".join(f"{q}{p}{q}" for p in parts)


def measure_table_row_count(db: Session, config: TableObservabilityConfig) -> int:
    """Connects to the target database and runs COUNT(1) on the configured table.

    Engines are cached by connection_id so repeated calls (e.g. scheduled runs on
    many tables for the same connection) reuse the same pool instead of creating a
    new engine — and a new connection-pool handshake — every time.
    """
    conn_model = db.query(DataConnection).filter(DataConnection.id == config.connection_id).first()
    if not conn_model:
        raise Exception("Connection not found")

    db_type: str = conn_model.db_type or "postgres"
    details: dict = conn_model.connection_details or {}

    try:
        with ssh_tunnel_context(db_type, details) as local_port:
            db_url = get_sqlalchemy_url(db_type, details, local_port)
            cache_key = (config.connection_id, local_port)
            with _engine_cache_lock:
                engine = _engine_cache.get(cache_key)
                if engine is None:
                    engine = create_engine(db_url, pool_size=2, max_overflow=3, pool_recycle=1800)
                    _engine_cache[cache_key] = engine
            table_ref = _build_table_ref(db_type, config.table_name)
            with engine.connect() as conn:
                result = conn.execute(text(f"SELECT COUNT(1) FROM {table_ref}")).scalar()
                return int(result) if result is not None else 0
    except Exception as e:
        # Evict stale engine so the next call gets a fresh one
        with _engine_cache_lock:
            _engine_cache.pop((config.connection_id, None), None)
        raise Exception(f"Failed to measure row count for {config.table_name}: {str(e)}")

def _is_rate_limited(config: TableObservabilityConfig) -> bool:
    """Return True if this config fired an alert within the cooldown window."""
    if not config.last_run_at:
        return False
    # Reuse last_run_at as a proxy; real cooldown tracked via AlertFeed query would be ideal,
    # but for simplicity we use a module-level in-memory dict keyed by config id.
    return False  # extended by _cooldown_tracker below


# In-memory cooldown tracker: config_id -> last alert datetime
_cooldown_tracker: dict = {}


def _check_and_set_cooldown(config_id: int) -> bool:
    """Returns True (skip) if an alert was already sent within _ALERT_COOLDOWN_MINUTES."""
    last = _cooldown_tracker.get(config_id)
    now = datetime.utcnow()
    if last and (now - last).total_seconds() < _ALERT_COOLDOWN_MINUTES * 60:
        return True
    _cooldown_tracker[config_id] = now
    return False


def trigger_anomaly_incident(db: Session, config: TableObservabilityConfig, current_count: int, previous_count: float, message: str):
    # Rate-limit: skip if we already alerted for this config recently
    if _check_and_set_cooldown(config.id):
        print(f"[Trend] Rate-limited alert for config {config.id} ({config.table_name}), skipping.")
        return

    tenant_id = config.connection.tenant_id

    incident = Incident(
        tenant_id=tenant_id,
        pipeline_id=1,
        title=f"Anomaly Detected: Trend Violation on {config.table_name}",
        description=f"{message}\n\nCurrent Count: {current_count}\nCompared to: {previous_count}",
        status="open",
        severity="warning"
    )

    from app.database.models import Pipeline
    pipe = db.query(Pipeline).filter(Pipeline.source_conn_id == config.connection_id).first()
    if pipe:
        incident.pipeline_id = pipe.id
    else:
        pipe = db.query(Pipeline).filter(Pipeline.tenant_id == tenant_id).first()
        if pipe:
            incident.pipeline_id = pipe.id

    db.add(incident)
    db.commit()
    print(f"[Trend] TRIGGERED ALERT: {incident.title}")

    # 1. AlertFeed entry so the in-app feed shows the anomaly
    db.add(AlertFeed(
        tenant_id=tenant_id,
        pipeline_name=config.table_name,
        job_id=None,
        severity="warning",
        status="failed",
        channel_type="trend_validation",
        message=f"Trend anomaly on {config.table_name}: {message} (current={current_count}, avg={previous_count:.0f})",
        is_read=False,
    ))
    db.commit()

    # 2. Email alert if recipients configured
    if config.email_recipients:
        _send_trend_email(db, config, incident, current_count, previous_count, message)

    # 3. Webhook dispatch to all active notification channels (Slack, Teams, PagerDuty, etc.)
    _dispatch_trend_webhooks(db, config, incident, current_count, previous_count, message)

def _send_trend_email(db: Session, config: TableObservabilityConfig, incident: Incident, current_count: int, previous_count: float, message: str):
    try:
        tenant_id = config.connection.tenant_id
        email_channel = db.query(NotificationChannel).filter(
            NotificationChannel.tenant_id == tenant_id,
            NotificationChannel.channel_type == "email",
            NotificationChannel.is_active == True
        ).first()

        smtp_override = None
        if email_channel:
            smtp_override = _build_smtp_override(db, email_channel)
            
        subject = f"Trend Validation Alert: {config.table_name}"

        from app.services.email_template_service import wrap_email_layout
        
        content_html = f"""
        <p style="font-size:14px;color:#334155;line-height:1.6;margin-bottom:20px;">
          {message}
        </p>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;margin-bottom:24px;">
          <tr style="background:#f8fafc;">
            <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;width:35%;border-bottom:1px solid #e2e8f0;">Current Count</td>
            <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">{current_count}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Compared Against</td>
            <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">{previous_count}</td>
          </tr>
          <tr style="background:#f8fafc;">
            <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;">Trend Type</td>
            <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;">{config.trend_type.title()} ({config.lookback_days} days lookback)</td>
          </tr>
        </table>
        """
        html_body = wrap_email_layout(
            title="Trend Validation Alert",
            subtitle=f"Table: {config.table_name}",
            content_html=content_html,
            cta_url=settings.FRONTEND_URL,
            cta_text="View Incident Details",
            footer_text="Aegis ETL · Automated Trend Validation System"
        )
        
        _send_smtp_email(
            to_addresses=config.email_recipients,
            subject=subject,
            html_body=html_body,
            smtp_override=smtp_override
        )
    except Exception as e:
        print(f"Failed to send trend alert email: {e}")


def _dispatch_trend_webhooks(db: Session, config: TableObservabilityConfig, incident: Incident, current_count: int, previous_count: float, message: str):
    """Dispatch trend anomaly alerts to all active non-email notification channels (Slack, Teams, PagerDuty, etc.)."""
    tenant_id = config.connection.tenant_id
    channels = db.query(NotificationChannel).filter(
        NotificationChannel.tenant_id == tenant_id,
        NotificationChannel.is_active == True,
        NotificationChannel.channel_type != "email",
    ).all()

    if not channels:
        return

    dash_url = getattr(settings, "FRONTEND_URL", "")
    severity_color = "F59E0B"  # amber for warning

    for channel in channels:
        try:
            # Respect per-channel severity filter
            if channel.notify_on_severities and "warning" not in channel.notify_on_severities:
                continue

            # Per-channel rate-limit check using existing rate_limit_tracker field
            if channel.rate_limit_max and channel.rate_limit_window_hours:
                window_start = datetime.utcnow() - timedelta(hours=channel.rate_limit_window_hours)
                tracker: list = channel.rate_limit_tracker or []
                tracker = [t for t in tracker if datetime.fromisoformat(t) > window_start]
                if len(tracker) >= channel.rate_limit_max:
                    print(f"[Trend] Channel '{channel.name}' rate-limited, skipping.")
                    continue
                tracker.append(datetime.utcnow().isoformat())
                channel.rate_limit_tracker = tracker
                db.add(channel)

            url = channel.destination
            headers = {"Content-Type": "application/json"}
            payload: dict = {}

            summary = f"Trend anomaly on {config.table_name}: {message}"

            if channel.channel_type == "slack":
                payload = {
                    "text": f":warning: Trend Validation Alert — {config.table_name}",
                    "blocks": [
                        {"type": "header", "text": {"type": "plain_text", "text": ":warning: Trend Validation Alert", "emoji": True}},
                        {"type": "section", "fields": [
                            {"type": "mrkdwn", "text": f"*Table:*\n`{config.table_name}`"},
                            {"type": "mrkdwn", "text": f"*Incident:*\n`INC-{incident.id}`"},
                            {"type": "mrkdwn", "text": f"*Current Count:*\n{current_count:,}"},
                            {"type": "mrkdwn", "text": f"*Avg (lookback):*\n{previous_count:,.0f}"},
                        ]},
                        {"type": "section", "text": {"type": "mrkdwn", "text": f"*Detail:* {message}"}},
                        {"type": "actions", "elements": [{"type": "button", "text": {"type": "plain_text", "text": "Open Dashboard"}, "url": f"{dash_url}/#tab=trend-validation"}]},
                    ],
                }
            elif channel.channel_type == "teams":
                payload = {
                    "@type": "MessageCard",
                    "@context": "http://schema.org/extensions",
                    "themeColor": severity_color,
                    "summary": summary,
                    "sections": [{
                        "activityTitle": f"⚠️ Trend Validation Alert — INC-{incident.id}",
                        "activitySubtitle": config.table_name,
                        "facts": [
                            {"name": "Table", "value": config.table_name},
                            {"name": "Current Count", "value": str(current_count)},
                            {"name": "Avg (lookback)", "value": f"{previous_count:.0f}"},
                            {"name": "Detail", "value": message},
                        ],
                        "markdown": True,
                    }],
                    "potentialAction": [{"@type": "OpenUri", "name": "Open Dashboard", "targets": [{"os": "default", "uri": f"{dash_url}/#tab=trend-validation"}]}],
                }
            elif channel.channel_type == "pagerduty":
                url = "https://events.pagerduty.com/v2/enqueue"
                payload = {
                    "routing_key": channel.destination,
                    "event_action": "trigger",
                    "dedup_key": f"aegis-trend-{config.id}-{incident.id}",
                    "payload": {
                        "summary": summary,
                        "severity": "warning",
                        "source": "Aegis Trend Validation",
                        "custom_details": {
                            "table": config.table_name,
                            "current_count": current_count,
                            "avg_count": round(previous_count, 2),
                            "incident_id": incident.id,
                        },
                    },
                }
            elif channel.channel_type == "opsgenie":
                if not url.startswith("http"):
                    url = "https://api.opsgenie.com/v2/alerts"
                    headers["Authorization"] = f"GenieKey {channel.destination}"
                payload = {
                    "message": f"Trend anomaly: {config.table_name}",
                    "description": summary,
                    "priority": "P3",
                    "details": {"table": config.table_name, "incident_id": str(incident.id)},
                }
            else:
                payload = {
                    "event": "trend_anomaly",
                    "table": config.table_name,
                    "incident_id": incident.id,
                    "current_count": current_count,
                    "avg_count": round(previous_count, 2),
                    "message": message,
                }

            requests.post(url, json=payload, headers=headers, timeout=5)

            db.add(AlertFeed(
                tenant_id=tenant_id,
                pipeline_name=config.table_name,
                job_id=None,
                severity="warning",
                status="passed",
                channel_type=channel.channel_type,
                message=f"Trend alert for {config.table_name} dispatched to '{channel.name}' ({channel.channel_type}).",
                is_read=False,
            ))
            db.commit()
            print(f"[Trend] Dispatched alert to channel '{channel.name}' ({channel.channel_type})")

        except Exception as e:
            print(f"[Trend] Failed to dispatch to channel '{channel.name}': {e}")
            db.add(AlertFeed(
                tenant_id=tenant_id,
                pipeline_name=config.table_name,
                job_id=None,
                severity="warning",
                status="failed",
                channel_type=channel.channel_type,
                message=f"Trend alert dispatch to '{channel.name}' failed: {e}",
                is_read=False,
            ))
            db.commit()


def evaluate_anomaly_rule(db: Session, config: TableObservabilityConfig, current_count: int):
    now = datetime.utcnow()
    
    # Log current count
    log_entry = TableRowCountLog(
        tenant_id=config.connection.tenant_id,
        connection_id=config.connection_id,
        table_name=config.table_name,
        row_count=current_count,
        measured_at=now
    )
    db.add(log_entry)
    db.commit()

    # Calculate target range for historical data
    end_date = now - timedelta(days=1)
    start_date = now - timedelta(days=config.lookback_days + 1)
    
    # Query historical logs within the lookback window
    logs = db.query(TableRowCountLog).filter(
        TableRowCountLog.connection_id == config.connection_id,
        TableRowCountLog.table_name == config.table_name,
        TableRowCountLog.measured_at >= start_date,
        TableRowCountLog.measured_at <= end_date
    ).all()
    
    if not logs:
        # Not enough history to compare trend
        return
        
    avg_count = sum([log.row_count for log in logs]) / len(logs)
    
    diff = current_count - avg_count
    
    if abs(diff) < config.ignore_threshold:
        return
        
    if avg_count > 0:
        drop_percent = ((avg_count - current_count) / avg_count) * 100
        increase_percent = ((current_count - avg_count) / avg_count) * 100
        
        if drop_percent > config.max_drop_percent:
            trigger_anomaly_incident(db, config, current_count, avg_count, f"Row count dropped by {drop_percent:.1f}%, which exceeds max drop of {config.max_drop_percent}%")
            return
            
        if config.max_increase_percent is not None and increase_percent > config.max_increase_percent:
            trigger_anomaly_incident(db, config, current_count, avg_count, f"Row count increased by {increase_percent:.1f}%, which exceeds max increase of {config.max_increase_percent}%")
            return

def run_observability_check_for_table(db: Session, config: TableObservabilityConfig, force: bool = False):
    """Run a row-count check. Pass force=True to bypass the enabled flag (manual runs)."""
    if not force and not config.enabled:
        return
    count = measure_table_row_count(db, config)
    if count >= 0:
        evaluate_anomaly_rule(db, config, count)
