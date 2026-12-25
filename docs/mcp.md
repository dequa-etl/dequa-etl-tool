# Model Context Protocol (MCP) Guide

Dequa ETL includes a native **Model Context Protocol (MCP)** server that enables AI agents, Claude Desktop, Cursor, and custom LLM orchestrations to directly inspect databases, detect schema drift, synthesize validation rules, and execute approved reconciliation strategies.

---

## 🛠️ Available MCP Tools

| Tool Name | Parameters | Description |
|---|---|---|
| `dequa_list_connections` | `tenant_id` (optional) | Returns all configured database endpoints, status, and driver types. |
| `dequa_detect_schema_drift` | `connection_id`, `schema_name` | Compares current database catalog against baseline contracts to identify added, dropped, or modified columns. |
| `dequa_prepare_reconciliation_strategy` | `source_conn`, `target_conn`, `table` | Analyzes dataset size and column cardinality to formulate an optimal reconciliation plan (DuckDB vs Hash vs Spark). |
| `dequa_execute_approved_strategy` | `strategy_id`, `dry_run` | Triggers the compiled reconciliation strategy and returns structured match metrics and error clusters. |
| `dequa_get_strategy_history` | `limit` (default: 10) | Retrieves recent reconciliation results, execution durations, and match rates. |

---

## ⚙️ Client Integration Setup

### 1. Claude Desktop Integration

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "app.mcp.cli"],
      "cwd": "/path/to/Dequa-ETL-Tool/backend",
      "env": {
        "DATABASE_URL": "postgresql+psycopg2://postgres_user:postgres_pass@localhost:5433/etl_saas_db",
        "API_V1_STR": "/api/v1"
      }
    }
  }
}
```

### 2. Cursor IDE Integration

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "app.mcp.cli"],
      "cwd": "/path/to/Dequa-ETL-Tool/backend",
      "env": {
        "DATABASE_URL": "postgresql+psycopg2://postgres_user:postgres_pass@localhost:5433/etl_saas_db"
      }
    }
  }
}
```

### 3. VS Code (Cline / Roo-Code / Antigravity)

Add to `.vscode/mcp.json`:

```json
{
  "servers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "backend.app.mcp_server"]
    }
  }
}
```

---

## 💡 Example Prompt for AI Agents

Once connected, you can interact with Dequa ETL naturally via your favorite AI assistant:

> *"Check my PostgreSQL source against Snowflake target for `public.customers`. If you find schema drift or value mismatches, prepare a reconciliation strategy and show me the clusters causing the discrepancy."*

The AI agent will call `dequa_detect_schema_drift`, evaluate the table geometry, formulate a plan using `dequa_prepare_reconciliation_strategy`, and present actionable remediation advice.
