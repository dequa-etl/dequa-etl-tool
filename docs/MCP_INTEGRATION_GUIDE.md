# ⚡ Dequa ETL — Enterprise MCP v2 Integration & Manual Testing Guide

Dequa ETL includes a native **Model Context Protocol (MCP v2)** server that allows external AI agents (in **Cursor**, **Claude Desktop**, **VS Code**, or autonomous frameworks like **LangGraph**, **CrewAI**, **AutoGen**, and **OpenAI Agents SDK**) to discover database connections, generate 3-tier confidence column mappings (supporting 250+ columns), compute deterministic SHA-256 schema hashes, run dry-run simulations, enforce human approval gates, and execute high-speed vectorized DuckDB reconciliations.

---

## 🛠 Available Enterprise MCP Tools

All tools are exposed using standard dot-notation (`dequa.*`):

| Tool Name | Role Required | Purpose | Description |
| :--- | :--- | :--- | :--- |
| `dequa.list_connections` | Viewer+ | Discovery | Lists active database connections, warehouses, and file sources scoped strictly to tenant. |
| `dequa.prepare_strategy` | Analyst+ | Strategy & Auto-Mapping | Introspects schemas (250+ cols), calculates SHA-256 schema hash, classifies 3-tier confidence, and persists strategy with status `PENDING_SIMULATION`. |
| `dequa.simulate_strategy` | Analyst+ | Pre-flight Dry-Run | Runs simulation on sampled records, forecasting runtime, memory MB, mismatch rate, and join key health score (`100/100`). Updates status to `SIMULATED`. |
| `dequa.approve_strategy` | Approver+ | Governance Gate | Formally records human sign-off or rejection. **Mandatory gate: Blocks approval if simulation was not run (`SIMULATION_REQUIRED`).** Updates status to `APPROVED` or `REJECTED`. |
| `dequa.execute_strategy` | Admin+ | Vectorized Execution | **Mandatory gates**: Enforces Admin role, Human Approval status, and re-validates SHA-256 schema hash against live database (aborts with `SCHEMA_CHANGED_REAPPROVAL_REQUIRED` if schema drifted). Executes vectorized DuckDB diff. |
| `dequa.get_strategy_history` | Viewer+ | Immutable Audit Trail | Retrieves full chronological lifecycle event timeline (`CREATED`, `SIMULATED`, `APPROVED`, `EXECUTED`, `ROLLED_BACK`) from PostgreSQL `strategy_events`. |
| `dequa.detect_schema_drift` | Viewer+ | Observability | Compares live table DDL against registered baselines to detect added, dropped, or mutated columns. |
| `dequa.incident_rca` | Viewer+ | AI Diagnostics | Analyzes failure symptoms, pipeline execution logs, and returns root-cause analysis and remediation SQL. |
| `dequa.apply_healing_patch` | Admin+ | Self-Healing | Applies vetted idempotent remediation SQL patch with rollback backup. |
| `dequa.get_telemetry` | Viewer+ | Metrics & SRE | Returns real-time execution counters, memory residency, and OpenTelemetry / Prometheus stats. |

---

## 🔄 The 4-Stage Strategy & Approval Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING_SIMULATION : dequa.prepare_strategy()
    PENDING_SIMULATION --> SIMULATED : dequa.simulate_strategy()
    PENDING_SIMULATION --> [*] : (Approval Blocked: SIMULATION_REQUIRED)
    SIMULATED --> APPROVED : dequa.approve_strategy(approved=True)
    SIMULATED --> REJECTED : dequa.approve_strategy(approved=False)
    APPROVED --> EXECUTED : dequa.execute_strategy()
    APPROVED --> [*] : (Execution Blocked if Schema Drifted: SCHEMA_CHANGED_REAPPROVAL_REQUIRED)
    EXECUTED --> [*]
```

---

## 🧪 How to Test MCP Manually

You can manually test the MCP server in 4 different ways:

### Method 1: The Interactive Console Walkthrough (Fastest — 5 Seconds)

We provide a pre-built interactive runner that tests all 9 workflow steps on your live PostgreSQL container:

```powershell
python backend/scripts/manual_test_mcp.py
```

**What it tests live:**
1. Calls `dequa.list_connections` for Tenant 10 (Alpha Corp).
2. Calls `dequa.prepare_strategy` for `products_source` vs `products_target`.
3. Tests Security Gate 1: Attempts premature approval ➔ verifies `SIMULATION_REQUIRED`.
4. Calls `dequa.simulate_strategy` ➔ forecasts runtime, memory, and join key health (`100/100`).
5. Tests Governance Gate 2: Attempts unapproved execution ➔ verifies `APPROVAL_REQUIRED`.
6. Calls `dequa.approve_strategy` as `approver_a` ➔ commits approval.
7. Calls `dequa.execute_strategy` ➔ runs DuckDB reconciliation and catches live price discrepancy (\$49.99 vs \$59.99).
8. Calls `dequa.get_strategy_history` ➔ verifies chronological audit trail.
9. Calls `dequa.get_telemetry` ➔ verifies Prometheus `/metrics` format.

---

### Method 2: Web Browser GUI via Official MCP Inspector

Anthropic's official MCP web inspector provides a graphical dashboard to test tools point-and-click:

1. In PowerShell, run:
   ```powershell
   cd backend
   npx @modelcontextprotocol/inspector python -m app.mcp.cli
   ```
2. Open the URL displayed in the terminal (typically `http://localhost:5173`) in your browser.
3. In the left panel, click on any tool (e.g., `dequa.list_connections` or `dequa.prepare_strategy`).
4. Fill in the parameters form and click **Run Tool** to inspect the live response.

---

### Method 3: Cursor IDE Integration

Cursor communicates natively with the Dequa MCP server:

1. Open **Cursor Settings** (`Ctrl + ,`) ➔ **Features** ➔ **MCP**.
2. Verify `dequa-etl` is active (configured in [`.cursor/mcp.json`](file:///c:/Users/velmo/Application/Dequa-ETL-Tool/.cursor/mcp.json)).
3. In Cursor Chat (`Ctrl + L`), prompt naturally:
   - *"@dequa-etl list connections for tenant 10"*
   - *"Prepare a reconciliation strategy between orders_source and orders_target on connection 501 and 502 for tenant 10"*
   - *"Simulate and approve the strategy, then execute it"*

---

### Method 4: Python REPL (Step-by-Step Manual Calls)

Open a python prompt in the project root:

```python
import os, sys
os.environ["DATABASE_URL"] = "postgresql+psycopg2://postgres_user:postgres_pass@localhost:5433/etl_saas_db"
os.environ["SECRET_KEY"] = "dev-secret-key-change-in-prod-abc123xyz"
sys.path.insert(0, "backend")

from app.mcp.server import (
    dequa_list_connections,
    dequa_prepare_strategy,
    dequa_simulate_strategy,
    dequa_approve_strategy,
    dequa_execute_strategy,
    dequa_get_strategy_history
)

# 1. List connections
print(dequa_list_connections(tenant_id=10))

# 2. Prepare strategy
prep = dequa_prepare_strategy(
    source_connection_id=501,
    target_connection_id=502,
    source_table="orders_source",
    target_table="orders_target",
    tenant_id=10,
    role="analyst"
)
strat_id = prep["data"]["strategy_id"]
print("Strategy ID:", strat_id)

# 3. Simulate (Dry-run)
print(dequa_simulate_strategy(strategy_id=strat_id, tenant_id=10))

# 4. Formally Approve
print(dequa_approve_strategy(strategy_id=strat_id, approved=True, tenant_id=10, role="approver"))

# 5. Execute Vector Reconciliation
print(dequa_execute_strategy(strategy_id=strat_id, approved=True, tenant_id=10, role="admin"))

# 6. View Immutable Audit Trail
print(dequa_get_strategy_history(strategy_id=strat_id, tenant_id=10))
```

---

## 🧪 Comprehensive Enterprise Test Suite

To run all 18 enterprise production test suites against live PostgreSQL 15, DuckDB, RBAC, and multi-tenant isolation:

```powershell
python -m pytest backend/tests/test_enterprise_production_matrix.py -v
```
