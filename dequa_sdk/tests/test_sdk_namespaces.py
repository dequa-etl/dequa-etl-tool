"""
Dequa SDK — Namespaces Unit & Parity Test Suite
"""

import pytest
import pandas as pd
from dequa_sdk import Client, validate, ValidationReport, QuarantineRouter


@pytest.fixture
def offline_client():
    return Client(offline_mode=True, api_key="test-key-123", tenant_id=42)


def test_client_initialization(offline_client):
    assert offline_client.api_key == "test-key-123"
    assert offline_client.tenant_id == 42
    assert offline_client.offline_mode is True
    assert offline_client.pipelines is not None
    assert offline_client.connections is not None
    assert offline_client.contracts is not None
    assert offline_client.catalog is not None
    assert offline_client.lineage is not None
    assert offline_client.incidents is not None
    assert offline_client.query is not None
    assert offline_client.trust is not None


def test_pipelines_namespace(offline_client):
    p = offline_client.pipelines.create(
        name="sales_validation",
        source_connection_id=1,
        target_connection_id=2,
        source_table="src_sales",
        target_table="tgt_sales",
        key_columns=["sale_id"],
        compare_columns=["amount", "status"],
        schedule_interval="0 * * * *"
    )
    assert p["name"] == "sales_validation"
    assert p["is_scheduled"] is True

    upd = offline_client.pipelines.update(pipeline_id=1, name="sales_validation_v2")
    assert upd["id"] == 1

    run = offline_client.pipelines.run(pipeline_id=1)
    assert run["pipeline_id"] == 1
    assert run["status"] == "COMPLETED"

    runs = offline_client.pipelines.get_runs(pipeline_id=1, limit=5)
    assert len(runs) >= 1

    diff = offline_client.pipelines.get_diff(source_table="src_sales", target_table="tgt_sales")
    assert diff["match_rate"] > 99.0


def test_connections_namespace(offline_client):
    conn = offline_client.connections.create(
        name="Prod Postgres",
        db_type="postgres",
        connection_details={"host": "localhost", "port": 5432}
    )
    assert conn["name"] == "Prod Postgres"
    assert conn["db_type"] == "postgres"

    conns = offline_client.connections.list()
    assert len(conns) >= 2

    t = offline_client.connections.test(connection_id=1)
    assert t["status"] == "SUCCESS"


def test_contracts_namespace(offline_client):
    contract = offline_client.contracts.create(
        name="orders_data_contract",
        dataset_name="orders",
        version=1,
        owner_team="Revenue Data Team"
    )
    assert contract["name"] == "orders_data_contract"
    assert contract["version"] == 1

    val = offline_client.contracts.validate_yaml("dataset: orders\nversion: 1\nowner: sales")
    assert val["valid"] is True

    schema = offline_client.contracts.register_schema(
        subject="orders-value",
        schema_type="AVRO",
        version=1
    )
    assert schema["subject"] == "orders-value"
    assert "schema_hash" in schema


def test_catalog_namespace(offline_client):
    results = offline_client.catalog.search("order")
    assert len(results) >= 1
    assert results[0]["table_name"] == "orders"

    pii = offline_client.catalog.discover_pii(table_name="customers")
    assert len(pii) >= 1
    assert pii[0]["pii_tag"] == "EMAIL"


def test_lineage_namespace(offline_client):
    lineage = offline_client.lineage.get("orders", depth=2)
    assert lineage["table_name"] == "orders"
    assert len(lineage["upstream_sources"]) > 0

    blast = offline_client.lineage.analyze_blast_radius("orders")
    assert blast["table_name"] == "orders"
    assert blast["risk_level"] in ["LOW", "MEDIUM", "CRITICAL"]


def test_incidents_namespace(offline_client):
    inc = offline_client.incidents.create(
        pipeline_id=10,
        title="Excessive NULL customer IDs detected",
        severity="HIGH"
    )
    assert inc["title"] == "Excessive NULL customer IDs detected"
    assert inc["status"] == "OPEN"

    inlist = offline_client.incidents.list()
    assert len(inlist) >= 1

    resolved = offline_client.incidents.resolve(incident_id=1, resolution_notes="Backfilled missing IDs from CRM")
    assert resolved["status"] == "RESOLVED"


def test_query_namespace(offline_client):
    df = offline_client.query.execute(connection_id=1, query="SELECT * FROM orders", as_dataframe=True)
    assert isinstance(df, pd.DataFrame)
    assert len(df) == 2
    assert "amount" in df.columns

    res_dict = offline_client.query.execute(connection_id=1, query="SELECT * FROM orders", as_dataframe=False)
    assert isinstance(res_dict, dict)
    assert "columns" in res_dict


def test_trust_namespace(offline_client):
    dqs = offline_client.trust.get_dqs(time_window="7d")
    assert dqs["data_quality_score"] > 90.0
    assert dqs["sla_compliance_percent"] > 95.0

    league = offline_client.trust.get_domain_league()
    assert len(league) >= 3
    assert league[0]["domain"] == "Core Banking"


def test_cdc_namespace(offline_client):
    assert offline_client.cdc is not None
    conn = offline_client.cdc.create(
        name="sales_cdc_stream",
        source_connection_id=1,
        table_include_list=["public.sales"]
    )
    assert conn["offline"] is True
    assert conn["data"]["name"] == "sales_cdc_stream"

    listing = offline_client.cdc.list()
    assert isinstance(listing, list)


def test_reverse_etl_namespace(offline_client):
    assert offline_client.reverse_etl is not None
    sync = offline_client.reverse_etl.create(
        name="hubspot_customer_sync",
        source_connection_id=1,
        source_query="SELECT * FROM customers WHERE is_active = true",
        destination_type="hubspot",
        destination_config={"portal_id": "12345"}
    )
    assert sync["offline"] is True
    assert sync["data"]["name"] == "hubspot_customer_sync"

    listing = offline_client.reverse_etl.list()
    assert isinstance(listing, list)


def test_ai_namespace(offline_client):
    assert offline_client.ai is not None
    profile = offline_client.ai.profile_table(connection_id=1, table_name="customers")
    assert profile["offline"] is True

    rules = offline_client.ai.suggest_rules(connection_id=1, table_name="customers")
    assert isinstance(rules, list)

    drift = offline_client.ai.detect_drift(1, "src_tbl", 2, "tgt_tbl")
    assert drift["offline"] is True

