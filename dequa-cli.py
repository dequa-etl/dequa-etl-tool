#!/usr/bin/env python3
"""
E11 — Dequa ETL IaC CLI

A command-line tool that reads a declarative YAML manifest (main.yaml) and
synchronises the desired state with the Dequa ETL backend API.

Usage:
  python dequa-cli.py apply  main.yaml          # create / update resources
  python dequa-cli.py plan   main.yaml          # dry-run: show what would change
  python dequa-cli.py destroy main.yaml         # delete resources defined in the manifest
  python dequa-cli.py export --tenant-id 1      # export current state as YAML

Requires: PyYAML, requests
"""

import argparse
import json
import os
import sys
from typing import Any, Dict, List, Optional

try:
    import yaml
except ImportError:
    print("PyYAML is required. Install with: pip install PyYAML")
    sys.exit(1)

try:
    import requests
except ImportError:
    print("requests is required. Install with: pip install requests")
    sys.exit(1)


# ── Configuration ────────────────────────────────────────────────────────────

DEFAULT_BASE_URL = os.getenv("DEQUA_API_URL", "http://localhost:8000/api/v1")
API_KEY = os.getenv("DEQUA_API_KEY", "")
AUTH_TOKEN = os.getenv("DEQUA_TOKEN", "")


def _headers() -> dict:
    """Build authentication headers."""
    h: dict = {"Content-Type": "application/json"}
    if API_KEY:
        h["X-API-Key"] = API_KEY
    elif AUTH_TOKEN:
        h["Authorization"] = f"Bearer {AUTH_TOKEN}"
    return h


def _get(path: str) -> Any:
    resp = requests.get(f"{DEFAULT_BASE_URL}{path}", headers=_headers(), timeout=10)
    resp.raise_for_status()
    return resp.json()


def _post(path: str, body: dict) -> Any:
    resp = requests.post(f"{DEFAULT_BASE_URL}{path}", json=body, headers=_headers(), timeout=10)
    resp.raise_for_status()
    return resp.json()


def _put(path: str, body: dict) -> Any:
    resp = requests.put(f"{DEFAULT_BASE_URL}{path}", json=body, headers=_headers(), timeout=10)
    resp.raise_for_status()
    return resp.json()


def _delete(path: str) -> None:
    resp = requests.delete(f"{DEFAULT_BASE_URL}{path}", headers=_headers(), timeout=10)
    resp.raise_for_status()


# ── ANSI helpers ─────────────────────────────────────────────────────────────

GREEN = "\033[92m"
YELLOW = "\033[93m"
RED = "\033[91m"
CYAN = "\033[96m"
BOLD = "\033[1m"
RESET = "\033[0m"


def _ok(msg: str):
    print(f"  {GREEN}✓{RESET} {msg}")


def _warn(msg: str):
    print(f"  {YELLOW}~{RESET} {msg}")


def _err(msg: str):
    print(f"  {RED}✗{RESET} {msg}")


def _info(msg: str):
    print(f"  {CYAN}→{RESET} {msg}")


# ── Manifest loading ────────────────────────────────────────────────────────

def load_manifest(path: str) -> dict:
    with open(path, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f)
    if not isinstance(data, dict):
        print(f"{RED}Error: YAML manifest must be a mapping.{RESET}")
        sys.exit(1)
    return data


# ── Sync logic ───────────────────────────────────────────────────────────────

def _find_existing(items: list, name: str) -> Optional[dict]:
    for item in items:
        if item.get("name", "").lower() == name.lower():
            return item
    return None


def sync_connections(manifest: dict, dry_run: bool = False) -> Dict[str, int]:
    """Sync connections defined in the manifest. Returns name→id mapping."""
    connections = manifest.get("connections", [])
    if not connections:
        return {}

    tenant_id = manifest.get("tenant_id", 1)
    print(f"\n{BOLD}Connections ({len(connections)}){RESET}")

    # Fetch existing
    try:
        existing = _get(f"/connections?tenant_id={tenant_id}")
        if isinstance(existing, dict) and "items" in existing:
            existing = existing["items"]
    except Exception:
        existing = []

    name_to_id: Dict[str, int] = {}

    for conn_def in connections:
        name = conn_def.get("name", "unnamed")
        db_type = conn_def.get("db_type", "postgresql")
        details = conn_def.get("connection_details", {})

        match = _find_existing(existing, name)
        if match:
            name_to_id[name] = match["id"]
            if dry_run:
                _warn(f"{name} — exists (id={match['id']}), would update")
            else:
                try:
                    _put(f"/connections/{match['id']}", {
                        "name": name,
                        "db_type": db_type,
                        "connection_details": details,
                    })
                    _ok(f"{name} — updated (id={match['id']})")
                except Exception as e:
                    _err(f"{name} — update failed: {e}")
        else:
            if dry_run:
                _info(f"{name} — would create ({db_type})")
                name_to_id[name] = -1
            else:
                try:
                    result = _post("/connections", {
                        "name": name,
                        "db_type": db_type,
                        "connection_details": details,
                        "tenant_id": tenant_id,
                    })
                    cid = result.get("id", "?")
                    name_to_id[name] = cid
                    _ok(f"{name} — created (id={cid})")
                except Exception as e:
                    _err(f"{name} — create failed: {e}")

    return name_to_id


def sync_pipelines(manifest: dict, conn_map: Dict[str, int], dry_run: bool = False):
    """Sync pipelines defined in the manifest."""
    pipelines = manifest.get("pipelines", [])
    if not pipelines:
        return

    tenant_id = manifest.get("tenant_id", 1)
    print(f"\n{BOLD}Pipelines ({len(pipelines)}){RESET}")

    # Fetch existing
    try:
        existing = _get(f"/pipelines?tenant_id={tenant_id}")
        if isinstance(existing, dict) and "items" in existing:
            existing = existing["items"]
    except Exception:
        existing = []

    for pipe_def in pipelines:
        name = pipe_def.get("name", "unnamed")
        # Resolve connection references
        src_conn = pipe_def.get("source_connection")
        tgt_conn = pipe_def.get("target_connection")
        src_conn_id = conn_map.get(src_conn) or pipe_def.get("source_conn_id")
        tgt_conn_id = conn_map.get(tgt_conn) or pipe_def.get("target_conn_id")

        if not src_conn_id or not tgt_conn_id:
            _err(f"{name} — missing connection reference (source={src_conn}, target={tgt_conn})")
            continue

        payload = {
            "name": name,
            "description": pipe_def.get("description", ""),
            "source_conn_id": src_conn_id,
            "target_conn_id": tgt_conn_id,
            "source_table": pipe_def.get("source_table", ""),
            "target_table": pipe_def.get("target_table", ""),
            "key_columns": pipe_def.get("key_columns", []),
            "compare_columns": pipe_def.get("compare_columns", []),
            "tenant_id": tenant_id,
        }

        # Optional fields
        if pipe_def.get("schedule_interval"):
            payload["is_scheduled"] = True
            payload["schedule_interval"] = pipe_def["schedule_interval"]
        if pipe_def.get("contract_yaml"):
            payload["contract_yaml"] = pipe_def["contract_yaml"]
        if pipe_def.get("folder"):
            payload["folder"] = pipe_def["folder"]

        match = _find_existing(existing, name)
        if match:
            if dry_run:
                _warn(f"{name} — exists (id={match['id']}), would update")
            else:
                try:
                    _put(f"/pipelines/{match['id']}", payload)
                    _ok(f"{name} — updated (id={match['id']})")
                except Exception as e:
                    _err(f"{name} — update failed: {e}")
        else:
            if dry_run:
                _info(f"{name} — would create")
            else:
                try:
                    result = _post("/pipelines", payload)
                    pid = result.get("id", "?")
                    _ok(f"{name} — created (id={pid})")
                except Exception as e:
                    _err(f"{name} — create failed: {e}")


def destroy_resources(manifest: dict):
    """Delete all resources described in the manifest."""
    tenant_id = manifest.get("tenant_id", 1)

    # Pipelines first (depend on connections)
    pipelines = manifest.get("pipelines", [])
    if pipelines:
        print(f"\n{BOLD}{RED}Destroying Pipelines ({len(pipelines)}){RESET}")
        try:
            existing = _get(f"/pipelines?tenant_id={tenant_id}")
            if isinstance(existing, dict) and "items" in existing:
                existing = existing["items"]
        except Exception:
            existing = []

        for pipe_def in pipelines:
            match = _find_existing(existing, pipe_def.get("name", ""))
            if match:
                try:
                    _delete(f"/pipelines/{match['id']}")
                    _ok(f"{match['name']} — deleted")
                except Exception as e:
                    _err(f"{match['name']} — delete failed: {e}")

    # Connections
    connections = manifest.get("connections", [])
    if connections:
        print(f"\n{BOLD}{RED}Destroying Connections ({len(connections)}){RESET}")
        try:
            existing = _get(f"/connections?tenant_id={tenant_id}")
            if isinstance(existing, dict) and "items" in existing:
                existing = existing["items"]
        except Exception:
            existing = []

        for conn_def in connections:
            match = _find_existing(existing, conn_def.get("name", ""))
            if match:
                try:
                    _delete(f"/connections/{match['id']}")
                    _ok(f"{match['name']} — deleted")
                except Exception as e:
                    _err(f"{match['name']} — delete failed: {e}")


def export_state(tenant_id: int):
    """Export the current state of a tenant as YAML."""
    print(f"\n{BOLD}Exporting state for tenant {tenant_id}…{RESET}")

    state: Dict[str, Any] = {"tenant_id": tenant_id, "connections": [], "pipelines": []}

    try:
        conns = _get(f"/connections?tenant_id={tenant_id}")
        if isinstance(conns, dict) and "items" in conns:
            conns = conns["items"]
        for c in conns:
            state["connections"].append({
                "name": c["name"],
                "db_type": c["db_type"],
                "connection_details": c.get("connection_details", {}),
            })
    except Exception as e:
        _err(f"Failed to fetch connections: {e}")

    try:
        pipes = _get(f"/pipelines?tenant_id={tenant_id}")
        if isinstance(pipes, dict) and "items" in pipes:
            pipes = pipes["items"]
        for p in pipes:
            entry: dict = {
                "name": p["name"],
                "description": p.get("description", ""),
                "source_conn_id": p.get("source_conn_id"),
                "target_conn_id": p.get("target_conn_id"),
                "source_table": p.get("source_table", ""),
                "target_table": p.get("target_table", ""),
                "key_columns": p.get("key_columns", []),
                "compare_columns": p.get("compare_columns", []),
            }
            if p.get("schedule_interval"):
                entry["schedule_interval"] = p["schedule_interval"]
            if p.get("folder"):
                entry["folder"] = p["folder"]
            state["pipelines"].append(entry)
    except Exception as e:
        _err(f"Failed to fetch pipelines: {e}")

    output = yaml.dump(state, default_flow_style=False, sort_keys=False)
    print(f"\n{output}")
    return state


# ── Local Data Contracts & Validation ────────────────────────────────────────

class DbWrapper:
    def __init__(self, conn, is_sqlite=False):
        self.conn = conn
        self.is_sqlite = is_sqlite

    def execute_scalar(self, sql: str) -> int:
        if self.is_sqlite:
            cur = self.conn.cursor()
            try:
                cur.execute(sql)
                row = cur.fetchone()
                return int(row[0]) if row and row[0] is not None else 0
            finally:
                cur.close()
        else:
            from sqlalchemy import text
            res = self.conn.execute(text(sql))
            row = res.fetchone()
            return int(row[0]) if row and row[0] is not None else 0


def run_constraints(wrapper: DbWrapper, table: str, constraints: list) -> list:
    results = []
    for c in constraints:
        col = c.get("column")
        if not col:
            continue
            
        # 1. Null check
        if c.get("nullable") is False:
            q = f"SELECT COUNT(*) FROM {table} WHERE {col} IS NULL"
            try:
                fail_cnt = wrapper.execute_scalar(q)
                status = "PASSED" if fail_cnt == 0 else "FAILED"
                results.append({
                    "column": col,
                    "check": "NOT NULL",
                    "status": status,
                    "message": f"Found {fail_cnt} null value(s)" if fail_cnt > 0 else "No null values found",
                    "failed_count": fail_cnt
                })
            except Exception as e:
                results.append({
                    "column": col, "check": "NOT NULL", "status": "ERROR", "message": str(e), "failed_count": -1
                })
                
        # 2. Unique check
        if c.get("unique") is True:
            q = f"SELECT COUNT(*) FROM (SELECT {col} FROM {table} WHERE {col} IS NOT NULL GROUP BY {col} HAVING COUNT(*) > 1) t"
            try:
                fail_cnt = wrapper.execute_scalar(q)
                status = "PASSED" if fail_cnt == 0 else "FAILED"
                results.append({
                    "column": col,
                    "check": "UNIQUE",
                    "status": status,
                    "message": f"Found {fail_cnt} non-unique value(s)" if fail_cnt > 0 else "All values are unique",
                    "failed_count": fail_cnt
                })
            except Exception as e:
                results.append({
                    "column": col, "check": "UNIQUE", "status": "ERROR", "message": str(e), "failed_count": -1
                })
                
        # 3. Min check
        if "min" in c:
            val = c["min"]
            q = f"SELECT COUNT(*) FROM {table} WHERE {col} < {val}"
            try:
                fail_cnt = wrapper.execute_scalar(q)
                status = "PASSED" if fail_cnt == 0 else "FAILED"
                results.append({
                    "column": col,
                    "check": f"MIN ({val})",
                    "status": status,
                    "message": f"Found {fail_cnt} value(s) below minimum" if fail_cnt > 0 else "All values are above or equal to minimum",
                    "failed_count": fail_cnt
                })
            except Exception as e:
                results.append({
                    "column": col, "check": f"MIN ({val})", "status": "ERROR", "message": str(e), "failed_count": -1
                })
                
        # 4. Max check
        if "max" in c:
            val = c["max"]
            q = f"SELECT COUNT(*) FROM {table} WHERE {col} > {val}"
            try:
                fail_cnt = wrapper.execute_scalar(q)
                status = "PASSED" if fail_cnt == 0 else "FAILED"
                results.append({
                    "column": col,
                    "check": f"MAX ({val})",
                    "status": status,
                    "message": f"Found {fail_cnt} value(s) above maximum" if fail_cnt > 0 else "All values are below or equal to maximum",
                    "failed_count": fail_cnt
                })
            except Exception as e:
                results.append({
                    "column": col, "check": f"MAX ({val})", "status": "ERROR", "message": str(e), "failed_count": -1
                })
                
        # 5. Values check (allowed values list)
        if "values" in c:
            allowed = c["values"]
            allowed_str = ", ".join(f"'{v}'" if isinstance(v, str) else str(v) for v in allowed)
            q = f"SELECT COUNT(*) FROM {table} WHERE {col} NOT IN ({allowed_str})"
            try:
                fail_cnt = wrapper.execute_scalar(q)
                status = "PASSED" if fail_cnt == 0 else "FAILED"
                results.append({
                    "column": col,
                    "check": f"ALLOWED VALUES ({allowed})",
                    "status": status,
                    "message": f"Found {fail_cnt} value(s) not in allowed list" if fail_cnt > 0 else "All values in allowed list",
                    "failed_count": fail_cnt
                })
            except Exception as e:
                results.append({
                    "column": col, "check": f"ALLOWED VALUES ({allowed})", "status": "ERROR", "message": str(e), "failed_count": -1
                })
    return results


def run_validation_workflow(contract_path: str):
    with open(contract_path, "r", encoding="utf-8") as f:
        contract = yaml.safe_load(f)
    
    conn_def = contract.get("connection")
    if not conn_def and "connection_id" in contract:
        conn_id = contract["connection_id"]
        _info(f"Fetching connection details for ID {conn_id} from Dequa API...")
        conn_def = _get(f"/connections/{conn_id}")
        
    if not conn_def:
        _err("No connection configuration found in contract yaml or via API.")
        sys.exit(1)
        
    db_type = conn_def.get("db_type", "")
    details = conn_def.get("connection_details", {})
    table = contract.get("table")
    constraints = contract.get("constraints", [])
    
    if not table:
        _err("Table is not specified in contract.")
        sys.exit(1)
        
    _info(f"Connecting to {db_type} to validate table {table}...")
    
    is_sqlite = db_type.lower() == "sqlite"
    
    try:
        if is_sqlite:
            import sqlite3
            db_path = details.get("database") or details.get("host")
            conn = sqlite3.connect(db_path)
            wrapper = DbWrapper(conn, is_sqlite=True)
        else:
            from sqlalchemy import create_engine
            user = details.get("username", "")
            password = details.get("password", "")
            host = details.get("host", "")
            port = details.get("port", "")
            database = details.get("database", "")
            
            if db_type == "postgresql" or db_type == "postgres":
                url = f"postgresql://{user}:{password}@{host}:{port}/{database}"
            elif db_type == "mysql":
                url = f"mysql+pymysql://{user}:{password}@{host}:{port}/{database}"
            elif db_type == "snowflake":
                url = f"snowflake://{user}:{password}@{host}/{database}"
            elif db_type == "databricks":
                url = f"databricks://{user}:{password}@{host}/{database}"
            else:
                raise ValueError(f"Unsupported db_type: {db_type}")
                
            engine = create_engine(url)
            conn = engine.connect()
            wrapper = DbWrapper(conn, is_sqlite=False)
    except Exception as e:
        _err(f"Database connection failed: {e}")
        sys.exit(1)
        
    print(f"\n{BOLD}Running {len(constraints)} validation checks against {table}...{RESET}")
    
    results = run_constraints(wrapper, table, constraints)
    
    failed = False
    for res in results:
        col = res["column"]
        chk = res["check"]
        status = res["status"]
        msg = res["message"]
        
        if status == "PASSED":
            print(f"  {GREEN}✓{RESET} {col} • {chk}: {GREEN}{status}{RESET} — {msg}")
        elif status == "FAILED":
            print(f"  {RED}✗{RESET} {col} • {chk}: {RED}{status}{RESET} — {msg}")
            failed = True
        else:
            print(f"  {YELLOW}!{RESET} {col} • {chk}: {YELLOW}{status}{RESET} — {msg}")
            failed = True
            
    if is_sqlite:
        conn.close()
    else:
        conn.close()
        
    if failed:
        print(f"\n{RED}{BOLD}Validation FAILED with anomalies.{RESET}\n")
        return False, results, contract
    else:
        print(f"\n{GREEN}{BOLD}Validation PASSED.{RESET}\n")
        return True, results, contract


def compile_docs(contract_path: str, output_path: str, results: list = None, contract: dict = None):
    if not contract:
        with open(contract_path, "r", encoding="utf-8") as f:
            contract = yaml.safe_load(f)
            
    table = contract.get("table", "unknown_table")
    conn_def = contract.get("connection", {})
    db_type = conn_def.get("db_type", "unknown")
    constraints = contract.get("constraints", [])
    
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Data Contract Report: {table}</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&family=JetBrains+Mono:wght@400;700&display=swap');
        body {{
            background-color: #030712;
            color: #f3f4f6;
            font-family: 'Plus Jakarta Sans', sans-serif;
            margin: 0;
            padding: 2rem;
            line-height: 1.5;
        }}
        .container {{
            max-width: 900px;
            margin: 0 auto;
        }}
        .header {{
            border-bottom: 1px solid #1f2937;
            padding-bottom: 1.5rem;
            margin-bottom: 2rem;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }}
        .title {{
            font-size: 1.8rem;
            font-weight: 800;
            margin: 0;
            background: linear-gradient(to right, #3b82f6, #6366f1);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }}
        .subtitle {{
            color: #9ca3af;
            font-size: 0.875rem;
            margin-top: 0.25rem;
        }}
        .card {{
            background-color: #111827;
            border: 1px solid #1f2937;
            border-radius: 12px;
            padding: 1.5rem;
            margin-bottom: 1.5rem;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
        }}
        .card-title {{
            font-size: 1rem;
            font-weight: 700;
            margin-top: 0;
            margin-bottom: 1rem;
            color: #ffffff;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }}
        table {{
            width: 100%;
            border-collapse: collapse;
            font-size: 0.875rem;
        }}
        th, td {{
            text-align: left;
            padding: 0.75rem;
            border-bottom: 1px solid #1f2937;
        }}
        th {{
            color: #9ca3af;
            font-weight: 600;
        }}
        .badge {{
            display: inline-block;
            font-size: 0.75rem;
            font-weight: 700;
            padding: 0.25rem 0.5rem;
            border-radius: 4px;
            text-transform: uppercase;
        }}
        .badge-passed {{
            background-color: rgba(16, 185, 129, 0.15);
            color: #10b981;
            border: 1px solid rgba(16, 185, 129, 0.3);
        }}
        .badge-failed {{
            background-color: rgba(239, 68, 68, 0.15);
            color: #ef4444;
            border: 1px solid rgba(239, 68, 68, 0.3);
        }}
        .badge-info {{
            background-color: rgba(59, 130, 246, 0.15);
            color: #3b82f6;
            border: 1px solid rgba(59, 130, 246, 0.3);
        }}
        .font-mono {{
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.8rem;
            background-color: #030712;
            padding: 0.125rem 0.25rem;
            border-radius: 4px;
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div>
                <h1 class="title">Dequa Data Contract Docs</h1>
                <p class="subtitle">Declarative testing and specifications</p>
            </div>
            <span class="badge badge-info font-mono">{db_type}</span>
        </div>

        <div class="card">
            <h2 class="card-title">Specification Target</h2>
            <table>
                <tr><th>Table Name</th><td class="font-mono">{table}</td></tr>
                <tr><th>Database Dialect</th><td>{db_type}</td></tr>
                <tr><th>Rules Defined</th><td>{len(constraints)} rule(s)</td></tr>
            </table>
        </div>

        <div class="card">
            <h2 class="card-title">Contract Validation Status</h2>
            {"<table>" if results else "<p>No validation execution logs included. Run CLI validate command to update.</p>"}
            {"" if not results else f'''
                <thead>
                    <tr>
                        <th>Column</th>
                        <th>Assertion Check</th>
                        <th>Status</th>
                        <th>Diagnostic Details</th>
                    </tr>
                </thead>
                <tbody>
            '''}
    """
    if results:
        for res in results:
            badge_class = "badge-passed" if res["status"] == "PASSED" else "badge-failed"
            html += f"""
                <tr>
                    <td class="font-mono">{res["column"]}</td>
                    <td><span class="font-mono">{res["check"]}</span></td>
                    <td><span class="badge {badge_class}">{res["status"]}</span></td>
                    <td>{res["message"]}</td>
                </tr>
            """
        html += "</tbody></table>"
        
    html += """
        </div>
        
        <div class="card">
            <h2 class="card-title">Defined Assertions</h2>
            <table>
                <thead>
                    <tr>
                        <th>Column Name</th>
                        <th>Constraint Rules</th>
                    </tr>
                </thead>
                <tbody>
    """
    for c in constraints:
        rules = []
        for k, v in c.items():
            if k != "column":
                rules.append(f"{k}: {v}")
        html += f"""
            <tr>
                <td class="font-mono">{c["column"]}</td>
                <td>{" | ".join(f'<span class="font-mono">{r}</span>' for r in rules)}</td>
            </tr>
        """
        
    html += """
                </tbody>
            </table>
        </div>
        
        <div style="text-align: center; color: #4b5563; font-size: 0.75rem; margin-top: 3rem;">
            Generated by Dequa IaC CLI &bull; Local CI/CD Report Agent
        </div>
    </div>
</body>
</html>
    """
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(html)
    _ok(f"Compiled static HTML report to {output_path}")
# ── CLI Entry ────────────────────────────────────────────────────────────────

def list_incidents_cli(tenant_id: int, assigned_to: str = None):
    """List incidents for a tenant, optionally filtered by assignee."""
    print(f"\n{BOLD}Incidents Registry for Tenant {tenant_id}{RESET}")
    try:
        incidents = _get("/incidents/")
        if assigned_to:
            incidents = [i for i in incidents if i.get("assigned_to", "").lower() == assigned_to.lower()]
            
        if not incidents:
            print("  No incidents found.")
            return
            
        print(f"  {'ID':<5} | {'Severity':<10} | {'Status':<15} | {'Assignee':<25} | {'Title'}")
        print("  " + "-" * 80)
        for inc in incidents:
            severity = inc.get('severity', 'info')
            status = inc.get('status', 'open')
            color = RED if severity == 'critical' else (YELLOW if severity == 'warning' else CYAN)
            assignee = inc.get('assigned_to') or 'Unassigned'
            print(f"  {inc.get('id', '?'):<5} | {color}{severity:<10}{RESET} | {status:<15} | {assignee:<25} | {inc.get('title', '')}")
    except Exception as e:
        _err(f"Failed to fetch incidents: {e}")


def list_alerts_cli(tenant_id: int, limit: int = 10):
    """List alert feed notifications for a tenant."""
    print(f"\n{BOLD}Alert Feed Notifications for Tenant {tenant_id}{RESET}")
    try:
        feeds_data = _get(f"/notifications/feeds/tenant/{tenant_id}?limit={limit}")
        feeds = feeds_data.get("items", []) if isinstance(feeds_data, dict) else feeds_data
        if not feeds:
            print("  No alerts found.")
            return
            
        print(f"  {'Created At':<20} | {'Channel':<8} | {'Severity':<8} | {'Notification Message'}")
        print("  " + "-" * 90)
        for f in feeds[:limit]:
            severity = f.get('severity', 'info')
            color = RED if severity == 'error' or severity == 'critical' else (YELLOW if severity == 'warning' else CYAN)
            created = f.get('created_at', '')[:19].replace('T', ' ')
            print(f"  {created:<20} | {f.get('channel_type', 'slack'):<8} | {color}{severity:<8}{RESET} | {f.get('message', '')}")
    except Exception as e:
        _err(f"Failed to fetch alerts: {e}")


def check_contract_cli(file_path: str, connection_id: Optional[int] = None, table_name: Optional[str] = None, strict: bool = False):
    print(f"\n{BOLD}{CYAN}━━━ Data Contract Verification Gatekeeper ━━━{RESET}")
    if not os.path.exists(file_path):
        _err(f"Contract file not found: {file_path}")
        sys.exit(1)

    with open(file_path, "r", encoding="utf-8") as f:
        contract_content = f.read()

    _info(f"Submitting contract '{file_path}' to Dequa backend for verification...")
    payload = {
        "contract_yaml": contract_content,
        "connection_id": connection_id,
        "table_name": table_name,
        "strict_mode": strict
    }

    try:
        res = _post("/contracts/validate", payload)
        status_str = res.get("status", "FAIL")
        is_valid = res.get("is_valid", False)
        dataset = res.get("dataset", "unknown")
        violations = res.get("violations", [])
        warnings = res.get("warnings", [])

        print(f"  Dataset: {BOLD}{dataset}{RESET}")
        print(f"  Contract Columns: {res.get('total_contract_columns', 0)}")
        print(f"  Status: {GREEN if is_valid else RED}{status_str}{RESET}")

        if warnings:
            for w in warnings:
                _warn(f"[{w.get('issue')}] Column '{w.get('column')}': {w.get('message')}")

        if violations:
            print(f"\n{RED}{BOLD}Contract Breaking Change Violations ({len(violations)}):{RESET}")
            for v in violations:
                _err(f"[{v.get('severity')}] Column '{v.get('column')}': {v.get('message')}")
            print(f"\n{RED}❌ Data Contract Check FAILED. Blocking deployment.{RESET}\n")
            sys.exit(1)
        else:
            _ok("All schema data contract specifications satisfied!")
            print(f"\n{GREEN}✅ Data Contract Check PASSED.{RESET}\n")

    except Exception as e:
        _err(f"Data contract validation request failed: {e}")
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description="Dequa ETL IaC CLI & Gatekeeper")
    sub = parser.add_subparsers(dest="command", required=True)

    # check-contract
    p_check = sub.add_parser("check-contract", help="Validate a Data Contract YAML file against backend/live schema")
    p_check.add_argument("--file", "-f", required=True, help="Path to Data Contract YAML file")
    p_check.add_argument("--connection-id", type=int, help="Target connection ID to introspect DB schema")
    p_check.add_argument("--table", help="Target table name to validate against")
    p_check.add_argument("--strict", action="store_true", help="Fail on extra uncontracted columns")


    # apply
    p_apply = sub.add_parser("apply", help="Apply a YAML manifest to the backend")
    p_apply.add_argument("manifest", help="Path to the YAML manifest file")

    # plan
    p_plan = sub.add_parser("plan", help="Dry-run: show what would change")
    p_plan.add_argument("manifest", help="Path to the YAML manifest file")

    # destroy
    p_destroy = sub.add_parser("destroy", help="Delete resources described in a manifest")
    p_destroy.add_argument("manifest", help="Path to the YAML manifest file")

    # export
    p_export = sub.add_parser("export", help="Export current state as YAML")
    p_export.add_argument("--tenant-id", type=int, default=1, help="Tenant ID to export")

    # validate
    p_validate = sub.add_parser("validate", help="Validate a YAML contract locally")
    p_validate.add_argument("contract", help="Path to the YAML contract file")

    # docs
    p_docs = sub.add_parser("docs", help="Compile contract validations into a static HTML report")
    p_docs.add_argument("contract", help="Path to the YAML contract file")
    p_docs.add_argument("--output", default="contract_report.html", help="Path to write the HTML report")

    # incidents
    p_incidents = sub.add_parser("incidents", help="List incidents registry for a tenant")
    p_incidents.add_argument("--assigned-to", help="Filter by assignee email")
    p_incidents.add_argument("--tenant-id", type=int, default=1, help="Tenant ID to query")

    # alerts
    p_alerts = sub.add_parser("alerts", help="List alert feed notifications for a tenant")
    p_alerts.add_argument("--limit", type=int, default=10, help="Max items to return")
    p_alerts.add_argument("--tenant-id", type=int, default=1, help="Tenant ID to query")

    args = parser.parse_args()

    print(f"\n{BOLD}{CYAN}━━━ Dequa ETL • IaC CLI ━━━{RESET}")
    print(f"  API: {DEFAULT_BASE_URL}")

    if args.command == "check-contract":
        check_contract_cli(
            file_path=args.file,
            connection_id=args.connection_id,
            table_name=args.table,
            strict=args.strict
        )
        return

    if args.command == "export":
        export_state(args.tenant_id)
        return

    if args.command == "validate":
        success, _, _ = run_validation_workflow(args.contract)
        if not success:
            sys.exit(1)
        return

    if args.command == "docs":
        # Run validations to show logs in the doc
        try:
            _, results, contract = run_validation_workflow(args.contract)
            compile_docs(args.contract, args.output, results, contract)
        except Exception as e:
            _warn(f"Could not connect to database for live validations ({e}). Generating static specification doc instead.")
            compile_docs(args.contract, args.output)
        return

    if args.command == "incidents":
        list_incidents_cli(args.tenant_id, args.assigned_to)
        return

    if args.command == "alerts":
        list_alerts_cli(args.tenant_id, args.limit)
        return

    manifest = load_manifest(args.manifest)
    print(f"  Manifest: {args.manifest}")
    print(f"  Tenant: {manifest.get('tenant_id', 1)}")

    if args.command == "plan":
        print(f"\n{YELLOW}DRY RUN — no changes will be made{RESET}")
        conn_map = sync_connections(manifest, dry_run=True)
        sync_pipelines(manifest, conn_map, dry_run=True)
        print(f"\n{YELLOW}Plan complete. Run 'apply' to execute.{RESET}\n")

    elif args.command == "apply":
        conn_map = sync_connections(manifest)
        sync_pipelines(manifest, conn_map)
        print(f"\n{GREEN}Apply complete.{RESET}\n")

    elif args.command == "destroy":
        confirm = input(f"\n{RED}This will DELETE all resources in the manifest. Continue? [y/N]: {RESET}")
        if confirm.strip().lower() == "y":
            destroy_resources(manifest)
            print(f"\n{RED}Destroy complete.{RESET}\n")
        else:
            print("Aborted.")


if __name__ == "__main__":
    main()
