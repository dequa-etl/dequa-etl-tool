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

# Ensure PostgreSQL configuration on Docker host port 5433
PG_HOST = os.environ.get("POSTGRES_HOST", "localhost")
PG_PORT = int(os.environ.get("POSTGRES_PORT", 5433))
PG_USER = os.environ.get("POSTGRES_USER", "postgres_user")
PG_PASSWORD = os.environ.get("POSTGRES_PASSWORD", "postgres_pass")
PG_DB = os.environ.get("POSTGRES_DB", "etl_saas_db")
SQLA_URL = f"postgresql+psycopg2://{PG_USER}:{PG_PASSWORD}@{PG_HOST}:{PG_PORT}/{PG_DB}"

os.environ.setdefault("DATABASE_URL", SQLA_URL)
os.environ.setdefault("SECRET_KEY", "dev-secret-key-change-in-prod-abc123xyz")

# Ensure backend directory is in python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.config import settings
settings.DATABASE_URL = os.environ["DATABASE_URL"]
settings.SECRET_KEY = os.environ["SECRET_KEY"]

import app.database.session
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

pg_engine = create_engine(
    settings.DATABASE_URL,
    pool_size=10,
    pool_recycle=3600,
    pool_pre_ping=True
)
app.database.session.engine = pg_engine
app.database.session.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=pg_engine)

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
    print_step("STEP 0: Connecting to Live PostgreSQL 15 & Seeding Environment")
    models.Base.metadata.create_all(bind=engine)
    print(" [OK] Live PostgreSQL environment connected (Host: localhost, Port: 5433, DB: etl_saas_db)")

    # STEP 1: List connections
    print_step("STEP 1: dequa.list_connections (Discover Tenant A Data Sources)")
    conn_res = dequa_list_connections(tenant_id=10, role="viewer")
    connections = conn_res["data"]["connections"]
    print(f" -> Found {len(connections)} connections for Tenant #10 (Alpha Corp):")
    for c in connections:
        print(f"    - ID #{c['id']}: {c['name']} ({c['db_type']})")

    # STEP 2: Prepare Strategy
    print_step("STEP 2: dequa.prepare_strategy (Auto-Mapping & 3-Tier Classification)")
    prep_res = dequa_prepare_strategy(
        source_connection_id=501,
        target_connection_id=502,
        source_table="products_source",
        target_table="products_target",
        preferred_keys=["product_id"],
        tenant_id=10,
        role="analyst",
        user_id="analyst_a"
    )
    assert prep_res["success"] is True, f"Failed to prepare strategy: {prep_res}"
    strat = prep_res["data"]
    strategy_id = strat["strategy_id"]
    schema_hash = strat["schema_hash"]
    conf = strat["confidence_report"]["summary"]

    print(f" -> Strategy Generated: {strategy_id}")
    print(f" -> Canonical SHA-256 Hash: {schema_hash}")
    print(f" -> Status: {strat['status']}")
    print(f" -> 3-Tier Confidence Report:")
    print(f"    - AUTO_ACCEPT (>=90%):    {conf.get('auto_accept_count', 0)} columns")
    print(f"    - REVIEW_REQUIRED (75-90%): {conf.get('review_required_count', 0)} columns")
    print(f"    - UNMAPPED (<75%):          {conf.get('unmapped_source_count', 0)} columns")

    # STEP 3: Verify Security Gate (Cannot approve without simulation)
    print_step("STEP 3: Testing Gate 1: Approval Blocked Without Simulation")
    try_app = dequa_approve_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=10,
        role="approver",
        user_id="approver_a"
    )
    print(f" -> Attempting premature approval...")
    print(f" -> Response Code: {try_app.get('error_code')}")
    print(f" -> Message:       {try_app.get('message')}")
    assert try_app["success"] is False
    print(" [PASS] Simulation Gate successfully blocked premature approval!")

    # STEP 4: Dry-Run Simulation
    print_step("STEP 4: dequa.simulate_strategy (Pre-flight Runtime & Discrepancy Forecast)")
    sim_res = dequa_simulate_strategy(
        strategy_id=strategy_id,
        sample_size=1000,
        tenant_id=10,
        role="analyst",
        user_id="analyst_a"
    )
    assert sim_res["success"] is True, f"Simulation failed: {sim_res}"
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
        tenant_id=10,
        role="admin",
        user_id="admin_a"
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
        tenant_id=10,
        role="approver",
        user_id="approver_a"
    )
    print(f" -> Approval Status: {app_res['status']}")
    print(f" -> Approved By:     {app_res['approved_by']}")
    print(f" -> Message:         {app_res['message']}")
    assert app_res["success"] is True

    # STEP 7: Vectorized Execution
    print_step("STEP 7: dequa.execute_strategy (High-Throughput DuckDB Execution on Live PostgreSQL)")
    t0 = time.time()
    exec_res = dequa_execute_strategy(
        strategy_id=strategy_id,
        approved=True,
        tenant_id=10,
        role="admin",
        user_id="admin_a"
    )
    elapsed = round(time.time() - t0, 3)
    assert exec_res["success"] is True, f"Execution failed: {exec_res}"
    ex = exec_res["data"]

    print(f" -> Execution Status:        {ex['status']}")
    print(f" -> Source Table:            {ex.get('source_table')}")
    print(f" -> Target Table:            {ex.get('target_table')}")
    print(f" -> Total Columns Compared:  {ex.get('total_columns_compared')}")
    print(f" -> Discrepancies Detected:  {ex.get('mismatch_rows', 0)} rows")
    print(f" -> Execution Duration:      {elapsed}s")
    print(f" -> Sample Mismatches:")
    for sm in ex.get("samples", [])[:3]:
        print(f"    - Discrepancy Record: {sm}")

    # STEP 8: Immutable Audit Trail
    print_step("STEP 8: dequa.get_strategy_history (Audit Trail in strategy_events)")
    hist_res = dequa_get_strategy_history(strategy_id=strategy_id, tenant_id=10)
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
    print("   [SUCCESS] ALL MANUAL TEST WORKFLOWS COMPLETED CLEANLY ON POSTGRESQL!")
    print("=" * 78 + "\n")


if __name__ == "__main__":
    run_manual_test()

