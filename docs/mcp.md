# Model Context Protocol (MCP) Guide

> **Canonical Reference:** See [**MCP Integration Guide**](MCP_INTEGRATION_GUIDE.md) for the full v2 `dequa.*` tool catalog, RBAC roles, and mandatory simulation/approval gates.

Dequa ETL includes a native **Model Context Protocol (MCP)** server (`python -m app.mcp.cli --transport stdio`) that enables AI agents, Claude Desktop, Cursor, and VS Code to inspect databases, detect schema drift, prepare reconciliation strategies, and execute approved actions.

---

## 🛠️ Core MCP Tools

| Tool Name | Key Parameters | Description |
| --- | --- | --- |
| `dequa.list_connections` | `tenant_id` (optional) | Returns configured database connections, status, and driver types. |
| `dequa.detect_schema_drift` | `connection_id`, `table_name` | Compares current database schema against baseline snapshots/contracts. |
| `dequa.prepare_strategy` | `source_connection_id`, `target_connection_id`, `source_table`, `target_table`, `preferred_keys`, `tenant_id` | Analyzes source/target tables to prepare a reconciliation strategy. |
| `dequa.simulate_strategy` | `strategy_id` | Simulates the strategy before approval (required before execution). |
| `dequa.approve_strategy` | `strategy_id` | Approves a simulated strategy for execution. |
| `dequa.execute_strategy` | `strategy_id`, `approved` | Executes an approved strategy and returns match metrics and audit trail. |
| `dequa.get_strategy_history` | `limit` (default: 10) | Retrieves recent reconciliation strategies and execution history. |

---

## ⚙️ Client Integration Setup

### 1. Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "app.mcp.cli", "--transport", "stdio"],
      "cwd": "/path/to/Dequa-ETL-Tool/backend",
      "env": {
        "PYTHONPATH": "/path/to/Dequa-ETL-Tool/backend",
        "DATABASE_URL": "postgresql+psycopg2://postgres_user:<your-password>@localhost:5433/etl_saas_db",
        "SECRET_KEY": "<your-dev-secret-key>"
      }
    }
  }
}
```

### 2. Cursor IDE (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "app.mcp.cli", "--transport", "stdio"],
      "cwd": "${workspaceFolder}/backend",
      "env": {
        "PYTHONPATH": "${workspaceFolder}/backend",
        "DATABASE_URL": "postgresql+psycopg2://postgres_user:<your-password>@localhost:5433/etl_saas_db",
        "SECRET_KEY": "<your-dev-secret-key>"
      }
    }
  }
}
```

### 3. VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "dequa-etl": {
      "command": "python",
      "args": ["-m", "app.mcp.cli", "--transport", "stdio"],
      "cwd": "${workspaceFolder}/backend",
      "env": {
        "PYTHONPATH": "${workspaceFolder}/backend",
        "DATABASE_URL": "postgresql+psycopg2://postgres_user:<your-password>@localhost:5433/etl_saas_db",
        "SECRET_KEY": "<your-dev-secret-key>"
      }
    }
  }
}
```

---

## 💡 Example Prompt for AI Agents

> *"Check my PostgreSQL source against Snowflake target for `public.customers`. If you find schema drift or value mismatches, prepare a reconciliation strategy, simulate it, and wait for my approval before executing."*
