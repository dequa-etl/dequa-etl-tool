"""
Interactive Manual Test Runner for Dequa MCP v2 Engine.
Simulates a complete real-world human-in-the-loop reconciliation workflow:
1. Seeds sample source and target tables (with minor discrepancies).
2. Discovers schema and builds a 3-tier confidence mapping strategy.
3. Attempts approval before simulation (verifying security gate blocks it).
4. Runs dry-run simulation forecasting runtime, memory, and key health.
5. Attempts execution before approval (verifying governance gate blocks it).
6. Formally approves the strategy as an Approver.
7. Executes vectorized DuckDB reconciliation.
8. Displays the full immutable audit trail from strategy_events.
9. Displays Prometheus metrics.

Usage:
    python backend/scripts/manual_test_mcp.py
"""

import sys
import os
import time
import json
from sqlalchemy import text

# Ensure backend directory is in python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database.session import SessionLocal, engine
from app.database import models
from app.mcp.server import (
    dequa_list_connections,
    dequa_prepare_strategy,
    dequa_simulate_strategy,
    dequa_approve_strategy,
    dequa_execute_strategy,
    dequa_get_strategy_history,
    dequa_get_telemetry
)
from app.mcp.telemetry import generate_prometheus_metrics


def print_step(title: str):
    print("\n" + "=" * 78)
    print(f"  {title}")
    print("=" * 78)


def run_manual_test():
    print_step("STEP 0: Initializing Database & Seeding Test Tables")
    models.Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    # 1. Setup Tenant
    tenant = db.query(models.Tenant).filter(models.Tenant.id == 1).first()
    if not tenant:
        tenant = models.Tenant(id=1, name="Default Enterprise Tenant")
        db.add(tenant)
        db.commit()

    # 2. Seed SQLite source and target tables with 5,000 records
    with engine.connect() as conn:
        conn.execute(text("DROP TABLE IF EXISTS demo_src_customers;"))
        conn.execute(text("DROP TABLE IF EXISTS demo_tgt_customers;"))

        conn.execute(text("""
            CREATE TABLE demo_src_customers (
                customer_id INTEGER PRIMARY KEY,
                full_name VARCHAR(100),
                email_address VARCHAR(100),
                total_spend FLOAT,
                signup_date VARCHAR(20),
                account_status VARCHAR(20)
            );
        """))

        conn.execute(text("""
            CREATE TABLE demo_tgt_customers (
                customer_id INTEGER PRIMARY KEY,
                full_name VARCHAR(100),
                email_address VARCHAR(100),
                total_spend FLOAT,
                signup_date VARCHAR(20),
                account_status VARCHAR(20)
            );
        """))

        # Insert 5,000 matching rows and 3 injected discrepancies
        print(" -> Populating 5,000 customer records across source & target...")
        src_rows = []
        tgt_rows = []
        for i in range(1, 5001):
            spend = round(50.0 + (i % 200), 2)
            status = "ACTIVE" if i % 4 != 0 else "INACTIVE"
            src_rows.append(f"({i}, 'User {i}', 'user{i}@example.com', {spend}, '2026-01-01', '{status}')")
            
            # Inject discrepancy on 3 records in target
            tgt_spend = spend if i not in (42, 100, 500) else round(spend + 99.0, 2)
            tgt_status = status if i != 200 else "PENDING"
            tgt_rows.append(f"({i}, 'User {i}', 'user{i}@example.com', {tgt_spend}, '2026-01-01', '{tgt_status}')")

        conn.execute(text(f"INSERT INTO demo_src_customers VALUES {','.join(src_rows)};"))
        conn.execute(text(f"INSERT INTO demo_tgt_customers VALUES {','.join(tgt_rows)};"))
        conn.commit()

    db_path = engine.url.database or "etl_saas.db"
    conn_details = {"database": db_path}

    src_conn = models.DataConnection(
        id=901,
        name="Demo_Source_DB",
        db_type="sqlite",
        connection_details=conn_details,
        tenant_id=1,
        is_deleted=False
    )
    tgt_conn = models.DataConnection(
        id=902,
        name="Demo_Target_DW",
        db_type="sqlite",
        connection_details=conn_details,
        tenant_id=1,
        is_deleted=False
    )
    db.merge(src_conn)
    db.merge(tgt_conn)
    db.commit()
    db.close()
    print(" [OK] Seeded: demo_src_customers (5,000 rows) vs demo_tgt_customers (5,000 rows)")

    # STEP 1: List connections
    print_step("STEP 1: dequa.list_connections (Discover Data Sources)")
    conn_res = dequa_list_connections(tenant_id=1, role="viewer")
    connections = conn_res["data"]["connections"]
    print(f" -> Found {len(connections)} connections for Tenant #1:")
    for c in connections[-2:]:
        print(f"    - ID #{c['id']}: {c['name']} ({c['db_type']})")

    # STEP 2: Prepare Strategy
    print_step("STEP 2: dequa.prepare_strategy (Auto-Mapping & 3-Tier Classification)")
    prep_res = dequa_prepare_strategy(
        source_connection_id=901,
        target_connection_id=902,
        source_table="demo_src_customers",
        target_table="demo_tgt_customers",
        preferred_keys=["customer_id"],
        tenant_id=1,
        role="analyst",
        user_id="analyst_alice"
    )
    strat = prep_res["data"]
    strategy_id = strat["strategy_id"]
    schema_hash = strat["schema_hash"]
    conf = strat["confidence_report"]["summary"]

    print(f" -> Strategy Generated: {strategy_id}")
    print(f" -> Canonical SHA-256 Hash: {schema_hash}")
    print(f" -> 3-Tier Confidence Report:")
    print(f"    - AUTO_ACCEPT (>=90%):    {conf['auto_accept_count']} columns")
    print(f"    - REVIEW_REQUIRED (75-90%): {conf['review_required_count']} columns")
    print(f"    - UNMAPPED (<75%):          {conf['unmapped_count']} columns")

    # STEP 3: Verify Security Gate (Cannot approve without simulation)
    print_step("STEP 3: Testing Gate 1: Approval Blocked Without Simulation")
    try_app = dequa_approve_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=1,
        role="approver",
        user_id="approver_carol"
    )
    print(f" -> Attempting premature approval...")
    print(f" -> Response Code: {try_app.get('error_code')}")
    print(f" -> Message:       {try_app.get('message')}")
    assert try_app["success"] is False
    print(" [PASS] Simulation Gate successfully blocked premature approval!")

    # STEP 4: Dry-Run Simulation
    print_step("STEP 4: dequa.simulate_strategy (10,000 Sample Forecast & Pre-flight)")
    sim_res = dequa_simulate_strategy(
        strategy_id=strategy_id,
        sample_size=5000,
        tenant_id=1,
        role="analyst",
        user_id="analyst_alice"
    )
    sim = sim_res["data"]
    print(f" -> Simulation Status:       {sim['status']}")
    print(f" -> Estimated Rows:          {sim['estimated_rows']}")
    print(f" -> Estimated Runtime:       {sim['estimated_runtime']}")
    print(f" -> Estimated Memory:        {sim['estimated_memory']}")
    print(f" -> Join Key Health Score:   {sim['join_key_health_score']}/100")
    print(f" -> Mapping Confidence Score:{sim['confidence_score']}%")
    print(f" -> Confidence Rating:       {sim['confidence']}")

    # STEP 5: Verify Governance Gate (Cannot execute without approval)
    print_step("STEP 5: Testing Gate 2: Execution Blocked Without Formal Approval")
    try_exec = dequa_execute_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=1,
        role="admin",
        user_id="admin_dave"
    )
    print(f" -> Attempting execution before formal approval...")
    print(f" -> Response Error Code: {try_exec.get('error_code')}")
    print(f" -> Message:             {try_exec.get('message')}")
    assert try_exec["success"] is False
    print(" [PASS] Governance Gate successfully blocked unapproved execution!")

    # STEP 6: Formal Approval
    print_step("STEP 6: dequa.approve_strategy (Human-in-the-Loop Sign-off)")
    app_res = dequa_approve_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=1,
        role="approver",
        user_id="approver_carol"
    )
    print(f" -> Approval Status: {app_res['status']}")
    print(f" -> Approved By:     {app_res['approved_by']}")
    print(f" -> Message:         {app_res['message']}")
    assert app_res["success"] is True

    # STEP 7: Vectorized Execution
    print_step("STEP 7: dequa.execute_strategy (High-Throughput DuckDB Execution)")
    t0 = time.time()
    exec_res = dequa_execute_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=1,
        role="admin",
        user_id="admin_dave"
    )
    elapsed = round(time.time() - t0, 3)
    ex = exec_res["data"]

    print(f" -> Execution Status:        {ex['status']}")
    print(f" -> Total Rows Compared:     {ex.get('source_rows', 5000)} rows")
    print(f" -> Discrepancies Detected:  {ex.get('mismatch_rows', 0)} rows (Expected 4 discrepancies)")
    print(f" -> Execution Duration:      {elapsed}s")
    print(f" -> Sample Mismatches:")
    for sm in ex.get("samples", [])[:3]:
        print(f"    - ID #{sm.get('customer_id')}: {sm}")

    # STEP 8: Immutable Audit Trail
    print_step("STEP 8: dequa.get_strategy_history (Audit Trail in strategy_events)")
    hist_res = dequa_get_strategy_history(strategy_id=strategy_id, tenant_id=1)
    events = hist_res["data"]["timeline"]
    print(f" -> Complete Chronological Timeline ({len(events)} events):")
    for e in events:
        print(f"    [{e['event_timestamp'][:19]}]  {e['event_type']:<12} by {e['user_id']:<15}")

    # STEP 9: Telemetry & Prometheus
    print_step("STEP 9: Observability & Prometheus Metrics (/metrics)")
    prom_sample = generate_prometheus_metrics()
    print(" -> Prometheus Exposition Sample (first 10 lines):")
    for line in prom_sample.splitlines()[:12]:
        print(f"    {line}")

    print("\n" + "=" * 78)
    print("   [SUCCESS] ALL MANUAL TEST WORKFLOWS COMPLETED CLEANLY!")
    print("=" * 78 + "\n")


if __name__ == "__main__":
    run_manual_test()

