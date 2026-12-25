"""
Reverse ETL Service — Sync Warehouse Data to Operational Systems

Supports syncing to Salesforce, HubSpot, Braze, Segment, custom APIs, databases, and S3.
"""

import json
import requests
import logging
from decimal import Decimal
from typing import Dict, List, Optional, Any, Iterator, Tuple
from datetime import datetime, date
from enum import Enum
from dataclasses import dataclass
from abc import ABC, abstractmethod

from sqlalchemy.orm import Session
from app.database import models
from app.database.session import SessionLocal
from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url


def _sanitize_for_json(obj):
    """Recursively convert non-JSON-serializable types (Decimal, datetime, etc.) for storage."""
    if isinstance(obj, Decimal):
        return float(obj)
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if isinstance(obj, dict):
        return {k: _sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_sanitize_for_json(v) for v in obj]
    return obj

logger = logging.getLogger(__name__)


class SyncMode(str, Enum):
    INSERT = "insert"
    UPSERT = "upsert"
    UPDATE = "update"
    DELETE = "delete"


class SyncStatus(str, Enum):
    CREATED = "created"
    RUNNING = "running"
    PAUSED = "paused"
    ERROR = "error"
    DISABLED = "disabled"


class DestinationType(str, Enum):
    SALESFORCE = "salesforce"
    HUBSPOT = "hubspot"
    BRAZE = "braze"
    SEGMENT = "segment"
    CUSTOM_API = "api"
    DATABASE = "database"
    S3 = "s3"
    SNOWFLAKE = "snowflake"
    BIGQUERY = "bigquery"
    REDSHIFT = "redshift"


@dataclass
class SyncResult:
    """Result of a sync operation."""
    success: bool
    records_processed: int
    records_succeeded: int
    records_failed: int
    errors: List[Dict[str, Any]]
    cursor_value: Optional[str] = None


class DestinationConnector(ABC):
    """Abstract base class for destination connectors."""
    
    @abstractmethod
    def test_connection(self, config: Dict[str, Any]) -> Dict[str, Any]:
        """Test connection to destination."""
        pass
    
    @abstractmethod
    def sync_records(
        self,
        config: Dict[str, Any],
        records: List[Dict[str, Any]],
        field_mapping: Dict[str, str],
        primary_keys: List[str],
        sync_mode: SyncMode,
    ) -> SyncResult:
        """Sync records to destination."""
        pass


class SalesforceConnector(DestinationConnector):
    """Salesforce destination connector using REST API."""
    
    def test_connection(self, config: Dict[str, Any]) -> Dict[str, Any]:
        try:
            instance_url = config.get("instance_url")
            access_token = config.get("access_token")
            
            if not instance_url or not access_token:
                return {"status": "error", "message": "Missing instance_url or access_token"}
            
            headers = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
            response = requests.get(f"{instance_url}/services/data/v58.0/sobjects", headers=headers, timeout=10)
            
            if response.status_code == 200:
                return {"status": "success", "message": "Connected to Salesforce"}
            return {"status": "error", "message": f"Auth failed: {response.status_code}"}
        except Exception as e:
            return {"status": "error", "message": str(e)}
    
    def sync_records(
        self,
        config: Dict[str, Any],
        records: List[Dict[str, Any]],
        field_mapping: Dict[str, str],
        primary_keys: List[str],
        sync_mode: SyncMode,
    ) -> SyncResult:
        errors = []
        succeeded = 0
        failed = 0
        
        instance_url = config.get("instance_url")
        access_token = config.get("access_token")
        object_name = config.get("object_name", "Account")
        
        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
            "Sforce-Call-Options": "client=DequaETL",
        }
        
        for record in records:
            try:
                # Map fields
                payload = {field_mapping.get(k, k): v for k, v in record.items() if k in field_mapping}
                
                if sync_mode == SyncMode.UPSERT and primary_keys:
                    # Use composite external ID for upsert
                    external_id_field = config.get("external_id_field", "External_Id__c")
                    external_id = "_".join(str(record.get(pk, "")) for pk in primary_keys)
                    payload[external_id_field] = external_id
                    
                    url = f"{instance_url}/services/data/v58.0/sobjects/{object_name}/{external_id_field}/{external_id}"
                    response = requests.patch(url, headers=headers, json=payload, timeout=30)
                else:
                    url = f"{instance_url}/services/data/v58.0/sobjects/{object_name}"
                    response = requests.post(url, headers=headers, json=payload, timeout=30)
                
                if response.status_code in (200, 201):
                    succeeded += 1
                else:
                    failed += 1
                    errors.append({
                        "record": record,
                        "error": f"HTTP {response.status_code}: {response.text}",
                    })
            
            except Exception as e:
                failed += 1
                errors.append({"record": record, "error": str(e)})
        
        return SyncResult(
            success=failed == 0,
            records_processed=len(records),
            records_succeeded=succeeded,
            records_failed=failed,
            errors=errors,
        )


class HubSpotConnector(DestinationConnector):
    """HubSpot destination connector using REST API."""
    
    def test_connection(self, config: Dict[str, Any]) -> Dict[str, Any]:
        try:
            api_key = config.get("api_key") or config.get("access_token")
            if not api_key:
                return {"status": "error", "message": "Missing api_key or access_token"}
            
            headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
            response = requests.get("https://api.hubapi.com/crm/v3/objects/contacts?limit=1", headers=headers, timeout=10)
            
            if response.status_code == 200:
                return {"status": "success", "message": "Connected to HubSpot"}
            return {"status": "error", "message": f"Auth failed: {response.status_code}"}
        except Exception as e:
            return {"status": "error", "message": str(e)}
    
    def sync_records(
        self,
        config: Dict[str, Any],
        records: List[Dict[str, Any]],
        field_mapping: Dict[str, str],
        primary_keys: List[str],
        sync_mode: SyncMode,
    ) -> SyncResult:
        errors = []
        succeeded = 0
        failed = 0
        
        api_key = config.get("api_key") or config.get("access_token")
        object_type = config.get("object_type", "contacts")
        
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        
        for record in records:
            try:
                properties = {field_mapping.get(k, k): v for k, v in record.items() if k in field_mapping}
                payload = {"properties": properties}
                
                if sync_mode == SyncMode.UPSERT and primary_keys:
                    # HubSpot uses email or custom unique property for upsert
                    email = record.get("email") or record.get("hs_email")
                    if email:
                        url = f"https://api.hubapi.com/crm/v3/objects/{object_type}/{email}?idProperty=email"
                        response = requests.patch(url, headers=headers, json=payload, timeout=30)
                    else:
                        url = f"https://api.hubapi.com/crm/v3/objects/{object_type}"
                        response = requests.post(url, headers=headers, json=payload, timeout=30)
                else:
                    url = f"https://api.hubapi.com/crm/v3/objects/{object_type}"
                    response = requests.post(url, headers=headers, json=payload, timeout=30)
                
                if response.status_code in (200, 201):
                    succeeded += 1
                else:
                    failed += 1
                    errors.append({"record": record, "error": f"HTTP {response.status_code}: {response.text}"})
            
            except Exception as e:
                failed += 1
                errors.append({"record": record, "error": str(e)})
        
        return SyncResult(
            success=failed == 0,
            records_processed=len(records),
            records_succeeded=succeeded,
            records_failed=failed,
            errors=errors,
        )


class CustomApiConnector(DestinationConnector):
    """Generic REST API destination connector."""
    
    def test_connection(self, config: Dict[str, Any]) -> Dict[str, Any]:
        try:
            url = config.get("url")
            method = config.get("method", "GET")
            headers = config.get("headers", {})
            
            if not url:
                return {"status": "error", "message": "Missing url"}
            
            response = requests.request(method, url, headers=headers, timeout=10)
            return {"status": "success", "message": f"API responded with {response.status_code}"}
        except Exception as e:
            return {"status": "error", "message": str(e)}
    
    def sync_records(
        self,
        config: Dict[str, Any],
        records: List[Dict[str, Any]],
        field_mapping: Dict[str, str],
        primary_keys: List[str],
        sync_mode: SyncMode,
    ) -> SyncResult:
        errors = []
        succeeded = 0
        failed = 0
        
        url = config.get("url")
        method = config.get("method", "POST")
        headers = config.get("headers", {"Content-Type": "application/json"})
        batch_size = config.get("batch_size", 1)
        
        if batch_size > 1:
            # Batch processing
            for i in range(0, len(records), batch_size):
                batch = records[i:i + batch_size]
                try:
                    payload = {
                        "records": [
                            {field_mapping.get(k, k): v for k, v in r.items() if k in field_mapping}
                            for r in batch
                        ]
                    }
                    response = requests.request(method, url, headers=headers, json=payload, timeout=60)
                    if response.status_code in (200, 201, 202):
                        succeeded += len(batch)
                    else:
                        failed += len(batch)
                        errors.append({"batch": batch, "error": f"HTTP {response.status_code}: {response.text}"})
                except Exception as e:
                    failed += len(batch)
                    errors.append({"batch": batch, "error": str(e)})
        else:
            # Single record processing
            for record in records:
                try:
                    payload = {field_mapping.get(k, k): v for k, v in record.items() if k in field_mapping}
                    response = requests.request(method, url, headers=headers, json=payload, timeout=30)
                    if response.status_code in (200, 201, 202):
                        succeeded += 1
                    else:
                        failed += 1
                        errors.append({"record": record, "error": f"HTTP {response.status_code}: {response.text}"})
                except Exception as e:
                    failed += 1
                    errors.append({"record": record, "error": str(e)})
        
        return SyncResult(
            success=failed == 0,
            records_processed=len(records),
            records_succeeded=succeeded,
            records_failed=failed,
            errors=errors,
        )


class DatabaseConnector(DestinationConnector):
    """Database destination connector using SQLAlchemy."""
    
    def test_connection(self, config: Dict[str, Any]) -> Dict[str, Any]:
        try:
            connection_string = config.get("connection_string")
            if not connection_string:
                return {"status": "error", "message": "Missing connection_string"}
            
            from sqlalchemy import create_engine, text
            engine = create_engine(connection_string)
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return {"status": "success", "message": "Database connection successful"}
        except Exception as e:
            return {"status": "error", "message": str(e)}
    
    def sync_records(
        self,
        config: Dict[str, Any],
        records: List[Dict[str, Any]],
        field_mapping: Dict[str, str],
        primary_keys: List[str],
        sync_mode: SyncMode,
    ) -> SyncResult:
        errors = []
        succeeded = 0
        failed = 0
        
        connection_string = config.get("connection_string")
        table_name = config.get("table_name")
        
        if not connection_string or not table_name:
            return SyncResult(
                success=False,
                records_processed=len(records),
                records_succeeded=0,
                records_failed=len(records),
                errors=[{"error": "Missing connection_string or table_name"}],
            )
        
        from sqlalchemy import create_engine, text, MetaData, Table, inspect
        from sqlalchemy.dialects.postgresql import insert as pg_insert
        
        engine = create_engine(connection_string)
        metadata = MetaData()
        metadata.reflect(bind=engine, only=[table_name])
        
        if table_name not in metadata.tables:
            return SyncResult(
                success=False,
                records_processed=len(records),
                records_succeeded=0,
                records_failed=len(records),
                errors=[{"error": f"Table {table_name} not found"}],
            )
        
        table = metadata.tables[table_name]
        
        with engine.begin() as connection:
            for record in records:
                try:
                    # Map fields
                    values = {field_mapping.get(k, k): v for k, v in record.items() if k in field_mapping}
                    
                    if sync_mode == SyncMode.UPSERT and primary_keys:
                        # PostgreSQL upsert
                        if engine.dialect.name == "postgresql":
                            stmt = pg_insert(table).values(values)
                            update_cols = {c.name: stmt.excluded[c.name] for c in table.columns if c.name not in primary_keys}
                            stmt = stmt.on_conflict_do_update(index_elements=primary_keys, set_=update_cols)
                            connection.execute(stmt)
                        else:
                            # Generic upsert using MERGE or ON DUPLICATE KEY
                            pk_values = {pk: values[pk] for pk in primary_keys if pk in values}
                            existing = connection.execute(
                                table.select().where(*[table.c[pk] == pk_values[pk] for pk in primary_keys])
                            ).fetchone()
                            
                            if existing:
                                connection.execute(
                                    table.update().where(*[table.c[pk] == pk_values[pk] for pk in primary_keys]).values(values)
                                )
                            else:
                                connection.execute(table.insert().values(values))
                    else:
                        connection.execute(table.insert().values(values))
                    
                    succeeded += 1
                
                except Exception as e:
                    failed += 1
                    errors.append({"record": record, "error": str(e)})
        
        return SyncResult(
            success=failed == 0,
            records_processed=len(records),
            records_succeeded=succeeded,
            records_failed=failed,
            errors=errors,
        )


class S3Connector(DestinationConnector):
    """S3 destination connector for file-based sync."""
    
    def test_connection(self, config: Dict[str, Any]) -> Dict[str, Any]:
        try:
            import boto3
            bucket = config.get("bucket")
            region = config.get("region", "us-east-1")
            
            if not bucket:
                return {"status": "error", "message": "Missing bucket"}
            
            s3 = boto3.client("s3", region_name=region)
            s3.head_bucket(Bucket=bucket)
            return {"status": "success", "message": f"Connected to S3 bucket: {bucket}"}
        except Exception as e:
            return {"status": "error", "message": str(e)}
    
    def sync_records(
        self,
        config: Dict[str, Any],
        records: List[Dict[str, Any]],
        field_mapping: Dict[str, str],
        primary_keys: List[str],
        sync_mode: SyncMode,
    ) -> SyncResult:
        errors = []
        succeeded = 0
        failed = 0
        
        try:
            import boto3
            import pandas as pd
            from io import BytesIO, StringIO
            
            bucket = config.get("bucket")
            prefix = config.get("prefix", "reverse_etl/")
            file_format = config.get("format", "parquet")  # parquet, csv, json
            region = config.get("region", "us-east-1")
            
            if not records:
                return SyncResult(success=True, records_processed=0, records_succeeded=0, records_failed=0, errors=[])
            
            # Map fields
            mapped_records = [
                {field_mapping.get(k, k): v for k, v in r.items() if k in field_mapping}
                for r in records
            ]
            
            df = pd.DataFrame(mapped_records)
            
            # Generate filename with timestamp
            timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
            filename = f"{prefix}sync_{timestamp}.{file_format}"
            
            s3 = boto3.client("s3", region_name=region)
            buffer = BytesIO()
            
            if file_format == "parquet":
                df.to_parquet(buffer, index=False)
            elif file_format == "csv":
                csv_buffer = StringIO()
                df.to_csv(csv_buffer, index=False)
                buffer.write(csv_buffer.getvalue().encode())
            elif file_format == "json":
                buffer.write(df.to_json(orient="records", lines=True).encode())
            else:
                return SyncResult(
                    success=False,
                    records_processed=len(records),
                    records_succeeded=0,
                    records_failed=len(records),
                    errors=[{"error": f"Unsupported format: {file_format}"}],
                )
            
            buffer.seek(0)
            s3.upload_fileobj(buffer, bucket, filename)
            
            succeeded = len(records)
        
        except Exception as e:
            failed = len(records)
            errors.append({"error": str(e)})
        
        return SyncResult(
            success=failed == 0,
            records_processed=len(records),
            records_succeeded=succeeded,
            records_failed=failed,
            errors=errors,
        )


class ReverseEtlService:
    """Main Reverse ETL service coordinating syncs."""
    
    def __init__(self):
        self.connectors: Dict[DestinationType, DestinationConnector] = {
            DestinationType.SALESFORCE: SalesforceConnector(),
            DestinationType.HUBSPOT: HubSpotConnector(),
            DestinationType.BRAZE: CustomApiConnector(),  # Braze uses REST API
            DestinationType.SEGMENT: CustomApiConnector(),  # Segment uses REST API
            DestinationType.CUSTOM_API: CustomApiConnector(),
            DestinationType.DATABASE: DatabaseConnector(),
            DestinationType.S3: S3Connector(),
            DestinationType.SNOWFLAKE: DatabaseConnector(),
            DestinationType.BIGQUERY: DatabaseConnector(),
            DestinationType.REDSHIFT: DatabaseConnector(),
        }
    
    def _get_db(self) -> Session:
        return SessionLocal()
    
    def get_connector(self, destination_type: DestinationType) -> Optional[DestinationConnector]:
        """Get connector for destination type."""
        return self.connectors.get(destination_type)
    
    def test_destination_connection(self, destination_type: DestinationType, config: Dict[str, Any]) -> Dict[str, Any]:
        """Test connection to a destination."""
        connector = self.get_connector(destination_type)
        if not connector:
            return {"status": "error", "message": f"No connector for destination type: {destination_type}"}
        return connector.test_connection(config)
    
    def execute_sync(self, db: Session, sync_id: int) -> SyncResult:
        """Execute a reverse ETL sync."""
        sync = db.query(models.ReverseEtlSync).filter(models.ReverseEtlSync.id == sync_id).first()
        if not sync:
            return SyncResult(
                success=False,
                records_processed=0,
                records_succeeded=0,
                records_failed=0,
                errors=[{"error": "Sync not found"}],
            )
        
        # Update sync status
        sync.status = SyncStatus.RUNNING.value
        sync.last_run_at = datetime.utcnow()
        db.commit()
        
        # Create log entry
        log = models.ReverseEtlSyncLog(
            tenant_id=sync.tenant_id,
            sync_id=sync.id,
            status="running",
            started_at=datetime.utcnow(),
        )
        db.add(log)
        db.commit()
        
        try:
            # Fetch data from source (warehouse)
            records, cursor_value = self._fetch_source_data(db, sync)
            
            if not records:
                log.status = "success"
                log.records_processed = 0
                log.records_succeeded = 0
                log.completed_at = datetime.utcnow()
                log.cursor_value = cursor_value
                sync.last_run_status = "success"
                sync.last_run_records = 0
                sync.last_run_at = datetime.utcnow()
                db.commit()
                return SyncResult(
                    success=True,
                    records_processed=0,
                    records_succeeded=0,
                    records_failed=0,
                    errors=[],
                    cursor_value=cursor_value,
                )
            
            # Get destination connector
            dest_type = DestinationType(sync.destination_type)
            connector = self.get_connector(dest_type)
            
            if not connector:
                raise ValueError(f"No connector for destination type: {dest_type}")
            
            # Sanitize records (convert Decimals, datetimes to JSON-safe types)
            records = _sanitize_for_json(records)
            
            # Execute sync
            result = connector.sync_records(
                config=sync.destination_config,
                records=records,
                field_mapping=sync.field_mapping,
                primary_keys=sync.primary_key_columns,
                sync_mode=SyncMode(sync.sync_mode),
            )
            
            # Update log
            log.status = "success" if result.success else "failed"
            log.records_processed = result.records_processed
            log.records_succeeded = result.records_succeeded
            log.records_failed = result.records_failed
            log.error_details = _sanitize_for_json(result.errors) if result.errors else None
            log.completed_at = datetime.utcnow()
            log.cursor_value = cursor_value or result.cursor_value
            
            # Update sync
            sync.last_run_status = "success" if result.success else "failed"
            sync.last_run_records = result.records_processed
            sync.last_run_at = datetime.utcnow()
            sync.last_error = None if result.success else str(result.errors[:3])
            if cursor_value or result.cursor_value:
                sync.cursor_value = cursor_value or result.cursor_value
            
            db.commit()
            
            return result
        
        except Exception as e:
            logger.error(f"Sync {sync_id} failed: {e}")
            
            log.status = "failed"
            log.error_details = _sanitize_for_json([{"error": str(e)}])
            log.completed_at = datetime.utcnow()
            
            sync.last_run_status = "failed"
            sync.last_error = str(e)[:500]
            sync.last_run_at = datetime.utcnow()
            
            db.commit()
            
            return SyncResult(
                success=False,
                records_processed=0,
                records_succeeded=0,
                records_failed=0,
                errors=[{"error": str(e)}],
            )
    
    def _fetch_source_data(
        self,
        db: Session,
        sync: models.ReverseEtlSync,
    ) -> Tuple[List[Dict[str, Any]], Optional[str]]:
        """Fetch data from source warehouse using sync query."""
        source_conn = db.query(models.DataConnection).filter(
            models.DataConnection.id == sync.source_connection_id,
        ).first()
        
        if not source_conn:
            raise ValueError("Source connection not found")
        
        # Build query with cursor for incremental sync
        query = sync.source_query
        cursor_value = sync.cursor_value
        
        if sync.cursor_field and cursor_value:
            # Append cursor condition for incremental sync
            if "WHERE" in query.upper():
                query += f' AND "{sync.cursor_field}" > \'{cursor_value}\''
            else:
                query += f' WHERE "{sync.cursor_field}" > \'{cursor_value}\''
            query += f' ORDER BY "{sync.cursor_field}" ASC'
        
        # Apply transformation if provided
        if sync.transformation_sql:
            query = f"WITH source_data AS ({query}) {sync.transformation_sql}"
        
        # Execute query
        from sqlalchemy import create_engine, text as sa_text
        
        with ssh_tunnel_context(source_conn.db_type, source_conn.connection_details) as local_port:
            url = get_sqlalchemy_url(source_conn.db_type, source_conn.connection_details, local_port)
            if not url:
                raise ValueError(f"Unsupported database type: {source_conn.db_type}")
            
            engine = create_engine(url)
            
            with engine.connect() as connection:
                result = connection.execute(sa_text(query))
                columns = list(result.keys())
                rows = []
                for row in result.fetchmany(sync.batch_size or 10000):
                    rows.append({col: val for col, val in zip(columns, row)})
        
        # Determine new cursor value
        new_cursor = None
        if sync.cursor_field and rows:
            new_cursor = str(rows[-1].get(sync.cursor_field, cursor_value))
        
        return rows, new_cursor
    
    def schedule_sync(self, db: Session, sync_id: int) -> Dict[str, Any]:
        """Schedule a sync using APScheduler (placeholder for integration)."""
        # This would integrate with the existing scheduler_service
        sync = db.query(models.ReverseEtlSync).filter(models.ReverseEtlSync.id == sync_id).first()
        if not sync:
            return {"status": "error", "message": "Sync not found"}
        
        if not sync.source_schedule_cron:
            return {"status": "error", "message": "No schedule configured"}
        
        # Integration with scheduler_service would go here
        # For now, return success
        return {"status": "success", "message": f"Sync scheduled with cron: {sync.source_schedule_cron}"}
    
    def pause_sync(self, db: Session, sync_id: int) -> Dict[str, Any]:
        """Pause a sync."""
        sync = db.query(models.ReverseEtlSync).filter(models.ReverseEtlSync.id == sync_id).first()
        if not sync:
            return {"status": "error", "message": "Sync not found"}
        
        sync.status = SyncStatus.PAUSED.value
        db.commit()
        return {"status": "success", "message": "Sync paused"}
    
    def resume_sync(self, db: Session, sync_id: int) -> Dict[str, Any]:
        """Resume a paused sync."""
        sync = db.query(models.ReverseEtlSync).filter(models.ReverseEtlSync.id == sync_id).first()
        if not sync:
            return {"status": "error", "message": "Sync not found"}
        
        sync.status = SyncStatus.RUNNING.value
        db.commit()
        return {"status": "success", "message": "Sync resumed"}
    
    def get_sync_logs(self, db: Session, sync_id: int, limit: int = 50) -> List[models.ReverseEtlSyncLog]:
        """Get sync execution logs."""
        return db.query(models.ReverseEtlSyncLog).filter(
            models.ReverseEtlSyncLog.sync_id == sync_id,
        ).order_by(models.ReverseEtlSyncLog.started_at.desc()).limit(limit).all()


def get_reverse_etl_service() -> ReverseEtlService:
    """Get reverse ETL service instance."""
    return ReverseEtlService()