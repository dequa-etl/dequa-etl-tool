"""
Test suite for Tabular Data Diff Service & Endpoints.
"""

from app.services.data_diff_service import data_diff_service


def test_compare_records_detection():
    source = [
        {"id": 1, "name": "Alpha", "amount": 100.0, "status": "ACTIVE"},
        {"id": 2, "name": "Beta", "amount": 200.0, "status": "PENDING"},
        {"id": 3, "name": "Gamma", "amount": 300.0, "status": "ACTIVE"},
    ]
    target = [
        {"id": 1, "name": "Alpha", "amount": 100.0, "status": "ACTIVE"},        # Matched
        {"id": 2, "name": "Beta", "amount": 250.0, "status": "COMPLETED"},      # Modified (amount + status)
        {"id": 4, "name": "Delta", "amount": 400.0, "status": "ACTIVE"},        # Added
    ]
    # id 3 is deleted

    res = data_diff_service.compare_records(source, target, key_columns=["id"])
    summary = res["summary"]

    assert summary["total_source_rows"] == 3
    assert summary["total_target_rows"] == 3
    assert summary["matched_identical_rows"] == 1
    assert summary["modified_rows_count"] == 1
    assert summary["added_rows_count"] == 1
    assert summary["deleted_rows_count"] == 1

    # Check cell modification details
    mod_row = res["modified_rows"][0]
    assert mod_row["key_values"]["id"] == 2
    assert "amount" in mod_row["changed_cells"]
    assert mod_row["changed_cells"]["amount"]["source_value"] == 200.0
    assert mod_row["changed_cells"]["amount"]["target_value"] == 250.0
    assert mod_row["changed_cells"]["amount"]["delta_pct"] == 25.0

    # Check column drift stats
    assert "amount" in res["column_drift_stats"]
    assert res["column_drift_stats"]["amount"]["mutations_count"] == 1


def test_generate_demo_diff():
    demo = data_diff_service.generate_demo_diff("orders_table")
    assert demo["summary"]["total_source_rows"] > 0
    assert demo["summary"]["modified_rows_count"] > 0
    assert len(demo["added_rows"]) > 0
    assert len(demo["deleted_rows"]) > 0


if __name__ == "__main__":
    test_compare_records_detection()
    test_generate_demo_diff()
    print("All Data Diff tests passed successfully!")
