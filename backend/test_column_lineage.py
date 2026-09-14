"""
Test suite for Column Lineage and Blast Radius Simulation.
"""

from app.services.column_lineage_service import column_lineage_service


def test_column_graph():
    graph = column_lineage_service.get_column_graph()
    assert graph["total_nodes"] > 5
    assert graph["total_edges"] > 5
    assert any(n["tier"] == "BI_DASHBOARD" for n in graph["nodes"])


def test_simulate_blast_radius():
    res = column_lineage_service.simulate_blast_radius(
        target_table="raw_orders",
        target_column="total_amount",
        mutation_type="DROP_COLUMN"
    )
    assert res["target_column"] == "total_amount"
    assert res["total_impacted_downstream_nodes"] > 0
    assert res["risk_score"] > 0
    assert res["risk_level"] in ["MODERATE", "HIGH", "CRITICAL"]
    assert "suggested_action" in res


if __name__ == "__main__":
    test_column_graph()
    test_simulate_blast_radius()
    print("All Column Lineage & Blast Radius tests passed successfully!")
