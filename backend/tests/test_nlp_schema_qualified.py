import pytest
from unittest.mock import patch
from app.services.nlp_service import extract_at_references, run_rule_based_nlp
from app.database import models


def test_extract_at_references():
    # 1. 3-part @db.schema.table
    res = extract_at_references("create a validation pipeline for this table which @vega_db.public.audit_logs configured in the above")
    assert len(res) == 1
    assert res[0] == ("vega_db", "public.audit_logs")

    # 2. 2-part @db.table
    res = extract_at_references("run audit on @vega_db.audit_logs on id")
    assert len(res) == 1
    assert res[0] == ("vega_db", "audit_logs")

    # 3. 1-part @db
    res = extract_at_references("check @vega_db for table audit_logs")
    assert len(res) == 1
    assert res[0] == ("vega_db", None)

    # 4. Quoted connection name with schema.table
    res = extract_at_references('validate @"Production PostgreSQL".public.orders with key id')
    assert len(res) == 1
    assert res[0] == ("Production PostgreSQL", "public.orders")

    # 5. Cross-database comparison with schema.table
    res = extract_at_references("from @vega_db.public.audit_logs to @dw.analytics.audit_logs")
    assert len(res) == 2
    assert res[0] == ("vega_db", "public.audit_logs")
    assert res[1] == ("dw", "analytics.audit_logs")


def test_run_rule_based_nlp_with_schema_qualified_table():
    # Mock data connection
    conn = models.DataConnection(
        id=10,
        tenant_id=1,
        name="vega_db",
        db_type="postgresql",
        connection_details={"database": "vega_db"},
        is_deleted=False
    )
    connections = [conn]

    mock_tables = [
        "public.market_snapshots",
        "public.alembic_version",
        "public.market_data",
        "public.option_chain",
        "public.strategy_performance",
        "public.strategy_correlation",
        "public.regime_history",
        "public.agents",
        "public.agent_versions",
        "public.agent_memory",
        "public.audit_logs"
    ]

    mock_columns = [
        {"name": "id", "data_type": "INTEGER"},
        {"name": "user_id", "data_type": "INTEGER"},
        {"name": "action", "data_type": "VARCHAR"},
        {"name": "created_at", "data_type": "TIMESTAMP"},
    ]

    with patch("app.services.nlp_service.fetch_tables", return_value=mock_tables), \
         patch("app.services.schema_extractor.fetch_columns_with_types", return_value=mock_columns):

        # Scenario 1: User specifies @vega_db.public.audit_logs
        prompt = "create a validation pipeline for this table which @vega_db.public.audit_logs configured in the above"
        result = run_rule_based_nlp(prompt, connections)

        assert result["is_valid"] is True
        assert result["source_table"] == "public.audit_logs"
        assert result["source_conn_id"] == 10
        assert "id" in result["key_columns"]

        # Scenario 2: User specifies @vega_db.audit_logs (omits public.)
        prompt2 = "audit @vega_db.audit_logs with key #id"
        result2 = run_rule_based_nlp(prompt2, connections)

        assert result2["is_valid"] is True
        assert result2["source_table"] == "public.audit_logs"

        # Scenario 3: User specifies truly nonexistent table @vega_db.public.nonexistent_table
        prompt3 = "create a validation pipeline for @vega_db.public.nonexistent_table"
        result3 = run_rule_based_nlp(prompt3, connections)

        assert result3["is_valid"] is False
        assert "Table 'public.nonexistent_table' does not exist in database 'vega_db'" in result3["error"]
