from datetime import datetime, timedelta
import json
from sqlalchemy import text
from sqlalchemy.orm import Session
from sqlalchemy import create_engine
import pandas as pd

from app.database.models import TableObservabilityConfig, TableRowCountLog, Incident, NotificationChannel, DataConnection
from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url

def measure_table_row_count(db: Session, config: TableObservabilityConfig) -> int:
    """Connects to the database and runs COUNT(1) for the specified table."""
    conn_model = db.query(DataConnection).filter(DataConnection.id == config.connection_id).first()
    if not conn_model:
        raise Exception("Connection not found")
        
    try:
        with ssh_tunnel_context(conn_model) as tunnel:
            db_url = get_sqlalchemy_url(conn_model, tunnel)
            engine = create_engine(db_url)
            with engine.connect() as conn:
                query = text(f'SELECT COUNT(1) FROM "{config.table_name}"')
                result = conn.execute(query).scalar()
                return int(result) if result is not None else 0
    except Exception as e:
        raise Exception(f"Failed to measure row count: {str(e)}")

def trigger_anomaly_incident(db: Session, config: TableObservabilityConfig, current_count: int, previous_count: int, message: str):
    incident = Incident(
        tenant_id=config.connection.tenant_id,
        pipeline_id=1,
        title=f"Anomaly Detected: Row count drift on {config.table_name}",
        description=f"{message}\n\nCurrent Count: {current_count}\nPrevious Count: {previous_count}\nThreshold: {config.ignore_threshold}",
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

def evaluate_anomaly_rule(db: Session, config: TableObservabilityConfig, current_count: int):
    now = datetime.utcnow()
    
    log_entry = TableRowCountLog(
        tenant_id=config.connection.tenant_id,
        connection_id=config.connection_id,
        table_name=config.table_name,
        row_count=current_count,
        measured_at=now
    )
    db.add(log_entry)
    db.commit()

    target_date = None
    if config.lookback_window == "yesterday":
        target_date = now - timedelta(days=1)
    elif config.lookback_window == "last_3_days":
        target_date = now - timedelta(days=3)
    elif config.lookback_window == "custom" and config.lookback_custom_date:
        target_date = config.lookback_custom_date
    else:
        target_date = now - timedelta(days=1)
        
    query = db.query(TableRowCountLog).filter(
        TableRowCountLog.connection_id == config.connection_id,
        TableRowCountLog.table_name == config.table_name,
        TableRowCountLog.measured_at <= target_date + timedelta(hours=24),
        TableRowCountLog.measured_at >= target_date - timedelta(hours=24)
    ).order_by(TableRowCountLog.measured_at.desc()).first()
    
    if not query:
        return
        
    previous_count = query.row_count
    diff = current_count - previous_count
    
    if abs(diff) < config.ignore_threshold:
        return
        
    if config.expected_trend == "incremental":
        if diff < 0:
            trigger_anomaly_incident(db, config, current_count, previous_count, f"Table {config.table_name} was expected to be incremental, but row count DECREASED by {abs(diff)}.")
    elif config.expected_trend == "static":
        if abs(diff) >= config.ignore_threshold:
            trigger_anomaly_incident(db, config, current_count, previous_count, f"Table {config.table_name} was expected to be static, but row count changed by {abs(diff)}.")

def run_observability_check_for_table(db: Session, config: TableObservabilityConfig):
    if not config.enabled:
        return
    count = measure_table_row_count(db, config)
    if count >= 0:
        evaluate_anomaly_rule(db, config, count)
