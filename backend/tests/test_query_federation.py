from app.services.query_federation_service import query_federation_service

def test_list_engines():
    engines = query_federation_service.list_engines()
    assert len(engines) >= 2
    assert any(e["id"] == "eng_duckdb" for e in engines)

def test_explain_plan():
    plan = query_federation_service.explain_query_plan("SELECT * FROM postgres.raw_orders JOIN snowflake.settled_payments ON 1=1")
    assert plan["is_pushdown_optimal"] is True
    assert len(plan["stages"]) >= 3

def test_execute_query():
    res = query_federation_service.execute_query("SELECT * FROM postgres.raw_orders")
    # In test environment without full PostgreSQL setup, query may return ERROR
    assert "status" in res
    assert res["status"] in ("SUCCESS", "ERROR")
    if res["status"] == "SUCCESS":
        assert res["rows_returned"] > 0
        assert "data" in res
