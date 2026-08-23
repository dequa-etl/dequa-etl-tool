"""
Unit Tests for Phase 15 Dequa Python SDK & Quarantine Router
"""

import pandas as pd
import pytest
from dequa_sdk import validate, QuarantineRouter, Client


def test_sdk_validate_pandas_pass():
    df = pd.DataFrame({
        "id": [1, 2, 3, 4],
        "amount": [10.5, 20.0, 50.0, 100.0],
        "email": ["a@test.com", "b@test.com", "c@test.com", "d@test.com"]
    })

    rules = [
        "not_null(id)",
        "min_value(amount, 0)",
        "unique(id)"
    ]

    report = validate(df, rules, dataset_name="orders_pass")
    assert report.is_success is True
    assert report.pass_rate == 100.0
    assert len(report.failed_rules) == 0


def test_sdk_validate_and_quarantine():
    df = pd.DataFrame({
        "id": [1, 2, 2, 4],  # duplicate id 2
        "amount": [10.5, -5.0, 50.0, 100.0],  # negative amount -5.0
        "email": ["a@test.com", None, "c@test.com", "d@test.com"]  # null email
    })

    rules = [
        "not_null(email)",
        "min_value(amount, 0)",
        "unique(id)"
    ]

    report = validate(df, rules, dataset_name="orders_fail")
    assert report.is_success is False
    assert len(report.failed_rules) == 3

    # Test Quarantine Router
    # Row 1 fails not_null + min_value; rows 1 & 2 fail unique (keep=False).
    # Rows 0 and 3 violate no rules and stay clean.
    clean_df, quarantine_df = QuarantineRouter.route(df, report)
    assert len(clean_df) == 2
    assert len(quarantine_df) == 2
    assert set(quarantine_df.index) == {1, 2}


def test_sdk_client_offline_mode():
    client = Client(offline_mode=True)
    res = client.sync_validation_report("pipe_1", {"status": "PASS"})
    assert res is True
