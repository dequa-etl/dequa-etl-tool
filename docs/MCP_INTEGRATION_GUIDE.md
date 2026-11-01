# ⚡ Dequa ETL — MCP v2 Integration & User Guide

Dequa ETL includes a native **Model Context Protocol (MCP v2)** server that allows external AI agents (in **Cursor**, **Claude Desktop**, **VS Code**, or autonomous frameworks like **LangGraph / CrewAI**) to discover connections, auto-map 200+ column tables, enforce human approval gates, and run high-speed in-memory DuckDB reconciliations.

---

## 🚀 Quick Setup

### Option A: Cursor IDE
The project includes a ready-to-use configuration file in [`.cursor/mcp.json`](file:///c:/Users/velmo/Application/Dequa-ETL-Tool/.cursor/mcp.json):
```json
{
  "mcpServers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "app.mcp.cli"],
      "cwd": "${workspaceFolder}/backend",
      "env": {
        "PYTHONPATH": "${workspaceFolder}/backend"
      }
    }
  }
}
```

### Option B: Claude Desktop
Add this entry to your `claude_desktop_config.json` (located at `%APPDATA%\Claude\claude_desktop_config.json` on Windows):
```json
{
  "mcpServers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "app.mcp.cli"],
      "cwd": "C:/Users/velmo/Application/Dequa-ETL-Tool/backend",
      "env": {
        "PYTHONPATH": "C:/Users/velmo/Application/Dequa-ETL-Tool/backend"
      }
    }
  }
}
```

### Option C: Remote Web / HTTP SSE
When the FastAPI backend is running (`uvicorn app.main:app`), the MCP server is mounted directly at:
* **SSE Endpoint**: `http://localhost:8000/mcp/sse`
* **Message Endpoint**: `http://localhost:8000/mcp/messages`

---

## 🛠 Available MCP Tools

| Tool Name | Purpose | Description |
| :--- | :--- | :--- |
| `dequa_list_connections` | Discovery | Lists configured database connections, data warehouses, and file sources. |
| `dequa_prepare_reconciliation_strategy` | Strategy & Auto-Mapping | Introspects both tables (200+ columns), computes semantic synonym pairings, detects join keys, generates format normalizations, and creates an approval-gated `strategy_id`. |
| `dequa_execute_approved_strategy` | Execution & Gate | **Requires `approved=True`**. Applies human column overrides, runs DuckDB diff, and optionally persists the pipeline to the web dashboard. |
| `dequa_detect_schema_drift` | Observability | Compares live database schema against registered baseline snapshots to detect added/dropped/altered columns. |
| `dequa_get_incident_rca` | AI Diagnostics | Fetches root-cause analysis and suggested self-healing SQL for failing pipelines. |
| `dequa_apply_healing_patch` | Self-Healing | Applies recommended SQL patch with human approval check. |

---

## 🔄 The 2-Phase Strategy & Approval Workflow

```mermaid
sequenceDiagram
    autonumber
    actor User as Data Engineer (in Cursor/Claude)
    participant AI as AI Assistant
    participant MCP as Dequa MCP v2 Server
    participant Core as Dequa & DuckDB

    User->>AI: "Reconcile Postgres 'raw_orders' and Snowflake 'fct_orders'"
    AI->>MCP: dequa_prepare_reconciliation_strategy(source_conn=1, target_conn=2, ...)
    MCP->>Core: Introspects all 200 columns & pairs synonyms
    Core-->>MCP: Strategy created (strategy_id="strat_aac661b0")
    MCP-->>AI: Returns strategy breakdown & Markdown review card
    AI-->>User: Presents summary of 165 direct matches, 25 synonyms, 10 ignored. Asks for approval.
    User->>AI: "Approve, but map 'tx_date' to 'transaction_date'"
    AI->>MCP: dequa_execute_approved_strategy(strategy_id="strat_aac661b0", approved=True, overrides={"tx_date": "transaction_date"})
    MCP->>Core: Vectorized DuckDB diff executed
    Core-->>MCP: PASSED (0 mismatches across 500,000 rows)
    MCP-->>AI: Execution summary
    AI-->>User: "Reconciliation Passed! 500k rows verified across all 200 columns."
```

---

## 🧪 Verification

Run the built-in MCP verification test suite:
```bash
python backend/tests/test_mcp_strategy.py
```

