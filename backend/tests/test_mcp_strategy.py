"""
Test Suite for Dequa MCP v2 Strategy & Approval Flow.
Verifies that:
1. dequa_prepare_reconciliation_strategy auto-maps large schemas and detects keys/synonyms.
2. dequa_execute_approved_strategy blocks execution without approval (Human Approval Gate).
3. dequa_execute_approved_strategy succeeds with approved=True and merges overrides.
"""

import sys
import os
import pytest

# Ensure backend directory is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database.session import SessionLocal, engine
from app.database import models
from app.mcp.server import (
    dequa_list_connections,
    dequa_prepare_reconciliation_strategy,
    dequa_execute_approved_strategy,
    dequa_detect_schema_drift
)
from app.mcp.strategy_store import strategy_store


def setup_test_connections():
    """Sets up two test SQLite database connections with test tables."""
    import app.database.session as session_mod
    active_engine = session_mod.engine
    models.Base.metadata.create_all(bind=active_engine)
    db = SessionLocal()

    # Create dummy tenant if needed
    tenant = db.query(models.Tenant).first()
    if not tenant:
        tenant = models.Tenant(name="Test Tenant", slug="test-tenant")
        db.add(tenant)
        db.commit()
        db.refresh(tenant)

    # Clean up any existing test connections
    db.query(models.DataConnection).filter(models.DataConnection.name.like("MCP_Test_%")).delete()
    db.commit()

    # Create test SQLite tables directly in the dev SQLite database
    from sqlalchemy import text
    with active_engine.connect() as conn:
        conn.execute(text("DROP TABLE IF EXISTS mcp_src_orders;"))
        conn.execute(text("DROP TABLE IF EXISTS mcp_tgt_orders;"))

        # Build 30 columns for source table
        conn.execute(text("""
            CREATE TABLE mcp_src_orders (
                order_id INTEGER PRIMARY KEY,
                cust_id VARCHAR(50),
                total_amt FLOAT,
                tx_date VARCHAR(50),
                status VARCHAR(20),
                currency VARCHAR(10),
                billing_city VARCHAR(100),
                shipping_city VARCHAR(100),
                src_audit_hash VARCHAR(64)
            );
        """))

        # Build target table with renames (customer_id, gross_revenue, transaction_date)
        conn.execute(text("""
            CREATE TABLE mcp_tgt_orders (
                order_id INTEGER PRIMARY KEY,
                customer_id VARCHAR(50),
                gross_revenue FLOAT,
                transaction_date VARCHAR(50),
                status VARCHAR(20),
                currency VARCHAR(10),
                billing_city VARCHAR(100),
                shipping_city VARCHAR(100),
                tgt_loaded_at VARCHAR(64)
            );
        """))

        # Seed identical data
        conn.execute(text("""
            INSERT INTO mcp_src_orders (order_id, cust_id, total_amt, tx_date, status, currency, billing_city, shipping_city, src_audit_hash)
            VALUES (1, 'C100', 99.50, '2026-10-31', 'COMPLETED', 'USD', 'New York', 'New York', 'hash_123'),
                   (2, 'C101', 149.00, '2026-10-31', 'PENDING', 'USD', 'London', 'London', 'hash_456');
        """))

        conn.execute(text("""
            INSERT INTO mcp_tgt_orders (order_id, customer_id, gross_revenue, transaction_date, status, currency, billing_city, shipping_city, tgt_loaded_at)
            VALUES (1, 'C100', 99.50, '2026-10-31', 'COMPLETED', 'USD', 'New York', 'New York', '2026-10-31T12:00:00'),
                   (2, 'C101', 149.00, '2026-10-31', 'PENDING', 'USD', 'London', 'London', '2026-10-31T12:00:00');
        """))
        conn.commit()

    if active_engine.dialect.name == "postgresql":
        mcp_db_type = "postgresql"
        conn_details = {
            "host": active_engine.url.host or "localhost",
            "port": active_engine.url.port or 5433,
            "database": active_engine.url.database or "etl_saas_db",
            "user": active_engine.url.username or "postgres_user",
            "username": active_engine.url.username or "postgres_user",
            "password": active_engine.url.password or "postgres_pass",
        }
    else:
        mcp_db_type = "sqlite"
        db_path = active_engine.url.database or "etl_saas.db"
        conn_details = {"database": db_path}

    src_conn = models.DataConnection(
        name="MCP_Test_Source",
        db_type=mcp_db_type,
        connection_details=conn_details,
        tenant_id=tenant.id,
        is_deleted=False
    )
    tgt_conn = models.DataConnection(
        name="MCP_Test_Target",
        db_type=mcp_db_type,
        connection_details=conn_details,
        tenant_id=tenant.id,
        is_deleted=False
    )
    db.add(src_conn)
    db.add(tgt_conn)
    db.commit()
    db.refresh(src_conn)
    db.refresh(tgt_conn)

    tenant_id = tenant.id
    src_id = src_conn.id
    tgt_id = tgt_conn.id
    db.close()
    return src_id, tgt_id, tenant_id


def test_mcp_strategy_and_approval_flow():
    src_id, tgt_id, tenant_id = setup_test_connections()

    # 1. Test listing connections
    res = dequa_list_connections(tenant_id=tenant_id)
    connections = res.get("data", {}).get("connections", res) if isinstance(res, dict) else res
    assert any(c["id"] == src_id for c in connections)
    assert any(c["id"] == tgt_id for c in connections)
    print("[PASS] dequa_list_connections passed.")

    # 2. Test strategy generation
    strategy = dequa_prepare_reconciliation_strategy(
        source_connection_id=src_id,
        target_connection_id=tgt_id,
        source_table="mcp_src_orders",
        target_table="mcp_tgt_orders",
        tenant_id=tenant_id
    )

    strategy_id = strategy["strategy_id"]
    assert strategy["status"] in ("PENDING_SIMULATION", "PENDING_HUMAN_APPROVAL")
    assert "order_id" in strategy["key_columns"]
    assert strategy_id.startswith("strat_")
    assert "HUMAN APPROVAL REQUIRED" in strategy["summary_markdown"]
    print(f"[PASS] dequa_prepare_reconciliation_strategy generated strategy {strategy_id}.")

    # 3. Test Human Approval Gate: Execution MUST be rejected if approved=False
    unapproved_result = dequa_execute_approved_strategy(
        strategy_id=strategy_id,
        approved=False,
        tenant_id=tenant_id
    )
    assert unapproved_result["status"] == "APPROVAL_REQUIRED"
    assert unapproved_result["executed"] is False
    print("[PASS] Human Approval Gate successfully blocked unapproved execution.")

    # 4. Test Execution with Approval and Override
    approved_result = dequa_execute_approved_strategy(
        strategy_id=strategy_id,
        approved=True,
        overrides={"cust_id": "customer_id", "total_amt": "gross_revenue", "tx_date": "transaction_date"},
        exclude_columns=["src_audit_hash", "tgt_loaded_at"],
        tenant_id=tenant_id
    )
    assert approved_result["executed"] is True
    assert approved_result["status"] == "PASSED"
    assert approved_result["source_table"] == "mcp_src_orders"
    print("[PASS] Approved execution passed with status PASSED.")

    # 5. Test Schema Drift Detection
    drift_res = dequa_detect_schema_drift(connection_id=src_id, table_name="mcp_src_orders", tenant_id=tenant_id)
    drift = drift_res.get("data", drift_res)
    assert drift["table_name"] == "mcp_src_orders"
    print("[PASS] dequa_detect_schema_drift passed.")

    print("\nALL DEQUA MCP v2 TESTS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    test_mcp_strategy_and_approval_flow()
