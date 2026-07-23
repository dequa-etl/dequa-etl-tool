"""
Unit and Integration Tests for Phase 14 Data Contracts Engine and Endpoints
"""

import pytest
from app.services.contract_service import DataContractEngine


def test_contract_validation_pass():
    engine = DataContractEngine()
    contract = {
        "dataset": "dim_customers",
        "schema": [
            {"column": "customer_id", "type": "integer", "nullable": False, "primary_key": True},
            {"column": "email", "type": "string", "nullable": False},
            {"column": "created_at", "type": "timestamp", "nullable": True},
        ]
    }
    actual_columns = [
        {"name": "customer_id", "type": "INTEGER", "nullable": False, "primary_key": True},
        {"name": "email", "type": "VARCHAR(255)", "nullable": False, "primary_key": False},
        {"name": "created_at", "type": "TIMESTAMP", "nullable": True, "primary_key": False},
    ]

    result = engine.validate_contract(contract, actual_columns)
    assert result["status"] == "PASS"
    assert result["is_valid"] is True
    assert result["violations_count"] == 0


def test_contract_validation_missing_column():
    engine = DataContractEngine()
    contract = {
        "dataset": "dim_customers",
        "schema": [
            {"column": "customer_id", "type": "integer", "nullable": False},
            {"column": "missing_phone", "type": "string", "nullable": False},
        ]
    }
    actual_columns = [
        {"name": "customer_id", "type": "INTEGER", "nullable": False},
    ]

    result = engine.validate_contract(contract, actual_columns)
    assert result["status"] == "FAIL"
    assert result["is_valid"] is False
    assert result["violations_count"] == 1
    assert result["violations"][0]["issue"] == "MISSING_COLUMN"
    assert result["violations"][0]["column"] == "missing_phone"


def test_contract_validation_type_mismatch():
    engine = DataContractEngine()
    contract = {
        "dataset": "orders",
        "schema": [
            {"column": "amount", "type": "numeric", "nullable": False},
        ]
    }
    actual_columns = [
        {"name": "amount", "type": "VARCHAR", "nullable": False},
    ]

    result = engine.validate_contract(contract, actual_columns)
    assert result["status"] == "FAIL"
    assert result["violations_count"] == 1
    assert result["violations"][0]["issue"] == "TYPE_MISMATCH"


def test_contract_strict_mode_uncontracted_column():
    engine = DataContractEngine()
    contract = {
        "dataset": "orders",
        "schema": [
            {"column": "id", "type": "integer"},
        ]
    }
    actual_columns = [
        {"name": "id", "type": "INTEGER"},
        {"name": "extra_col", "type": "VARCHAR"},
    ]

    result = engine.validate_contract(contract, actual_columns, strict_mode=True)
    assert result["status"] == "PASS"
    assert result["warnings_count"] == 1
    assert result["warnings"][0]["issue"] == "UNCONTRACTED_COLUMN"
