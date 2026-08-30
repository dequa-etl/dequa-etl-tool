"""
Tests for new CDC, Schema Registry, Data Contracts, Reverse ETL, and Orchestration services.
"""

import pytest
import json
from unittest.mock import Mock, patch, MagicMock
from datetime import datetime

from app.services.cdc_service import (
    CdcService, CdcManager, CdcConnectorStatus, CdcConnectorType, DebeziumConnectorConfig
)
from app.services.schema_registry_service import (
    SchemaRegistryService, SchemaType, CompatibilityLevel, SchemaValidationResult, CompatibilityResult
)
from app.services.data_contract_service import (
    DataContractService, ContractStatus, BreakingChangePolicy, ContractValidationResult
)
from app.services.reverse_etl_service import (
    ReverseEtlService, DestinationType, SyncMode, SyncStatus, SyncResult
)
from app.services.orchestration_service import (
    OrchestrationEngine, OrchestrationManager, WorkflowDefinition, WorkflowNode, NodeType, NodeStatus, RunStatus
)
from app.services.contract_service import DataContractEngine


class TestCdcService:
    """Tests for CDC Service"""
    
    def test_debezium_config_creation(self):
        """Test creating Debezium connector config from model"""
        config = DebeziumConnectorConfig(
            name="test-connector",
            connector_class="io.debezium.connector.postgresql.PostgresConnector",
            database_hostname="localhost",
            database_port=5432,
            database_user="test",
            database_password="pass",
            database_name="testdb",
            database_server_name="test_server",
            table_include_list=["public.users", "public.orders"],
        )
        
        assert config.name == "test-connector"
        assert config.database_hostname == "localhost"
        assert config.table_include_list == ["public.users", "public.orders"]
    
    def test_cdc_manager_initialization(self):
        """Test CDC manager initialization"""
        manager = CdcManager("http://localhost:8083")
        assert manager.cdc_service is not None
        assert manager.cdc_service.kafka_connect_url == "http://localhost:8083"


class TestSchemaRegistryService:
    """Tests for Schema Registry Service"""
    
    def setup_method(self):
        self.service = SchemaRegistryService()
    
    def test_avro_schema_validation_valid(self):
        """Test valid Avro schema validation"""
        schema = '{"type": "record", "name": "Test", "fields": [{"name": "id", "type": "int"}]}'
        result = self.service.validate_schema(SchemaType.AVRO, schema)
        
        assert result.is_valid is True
        assert len(result.errors) == 0
    
    def test_avro_schema_validation_invalid(self):
        """Test invalid Avro schema validation"""
        schema = '{"type": "record", "name": "Test"}'  # Missing fields
        result = self.service.validate_schema(SchemaType.AVRO, schema)
        
        assert result.is_valid is False
        assert len(result.errors) > 0
    
    def test_json_schema_validation_valid(self):
        """Test valid JSON Schema validation"""
        schema = '{"type": "object", "properties": {"id": {"type": "integer"}}}'
        result = self.service.validate_schema(SchemaType.JSON_SCHEMA, schema)
        
        assert result.is_valid is True
    
    def test_json_schema_validation_invalid(self):
        """Test invalid JSON Schema validation"""
        schema = '{"type": "object", "properties": {"id": {"type": "invalid_type"}}}'
        result = self.service.validate_schema(SchemaType.JSON_SCHEMA, schema)
        
        assert result.is_valid is False
    
    def test_protobuf_schema_validation(self):
        """Test Protobuf schema validation"""
        schema = 'syntax = "proto3"; message Test { int32 id = 1; }'
        result = self.service.validate_schema(SchemaType.PROTOBUF, schema)
        
        assert result.is_valid is True
    
    def test_avro_compatibility_check(self):
        """Test Avro schema compatibility checking"""
        old_schema = '{"type": "record", "name": "Test", "fields": [{"name": "id", "type": "int"}]}'
        new_schema = '{"type": "record", "name": "Test", "fields": [{"name": "id", "type": "int"}, {"name": "name", "type": "string", "default": ""}]}'
        
        result = self.service.check_compatibility(
            SchemaType.AVRO, new_schema, old_schema, CompatibilityLevel.BACKWARD
        )
        
        assert result.is_compatible is True
    
    def test_avro_incompatible_field_removal(self):
        """Test Avro compatibility fails on field removal"""
        old_schema = '{"type": "record", "name": "Test", "fields": [{"name": "id", "type": "int"}, {"name": "name", "type": "string"}]}'
        new_schema = '{"type": "record", "name": "Test", "fields": [{"name": "id", "type": "int"}]}'
        
        result = self.service.check_compatibility(
            SchemaType.AVRO, new_schema, old_schema, CompatibilityLevel.BACKWARD
        )
        
        assert result.is_compatible is False
        assert any(v["type"] == "FIELD_REMOVED" for v in result.violations)
    
    def test_schema_inference_avro(self):
        """Test Avro schema inference from sample data"""
        sample_data = [
            {"id": 1, "name": "test", "active": True},
            {"id": 2, "name": "test2", "active": False}
        ]
        
        schema = self.service.infer_schema_from_data(SchemaType.AVRO, sample_data)
        parsed = json.loads(schema)
        
        assert parsed["type"] == "record"
        assert len(parsed["fields"]) == 3
        field_names = {f["name"] for f in parsed["fields"]}
        assert field_names == {"id", "name", "active"}
    
    def test_schema_inference_json_schema(self):
        """Test JSON Schema inference from sample data"""
        sample_data = [{"id": 1, "value": 3.14}]
        
        schema = self.service.infer_schema_from_data(SchemaType.JSON_SCHEMA, sample_data)
        parsed = json.loads(schema)
        
        assert parsed["type"] == "object"
        assert "id" in parsed["properties"]
        assert "value" in parsed["properties"]


class TestDataContractService:
    """Tests for Data Contract Service"""
    
    def test_contract_engine_validation(self):
        """Test contract engine validation"""
        engine = DataContractEngine()
        
        # Valid contract
        result = engine.validate_contract(
            contract_data={"schema": [{"column": "id", "type": "int", "nullable": False}]},
            actual_columns=[{"name": "id", "type": "INTEGER", "nullable": False}],
            strict_mode=False
        )
        
        assert result["status"] == "PASS"
        assert result["is_valid"] is True
    
    def test_contract_engine_missing_column(self):
        """Test contract engine detects missing column"""
        engine = DataContractEngine()
        
        result = engine.validate_contract(
            contract_data={"schema": [{"column": "id", "type": "int", "nullable": False}]},
            actual_columns=[{"name": "name", "type": "VARCHAR", "nullable": True}],
            strict_mode=False
        )
        
        assert result["status"] == "FAIL"
        assert result["violations_count"] > 0
        assert result["violations"][0]["issue"] == "MISSING_COLUMN"
    
    def test_contract_engine_type_mismatch(self):
        """Test contract engine detects type mismatch"""
        engine = DataContractEngine()
        
        result = engine.validate_contract(
            contract_data={"schema": [{"column": "amount", "type": "decimal", "nullable": False}]},
            actual_columns=[{"name": "amount", "type": "VARCHAR", "nullable": False}],
            strict_mode=False
        )
        
        assert result["status"] == "FAIL"
        assert result["violations"][0]["issue"] == "TYPE_MISMATCH"
    
    def test_contract_engine_nullability_violation(self):
        """Test contract engine detects nullability violation"""
        engine = DataContractEngine()
        
        result = engine.validate_contract(
            contract_data={"schema": [{"column": "id", "type": "int", "nullable": False}]},
            actual_columns=[{"name": "id", "type": "INTEGER", "nullable": True}],
            strict_mode=False
        )
        
        assert result["status"] == "FAIL"
        assert result["violations"][0]["issue"] == "NULLABILITY_VIOLATION"
    
    def test_contract_engine_strict_mode(self):
        """Test contract engine strict mode flags extra columns"""
        engine = DataContractEngine()
        
        result = engine.validate_contract(
            contract_data={"schema": [{"column": "id", "type": "int"}]},
            actual_columns=[{"name": "id", "type": "INTEGER"}, {"name": "extra", "type": "VARCHAR"}],
            strict_mode=True
        )
        
        assert result["warnings_count"] > 0
        assert result["warnings"][0]["issue"] == "UNCONTRACTED_COLUMN"


class TestReverseEtlService:
    """Tests for Reverse ETL Service"""
    
    def setup_method(self):
        self.service = ReverseEtlService()
    
    def test_connector_registration(self):
        """Test all connectors are registered"""
        assert DestinationType.SALESFORCE in self.service.connectors
        assert DestinationType.HUBSPOT in self.service.connectors
        assert DestinationType.CUSTOM_API in self.service.connectors
        assert DestinationType.DATABASE in self.service.connectors
        assert DestinationType.S3 in self.service.connectors
    
    def test_get_connector(self):
        """Test getting connector by type"""
        connector = self.service.get_connector(DestinationType.SALESFORCE)
        assert connector is not None
    
    def test_test_salesforce_connection(self):
        """Test Salesforce connection test"""
        connector = self.service.get_connector(DestinationType.SALESFORCE)
        result = connector.test_connection({
            "instance_url": "https://test.salesforce.com",
            "access_token": "test_token"
        })
        
        # Should fail without real credentials, but structure should be correct
        assert "status" in result
    
    def test_test_custom_api_connection(self):
        """Test Custom API connection test"""
        connector = self.service.get_connector(DestinationType.CUSTOM_API)
        result = connector.test_connection({
            "url": "https://api.example.com/health",
            "method": "GET"
        })
        
        assert "status" in result


class TestOrchestrationService:
    """Tests for Orchestration Service"""
    
    def setup_method(self):
        self.engine = OrchestrationEngine()
    
    def test_workflow_parsing(self):
        """Test workflow YAML parsing"""
        yaml_def = """
name: test-workflow
version: 1
description: Test workflow
nodes:
  - id: node1
    name: First Node
    type: validation
    config:
      pipeline_id: 1
  - id: node2
    name: Second Node
    type: reverse_etl
    config:
      sync_id: 1
    dependencies: ["node1"]
"""
        definition = self.engine.parse_workflow(yaml_def)
        
        assert definition.name == "test-workflow"
        assert definition.version == 1
        assert len(definition.nodes) == 2
        assert definition.nodes[0].id == "node1"
        assert definition.nodes[1].id == "node2"
        assert definition.nodes[1].dependencies == ["node1"]
    
    def test_workflow_execution_order(self):
        """Test topological execution order"""
        yaml_def = """
name: test
nodes:
  - id: a
    name: A
    type: validation
    config: {}
  - id: b
    name: B
    type: validation
    config: {}
    dependencies: ["a"]
  - id: c
    name: C
    type: validation
    config: {}
    dependencies: ["a"]
  - id: d
    name: D
    type: validation
    config: {}
    dependencies: ["b", "c"]
"""
        definition = self.engine.parse_workflow(yaml_def)
        order = definition.get_execution_order()
        
        assert order[0] == ["a"]
        assert set(order[1]) == {"b", "c"}
        assert order[2] == ["d"]
    
    def test_workflow_cycle_detection(self):
        """Test cycle detection in workflow"""
        yaml_def = """
name: test
nodes:
  - id: a
    name: A
    type: validation
    config: {}
    dependencies: ["b"]
  - id: b
    name: B
    type: validation
    config: {}
    dependencies: ["a"]
"""
        definition = self.engine.parse_workflow(yaml_def)
        errors = definition.validate_dag()
        
        assert len(errors) > 0
        assert any("Cycle detected" in e for e in errors)
    
    def test_node_types(self):
        """Test all node types are available"""
        assert NodeType.VALIDATION
        assert NodeType.CDC_SYNC
        assert NodeType.REVERSE_ETL
        assert NodeType.DBT_RUN
        assert NodeType.SQL_SCRIPT
        assert NodeType.PYTHON_SCRIPT
        assert NodeType.HTTP_REQUEST
        assert NodeType.CONDITION
        assert NodeType.WAIT
    
    def test_param_resolution(self):
        """Test parameter resolution from DAG state"""
        dag_state = {
            "outputs": {
                "node1": {"records": 100, "last_id": 50}
            }
        }
        
        params = {
            "limit": "{{node1}}",
            "offset": "{{node1}}",
            "static": "value"
        }
        
        resolved = self.engine._resolve_params(params, dag_state)
        
        assert resolved["limit"] == {"records": 100, "last_id": 50}
        assert resolved["offset"] == {"records": 100, "last_id": 50}
        assert resolved["static"] == "value"


class TestContractServiceIntegration:
    """Integration tests for contract service with schema registry"""
    
    def test_schema_registry_integration(self):
        """Test schema registry integration with contracts"""
        schema_registry = SchemaRegistryService()
        contract_engine = DataContractEngine()
        
        # Create Avro schema
        avro_schema = {
            "type": "record",
            "name": "User",
            "namespace": "com.example",
            "fields": [
                {"name": "id", "type": "long"},
                {"name": "email", "type": "string"},
                {"name": "active", "type": "boolean", "default": True}
            ]
        }
        
        schema_json = json.dumps(avro_schema)
        
        # Validate schema
        validation = schema_registry.validate_schema(SchemaType.AVRO, schema_json)
        assert validation.is_valid
        
        # Create contract definition using schema - use types that match database types
        contract_def = {
            "schema": [
                {"column": "id", "type": "integer", "nullable": False},
                {"column": "email", "type": "string", "nullable": True},
                {"column": "active", "type": "boolean", "nullable": False}
            ]
        }
        
        # Validate against database columns
        result = contract_engine.validate_contract(
            contract_data=contract_def,
            actual_columns=[
                {"name": "id", "type": "BIGINT", "nullable": False},
                {"name": "email", "type": "VARCHAR", "nullable": True},
                {"name": "active", "type": "BOOLEAN", "nullable": False}
            ],
            strict_mode=False
        )
        
        assert result["status"] == "PASS"
        assert result["is_valid"] is True


if __name__ == "__main__":
    pytest.main([__file__, "-v"])