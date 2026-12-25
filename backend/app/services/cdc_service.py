"""
CDC Service — Change Data Capture with Debezium Integration

Provides real-time data replication from source databases to target systems
using Debezium connectors managed via Kafka Connect.
"""

import json
import requests
import time
from datetime import datetime
from typing import Dict, List, Optional, Any
from dataclasses import dataclass
from enum import Enum
import logging

from sqlalchemy.orm import Session
from app.database import models
from app.database.session import SessionLocal

logger = logging.getLogger(__name__)


class CdcConnectorStatus(str, Enum):
    CREATED = "created"
    RUNNING = "running"
    PAUSED = "paused"
    ERROR = "error"
    STOPPED = "stopped"


class CdcConnectorType(str, Enum):
    DEBEZIUM_POSTGRES = "debezium_postgres"
    DEBEZIUM_MYSQL = "debezium_mysql"
    DEBEZIUM_SQLSERVER = "debezium_sqlserver"
    DEBEZIUM_ORACLE = "debezium_oracle"
    DEBEZIUM_MONGODB = "debezium_mongodb"
    KAFKA_CONNECT = "kafka_connect"


@dataclass
class DebeziumConnectorConfig:
    """Configuration for a Debezium connector."""
    name: str
    connector_class: str
    database_hostname: str
    database_port: int
    database_user: str
    database_password: str
    database_name: str
    database_server_name: str
    table_include_list: Optional[List[str]] = None
    table_exclude_list: Optional[List[str]] = None
    column_include_list: Optional[List[str]] = None
    column_exclude_list: Optional[List[str]] = None
    snapshot_mode: str = "initial"
    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_topic_prefix: str = ""
    schema_registry_url: Optional[str] = None
    transforms: Optional[Dict] = None
    heartbeat_interval_ms: int = 0
    heartbeat_topics_prefix: str = "__debezium-heartbeat"


class CdcService:
    """Service for managing CDC connectors via Kafka Connect REST API."""
    
    def __init__(self, kafka_connect_url: str = "http://localhost:8083"):
        self.kafka_connect_url = kafka_connect_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
    
    def _get_db(self) -> Session:
        return SessionLocal()
    
    def create_debezium_config(self, connector: models.CdcConnector) -> DebeziumConnectorConfig:
        """Build Debezium connector config from database model."""
        db_type = connector.source_connection.db_type.lower()
        
        connector_class_map = {
            "postgresql": "io.debezium.connector.postgresql.PostgresConnector",
            "postgres": "io.debezium.connector.postgresql.PostgresConnector",
            "mysql": "io.debezium.connector.mysql.MySqlConnector",
            "sqlserver": "io.debezium.connector.sqlserver.SqlServerConnector",
            "oracle": "io.debezium.connector.oracle.OracleConnector",
            "mongodb": "io.debezium.connector.mongodb.MongoDbConnector",
        }
        
        conn_details = connector.source_connection.connection_details
        host = conn_details.get("host", "localhost")
        port = conn_details.get("port", 5432)
        user = conn_details.get("username", conn_details.get("user", ""))
        password = conn_details.get("password", "")
        database = conn_details.get("database", conn_details.get("dbname", ""))
        
        if connector.database_host:
            host = connector.database_host
        if connector.database_port:
            port = connector.database_port
        if connector.database_user:
            user = connector.database_user
        if connector.database_password:
            password = connector.database_password
        if connector.database_name:
            database = connector.database_name
        
        server_name = connector.database_server_name or f"dequa_{connector.id}"
        topic_prefix = connector.kafka_topic_prefix or server_name
        
        return DebeziumConnectorConfig(
            name=connector.name,
            connector_class=connector_class_map.get(db_type, "io.debezium.connector.postgresql.PostgresConnector"),
            database_hostname=host,
            database_port=port,
            database_user=user,
            database_password=password,
            database_name=database,
            database_server_name=server_name,
            table_include_list=connector.table_include_list,
            table_exclude_list=connector.table_exclude_list,
            column_include_list=connector.column_include_list,
            column_exclude_list=connector.column_exclude_list,
            snapshot_mode=connector.snapshot_mode,
            kafka_bootstrap_servers=connector.kafka_bootstrap_servers or "localhost:9092",
            kafka_topic_prefix=topic_prefix,
            schema_registry_url=connector.kafka_schema_registry_url,
            transforms=connector.transforms,
        )
    
    def _config_to_kafka_connect(self, config: DebeziumConnectorConfig) -> Dict[str, Any]:
        """Convert DebeziumConnectorConfig to Kafka Connect connector config."""
        kafka_config = {
            "name": config.name,
            "config": {
                "connector.class": config.connector_class,
                "database.hostname": config.database_hostname,
                "database.port": config.database_port,
                "database.user": config.database_user,
                "database.password": config.database_password,
                "database.dbname": config.database_name,
                "database.server.name": config.database_server_name,
                "topic.prefix": config.kafka_topic_prefix,
                "snapshot.mode": config.snapshot_mode,
                "database.history.kafka.bootstrap.servers": config.kafka_bootstrap_servers,
                "database.history.kafka.topic": f"{config.kafka_topic_prefix}.schema-changes",
                "key.converter": "io.confluent.connect.avro.AvroConverter",
                "value.converter": "io.confluent.connect.avro.AvroConverter",
                "key.converter.schema.registry.url": config.schema_registry_url or "http://localhost:8081",
                "value.converter.schema.registry.url": config.schema_registry_url or "http://localhost:8081",
            }
        }
        
        if config.table_include_list:
            kafka_config["config"]["table.include.list"] = ",".join(config.table_include_list)
        if config.table_exclude_list:
            kafka_config["config"]["table.exclude.list"] = ",".join(config.table_exclude_list)
        if config.column_include_list:
            kafka_config["config"]["column.include.list"] = ",".join(config.column_include_list)
        if config.column_exclude_list:
            kafka_config["config"]["column.exclude.list"] = ",".join(config.column_exclude_list)
        if config.transforms:
            for i, (transform_name, transform_config) in enumerate(config.transforms.items()):
                for key, value in transform_config.items():
                    kafka_config["config"][f"transforms.{transform_name}.{key}"] = value
        
        return kafka_config
    
    def create_connector(self, connector: models.CdcConnector) -> Dict[str, Any]:
        """Create a new CDC connector in Kafka Connect."""
        config = self.create_debezium_config(connector)
        kafka_config = self._config_to_kafka_connect(config)
        
        url = f"{self.kafka_connect_url}/connectors"
        response = self.session.post(url, json=kafka_config, timeout=30)
        
        if response.status_code in (200, 201):
            return {"status": "success", "message": "Connector created", "data": response.json()}
        else:
            error_msg = f"Failed to create connector: {response.status_code} - {response.text}"
            logger.error(error_msg)
            return {"status": "error", "message": error_msg}
    
    def get_connector_status(self, connector_name: str) -> Dict[str, Any]:
        """Get the status of a connector from Kafka Connect."""
        url = f"{self.kafka_connect_url}/connectors/{connector_name}/status"
        try:
            response = self.session.get(url, timeout=10)
            if response.status_code == 200:
                return {"status": "success", "data": response.json()}
            elif response.status_code == 404:
                return {"status": "not_found", "message": "Connector not found"}
            else:
                return {"status": "error", "message": f"Status check failed: {response.status_code}"}
        except Exception as e:
            return {"status": "error", "message": str(e)}
    
    def start_connector(self, connector_name: str) -> Dict[str, Any]:
        """Start (resume) a paused connector."""
        url = f"{self.kafka_connect_url}/connectors/{connector_name}/resume"
        response = self.session.put(url, timeout=10)
        return self._handle_response(response, "Connector started")
    
    def pause_connector(self, connector_name: str) -> Dict[str, Any]:
        """Pause a running connector."""
        url = f"{self.kafka_connect_url}/connectors/{connector_name}/pause"
        response = self.session.put(url, timeout=10)
        return self._handle_response(response, "Connector paused")
    
    def stop_connector(self, connector_name: str) -> Dict[str, Any]:
        """Stop and delete a connector."""
        url = f"{self.kafka_connect_url}/connectors/{connector_name}"
        response = self.session.delete(url, timeout=10)
        if response.status_code in (204, 404):
            return {"status": "success", "message": "Connector stopped"}
        return {"status": "error", "message": f"Failed to stop: {response.status_code} - {response.text}"}
    
    def restart_connector(self, connector_name: str) -> Dict[str, Any]:
        """Restart a connector (stop + start)."""
        self.stop_connector(connector_name)
        time.sleep(2)
        return self.start_connector(connector_name)
    
    def list_connectors(self) -> Dict[str, Any]:
        """List all connectors in Kafka Connect."""
        url = f"{self.kafka_connect_url}/connectors"
        response = self.session.get(url, timeout=10)
        if response.status_code == 200:
            return {"status": "success", "data": response.json()}
        return {"status": "error", "message": f"Failed to list: {response.status_code}"}
    
    def get_connector_config(self, connector_name: str) -> Dict[str, Any]:
        """Get the configuration of a connector."""
        url = f"{self.kafka_connect_url}/connectors/{connector_name}/config"
        response = self.session.get(url, timeout=10)
        if response.status_code == 200:
            return {"status": "success", "data": response.json()}
        return {"status": "error", "message": f"Failed to get config: {response.status_code}"}
    
    def _handle_response(self, response: requests.Response, success_msg: str) -> Dict[str, Any]:
        if response.status_code in (200, 202, 204):
            return {"status": "success", "message": success_msg}
        return {"status": "error", "message": f"Failed: {response.status_code} - {response.text}"}
    
    def sync_connector_status(self, db: Session, connector: models.CdcConnector) -> bool:
        """Sync connector status from Kafka Connect to database."""
        result = self.get_connector_status(connector.name)
        if result["status"] == "success":
            kc_status = result["data"]
            connector_status = kc_status.get("connector", {}).get("state", "UNKNOWN")
            tasks = kc_status.get("tasks", [])
            
            if connector_status == "RUNNING" and all(t.get("state") == "RUNNING" for t in tasks):
                connector.status = CdcConnectorStatus.RUNNING.value
            elif connector_status == "PAUSED":
                connector.status = CdcConnectorStatus.PAUSED.value
            elif connector_status == "FAILED" or any(t.get("state") == "FAILED" for t in tasks):
                connector.status = CdcConnectorStatus.ERROR.value
                # Capture error
                for task in tasks:
                    if task.get("state") == "FAILED":
                        connector.last_error = task.get("trace", "Unknown error")
                        break
            elif connector_status == "STOPPED":
                connector.status = CdcConnectorStatus.STOPPED.value
            
            db.commit()
            return True
        return False
    
    def get_topic_offsets(self, connector_name: str) -> Dict[str, Any]:
        """Get current offsets for connector topics."""
        url = f"{self.kafka_connect_url}/connectors/{connector_name}/offsets"
        response = self.session.get(url, timeout=10)
        if response.status_code == 200:
            return {"status": "success", "data": response.json()}
        return {"status": "error", "message": f"Failed to get offsets: {response.status_code}"}


class CdcManager:
    """High-level CDC management service coordinating connectors and database state."""
    
    def __init__(self, kafka_connect_url: str = "http://localhost:8083"):
        self.cdc_service = CdcService(kafka_connect_url)
    
    def create_cdc_connector(
        self,
        db: Session,
        tenant_id: int,
        name: str,
        source_connection_id: int,
        target_connection_id: Optional[int] = None,
        connector_type: str = "debezium",
        config_overrides: Optional[Dict] = None,
    ) -> models.CdcConnector:
        """Create a new CDC connector configuration."""
        connector = models.CdcConnector(
            tenant_id=tenant_id,
            name=name,
            source_connection_id=source_connection_id,
            target_connection_id=target_connection_id,
            connector_type=connector_type,
            status=CdcConnectorStatus.CREATED.value,
        )
        
        if config_overrides:
            for key, value in config_overrides.items():
                if hasattr(connector, key):
                    setattr(connector, key, value)
        
        db.add(connector)
        db.commit()
        db.refresh(connector)
        return connector
    
    def deploy_connector(self, db: Session, connector_id: int) -> Dict[str, Any]:
        """Deploy a CDC connector to Kafka Connect."""
        connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()
        if not connector:
            return {"status": "error", "message": "Connector not found"}
        
        result = self.cdc_service.create_connector(connector)
        
        if result["status"] == "success":
            connector.status = CdcConnectorStatus.RUNNING.value
            connector.started_at = datetime.utcnow()
            db.commit()
        
        return result
    
    def pause_connector(self, db: Session, connector_id: int) -> Dict[str, Any]:
        """Pause a CDC connector."""
        connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()
        if not connector:
            return {"status": "error", "message": "Connector not found"}
        
        result = self.cdc_service.pause_connector(connector.name)
        
        if result["status"] == "success":
            connector.status = CdcConnectorStatus.PAUSED.value
            db.commit()
        
        return result
    
    def resume_connector(self, db: Session, connector_id: int) -> Dict[str, Any]:
        """Resume a paused CDC connector."""
        connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()
        if not connector:
            return {"status": "error", "message": "Connector not found"}
        
        result = self.cdc_service.start_connector(connector.name)
        
        if result["status"] == "success":
            connector.status = CdcConnectorStatus.RUNNING.value
            db.commit()
        
        return result
    
    def stop_connector(self, db: Session, connector_id: int) -> Dict[str, Any]:
        """Stop and delete a CDC connector."""
        connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()
        if not connector:
            return {"status": "error", "message": "Connector not found"}
        
        result = self.cdc_service.stop_connector(connector.name)
        
        if result["status"] == "success":
            connector.status = CdcConnectorStatus.STOPPED.value
            connector.stopped_at = datetime.utcnow()
            db.commit()
        
        return result
    
    def get_connector_status(self, db: Session, connector_id: int) -> Dict[str, Any]:
        """Get connector status from Kafka Connect and sync to database."""
        connector = db.query(models.CdcConnector).filter(models.CdcConnector.id == connector_id).first()
        if not connector:
            return {"status": "error", "message": "Connector not found"}
        
        result = self.cdc_service.get_connector_status(connector.name)
        
        if result["status"] == "success":
            self.cdc_service.sync_connector_status(db, connector)
            db.refresh(connector)
            return {"status": "success", "data": {
                "connector_id": connector.id,
                "name": connector.name,
                "status": connector.status,
                "kafka_connect_status": result["data"],
                "last_error": connector.last_error,
                "events_processed": connector.events_processed,
                "started_at": connector.started_at,
                "stopped_at": connector.stopped_at,
            }}
        
        return result
    
    def list_tenant_connectors(self, db: Session, tenant_id: int) -> List[models.CdcConnector]:
        """List all CDC connectors for a tenant."""
        return db.query(models.CdcConnector).filter(
            models.CdcConnector.tenant_id == tenant_id,
            models.CdcConnector.status != CdcConnectorStatus.STOPPED.value
        ).all()
    
    def sync_all_connectors(self, db: Session, tenant_id: int) -> Dict[str, Any]:
        """Sync status of all connectors for a tenant."""
        connectors = self.list_tenant_connectors(db, tenant_id)
        results = []
        for connector in connectors:
            self.cdc_service.sync_connector_status(db, connector)
            results.append({
                "id": connector.id,
                "name": connector.name,
                "status": connector.status,
            })
        return {"status": "success", "synced": len(results), "connectors": results}


def get_cdc_manager() -> CdcManager:
    """Get CDC manager instance."""
    import os
    kafka_connect_url = os.getenv("KAFKA_CONNECT_URL", "http://localhost:8083")
    return CdcManager(kafka_connect_url)