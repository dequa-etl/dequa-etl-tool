"""
Test suite for Apache Iceberg and Delta Lake Table Inspector.
"""

from app.services.lakehouse_inspector import lakehouse_inspector


def test_lakehouse_catalog():
    tables = lakehouse_inspector.get_lakehouse_catalog()
    assert len(tables) >= 3
    assert any(t["format"] == "iceberg" for t in tables)
    assert any(t["format"] == "delta" for t in tables)


def test_inspect_table_format():
    res = lakehouse_inspector.inspect_table_format(
        table_name="silver_events_stream",
        table_type="iceberg",
        data_files_count=600,
        total_size_mb=2048.0
    )
    assert res["table_name"] == "silver_events_stream"
    assert res["format"] == "iceberg"
    assert res["snapshots_count"] > 0
    assert "maintenance_ddl" in res
    assert len(res["maintenance_ddl"]) > 0


def test_time_travel_diff():
    diff = lakehouse_inspector.compute_time_travel_diff(
        table_name="silver_events_stream",
        snapshot_a="snap-9801",
        snapshot_b="snap-9803"
    )
    assert diff["table_name"] == "silver_events_stream"
    assert diff["records_inserted"] > 0
    assert "reconciliation_summary" in diff


if __name__ == "__main__":
    test_lakehouse_catalog()
    test_inspect_table_format()
    test_time_travel_diff()
    print("All Lakehouse Inspector tests passed successfully!")
