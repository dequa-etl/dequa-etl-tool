import pytest
from app.services.bi_validation_service import compare_bi_datasets


# ─── Scenario 1: Perfect Match ───────────────────────────────────────────────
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


# ─── Scenario 2: Revenue Discrepancy (WARN / FAIL) ──────────────────────────
def test_compare_bi_datasets_discrepancy():
    wh_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
        {"date": "2026-07-21", "revenue": 10000, "orders": 100},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
        {"date": "2026-07-21", "revenue": 9000, "orders": 100},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["status"] in ["WARN", "FAIL"]
    assert result["max_variance_percent"] > 1.0
    assert result["series_comparison"][1]["has_mismatch"] is True


# ─── Scenario 3: Empty Datasets ─────────────────────────────────────────────
def test_compare_bi_datasets_empty():
    result = compare_bi_datasets([], [], [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ], dimension_cols=["date"])

    assert result["status"] == "PASS"
    assert result["total_metrics"] == 1
    assert result["passed_metrics"] == 1
    assert result["failed_metrics"] == 0
    assert result["max_variance_percent"] == 0.0
    assert result["kpis"][0]["warehouse_value"] == 0.0
    assert result["kpis"][0]["bi_value"] == 0.0
    assert result["kpis"][0]["variance_pct"] == 0.0
    assert len(result["series_comparison"]) == 0


# ─── Scenario 4: Zero Warehouse Value (division edge case) ──────────────────
def test_compare_bi_datasets_zero_wh_value():
    wh_data = [{"date": "2026-07-20", "revenue": 0}]
    bi_data = [{"date": "2026-07-20", "revenue": 500}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["kpis"][0]["variance_pct"] == 100.0
    assert result["kpis"][0]["status"] == "FAIL"
    assert result["series_comparison"][0]["has_mismatch"] is True


# ─── Scenario 5: Both Zero Values ────────────────────────────────────────────
def test_compare_bi_datasets_both_zero():
    wh_data = [{"date": "2026-07-20", "revenue": 0}]
    bi_data = [{"date": "2026-07-20", "revenue": 0}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["status"] == "PASS"
    assert result["kpis"][0]["variance_pct"] == 0.0
    assert result["series_comparison"][0]["has_mismatch"] is False


# ─── Scenario 6: WARN Status (variance within 2.5x tolerance) ────────────────
def test_compare_bi_datasets_warn_status():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10200}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["status"] == "WARN"
    assert result["kpis"][0]["status"] == "WARN"
    assert result["kpis"][0]["variance_pct"] == 2.0
    assert result["series_comparison"][0]["has_mismatch"] is True


# ─── Scenario 7: FAIL Status (variance > 2.5x tolerance) ────────────────────
def test_compare_bi_datasets_fail_status():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10500}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["status"] == "FAIL"
    assert result["kpis"][0]["status"] == "FAIL"
    assert result["kpis"][0]["variance_pct"] == 5.0


# ─── Scenario 8: Multiple Metrics Mixed Status ──────────────────────────────
def test_compare_bi_datasets_mixed_metrics():
    wh_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100, "active_users": 500},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10050, "orders": 100, "active_users": 510},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 0.5},
        {"name": "orders", "label": "Orders", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": 0.5},
        {"name": "active_users", "label": "Active Users", "warehouse_col": "active_users", "bi_col": "active_users", "tolerance_pct": 5.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["total_metrics"] == 3
    assert result["passed_metrics"] == 3
    assert result["failed_metrics"] == 0
    assert result["kpis"][0]["status"] == "PASS"  # revenue 0.5% == 0.5% tolerance (boundary PASS)
    assert result["kpis"][1]["status"] == "PASS"  # orders 0%
    assert result["kpis"][2]["status"] == "PASS"  # active_users 2% < 5% tolerance


# ─── Scenario 9: No Dimension Columns (aggregated-only comparison) ───────────
def test_compare_bi_datasets_no_dimensions():
    wh_data = [{"revenue": 50000, "orders": 500}]
    bi_data = [{"revenue": 49000, "orders": 500}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
        {"name": "orders", "label": "Orders", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=[])

    assert result["total_metrics"] == 2
    assert result["series_comparison"] == []
    assert result["kpis"][0]["status"] == "WARN"  # 2% > 1% tolerance but <= 2.5% → WARN
    assert result["kpis"][1]["status"] == "PASS"


# ─── Scenario 10: Missing Keys in BI Data (partial data) ────────────────────
def test_compare_bi_datasets_partial_bi_data():
    wh_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
        {"date": "2026-07-21", "revenue": 12000, "orders": 120},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10000, "orders": 100},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert len(result["series_comparison"]) == 2
    assert result["series_comparison"][0]["has_mismatch"] is False
    assert result["series_comparison"][1]["has_mismatch"] is True


# ─── Scenario 11: Missing Keys in Warehouse Data ────────────────────────────
def test_compare_bi_datasets_partial_wh_data():
    wh_data = [
        {"date": "2026-07-20", "revenue": 10000},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10000},
        {"date": "2026-07-21", "revenue": 12000},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert len(result["series_comparison"]) == 2
    assert result["series_comparison"][0]["has_mismatch"] is False
    assert result["series_comparison"][1]["has_mismatch"] is True


# ─── Scenario 12: Multi-Character Dimension Key (composite key) ─────────────
def test_compare_bi_datasets_composite_dimension():
    wh_data = [
        {"region": "US", "product": "A", "revenue": 5000},
        {"region": "EU", "product": "B", "revenue": 3000},
    ]
    bi_data = [
        {"region": "US", "product": "A", "revenue": 5000},
        {"region": "EU", "product": "B", "revenue": 3200},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["region", "product"])

    assert len(result["series_comparison"]) == 2
    eu_entry = next(s for s in result["series_comparison"] if "EU" in s["dimension_key"])
    us_entry = next(s for s in result["series_comparison"] if "US" in s["dimension_key"])
    assert eu_entry["has_mismatch"] is True   # EU revenue 3200 vs 3000 → 6.67% > 1%
    assert us_entry["has_mismatch"] is False  # US revenue 5000 == 5000


# ─── Scenario 13: Default Tolerance Fallback (no tolerance_pct in mapping) ───
def test_compare_bi_datasets_default_tolerance_fallback():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10100}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue"},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"], default_tolerance_pct=2.0)

    assert result["kpis"][0]["tolerance_pct"] == 2.0
    assert result["kpis"][0]["status"] == "PASS"  # 1% < 2% tolerance


# ─── Scenario 14: Default Tolerance Fallback Exceeded ────────────────────────
def test_compare_bi_datasets_default_tolerance_exceeded():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10300}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue"},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"], default_tolerance_pct=1.0)

    assert result["kpis"][0]["tolerance_pct"] == 1.0
    assert result["kpis"][0]["status"] == "FAIL"


# ─── Scenario 15: Negative Delta (BI < Warehouse) ───────────────────────────
def test_compare_bi_datasets_negative_delta():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 9000}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["kpis"][0]["delta"] == -1000.0
    assert result["kpis"][0]["variance_pct"] == 10.0
    assert result["series_comparison"][0]["revenue_delta"] == -1000.0


# ─── Scenario 16: Positive Delta (BI > Warehouse) ───────────────────────────
def test_compare_bi_datasets_positive_delta():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 11000}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["kpis"][0]["delta"] == 1000.0
    assert result["kpis"][0]["variance_pct"] == 10.0


# ─── Scenario 17: Summary Text Format ────────────────────────────────────────
def test_compare_bi_datasets_summary_text():
    wh_data = [
        {"date": "2026-07-20", "revenue": 10000},
        {"date": "2026-07-21", "revenue": 12000},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10000},
        {"date": "2026-07-21", "revenue": 12000},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert "Compared 1 metrics across 2 dimension slices" in result["summary"]
    assert "Passed: 1" in result["summary"]
    assert "Failed: 0" in result["summary"]


# ─── Scenario 18: No Dimension Cols → Aggregated Summary ────────────────────
def test_compare_bi_datasets_aggregated_summary():
    wh_data = [{"revenue": 10000}]
    bi_data = [{"revenue": 10000}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=[])

    assert "aggregated" in result["summary"]


# ─── Scenario 19: Dimension Value Missing in Both Sources ────────────────────
def test_compare_bi_datasets_missing_dimension_value():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10000}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["series_comparison"][0]["date"] == "2026-07-20"


# ─── Scenario 20: Series Diff Contains Correct Field Names ──────────────────
def test_compare_bi_datasets_series_field_names():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10100}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    entry = result["series_comparison"][0]
    assert "dimension_key" in entry
    assert "date" in entry
    assert "Revenue_wh" in entry
    assert "Revenue_bi" in entry
    assert "Revenue_delta" in entry
    assert "Revenue_variance_pct" in entry
    assert "revenue_wh" in entry
    assert "revenue_bi" in entry
    assert "revenue_delta" in entry
    assert "revenue_variance_pct" in entry
    assert "has_mismatch" in entry


# ─── Scenario 21: NULL / None Values in Data ────────────────────────────────
def test_compare_bi_datasets_null_values():
    wh_data = [{"date": "2026-07-20", "revenue": None, "orders": 100}]
    bi_data = [{"date": "2026-07-20", "revenue": 5000, "orders": None}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
        {"name": "orders", "label": "Orders", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["kpis"][0]["warehouse_value"] == 0.0
    assert result["kpis"][0]["bi_value"] == 5000.0
    assert result["kpis"][0]["variance_pct"] == 100.0
    assert result["kpis"][1]["warehouse_value"] == 100.0
    assert result["kpis"][1]["bi_value"] == 0.0


# ─── Scenario 22: Tolerance Edge Case (exactly at tolerance) ─────────────────
def test_compare_bi_datasets_at_tolerance_boundary():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10100}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["kpis"][0]["variance_pct"] == 1.0
    assert result["kpis"][0]["status"] == "PASS"


# ─── Scenario 23: Tolerance Edge Case (just above tolerance) ─────────────────
def test_compare_bi_datasets_just_above_tolerance():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10101}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["kpis"][0]["variance_pct"] == 1.01
    assert result["kpis"][0]["status"] == "WARN"


# ─── Scenario 24: WARN Status Does Not Count as Failed ──────────────────────
def test_compare_bi_datasets_warn_not_counted_as_failed():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10200}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["kpis"][0]["status"] == "WARN"
    assert result["passed_metrics"] == 1
    assert result["failed_metrics"] == 0


# ─── Scenario 25: Series Comparison Keys Sorted ─────────────────────────────
def test_compare_bi_datasets_series_sorted():
    wh_data = [
        {"date": "2026-07-23", "revenue": 16000},
        {"date": "2026-07-20", "revenue": 10000},
        {"date": "2026-07-21", "revenue": 12000},
    ]
    bi_data = [
        {"date": "2026-07-20", "revenue": 10000},
        {"date": "2026-07-23", "revenue": 16000},
        {"date": "2026-07-21", "revenue": 12000},
    ]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    keys = [s["dimension_key"] for s in result["series_comparison"]]
    assert keys == sorted(keys)


# ─── Scenario 26: Default Fallback Metrics (no metrics_mapping provided) ─────
def test_compare_bi_datasets_no_metrics_mapping():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10000}]
    result = compare_bi_datasets(wh_data, bi_data, [], dimension_cols=["date"])

    assert result["total_metrics"] == 0
    assert result["passed_metrics"] == 0
    assert result["failed_metrics"] == 0
    assert result["status"] == "PASS"
    assert len(result["series_comparison"]) == 1


# ─── Scenario 27: Large Dataset Performance ──────────────────────────────────
def test_compare_bi_datasets_large_dataset():
    dates = [f"2026-07-{i:02d}" for i in range(1, 31)]
    wh_data = [{"date": d, "revenue": 10000 + i * 100, "orders": 100 + i} for i, d in enumerate(dates)]
    bi_data = [{"date": d, "revenue": 10000 + i * 100 + (50 if i % 5 == 0 else 0), "orders": 100 + i} for i, d in enumerate(dates)]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
        {"name": "orders", "label": "Orders", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": 1.0},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"])

    assert result["total_metrics"] == 2
    assert len(result["series_comparison"]) == 30
    assert all("dimension_key" in s for s in result["series_comparison"])


# ─── Scenario 28: Tolerance with `tolerance_pct` Key Missing from Mapping ───
def test_compare_bi_datasets_missing_tolerance_key():
    wh_data = [{"date": "2026-07-20", "revenue": 10000}]
    bi_data = [{"date": "2026-07-20", "revenue": 10050}]
    metrics = [
        {"name": "revenue", "label": "Revenue", "warehouse_col": "revenue", "bi_col": "revenue"},
    ]
    result = compare_bi_datasets(wh_data, bi_data, metrics, dimension_cols=["date"], default_tolerance_pct=0.5)

    assert result["kpis"][0]["tolerance_pct"] == 0.5
    assert result["kpis"][0]["status"] == "PASS"  # 0.5% variance == 0.5% tolerance → boundary PASS
