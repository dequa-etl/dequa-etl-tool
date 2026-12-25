"""
Lakehouse & Open Table Format (Iceberg / Delta) API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Body
from app.services.lakehouse_inspector import lakehouse_inspector
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/tables", summary="Get fleet catalog of lakehouse tables")
async def get_lakehouse_tables(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns all detected Iceberg, Delta Lake, and Hudi tables across warehouses."""
    return {"tables": lakehouse_inspector.get_lakehouse_catalog()}


@router.get("/inspect/{table_name}", summary="Inspect lakehouse table metadata and compaction")
async def inspect_lakehouse_table(
    table_name: str,
    format: str = Query("iceberg", description="Table format (iceberg, delta, hudi)"),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns snapshot lineage, compaction metrics, and maintenance DDL."""
    return lakehouse_inspector.inspect_table_format(
        table_name=table_name,
        table_type=format
    )


@router.post("/time-travel-diff", summary="Reconcile table state across two snapshot points")
async def time_travel_diff(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Compares table changes between two commit snapshots."""
    table_name = payload.get("table_name", "silver_events_stream")
    snapshot_a = payload.get("snapshot_a", "snap-9801")
    snapshot_b = payload.get("snapshot_b", "snap-9803")

    return lakehouse_inspector.compute_time_travel_diff(
        table_name=table_name,
        snapshot_a=snapshot_a,
        snapshot_b=snapshot_b
    )
