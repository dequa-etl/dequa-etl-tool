from datetime import datetime, timedelta
import json
from sqlalchemy import text
from sqlalchemy.orm import Session
from sqlalchemy import create_engine
import pandas as pd

from app.database.models import TableObservabilityConfig, TableRowCountLog, Incident, NotificationChannel, DataConnection
from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url
from app.services.alert_service import _send_smtp_email, _build_smtp_override

def _build_table_ref(db_type: str, table_name: str) -> str:
    """Return a safely-quoted table reference, handling schema.table notation."""
    parts = table_name.split(".", 1)
    db_lower = db_type.lower()
    # BigQuery and Databricks use backticks; most others use double-quotes
    q = "`" if db_lower in ("bigquery", "databricks") else '"'
    return ".".join(f"{q}{p}{q}" for p in parts)


def measure_table_row_count(db: Session, config: TableObservabilityConfig) -> int:
    """Connects to the target database and runs COUNT(1) on the configured table."""
    conn_model = db.query(DataConnection).filter(DataConnection.id == config.connection_id).first()
    if not conn_model:
        raise Exception("Connection not found")

    db_type: str = conn_model.db_type or "postgres"
    details: dict = conn_model.connection_details or {}

    try:
        with ssh_tunnel_context(db_type, details) as local_port:
            db_url = get_sqlalchemy_url(db_type, details, local_port)
            engine = create_engine(db_url)
            table_ref = _build_table_ref(db_type, config.table_name)
            with engine.connect() as conn:
                result = conn.execute(text(f"SELECT COUNT(1) FROM {table_ref}")).scalar()
                return int(result) if result is not None else 0
    except Exception as e:
        raise Exception(f"Failed to measure row count for {config.table_name}: {str(e)}")

def trigger_anomaly_incident(db: Session, config: TableObservabilityConfig, current_count: int, previous_count: float, message: str):
    incident = Incident(
        tenant_id=config.connection.tenant_id,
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
        pipe = db.query(Pipeline).filter(Pipeline.tenant_id == config.connection.tenant_id).first()
        if pipe:
            incident.pipeline_id = pipe.id
            
    db.add(incident)
    db.commit()
    print(f"TRIGGERED ALERT: {incident.title} - {incident.description}")
    
    # Send email if configured
    if config.email_recipients and len(config.email_recipients) > 0:
        _send_trend_email(db, config, incident, current_count, previous_count, message)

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
        html_body = f"""<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;color:#334155;padding:20px;">
  <div style="max-width:600px;margin:0 auto;border:1px solid #e2e8f0;padding:20px;border-radius:8px;">
    <h2 style="color:#ef4444;">Trend Validation Alert</h2>
    <p><strong>Table:</strong> {config.table_name}</p>
    <p><strong>Message:</strong> {message}</p>
    <ul>
      <li><strong>Current Count:</strong> {current_count}</li>
      <li><strong>Compared Against:</strong> {previous_count}</li>
      <li><strong>Trend Type:</strong> {config.trend_type.title()} ({config.lookback_days} days lookback)</li>
    </ul>
    <p>View incident details on the Aegis Dashboard.</p>
  </div>
</body>
</html>"""
        
        _send_smtp_email(
            to_addresses=config.email_recipients,
            subject=subject,
            html_body=html_body,
            smtp_override=smtp_override
        )
    except Exception as e:
        print(f"Failed to send trend alert email: {e}")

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
