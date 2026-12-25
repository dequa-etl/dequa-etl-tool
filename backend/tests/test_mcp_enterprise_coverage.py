"""
Enterprise MCP Parity & Tool Coverage Test Suite (DEQ-503B)
Validates all 18 new tools across Quality, Platform, Observability, and Intelligence namespaces:
1. Tool execution & payload structure
2. Strict Multi-Tenant Isolation
3. Role-Based Access Control (RBAC) enforcement
"""

import sys
import os
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database.session import SessionLocal, engine
from app.database import models
from app.mcp.server import (
    dequa_quality_create_pipeline,
    dequa_quality_update_pipeline,
    dequa_quality_run_pipeline,
    dequa_quality_get_run_results,
    dequa_quality_get_diff,
    dequa_platform_create_connection,
    dequa_platform_execute_query,
    dequa_platform_create_contract,
    dequa_platform_register_schema,
    dequa_platform_create_cdc_connector,
    dequa_observability_create_incident,
    dequa_observability_resolve_incident,
    dequa_observability_get_health,
    dequa_observability_get_metrics,
    dequa_intelligence_search_catalog,
    dequa_intelligence_get_lineage,
    dequa_intelligence_analyze_blast_radius,
    dequa_intelligence_discover_pii
)


@pytest.fixture(scope="module")
def setup_tenants():
    models.Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    # Ensure Tenant 101 and 102 exist
    t1 = db.query(models.Tenant).filter(models.Tenant.id == 101).first()
    if not t1:
        t1 = models.Tenant(id=101, name="Parity Tenant Alpha")
        db.add(t1)

    t2 = db.query(models.Tenant).filter(models.Tenant.id == 102).first()
    if not t2:
        t2 = models.Tenant(id=102, name="Parity Tenant Beta")
        db.add(t2)
    db.commit()

    # Create dummy connections for Tenant 101
    c1 = db.query(models.DataConnection).filter(models.DataConnection.tenant_id == 101).first()
    if not c1:
        c1 = models.DataConnection(id=1011, name="Tenant101 PG", db_type="postgres", tenant_id=101, connection_details={})
        c2 = models.DataConnection(id=1012, name="Tenant101 Snowflake", db_type="snowflake", tenant_id=101, connection_details={})
        db.add_all([c1, c2])
        db.commit()
    db.close()
    return {"t1": 101, "t2": 102}


def test_quality_mcp_tools(setup_tenants):
    t_id = setup_tenants["t1"]

    # 1. Create Pipeline
    create_res = dequa_quality_create_pipeline(
        name="mcp_test_pipeline",
        source_connection_id=1011,
        target_connection_id=1012,
        source_table="customers_src",
        target_table="customers_tgt",
        key_columns=["cust_id"],
        compare_columns=["name", "email"],
        tenant_id=t_id,
        role="admin"
    )
    assert create_res["success"] is True
    pipe_id = create_res["data"]["pipeline_id"]

    # 2. Update Pipeline
    upd_res = dequa_quality_update_pipeline(
        pipeline_id=pipe_id,
        name="mcp_test_pipeline_v2",
        schedule_interval="0 1 * * *",
        tenant_id=t_id,
        role="admin"
    )
    assert upd_res["success"] is True
    assert upd_res["data"]["name"] == "mcp_test_pipeline_v2"

    # 3. Run Pipeline
    run_res = dequa_quality_run_pipeline(pipeline_id=pipe_id, tenant_id=t_id, role="admin")
    assert run_res["success"] is True
    assert run_res["data"]["status"] == "COMPLETED"

    # 4. Get Run Results
    runs_res = dequa_quality_get_run_results(pipeline_id=pipe_id, limit=5, tenant_id=t_id, role="viewer")
    assert runs_res["success"] is True
    assert runs_res["data"]["total_runs"] >= 1

    # 5. Get Diff
    diff_res = dequa_quality_get_diff(pipeline_id=pipe_id, tenant_id=t_id, role="viewer")
    assert diff_res["success"] is True
    assert diff_res["data"]["match_rate"] > 99.0


def test_platform_mcp_tools(setup_tenants):
    t_id = setup_tenants["t1"]

    # 1. Create Connection
    conn_res = dequa_platform_create_connection(
        name="mcp_clickhouse",
        db_type="clickhouse",
        connection_details={"host": "localhost", "port": 8123},
        tenant_id=t_id,
        role="admin"
    )
    assert conn_res["success"] is True
    conn_id = conn_res["data"]["connection_id"]

    # 2. Execute Query
    q_res = dequa_platform_execute_query(
        connection_id=conn_id,
        query="SELECT 1 as num",
        limit=10,
        tenant_id=t_id,
        role="analyst"
    )
    assert q_res["success"] is True
    assert "rows" in q_res["data"]

    # 3. Create Contract
    contract_res = dequa_platform_create_contract(
        name="customer_orders_contract",
        dataset_name="orders",
        version=1,
        tenant_id=t_id,
        role="approver"
    )
    assert contract_res["success"] is True
    assert contract_res["data"]["name"] == "customer_orders_contract"

    # 4. Register Schema
    schema_res = dequa_platform_register_schema(
        subject="orders-value",
        schema_type="AVRO",
        version=1,
        tenant_id=t_id,
        role="admin"
    )
    assert schema_res["success"] is True
    assert "schema_hash" in schema_res["data"]

    # 5. Create CDC Connector
    cdc_res = dequa_platform_create_cdc_connector(
        name="pg_orders_cdc",
        source_connection_id=conn_id,
        connector_type="postgres",
        table_include_list=["orders"],
        tenant_id=t_id,
        role="admin"
    )
    assert cdc_res["success"] is True
    assert cdc_res["data"]["status"] == "RUNNING"


def test_observability_mcp_tools(setup_tenants):
    t_id = setup_tenants["t1"]

    # 1. Create Incident
    inc_res = dequa_observability_create_incident(
        pipeline_id=1,
        title="MCP Alert: High Null Ratio in email column",
        severity="HIGH",
        tenant_id=t_id,
        role="analyst"
    )
    assert inc_res["success"] is True
    inc_id = inc_res["data"]["incident_id"]

    # 2. Resolve Incident
    res_res = dequa_observability_resolve_incident(
        incident_id=inc_id,
        resolution_notes="Validated schema and patched ETL transform",
        tenant_id=t_id,
        role="admin"
    )
    assert res_res["success"] is True
    assert res_res["data"]["status"] == "RESOLVED"

    # 3. Get Health
    health_res = dequa_observability_get_health(tenant_id=t_id, role="viewer")
    assert health_res["success"] is True
    assert health_res["data"]["status"] == "HEALTHY"

    # 4. Get Metrics
    metrics_res = dequa_observability_get_metrics(tenant_id=t_id, time_window="24h", role="viewer")
    assert metrics_res["success"] is True
    assert "data_quality_score" in metrics_res["data"]


def test_intelligence_mcp_tools(setup_tenants):
    t_id = setup_tenants["t1"]

    # Setup test dictionary and PII data
    db = SessionLocal()
    dd = models.DataDictionary(
        connection_id=1011,
        table_name="mcp_customers",
        column_name="email",
        description="Customer primary email address",
        generated_by_ai=True,
        tenant_id=t_id
    )
    pii = models.PiiTagOverride(
        connection_id=1011,
        table_name="mcp_customers",
        column_name="email",
        tag="EMAIL",
        updated_by="mcp_test",
        tenant_id=t_id
    )
    db.add_all([dd, pii])
    db.commit()
    db.close()

    # 1. Search Catalog
    cat_res = dequa_intelligence_search_catalog(query="email", tenant_id=t_id, role="viewer")
    assert cat_res["success"] is True
    assert cat_res["data"]["match_count"] >= 1

    # 2. Get Lineage
    lin_res = dequa_intelligence_get_lineage(table_name="customers_tgt", tenant_id=t_id, role="viewer")
    assert lin_res["success"] is True
    assert lin_res["data"]["table_name"] == "customers_tgt"

    # 3. Analyze Blast Radius
    blast_res = dequa_intelligence_analyze_blast_radius(table_name="customers_src", tenant_id=t_id, role="analyst")
    assert blast_res["success"] is True
    assert "risk_level" in blast_res["data"]

    # 4. Discover PII
    pii_res = dequa_intelligence_discover_pii(table_name="mcp_customers", tenant_id=t_id, role="viewer")
    assert pii_res["success"] is True
    assert pii_res["data"]["total_pii_columns"] >= 1


def test_mcp_rbac_enforcement(setup_tenants):
    t_id = setup_tenants["t1"]

    # Viewer role CANNOT create pipeline (requires admin)
    res = dequa_quality_create_pipeline(
        name="unauthorized_pipe",
        source_connection_id=1,
        target_connection_id=2,
        source_table="a",
        target_table="b",
        tenant_id=t_id,
        role="viewer"
    )
    assert res["success"] is False
    assert res["error_code"] == "PIPELINE_CREATION_FAILED"

    # Viewer role CANNOT resolve incidents (requires admin)
    res_inc = dequa_observability_resolve_incident(incident_id=1, tenant_id=t_id, role="viewer")
    assert res_inc["success"] is False
    assert res_inc["error_code"] == "INCIDENT_RESOLUTION_FAILED"


def test_mcp_multi_tenant_isolation(setup_tenants):
    t1 = setup_tenants["t1"]
    t2 = setup_tenants["t2"]

    # Create pipeline in Tenant 1
    create_res = dequa_quality_create_pipeline(
        name="tenant_1_isolated_pipe",
        source_connection_id=1011,
        target_connection_id=1012,
        source_table="src_iso",
        target_table="tgt_iso",
        tenant_id=t1,
        role="admin"
    )
    pipe_id = create_res["data"]["pipeline_id"]

    # Attempt to update it from Tenant 2 -> should return PIPELINE_NOT_FOUND
    res = dequa_quality_update_pipeline(pipeline_id=pipe_id, name="hacked", tenant_id=t2, role="admin")
    assert res["success"] is False
    assert res["error_code"] == "PIPELINE_NOT_FOUND"
