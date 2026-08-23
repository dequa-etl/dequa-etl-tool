import logging
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.database import models
from app.services import schema_extractor
from app.services.alert_service import _send_smtp_email, _build_smtp_override
from app.core.config import settings

logger = logging.getLogger(__name__)

def fetch_db_schema_layout(connection: models.DataConnection) -> dict:
    """
    Fetches the schema layout for a connection.
    Returns:
    {
        "tables": {
            "table_name": {
                "type": "table",
                "columns": {
                    "col_name": "DATA_TYPE",
                    ...
                }
            },
            ...
        }
    }
    """
    layout = {"tables": {}}
    try:
        db_type = connection.db_type
        details = connection.connection_details or {}
        
        tables = schema_extractor.fetch_tables(db_type, details)
        
        for table in tables:
            layout["tables"][table] = {
                "type": "table",
                "columns": {}
            }
            try:
                cols = schema_extractor.fetch_columns_with_types(db_type, details, table)
                for col in cols:
                    col_name = col.get("name")
                    col_type = col.get("data_type", "VARCHAR")
                    if col_name:
                        layout["tables"][table]["columns"][col_name] = col_type
            except Exception as col_err:
                logger.error(f"Failed to fetch columns for table {table} on connection {connection.id}: {col_err}")
                
    except Exception as e:
        logger.exception(f"Failed to fetch schema layout for connection {connection.id}")
        raise e
        
    return layout

def compare_schema_layouts(prev: dict, curr: dict) -> dict:
    """
    Compares two schema layouts and returns details of differences.
    """
    diffs = {
        "added_tables": [],
        "removed_tables": [],
        "table_changes": {}
    }
    
    prev_tables = prev.get("tables", {})
    curr_tables = curr.get("tables", {})
    
    for tbl in curr_tables:
        if tbl not in prev_tables:
            diffs["added_tables"].append(tbl)
            
    for tbl in prev_tables:
        if tbl not in curr_tables:
            diffs["removed_tables"].append(tbl)
            
    shared_tables = set(prev_tables.keys()).intersection(set(curr_tables.keys()))
    for tbl in shared_tables:
        tbl_diff = {
            "added_columns": [],
            "removed_columns": [],
            "modified_columns": {}
        }
        
        prev_cols = prev_tables[tbl].get("columns", {})
        curr_cols = curr_tables[tbl].get("columns", {})
        
        for col in curr_cols:
            if col not in prev_cols:
                tbl_diff["added_columns"].append((col, curr_cols[col]))
            elif prev_cols[col] != curr_cols[col]:
                tbl_diff["modified_columns"][col] = {
                    "prev_type": prev_cols[col],
                    "curr_type": curr_cols[col]
                }
                
        for col in prev_cols:
            if col not in curr_cols:
                tbl_diff["removed_columns"].append((col, prev_cols[col]))
                
        if tbl_diff["added_columns"] or tbl_diff["removed_columns"] or tbl_diff["modified_columns"]:
            diffs["table_changes"][tbl] = tbl_diff
            
    return diffs

def format_drift_message(diffs: dict, connection_name: str) -> str:
    """
    Formats the difference dict into a user-friendly text message.
    """
    lines = [f"Schema drift detected for connection '{connection_name}':"]
    
    if diffs["added_tables"]:
        lines.append(f"  • Newly Added Tables/Views: {', '.join(diffs['added_tables'])}")
    if diffs["removed_tables"]:
        lines.append(f"  • Dropped Tables/Views: {', '.join(diffs['removed_tables'])}")
        
    if diffs["table_changes"]:
        lines.append("  • Table Schema Alterations:")
        for tbl, changes in diffs["table_changes"].items():
            tbl_lines = [f"    - Table '{tbl}':"]
            if changes["added_columns"]:
                added_str = ", ".join(f"'{name}' ({dtype})" for name, dtype in changes["added_columns"])
                tbl_lines.append(f"      + Added Columns: {added_str}")
            if changes["removed_columns"]:
                removed_str = ", ".join(f"'{name}' ({dtype})" for name, dtype in changes["removed_columns"])
                tbl_lines.append(f"      - Removed Columns: {removed_str}")
            if changes["modified_columns"]:
                mods = []
                for col, info in changes["modified_columns"].items():
                    mods.append(f"'{col}' ({info['prev_type']} -> {info['curr_type']})")
                tbl_lines.append(f"      ~ Data Type Modifications: {', '.join(mods)}")
            lines.append("\n".join(tbl_lines))
            
    return "\n".join(lines)

def run_schema_drift_check(db: Session, config: models.ConnectionSchemaObservabilityConfig, force: bool = False):
    """
    Trigger a schema comparison check.
    """
    if not force and not config.enabled:
        return
        
    connection = config.connection
    if not connection:
        logger.error(f"No connection associated with config {config.id}")
        return
        
    logger.info(f"Running schema drift check for connection {connection.name} (ID: {connection.id})")
    
    try:
        curr_layout = fetch_db_schema_layout(connection)
        
        prev_snapshot = (
            db.query(models.SchemaSnapshot)
            .filter(models.SchemaSnapshot.connection_id == connection.id)
            .order_by(models.SchemaSnapshot.captured_at.desc())
            .first()
        )
        
        now = datetime.utcnow()
        
        if not prev_snapshot:
            new_snapshot = models.SchemaSnapshot(
                connection_id=connection.id,
                snapshot_data=curr_layout,
                captured_at=now,
                tenant_id=config.tenant_id
            )
            db.add(new_snapshot)
            db.commit()
            
            db.add(models.AlertFeed(
                tenant_id=config.tenant_id,
                pipeline_name=f"Connection: {connection.name}",
                job_id=None,
                severity="info",
                status="passed",
                channel_type="system",
                message=f"Initial schema snapshot captured for connection '{connection.name}'. Monitoring is now active.",
                is_read=False,
            ))
            db.commit()
            logger.info(f"Captured initial schema snapshot for connection {connection.id}")
            return
            
        prev_layout = prev_snapshot.snapshot_data
        diffs = compare_schema_layouts(prev_layout, curr_layout)
        
        has_drift = bool(diffs["added_tables"] or diffs["removed_tables"] or diffs["table_changes"])
        
        if has_drift:
            message = format_drift_message(diffs, connection.name)
            logger.warning(message)
            
            db.add(models.AlertFeed(
                tenant_id=config.tenant_id,
                pipeline_name=f"Connection: {connection.name}",
                job_id=None,
                severity="warning",
                status="failed",
                channel_type="email",
                message=message,
                is_read=False,
            ))
            db.commit()
            
            if config.email_recipients:
                _send_schema_drift_email(db, config, message)
                
            new_snapshot = models.SchemaSnapshot(
                connection_id=connection.id,
                snapshot_data=curr_layout,
                captured_at=now,
                tenant_id=config.tenant_id
            )
            db.add(new_snapshot)
            db.commit()
        else:
            logger.info(f"No schema drift detected for connection {connection.name} (ID: {connection.id})")
            
        config.last_run_at = now
        db.commit()
        
    except Exception as e:
        logger.exception(f"Error in run_schema_drift_check for connection {connection.id}")
        db.rollback()

def _send_schema_drift_email(db: Session, config: models.ConnectionSchemaObservabilityConfig, message: str):
    try:
        tenant_id = config.tenant_id
        email_channel = db.query(models.NotificationChannel).filter(
            models.NotificationChannel.tenant_id == tenant_id,
            models.NotificationChannel.channel_type == "email",
            models.NotificationChannel.is_active == True
        ).first()

        smtp_override = None
        if email_channel:
            smtp_override = _build_smtp_override(db, email_channel)
            
        subject = f"Schema Drift Alert: {config.connection.name}"

        from app.services.email_template_service import wrap_email_layout
        
        content_html = f"""
        <p style="font-size:14px;color:#334155;line-height:1.6;margin-bottom:20px;white-space:pre-wrap;">
{message}
        </p>
        """
        html_body = wrap_email_layout(
            title="Database Schema Drift Alert",
            subtitle=f"Connection: {config.connection.name}",
            content_html=content_html,
            cta_url=settings.FRONTEND_URL,
            cta_text="View Alert Dashboard",
            footer_text="Dequa ETL · Automated Schema Observability System"
        )
        
        _send_smtp_email(
            to_addresses=config.email_recipients,
            subject=subject,
            html_body=html_body,
            smtp_override=smtp_override
        )
    except Exception as e:
        logger.error(f"Failed to send schema drift alert email: {e}")
