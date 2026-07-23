import pytest
from app.services.bi_validation_service import compare_bi_datasets

def test_compare_bi_datasets_matching():
    wh_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
        {"date": "2026-07-21", "revenue": 12000, "orders": 120},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
        {"date": "2026-07-21", "revenue": 12000, "orders": 120},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
        {"name": "orders", "label": "Orders", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["status"] == "PASS"
    assert result["total_metrics"] == 2
    assert result["passed_metrics"] == 2
    assert result["failed_metrics"] == 0
    assert result["max_variance_percent"] == 0.0
    assert len(result["series_comparison"]) == 2

def test_compare_bi_datasets_discrepancy():
    wh_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
        {"date": "2026-07-21", "revenue": 10000, "orders": 100},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
        {"date": "2026-07-21", "revenue": 9000, "orders": 100}, # 10% discrepancy on date 2026-07-21
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["status"] in ["WARN", "FAIL"]
    assert result["max_variance_percent"] > 1.0
    assert result["series_comparison"][1]["has_mismatch"] is True
