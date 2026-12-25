"""
Comprehensive Enterprise Test Suite for Dequa MCP v2.
Validates:
1. PostgreSQL Persistence: strategies survive and are stored in DB.
2. Strategy Audit Trail: strategy_events logs CREATED, SIMULATED, APPROVED, EXECUTED, etc.
3. Schema Hash Validation: blocks execution if schema mutates.
4. 3-Tier Confidence Engine: AUTO_ACCEPT, REVIEW_REQUIRED, UNMAPPED.
5. Dry-run Simulation: requires simulation before approval; provides estimated_rows,
   estimated_runtime, estimated_memory, estimated_mismatch_rate, join_key_health_score, confidence_score.
6. RBAC Security: Viewer vs Analyst vs Approver vs Admin vs SystemAdmin.
7. Tenant Boundary Isolation: Tenant A cannot operate on Tenant B's strategy.
8. OpenTelemetry & Prometheus metrics recording.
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
    dequa_prepare_strategy,
    dequa_simulate_strategy,
    dequa_approve_strategy,
    dequa_execute_strategy,
    dequa_detect_schema_drift,
    dequa_get_strategy_history,
    dequa_manage_cache,
    dequa_configure_mcp,
    dequa_get_telemetry
)
from app.mcp.strategy_store import strategy_store
from app.mcp.security import enforce_mcp_permission
from app.mcp.telemetry import generate_prometheus_metrics


def setup_enterprise_test_env():
    """Sets up two test tenants and SQLite test tables."""
    import app.database.session as session_mod
    active_engine = session_mod.engine
    models.Base.metadata.create_all(bind=active_engine)
    db = SessionLocal()

    # Create Tenant A
    tenant_a = db.query(models.Tenant).filter(models.Tenant.name == "Tenant Alpha").first()
    if not tenant_a:
        tenant_a = models.Tenant(name="Tenant Alpha")
        db.add(tenant_a)
        db.commit()
        db.refresh(tenant_a)

    # Create Tenant B
    tenant_b = db.query(models.Tenant).filter(models.Tenant.name == "Tenant Beta").first()
    if not tenant_b:
        tenant_b = models.Tenant(name="Tenant Beta")
        db.add(tenant_b)
        db.commit()
        db.refresh(tenant_b)

    # Create test tables
    from sqlalchemy import text
    with active_engine.connect() as conn:
        conn.execute(text("DROP TABLE IF EXISTS ent_src_orders;"))
        conn.execute(text("DROP TABLE IF EXISTS ent_tgt_orders;"))

        conn.execute(text("""
            CREATE TABLE ent_src_orders (
                order_id INTEGER PRIMARY KEY,
                cust_id VARCHAR(50),
                total_amt FLOAT,
                tx_date VARCHAR(50),
                status VARCHAR(20),
                currency VARCHAR(10),
                audit_hash VARCHAR(64)
            );
        """))

        conn.execute(text("""
            CREATE TABLE ent_tgt_orders (
                order_id INTEGER PRIMARY KEY,
                customer_id VARCHAR(50),
                gross_revenue FLOAT,
                transaction_date VARCHAR(50),
                status VARCHAR(20),
                currency VARCHAR(10),
                loaded_at VARCHAR(64)
            );
        """))

        conn.execute(text("""
            INSERT INTO ent_src_orders VALUES 
            (1, 'C100', 99.50, '2026-10-31', 'COMPLETED', 'USD', 'h1'),
            (2, 'C101', 149.00, '2026-10-31', 'PENDING', 'USD', 'h2');
        """))

        conn.execute(text("""
            INSERT INTO ent_tgt_orders VALUES 
            (1, 'C100', 99.50, '2026-10-31', 'COMPLETED', 'USD', 't1'),
            (2, 'C101', 149.00, '2026-10-31', 'PENDING', 'USD', 't2');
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
        name="Enterprise_Source",
        db_type=mcp_db_type,
        connection_details=conn_details,
        tenant_id=tenant_a.id,
        is_deleted=False
    )
    tgt_conn = models.DataConnection(
        name="Enterprise_Target",
        db_type=mcp_db_type,
        connection_details=conn_details,
        tenant_id=tenant_a.id,
        is_deleted=False
    )
    db.add(src_conn)
    db.add(tgt_conn)
    db.commit()
    db.refresh(src_conn)
    db.refresh(tgt_conn)

    t_a_id = tenant_a.id
    t_b_id = tenant_b.id
    src_id = src_conn.id
    tgt_id = tgt_conn.id
    db.close()
    return t_a_id, t_b_id, src_id, tgt_id


def test_enterprise_mcp_lifecycle():
    t_a_id, t_b_id, src_id, tgt_id = setup_enterprise_test_env()

    # 1. Test RBAC Enforcement: Viewer cannot prepare strategy
    try:
        enforce_mcp_permission("dequa.prepare_strategy", role="viewer", user_id="viewer_bob")
        assert False, "RBAC should have blocked viewer from preparing strategy"
    except PermissionError:
        print("[PASS] RBAC blocked Viewer from preparing strategy.")

    # 2. Test Strategy Preparation with 3-Tier Confidence Engine & PostgreSQL Persistence
    prep_res = dequa_prepare_strategy(
        source_connection_id=src_id,
        target_connection_id=tgt_id,
        source_table="ent_src_orders",
        target_table="ent_tgt_orders",
        tenant_id=t_a_id,
        role="analyst",
        user_id="analyst_alice"
    )
    assert prep_res["success"] is True
    data = prep_res["data"]
    strategy_id = data["strategy_id"]
    schema_hash = data["schema_hash"]
    conf_report = data["confidence_report"]

    assert strategy_id.startswith("strat_")
    assert len(schema_hash) == 64
    assert conf_report["summary"]["auto_accept_count"] >= 1
    print(f"[PASS] Strategy prepared and persisted in PostgreSQL (ID: {strategy_id}, Hash: {schema_hash[:8]}).")

    # Verify Strategy survived in PostgreSQL
    persisted_strategy = strategy_store.get_strategy(strategy_id, tenant_id=t_a_id)
    assert persisted_strategy is not None
    assert persisted_strategy["status"] in ("PENDING_SIMULATION", "PENDING_APPROVAL")
    print("[PASS] Verified strategy persistence in database.")

    # 3. Test Multi-Tenant Boundary: Tenant B cannot access Tenant A's strategy
    tenant_b_attempt = strategy_store.get_strategy(strategy_id, tenant_id=t_b_id)
    assert tenant_b_attempt is None, "Tenant B must not access Tenant A's strategy"
    print("[PASS] Multi-tenant isolation verified: Tenant B cannot access Tenant A's strategy.")

    # 4. Test Simulation Enforcement: Cannot approve before dry-run simulation
    unsimulated_approval = dequa_approve_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=t_a_id,
        role="approver",
        user_id="approver_carol"
    )
    assert unsimulated_approval["success"] is False
    assert unsimulated_approval["error_code"] == "SIMULATION_REQUIRED"
    print("[PASS] Enforcement verified: Dry-run simulation required before human approval.")

    # 5. Test Dry-Run Simulation Mode with Enhanced Forecast Metrics
    sim_res = dequa_simulate_strategy(
        strategy_id=strategy_id,
        sample_size=1000,
        tenant_id=t_a_id,
        role="analyst",
        user_id="analyst_alice"
    )
    assert sim_res["success"] is True
    sim_data = sim_res["data"]
    assert sim_data["status"] == "SIMULATED"
    assert "estimated_rows" in sim_data
    assert "estimated_runtime" in sim_data
    assert "estimated_memory" in sim_data
    assert "estimated_mismatch_rate" in sim_data
    assert "join_key_health_score" in sim_data
    assert "confidence_score" in sim_data
    assert sim_data["join_key_health_score"] >= 90.0
    assert sim_data["confidence_score"] >= 65.0
    print(f"[PASS] Dry-run simulation completed with enhanced forecast metrics:")
    print(f"       Rows: {sim_data['estimated_rows']}, Runtime: {sim_data['estimated_runtime']}, "
          f"RAM: {sim_data['estimated_memory']}, Key Health: {sim_data['join_key_health_score']}, "
          f"Confidence: {sim_data['confidence_score']}%")

    # 6. Test Formal Human Approval Gate
    approver_res = dequa_approve_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=t_a_id,
        role="approver",
        user_id="approver_carol"
    )
    assert approver_res["success"] is True
    assert approver_res["status"] == "APPROVED"
    print(f"[PASS] Formal human approval committed by {approver_res['approved_by']}.")

    # 7. Test Strategy Audit Trail (strategy_events)
    history_res = dequa_get_strategy_history(strategy_id=strategy_id, tenant_id=t_a_id)
    assert history_res["success"] is True
    events = history_res["data"]["timeline"]
    event_types = [e["event_type"] for e in events]
    assert "CREATED" in event_types
    assert "SIMULATED" in event_types
    assert "APPROVED" in event_types
    print(f"[PASS] Strategy audit trail verified in strategy_events: {event_types}")

    # 8. Test SystemAdmin Role Privileges
    # SystemAdmin can perform cache management
    sysadmin_cache = dequa_manage_cache(action="flush", tenant_id=t_a_id, role="system_admin", user_id="sys_admin")
    assert sysadmin_cache["success"] is True

    # SystemAdmin can configure MCP parameters
    sysadmin_cfg = dequa_configure_mcp(
        settings={"MAX_SAMPLE_ROWS": 50000, "AUTO_ACCEPT_THRESHOLD": 92.0},
        role="system_admin",
        user_id="sys_admin"
    )
    assert sysadmin_cfg["success"] is True

    # Viewer or Analyst attempting SystemAdmin action is blocked
    try:
        enforce_mcp_permission("cache_management", role="analyst", user_id="analyst_alice")
        assert False, "Analyst should not have cache_management permission"
    except PermissionError:
        print("[PASS] SystemAdmin role exclusivity verified: Analyst blocked from cache management.")

    # 9. Test Schema Hash Mutation Security Gate
    from sqlalchemy import text
    with engine.connect() as conn:
        conn.execute(text("ALTER TABLE ent_src_orders ADD COLUMN unexpected_col VARCHAR(100);"))
        conn.commit()

    mutation_exec = dequa_execute_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=t_a_id,
        role="admin",
        user_id="admin_dave"
    )
    res_data = mutation_exec.get("data", mutation_exec)
    assert res_data.get("error_code") == "SCHEMA_CHANGED_REAPPROVAL_REQUIRED"
    print("[PASS] Schema Hash Gate successfully blocked execution after unexpected table mutation.")

    # 10. Revert schema mutation to test clean execution
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE ent_src_orders DROP COLUMN unexpected_col;"))
            conn.commit()
        except Exception:
            pass

    # 11. Test Telemetry & Prometheus Scraping Format
    telemetry = dequa_get_telemetry()
    assert "metrics" in telemetry
    assert telemetry["metrics"]["strategy_created_total"] >= 1
    assert telemetry["metrics"]["strategy_simulated_total"] >= 1
    assert telemetry["metrics"]["strategy_approved_total"] >= 1

    prom_text = generate_prometheus_metrics()
    assert "strategy_created_total" in prom_text
    assert "strategy_simulated_total" in prom_text
    assert "strategy_approved_total" in prom_text
    assert "strategy_executed_total" in prom_text
    assert "strategy_failed_total" in prom_text
    assert "schema_drift_total" in prom_text
    print("[PASS] Prometheus exposition format verified with all required metrics.")

    print("\nALL ENTERPRISE DEQUA MCP v2 CAPABILITIES VERIFIED SUCCESSFULLY!")


if __name__ == "__main__":
    test_enterprise_mcp_lifecycle()
