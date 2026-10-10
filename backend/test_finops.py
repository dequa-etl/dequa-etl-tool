"""
Test suite for FinOps Warehouse Cost Analytics service & endpoints.
"""

from app.services.finops_service import finops_service


def test_calculate_query_cost_snowflake():
    # 60s query, 10GB scanned on Snowflake
    cost = finops_service.calculate_query_cost(
        duration_sec=60.0,
        bytes_scanned=10 * (1024 ** 3),
        engine="snowflake"
    )
    assert cost > 0.0
    assert isinstance(cost, float)


def test_calculate_query_cost_bigquery():
    # 1 TB scanned on BigQuery ($6.25/TB)
    cost = finops_service.calculate_query_cost(
        duration_sec=15.0,
        bytes_scanned=1024 ** 4,
        engine="bigquery"
    )
    assert abs(cost - 6.25) < 0.2


def test_analyze_warehouse_spend():
    analysis = finops_service.analyze_warehouse_spend(
        connection_name="Snowflake_Prod",
        engine="snowflake"
    )
    assert analysis["connection_name"] == "Snowflake_Prod"
    assert analysis["engine"] == "snowflake"
    assert analysis["total_queries_analyzed"] > 0
    assert "total_cost_usd" in analysis
    assert "projected_monthly_spend_usd" in analysis
    assert isinstance(analysis["recommendations"], list)
    assert len(analysis["recommendations"]) > 0


def test_fleet_spend_summary():
    summary = finops_service.get_fleet_spend_summary()
    assert summary["total_monthly_spend_usd"] > 0
    assert summary["total_data_scanned_tb"] > 0
    assert summary["active_warehouses_count"] >= 4
    assert len(summary["daily_trend"]) == 30


def test_budget_management():
    # Set custom budget
    res = finops_service.set_budget("marketing_pipeline", {
        "monthly_budget_usd": 750.0,
        "alert_threshold_pct": 85.0,
        "auto_stop_on_breach": True
    })
    assert res["status"] == "SUCCESS"
    assert res["budget"]["monthly_budget_usd"] == 750.0

    # Retrieve budgets
    budgets_resp = finops_service.get_budgets()
    assert "marketing_pipeline" in budgets_resp["budgets"]
    assert budgets_resp["budgets"]["marketing_pipeline"]["auto_stop_on_breach"] is True


if __name__ == "__main__":
    test_calculate_query_cost_snowflake()
    test_calculate_query_cost_bigquery()
    test_analyze_warehouse_spend()
    test_fleet_spend_summary()
    test_budget_management()
    print("All FinOps tests passed successfully!")
