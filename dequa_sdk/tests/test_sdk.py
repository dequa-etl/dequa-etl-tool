"""
Dequa SDK — Automated Unit & Integration Tests
"""

import pytest
import pandas as pd
from dequa_sdk import validate, ValidationReport, QuarantineRouter
from dequa_sdk.integrations.dbt import DbtManifestParser
from dequa_sdk.integrations.airflow import DequaCheckOperator


@pytest.fixture
def sample_sales_df():
    return pd.DataFrame({
        "order_id": [101, 102, 103, 104, 105],
        "customer_id": [1, 2, None, 4, 5],
        "amount": [150.00, 299.99, -5.00, 450.00, 12000.00],
        "email": ["alice@dequa.io", "bob@dequa.io", "charlie", "david@dequa.io", "eva@dequa.io"],
        "status": ["COMPLETED", "COMPLETED", "FAILED", "COMPLETED", "PENDING"]
    })


def test_basic_validation_pass():
    df = pd.DataFrame({
        "id": [1, 2, 3],
        "val": [10.0, 20.0, 30.0],
        "code": ["A1", "A2", "A3"]
    })
    report = validate(
        df=df,
        rules=["not_null(id)", "min_value(val, 0)", "unique(id)", "regex(code, ^A)"],
        dataset_name="clean_dataset"
    )
    assert report.is_success is True
    assert report.pass_rate == 100.0
    assert len(report.passed_rules) == 4
    assert len(report.failed_rules) == 0
    assert len(report.quarantine_indices) == 0


def test_validation_anomalies_detected(sample_sales_df):
    report = validate(
        df=sample_sales_df,
        rules=[
            "not_null(customer_id)",
            "min_value(amount, 0)",
            "max_value(amount, 5000)",
            "regex(email, @dequa\\.io$)"
        ],
        dataset_name="orders_anomaly_test"
    )
    assert report.is_success is False
    assert len(report.failed_rules) == 4  # null customer_id, -5.00 min, 12000 max, charlie invalid email
    assert 2 in report.quarantine_indices  # row 2 has null customer_id, negative amount, bad email
    assert 4 in report.quarantine_indices  # row 4 has 12000.00 amount > 5000


def test_quarantine_router(sample_sales_df):
    report = validate(
        df=sample_sales_df,
        rules=["not_null(customer_id)", "min_value(amount, 0)"]
    )
    clean_df, quarantine_df = QuarantineRouter.route(sample_sales_df, report)

    assert len(clean_df) == 4
    assert len(quarantine_df) == 1
    assert quarantine_df.iloc[0]["order_id"] == 103


def test_on_failure_raise(sample_sales_df):
    with pytest.raises(ValueError, match="Dequa Validation Failed"):
        validate(
            df=sample_sales_df,
            rules=["not_null(customer_id)"],
            on_failure="raise"
        )


def test_dbt_manifest_parser(tmp_path):
    manifest_file = tmp_path / "manifest.json"
    manifest_data = {
        "nodes": {
            "model.ecommerce.orders": {
                "resource_type": "model",
                "name": "orders",
                "schema": "analytics",
                "database": "prod_dw",
                "columns": {"order_id": {}, "amount": {}, "created_at": {}},
                "meta": {"primary_key": ["order_id"]},
                "tags": ["finance", "daily"]
            }
        }
    }
    import json
    manifest_file.write_text(json.dumps(manifest_data))

    parser = DbtManifestParser(manifest_path=str(manifest_file))
    models = parser.extract_models()
    assert len(models) == 1
    assert models[0]["model_name"] == "orders"
    assert models[0]["primary_keys"] == ["order_id"]

    config = parser.generate_pipeline_config("orders", source_conn_id=1, target_conn_id=2)
    assert config is not None
    assert config["name"] == "dbt Reconciliation: orders"
    assert config["key_columns"] == ["order_id"]
    assert "finance" in config["tags"]


def test_airflow_operator_instantiation():
    op = DequaCheckOperator(
        task_id="test_dequa_task",
        pipeline_id=42,
        fail_on_mismatch=True,
        dequa_url="http://localhost:8000"
    )
    assert op.pipeline_id == 42
    assert op.fail_on_mismatch is True
