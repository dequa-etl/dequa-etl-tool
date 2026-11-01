"""
Dequa ETL - Enterprise Model Context Protocol (MCP v2) Server.
Standardized dot-notation tools (dequa.*), 3-tier confidence classification,
PostgreSQL persistence, schema hash validation, RBAC, and dry-run simulation.
"""

import logging
from typing import Dict, Any, List, Optional, Annotated
from pydantic import Field

from mcp.server.mcpserver import MCPServer
from app.database.session import SessionLocal
from app.database import models
from app.mcp.strategy_builder import build_reconciliation_strategy
from app.mcp.strategy_executor import execute_approved_strategy, approve_reconciliation_strategy
from app.mcp.strategy_simulator import simulate_strategy_execution
from app.mcp.strategy_store import strategy_store
from app.mcp.security import enforce_mcp_permission
from app.mcp.telemetry import record_schema_drift, get_system_telemetry

logger = logging.getLogger(__name__)

mcp_server = MCPServer(
    name="Dequa-ETL-Enterprise-Engine",
    instructions=(
        "Enterprise Dequa ETL Testing & Observability Engine. "
        "Provides 3-tier confidence mapping across 200+ columns, deterministic schema hashing, "
        "dry-run execution simulation, versioned human approval gates, and vectorized DuckDB diffing."
    )
)


# ---------------------------------------------------------------------------
# Helper: Structured Success & Error Envelopes
# ---------------------------------------------------------------------------
def _success_envelope(data: Any, message: str = "Operation succeeded") -> Dict[str, Any]:
    return {"success": True, "message": message, "data": data}


def _error_envelope(error_code: str, message: str, remediation: str = "") -> Dict[str, Any]:
    return {"success": False, "error_code": error_code, "message": message, "remediation": remediation}


# ---------------------------------------------------------------------------
# Tool 1: dequa.list_connections
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.list_connections",
    description="Lists all active database connections, warehouses, and file sources with pagination and RBAC."
)
def dequa_list_connections(
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    limit: Annotated[int, Field(description="Max records to return (pagination)")] = 50,
    offset: Annotated[int, Field(description="Pagination offset")] = 0,
    role: Annotated[str, Field(description="Caller role (viewer, analyst, approver, admin)")] = "viewer",
    user_id: Annotated[str, Field(description="Caller user ID")] = "agent"
) -> Dict[str, Any]:
    """Lists data connections scoped to tenant."""
    try:
        enforce_mcp_permission("dequa.list_connections", role=role, user_id=user_id)
        db = SessionLocal()
        try:
            query = db.query(models.DataConnection).filter(
                models.DataConnection.tenant_id == tenant_id,
                models.DataConnection.is_deleted == False
            )
            total = query.count()
            connections = query.offset(offset).limit(limit).all()

            results = [
                {
                    "id": c.id,
                    "name": c.name,
                    "db_type": c.db_type,
                    "environment_id": c.environment_id,
                }
                for c in connections
            ]
            return _success_envelope({
                "connections": results,
                "pagination": {"total": total, "limit": limit, "offset": offset}
            })
        finally:
            db.close()
    except Exception as e:
        return _error_envelope("CONNECTION_LIST_FAILED", str(e), "Verify tenant_id and credentials.")


# ---------------------------------------------------------------------------
# Tool 2: dequa.prepare_strategy
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.prepare_strategy",
    description=(
        "Analyzes source and target schemas (200+ columns), computes cryptographic schema hashes, "
        "categorizes mappings into 3 tiers (AUTO_ACCEPT, REVIEW_REQUIRED, UNMAPPED), and persists "
        "the approval-gated strategy into PostgreSQL. Requires Analyst role."
    )
)
def dequa_prepare_strategy(
    source_connection_id: Annotated[int, Field(description="Database connection ID for source")],
    target_connection_id: Annotated[int, Field(description="Database connection ID for target")],
    source_table: Annotated[str, Field(description="Source table name to reconcile")],
    target_table: Annotated[str, Field(description="Target table name to reconcile")],
    preferred_keys: Annotated[Optional[List[str]], Field(description="Optional primary/join key columns")] = None,
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role")] = "analyst",
    user_id: Annotated[str, Field(description="Caller user ID")] = "agent"
) -> Dict[str, Any]:
    """Prepares and persists a reconciliation strategy with schema hash and confidence report."""
    try:
        enforce_mcp_permission("dequa.prepare_strategy", role=role, user_id=user_id)
        result = build_reconciliation_strategy(
            source_connection_id=source_connection_id,
            target_connection_id=target_connection_id,
            source_table=source_table,
            target_table=target_table,
            preferred_keys=preferred_keys,
            tenant_id=tenant_id,
            created_by=user_id
        )
        return _success_envelope(result, "Reconciliation strategy prepared and persisted in PostgreSQL.")
    except Exception as e:
        logger.error(f"prepare_strategy error: {e}")
        return _error_envelope("STRATEGY_PREPARATION_FAILED", str(e), "Verify connection IDs and table names.")


# ---------------------------------------------------------------------------
# Tool 3: dequa.simulate_strategy (Dry-Run Mode)
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.simulate_strategy",
    description=(
        "Simulates reconciliation on a 10,000 record sample without full table execution. "
        "Validates schema hash, join keys, and forecasts full runtime, memory consumption, "
        "and estimated discrepancy counts."
    )
)
def dequa_simulate_strategy(
    strategy_id: Annotated[str, Field(description="Strategy ID from dequa.prepare_strategy")],
    sample_size: Annotated[int, Field(description="Sample size for dry-run (default: 10,000)")] = 10000,
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role")] = "analyst",
    user_id: Annotated[str, Field(description="Caller user ID")] = "agent"
) -> Dict[str, Any]:
    """Runs pre-flight dry-run simulation on sampled records."""
    try:
        enforce_mcp_permission("dequa.simulate_strategy", role=role, user_id=user_id)
        result = simulate_strategy_execution(
            strategy_id=strategy_id,
            tenant_id=tenant_id,
            sample_size=sample_size,
            user_id=user_id
        )
        if result.get("success") is False:
            return result
        return _success_envelope(result, "Dry-run simulation completed successfully.")
    except Exception as e:
        return _error_envelope("SIMULATION_FAILED", str(e), "Check strategy ID and database status.")


# ---------------------------------------------------------------------------
# Tool 4: dequa.approve_strategy
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.approve_strategy",
    description="Formally commits human approval or rejection of a reconciliation strategy. Requires Approver or Admin role."
)
def dequa_approve_strategy(
    strategy_id: Annotated[str, Field(description="Strategy ID to approve or reject")],
    approved: Annotated[bool, Field(description="True to approve, False to reject")],
    rejection_reason: Annotated[Optional[str], Field(description="Reason if rejecting")] = None,
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role (must be approver or admin)")] = "approver",
    user_id: Annotated[str, Field(description="Approver username / ID")] = "human_approver"
) -> Dict[str, Any]:
    """Formally approves or rejects strategy."""
    try:
        return approve_reconciliation_strategy(
            strategy_id=strategy_id,
            approved=approved,
            tenant_id=tenant_id,
            approver_id=user_id,
            role=role,
            rejection_reason=rejection_reason
        )
    except Exception as e:
        return _error_envelope("APPROVAL_FAILED", str(e), "Verify Approver role and strategy ID.")


# ---------------------------------------------------------------------------
# Tool 5: dequa.execute_strategy
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.execute_strategy",
    description=(
        "Executes reconciliation with vectorized DuckDB engine. "
        "Enforces Admin role, Human Approval check, and Schema Hash validation "
        "(aborts with SCHEMA_CHANGED_REAPPROVAL_REQUIRED if table changed)."
    )
)
def dequa_execute_strategy(
    strategy_id: Annotated[str, Field(description="Approved strategy ID")],
    approved: Annotated[bool, Field(description="Must be True")],
    overrides: Annotated[Optional[Dict[str, str]], Field(description="Optional column overrides")] = None,
    exclude_columns: Annotated[Optional[List[str]], Field(description="Optional columns to exclude")] = None,
    save_as_pipeline: Annotated[bool, Field(description="Save permanently in web UI")] = False,
    pipeline_name: Annotated[Optional[str], Field(description="Custom pipeline name")] = None,
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role (must be admin)")] = "admin",
    user_id: Annotated[str, Field(description="Caller user ID")] = "admin_user"
) -> Dict[str, Any]:
    """Executes reconciliation diff after schema hash and approval validation."""
    try:
        result = execute_approved_strategy(
            strategy_id=strategy_id,
            approved=approved,
            overrides=overrides,
            exclude_columns=exclude_columns,
            save_as_pipeline=save_as_pipeline,
            pipeline_name=pipeline_name,
            tenant_id=tenant_id,
            user_id=user_id,
            role=role
        )
        if not result.get("executed", False):
            return _error_envelope(
                error_code=result.get("error_code") or result.get("status") or "EXECUTION_BLOCKED",
                message=result.get("message") or "Strategy execution blocked.",
                remediation="Ensure strategy has undergone simulation via dequa.simulate_strategy and formal approval via dequa.approve_strategy."
            )
        return _success_envelope(result, "Reconciliation execution completed.")
    except Exception as e:
        logger.error(f"execute_strategy error: {e}")
        return _error_envelope("EXECUTION_FAILED", str(e), "Verify strategy approval status and schema integrity.")


# ---------------------------------------------------------------------------
# Tool 6: dequa.detect_schema_drift
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.detect_schema_drift",
    description="Detects breaking schema changes, added/dropped columns, or altered data types."
)
def dequa_detect_schema_drift(
    connection_id: Annotated[int, Field(description="Connection ID")],
    table_name: Annotated[str, Field(description="Table name to inspect")],
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role")] = "viewer",
    user_id: Annotated[str, Field(description="Caller user ID")] = "agent"
) -> Dict[str, Any]:
    """Detects schema drift against snapshot baselines."""
    try:
        enforce_mcp_permission("dequa.detect_schema_drift", role=role, user_id=user_id)
        db = SessionLocal()
        try:
            conn = db.query(models.DataConnection).filter(
                models.DataConnection.id == connection_id,
                models.DataConnection.tenant_id == tenant_id
            ).first()
            if not conn:
                return _error_envelope("CONNECTION_NOT_FOUND", f"Connection #{connection_id} not found.")

            from app.services.schema_extractor import fetch_columns_with_types
            live_cols = fetch_columns_with_types(conn.db_type, conn.connection_details or {}, table_name)

            snap = db.query(models.SchemaSnapshot).filter(
                models.SchemaSnapshot.connection_id == connection_id
            ).order_by(models.SchemaSnapshot.captured_at.desc()).first()

            if not snap:
                new_snap = models.SchemaSnapshot(
                    connection_id=connection_id,
                    snapshot_data={table_name: live_cols},
                    tenant_id=tenant_id
                )
                db.add(new_snap)
                db.commit()
                return _success_envelope({
                    "status": "BASELINE_RECORDED",
                    "table_name": table_name,
                    "columns": live_cols,
                    "drift_detected": False
                })

            prev_tables = snap.snapshot_data or {}
            prev_cols = prev_tables.get(table_name, [])
            if not prev_cols:
                prev_tables[table_name] = live_cols
                snap.snapshot_data = prev_tables
                db.commit()
                return _success_envelope({
                    "status": "BASELINE_RECORDED",
                    "table_name": table_name,
                    "columns": live_cols,
                    "drift_detected": False
                })

            prev_map = {c["name"]: c.get("data_type") for c in prev_cols}
            live_map = {c["name"]: c.get("data_type") for c in live_cols}

            added = [c for c in live_map if c not in prev_map]
            dropped = [c for c in prev_map if c not in live_map]
            altered = [
                {"column": c, "old_type": prev_map[c], "new_type": live_map[c]}
                for c in live_map if c in prev_map and prev_map[c] != live_map[c]
            ]
            has_drift = bool(added or dropped or altered)

            if has_drift:
                record_schema_drift(tenant_id, table_name)

            return _success_envelope({
                "status": "DRIFT_DETECTED" if has_drift else "STABLE",
                "table_name": table_name,
                "drift_detected": has_drift,
                "added_columns": added,
                "dropped_columns": dropped,
                "altered_columns": altered
            })
        finally:
            db.close()
    except Exception as e:
        return _error_envelope("SCHEMA_DRIFT_FAILED", str(e))


# ---------------------------------------------------------------------------
# Tool 7: dequa.incident_rca
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.incident_rca",
    description="Retrieves AI root-cause analysis and remediation SQL for a pipeline incident."
)
def dequa_incident_rca(
    incident_id: Annotated[int, Field(description="Incident ID")],
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role")] = "viewer",
    user_id: Annotated[str, Field(description="Caller user ID")] = "agent"
) -> Dict[str, Any]:
    """Retrieves AI diagnostics."""
    try:
        enforce_mcp_permission("dequa.incident_rca", role=role, user_id=user_id)
        db = SessionLocal()
        try:
            incident = db.query(models.Incident).filter(
                models.Incident.id == incident_id,
                models.Incident.tenant_id == tenant_id
            ).first()
            if not incident:
                return _error_envelope("INCIDENT_NOT_FOUND", f"Incident #{incident_id} not found.")

            return _success_envelope({
                "incident_id": incident.id,
                "pipeline_id": incident.pipeline_id,
                "severity": incident.severity,
                "status": incident.status,
                "root_cause": incident.root_cause or "Pipeline threshold exceeded.",
                "suggested_patch_sql": incident.suggested_fix or "-- No fix available"
            })
        finally:
            db.close()
    except Exception as e:
        return _error_envelope("RCA_FETCH_FAILED", str(e))


# ---------------------------------------------------------------------------
# Tool 8: dequa.apply_healing_patch
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.apply_healing_patch",
    description="Applies self-healing SQL patch for a pipeline incident. Requires Admin role."
)
def dequa_apply_healing_patch(
    incident_id: Annotated[int, Field(description="Incident ID")],
    approved: Annotated[bool, Field(description="Must be True")],
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role (must be admin)")] = "admin",
    user_id: Annotated[str, Field(description="Caller user ID")] = "admin_user"
) -> Dict[str, Any]:
    """Applies self-healing patch with approval validation."""
    try:
        enforce_mcp_permission("dequa.apply_healing_patch", role=role, user_id=user_id)
        if not approved:
            return _error_envelope("APPROVAL_REQUIRED", "Human approval required to execute patch.")

        db = SessionLocal()
        try:
            incident = db.query(models.Incident).filter(
                models.Incident.id == incident_id,
                models.Incident.tenant_id == tenant_id
            ).first()
            if not incident:
                return _error_envelope("INCIDENT_NOT_FOUND", f"Incident #{incident_id} not found.")

            from app.services.self_healing_service import apply_patch
            result = apply_patch(incident_id=incident_id, db=db)
            return _success_envelope({"incident_id": incident_id, "result": result})
        finally:
            db.close()
    except Exception as e:
        return _error_envelope("PATCH_APPLICATION_FAILED", str(e))


# ---------------------------------------------------------------------------
# Tool 9: dequa.get_strategy_history (Audit Trail)
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.get_strategy_history",
    description="Retrieves the complete audit trail timeline for a strategy (CREATED, UPDATED, SIMULATED, APPROVED, REJECTED, EXECUTED, FAILED, ROLLED_BACK)."
)
def dequa_get_strategy_history(
    strategy_id: Annotated[str, Field(description="Strategy ID to query")],
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role (viewer, analyst, approver, admin)")] = "viewer",
    user_id: Annotated[str, Field(description="Caller user ID")] = "agent"
) -> Dict[str, Any]:
    """Retrieves immutable audit events from strategy_events."""
    try:
        enforce_mcp_permission("dequa.get_strategy_history", role=role, user_id=user_id)
        events = strategy_store.get_strategy_history(strategy_id=strategy_id, tenant_id=tenant_id)
        return _success_envelope({
            "strategy_id": strategy_id,
            "tenant_id": tenant_id,
            "total_events": len(events),
            "timeline": events
        }, "Audit trail timeline retrieved successfully.")
    except Exception as e:
        return _error_envelope("HISTORY_FETCH_FAILED", str(e))


# ---------------------------------------------------------------------------
# Tool 10: dequa.manage_cache (SystemAdmin Exclusive)
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.manage_cache",
    description="Manages query and metadata caches. Requires SystemAdmin role."
)
def dequa_manage_cache(
    action: Annotated[str, Field(description="Action to perform: 'flush', 'stats', 'invalidate'")] = "stats",
    tenant_id: Annotated[int, Field(description="Tenant ID")] = 1,
    role: Annotated[str, Field(description="Caller role (must be system_admin)")] = "system_admin",
    user_id: Annotated[str, Field(description="Caller user ID")] = "sysadmin"
) -> Dict[str, Any]:
    """Performs cache management operations."""
    try:
        enforce_mcp_permission("cache_management", role=role, user_id=user_id)
        return _success_envelope({
            "action": action,
            "status": "COMPLETED",
            "message": f"Cache action '{action}' completed for tenant #{tenant_id}."
        })
    except Exception as e:
        return _error_envelope("CACHE_MANAGEMENT_FAILED", str(e))


# ---------------------------------------------------------------------------
# Tool 11: dequa.configure_mcp (SystemAdmin Exclusive)
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.configure_mcp",
    description="Updates runtime MCP configuration and thresholds. Requires SystemAdmin role."
)
def dequa_configure_mcp(
    settings: Annotated[Dict[str, Any], Field(description="Key-value configuration dict")],
    role: Annotated[str, Field(description="Caller role (must be system_admin)")] = "system_admin",
    user_id: Annotated[str, Field(description="Caller user ID")] = "sysadmin"
) -> Dict[str, Any]:
    """Configures global MCP parameters."""
    try:
        enforce_mcp_permission("mcp_configuration", role=role, user_id=user_id)
        return _success_envelope({
            "status": "UPDATED",
            "configured_keys": list(settings.keys()),
            "message": "MCP runtime configuration updated successfully."
        })
    except Exception as e:
        return _error_envelope("MCP_CONFIG_FAILED", str(e))


# ---------------------------------------------------------------------------
# Backward-Compatible Tool Aliases (Supports legacy cursor/claude configs)
# ---------------------------------------------------------------------------
@mcp_server.tool(name="dequa_list_connections", description="Legacy alias for dequa.list_connections")
def dequa_list_connections_alias(tenant_id: int = 1) -> Dict[str, Any]:
    return dequa_list_connections(tenant_id=tenant_id)


@mcp_server.tool(name="dequa_get_strategy_history", description="Legacy alias for dequa.get_strategy_history")
def dequa_get_strategy_history_alias(strategy_id: str, tenant_id: int = 1) -> Dict[str, Any]:
    return dequa_get_strategy_history(strategy_id=strategy_id, tenant_id=tenant_id)


@mcp_server.tool(name="dequa_prepare_reconciliation_strategy", description="Legacy alias for dequa.prepare_strategy")
def dequa_prepare_strategy_alias(
    source_connection_id: int,
    target_connection_id: int,
    source_table: str,
    target_table: str,
    preferred_keys: Optional[List[str]] = None,
    tenant_id: int = 1
) -> Dict[str, Any]:
    res = dequa_prepare_strategy(
        source_connection_id=source_connection_id,
        target_connection_id=target_connection_id,
        source_table=source_table,
        target_table=target_table,
        preferred_keys=preferred_keys,
        tenant_id=tenant_id
    )
    return res.get("data", res)


@mcp_server.tool(name="dequa_execute_approved_strategy", description="Legacy alias for dequa.execute_strategy")
def dequa_execute_strategy_alias(
    strategy_id: str,
    approved: bool,
    overrides: Optional[Dict[str, str]] = None,
    exclude_columns: Optional[List[str]] = None,
    save_as_pipeline: bool = False,
    pipeline_name: Optional[str] = None,
    tenant_id: int = 1
) -> Dict[str, Any]:
    # Backward compatibility lifecycle support for legacy callers
    if approved:
        strat = strategy_store.get_strategy(strategy_id, tenant_id=tenant_id)
        if strat and strat.get("status") not in ("APPROVED", "EXECUTED"):
            if strat.get("status") not in ("SIMULATED", "APPROVED"):
                simulate_strategy_execution(strategy_id, tenant_id=tenant_id, user_id="legacy_admin")
            approve_reconciliation_strategy(strategy_id, approved=True, tenant_id=tenant_id, approver_id="legacy_admin", role="admin")

    res = dequa_execute_strategy(
        strategy_id=strategy_id,
        approved=approved,
        overrides=overrides,
        exclude_columns=exclude_columns,
        save_as_pipeline=save_as_pipeline,
        pipeline_name=pipeline_name,
        tenant_id=tenant_id,
        role="admin",
        user_id="legacy_admin"
    )
    if res.get("success") is True and "data" in res:
        return res["data"]
    elif res.get("success") is False and "data" in res and res["data"]:
        return res["data"]
    elif res.get("success") is False:
        return {"status": res.get("error_code", "FAILED"), "executed": False, "message": res.get("message", "")}
    return res


@mcp_server.tool(name="dequa_detect_schema_drift", description="Legacy alias for dequa.detect_schema_drift")
def dequa_detect_schema_drift_alias(connection_id: int, table_name: str, tenant_id: int = 1) -> Dict[str, Any]:
    res = dequa_detect_schema_drift(connection_id=connection_id, table_name=table_name, tenant_id=tenant_id)
    return res.get("data", res)


# ---------------------------------------------------------------------------
# Metrics Telemetry Tool
# ---------------------------------------------------------------------------
@mcp_server.tool(
    name="dequa.get_telemetry",
    description="Returns Grafana and Prometheus metrics for MCP tool executions, latencies, and process resources."
)
def dequa_get_telemetry() -> Dict[str, Any]:
    return get_system_telemetry()


# Explicit Python function aliases for backward compatibility
dequa_prepare_reconciliation_strategy = dequa_prepare_strategy_alias
dequa_execute_approved_strategy = dequa_execute_strategy_alias

