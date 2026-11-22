"""
Enterprise Multi-Tenant & RBAC Security Layer for Dequa MCP v2.
Enforces cryptographic tenant boundary isolation and strict role-based access control.
Supports Viewer, Analyst, Approver, Admin, and SystemAdmin roles.
"""

from typing import Optional, Union, Dict, Any, Set
from app.database import models

# Role Hierarchy Definition:
# Viewer: View-only results, connections, drift, audit history, telemetry
# Analyst: Viewer + Create Strategy + Simulate Dry-Run + Incident RCA
# Approver: Analyst + Approve/Reject Strategy
# Admin: Full operational control including Execute Strategy & Apply Healing Patches
# SystemAdmin: Admin + Tenant Management + MCP Configuration + Global Settings + Cache Management

ROLE_PERMISSIONS: Dict[str, Set[str]] = {
    "viewer": {
        "read",
        "dequa.list_connections",
        "dequa.detect_schema_drift",
        "dequa.incident_rca",
        "dequa.get_strategy_history",
        "dequa.get_telemetry",
        "view_results",
        "dequa.quality.get_run_results",
        "dequa.quality.get_diff",
        "dequa.platform.execute_query",
        "dequa.platform.list_cdc_connectors",
        "dequa.observability.get_health",
        "dequa.observability.get_metrics",
        "dequa.intelligence.search_catalog",
        "dequa.intelligence.get_lineage",
        "dequa.intelligence.discover_pii"
    },
    "analyst": {
        "read",
        "dequa.list_connections",
        "dequa.detect_schema_drift",
        "dequa.incident_rca",
        "dequa.get_strategy_history",
        "dequa.get_telemetry",
        "view_results",
        "dequa.prepare_strategy",
        "dequa.simulate_strategy",
        "create_strategy",
        "dequa.quality.get_run_results",
        "dequa.quality.get_diff",
        "dequa.platform.execute_query",
        "dequa.platform.list_cdc_connectors",
        "dequa.ai.profile_table",
        "dequa.ai.suggest_rules",
        "dequa.observability.get_health",
        "dequa.observability.get_metrics",
        "dequa.intelligence.search_catalog",
        "dequa.intelligence.get_lineage",
        "dequa.intelligence.discover_pii",
        "dequa.intelligence.analyze_blast_radius",
        "dequa.observability.create_incident"
    },
    "approver": {
        "read",
        "dequa.list_connections",
        "dequa.detect_schema_drift",
        "dequa.incident_rca",
        "dequa.get_strategy_history",
        "dequa.get_telemetry",
        "view_results",
        "dequa.prepare_strategy",
        "dequa.simulate_strategy",
        "create_strategy",
        "dequa.approve_strategy",
        "approve_strategy",
        "dequa.quality.get_run_results",
        "dequa.quality.get_diff",
        "dequa.platform.execute_query",
        "dequa.platform.list_cdc_connectors",
        "dequa.ai.profile_table",
        "dequa.ai.suggest_rules",
        "dequa.observability.get_health",
        "dequa.observability.get_metrics",
        "dequa.intelligence.search_catalog",
        "dequa.intelligence.get_lineage",
        "dequa.intelligence.discover_pii",
        "dequa.intelligence.analyze_blast_radius",
        "dequa.observability.create_incident",
        "dequa.platform.create_contract"
    },
    "admin": {
        "read",
        "dequa.list_connections",
        "dequa.detect_schema_drift",
        "dequa.incident_rca",
        "dequa.get_strategy_history",
        "dequa.get_telemetry",
        "view_results",
        "dequa.prepare_strategy",
        "dequa.simulate_strategy",
        "create_strategy",
        "dequa.approve_strategy",
        "approve_strategy",
        "dequa.execute_strategy",
        "execute_strategy",
        "dequa.apply_healing_patch",
        "admin",
        "dequa.quality.create_pipeline",
        "dequa.quality.update_pipeline",
        "dequa.quality.run_pipeline",
        "dequa.quality.get_run_results",
        "dequa.quality.get_diff",
        "dequa.platform.create_connection",
        "dequa.platform.execute_query",
        "dequa.platform.create_contract",
        "dequa.platform.register_schema",
        "dequa.platform.create_cdc_connector",
        "dequa.platform.list_cdc_connectors",
        "dequa.platform.create_reverse_etl_sync",
        "dequa.platform.trigger_reverse_etl_sync",
        "dequa.ai.profile_table",
        "dequa.ai.suggest_rules",
        "dequa.observability.create_incident",
        "dequa.observability.resolve_incident",
        "dequa.observability.get_health",
        "dequa.observability.get_metrics",
        "dequa.intelligence.search_catalog",
        "dequa.intelligence.get_lineage",
        "dequa.intelligence.analyze_blast_radius",
        "dequa.intelligence.discover_pii"
    },
    "system_admin": {
        "read",
        "dequa.list_connections",
        "dequa.detect_schema_drift",
        "dequa.incident_rca",
        "dequa.get_strategy_history",
        "dequa.get_telemetry",
        "view_results",
        "dequa.prepare_strategy",
        "dequa.simulate_strategy",
        "create_strategy",
        "dequa.approve_strategy",
        "approve_strategy",
        "dequa.execute_strategy",
        "execute_strategy",
        "dequa.apply_healing_patch",
        "admin",
        "dequa.quality.create_pipeline",
        "dequa.quality.update_pipeline",
        "dequa.quality.run_pipeline",
        "dequa.quality.get_run_results",
        "dequa.quality.get_diff",
        "dequa.platform.create_connection",
        "dequa.platform.execute_query",
        "dequa.platform.create_contract",
        "dequa.platform.register_schema",
        "dequa.platform.create_cdc_connector",
        "dequa.platform.list_cdc_connectors",
        "dequa.platform.create_reverse_etl_sync",
        "dequa.platform.trigger_reverse_etl_sync",
        "dequa.ai.profile_table",
        "dequa.ai.suggest_rules",
        "dequa.observability.create_incident",
        "dequa.observability.resolve_incident",
        "dequa.observability.get_health",
        "dequa.observability.get_metrics",
        "dequa.intelligence.search_catalog",
        "dequa.intelligence.get_lineage",
        "dequa.intelligence.analyze_blast_radius",
        "dequa.intelligence.discover_pii",
        # SystemAdmin exclusive privileges:
        "tenant_management",
        "mcp_configuration",
        "global_settings",
        "cache_management",
        "dequa.manage_cache",
        "dequa.configure_mcp",
        "system_admin"
    }
}

# Alias legacy and alternate roles for backward compatibility
ROLE_ALIASES = {
    "system_admin": "system_admin",
    "systemadmin": "system_admin",
    "superadmin": "system_admin",
    "admin": "admin",
    "administrator": "admin",
    "tenant_admin": "admin",
    "data_engineer": "approver",  # Engineers can prepare & approve
    "engineer": "approver",
    "approver": "approver",
    "analyst": "analyst",
    "viewer": "viewer"
}


def normalize_role(role: Union[str, models.RoleEnum, None]) -> str:
    """Normalizes any role string or enum to canonical viewer/analyst/approver/admin/system_admin."""
    if role is None:
        return "analyst"  # Default MCP agent execution persona
    if hasattr(role, "value"):
        role_str = str(role.value).lower()
    else:
        role_str = str(role).lower()
    return ROLE_ALIASES.get(role_str, "viewer")


def enforce_mcp_permission(action: str, role: Union[str, models.RoleEnum, None], user_id: str = "agent"):
    """
    Enforces RBAC permission for a given MCP action.
    Raises PermissionError if unauthorized.
    """
    canonical_role = normalize_role(role)
    if canonical_role == "system_admin":
        return  # SystemAdmin has full global override

    allowed_actions = ROLE_PERMISSIONS.get(canonical_role, set())

    if action not in allowed_actions:
        raise PermissionError(
            f"RBAC Access Denied: User '{user_id}' with role '{canonical_role}' "
            f"is not permitted to perform '{action}'. Required role: "
            f"{_get_min_role_for_action(action)}."
        )


def _get_min_role_for_action(action: str) -> str:
    for r in ["viewer", "analyst", "approver", "admin", "system_admin"]:
        if action in ROLE_PERMISSIONS.get(r, set()):
            return "SystemAdmin" if r == "system_admin" else r.capitalize()
    return "Admin"


def enforce_tenant_isolation(
    tenant_id: int,
    target_tenant_id: int,
    resource_name: str = "resource",
    role: Optional[Union[str, models.RoleEnum]] = None
):
    """
    Guarantees strict tenant boundary.
    Tenant A must never be able to access Tenant B's data or strategies.
    SystemAdmin may inspect cross-tenant resources for platform diagnostics.
    """
    if role and normalize_role(role) == "system_admin":
        return  # SystemAdmin allowed global multi-tenant visibility

    if tenant_id != target_tenant_id:
        raise PermissionError(
            f"Tenant Isolation Violation: Active tenant #{tenant_id} cannot access "
            f"{resource_name} belonging to tenant #{target_tenant_id}."
        )
