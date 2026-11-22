import os
import sys
import inspect
import json

sys.path.insert(0, os.path.abspath("backend"))
os.environ["DATABASE_URL"] = "sqlite:///./inventory_test.db"
os.environ["SECRET_KEY"] = "dev-secret-key-change-in-prod-abc123xyz"

print("--- 1. EXTRACTING FROM OPENAPI & STARLETTE ---")
from app.main import app
schema = app.openapi()
paths = schema.get("paths", {})

http_endpoints = []
tag_groups = {}

for path, methods in paths.items():
    for method, op in methods.items():
        if method.lower() in ("get", "post", "put", "patch", "delete", "options", "head"):
            tags = op.get("tags", ["Uncategorized"])
            summary = op.get("summary", "") or op.get("description", "")
            first_line = summary.split("\n")[0] if summary else ""
            operation_id = op.get("operationId", "")
            endpoint_info = {
                "method": method.upper(),
                "path": path,
                "summary": first_line,
                "tags": tags,
                "operation_id": operation_id
            }
            http_endpoints.append(endpoint_info)
            for t in tags:
                tag_groups.setdefault(t, []).append(endpoint_info)

# WebSocket routes
ws_endpoints = []
for r in app.routes:
    if hasattr(r, "path") and "WebSocket" in str(type(r)):
        ws_endpoints.append({"path": r.path, "name": getattr(r, "name", "")})

print(f"Total OpenAPI Paths: {len(paths)}")
print(f"Total HTTP Operations: {len(http_endpoints)}")
print(f"Total Route Tags / Modules: {len(tag_groups)}")
print(f"Total WebSockets: {len(ws_endpoints)}")

print("\n--- 2. DATABASE MODELS ---")
import app.database.models as db_models
models = []
for name, obj in inspect.getmembers(db_models, inspect.isclass):
    if hasattr(obj, "__tablename__") and obj.__tablename__:
        cols = [c.name for c in getattr(obj, "__table__").columns]
        models.append({
            "class": name,
            "table": obj.__tablename__,
            "columns_count": len(cols),
            "columns": cols
        })
print(f"Total Database Models: {len(models)}")

print("\n--- 3. SERVICES ---")
services_dir = os.path.join("backend", "app", "services")
services = []
for f in sorted(os.listdir(services_dir)):
    if f.endswith(".py") and not f.startswith("__"):
        with open(os.path.join(services_dir, f), "r", encoding="utf-8", errors="ignore") as sf:
            lines = sf.readlines()
        services.append({"file": f, "lines": len(lines)})
print(f"Total Services: {len(services)}")

print("\n--- 4. FRONTEND COMPONENTS ---")
components_dir = os.path.join("frontend", "src", "components")
frontend_components = []
for f in sorted(os.listdir(components_dir)):
    if f.endswith(".tsx") or f.endswith(".jsx"):
        with open(os.path.join(components_dir, f), "r", encoding="utf-8", errors="ignore") as cf:
            lines = cf.readlines()
        frontend_components.append({"component": f, "lines": len(lines)})
print(f"Total Frontend Components: {len(frontend_components)}")

mcp_tools = [
    {"name": "dequa.list_connections", "role": "Viewer+", "purpose": "Connection Discovery", "desc": "Lists active database connections, warehouses, and file sources scoped strictly to tenant."},
    {"name": "dequa.prepare_strategy", "role": "Analyst+", "purpose": "Strategy Creation & Auto-Mapping", "desc": "Introspects schemas (250+ cols), calculates SHA-256 schema hash, classifies 3-tier confidence, and persists strategy with status PENDING_SIMULATION."},
    {"name": "dequa.simulate_strategy", "role": "Analyst+", "purpose": "Pre-flight Dry-Run", "desc": "Runs simulation on sampled records, forecasting runtime, memory MB, mismatch rate, and join key health score (100/100). Updates status to SIMULATED."},
    {"name": "dequa.approve_strategy", "role": "Approver+", "purpose": "Governance Sign-off Gate", "desc": "Formally records human sign-off or rejection. Blocks approval if simulation was not run (SIMULATION_REQUIRED)."},
    {"name": "dequa.execute_strategy", "role": "Admin+", "purpose": "Vectorized DuckDB Execution", "desc": "Enforces Admin role, Human Approval status, and re-validates SHA-256 schema hash against live database (aborts with SCHEMA_CHANGED_REAPPROVAL_REQUIRED if schema drifted)."},
    {"name": "dequa.get_strategy_history", "role": "Viewer+", "purpose": "Immutable Audit Trail", "desc": "Retrieves full chronological lifecycle event timeline (CREATED, SIMULATED, APPROVED, EXECUTED, ROLLED_BACK) from PostgreSQL strategy_events."},
    {"name": "dequa.detect_schema_drift", "role": "Viewer+", "purpose": "Observability", "desc": "Compares live table DDL against registered baselines to detect added, dropped, or mutated columns."},
    {"name": "dequa.incident_rca", "role": "Viewer+", "purpose": "AI Root Cause Diagnostics", "desc": "Analyzes failure symptoms, pipeline execution logs, and returns root-cause analysis and remediation SQL."},
    {"name": "dequa.apply_healing_patch", "role": "Admin+", "purpose": "Self-Healing Patch", "desc": "Applies vetted idempotent remediation SQL patch with rollback backup."},
    {"name": "dequa.get_telemetry", "role": "Viewer+", "purpose": "Metrics & SRE Observability", "desc": "Returns real-time execution counters, memory residency, and OpenTelemetry / Prometheus stats."}
]

inventory = {
    "summary": {
        "total_http_endpoints": len(http_endpoints),
        "total_websocket_endpoints": len(ws_endpoints),
        "total_models": len(models),
        "total_services": len(services),
        "total_frontend_components": len(frontend_components),
        "total_mcp_tools": len(mcp_tools),
        "total_tag_modules": len(tag_groups)
    },
    "tag_groups": tag_groups,
    "http_endpoints": http_endpoints,
    "ws_endpoints": ws_endpoints,
    "models": models,
    "services": services,
    "frontend_components": frontend_components,
    "mcp_tools": mcp_tools
}

with open("backend/scripts/inventory_data.json", "w") as out:
    json.dump(inventory, out, indent=2)

print("\nSaved full inventory to backend/scripts/inventory_data.json")
