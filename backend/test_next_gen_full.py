"""
Unit Tests for Phase 17 (Streaming & Lakehouse) and Phase 18 (FinOps & ML Anomaly Engine)
"""

import pytest
from app.services.streaming_monitor import streaming_monitor
from app.services.lakehouse_inspector import lakehouse_inspector
ai_quality_guard = pytest.importorskip("app.services.ai_quality_guard").ai_quality_guard
from app.services.dbt_sync_service import dbt_sync_service
from app.services.finops_service import finops_service
from app.services.ml_anomaly_service import ml_anomaly_service
from app.services.pii_discovery_service import pii_discovery_service


def test_streaming_quality_monitor():
    messages = [
        {"user_id": 1, "action": "click", "timestamp": "2026-07-23T12:00:00Z"},
        {"user_id": 2, "action": None, "timestamp": "2026-07-23T12:00:01Z"}
    ]
    res = streaming_monitor.evaluate_stream_window("user_events", messages)
    assert res["total_events"] == 2
    assert res["status"] in ["HEALTHY", "ALERT"]


def test_lakehouse_inspector():
    res = lakehouse_inspector.inspect_table_format("iceberg_orders", "iceberg", data_files_count=200, total_size_mb=500.0)
    assert res["format"] == "iceberg"
    assert res["compaction_status"] == "NEEDS_OPTIMIZE"


def test_ai_vector_quality_guard():
    base_vec = [1.0, 0.0, 0.0]
    test_vecs = [[0.99, 0.01, 0.0], [0.95, 0.05, 0.0]]
    res = ai_quality_guard.evaluate_vector_drift("user_embeddings", base_vec, test_vecs)
    assert res["status"] == "HEALTHY"
    assert res["avg_similarity"] > 0.90


def test_dbt_sync_service():
    manifest = {
        "metadata": {"project_name": "analytics"},
        "nodes": {
            "model.analytics.dim_users": {"resource_type": "model", "name": "dim_users", "schema": "analytics"},
            "test.analytics.not_null": {"resource_type": "test", "name": "not_null"}
        }
    }
    res = dbt_sync_service.parse_manifest(manifest)
    assert res["models_imported"] == 1
    assert res["tests_imported"] == 1


def test_finops_spend_analytics():
    logs = [
        {"duration_sec": 12.5, "bytes_scanned": 5 * (1024 ** 3)},
        {"duration_sec": 120.0, "bytes_scanned": 50 * (1024 ** 3)}
    ]
    res = finops_service.analyze_warehouse_spend("snowflake_prod", logs)
    assert res["total_queries_analyzed"] == 2
    assert res["expensive_queries_count"] == 1


def test_ml_anomaly_detection():
    history = [100.0, 102.0, 98.0, 101.0, 99.0, 100.0]
    res = ml_anomaly_service.detect_metric_anomaly("row_count", history, current_value=250.0)
    assert res["is_anomaly"] is True
    assert res["status"] == "ANOMALY_DETECTED"


def test_pii_discovery_service():
    cols = [
        {"name": "user_id", "type": "INTEGER"},
        {"name": "user_email", "type": "VARCHAR"},
        {"name": "ssn_number", "type": "VARCHAR"}
    ]
    res = pii_discovery_service.scan_columns_for_pii("users", cols)
    assert res["pii_columns_count"] == 2
    assert len(res["suggested_masking_ddl"]) == 2
