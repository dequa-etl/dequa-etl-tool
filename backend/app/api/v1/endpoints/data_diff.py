"""
Interactive Tabular Data Diff & Visual Reconciliation API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Body
from app.services.data_diff_service import data_diff_service
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/tables", summary="List available database tables for comparison")
async def list_tables(
    current_user: Any = Depends(get_current_user_flexible)
) -> List[Dict[str, Any]]:
    """Returns database tables available for comparison with estimated row counts."""
    return data_diff_service.list_available_tables()


@router.get("/demo-diff", summary="Generate interactive demo tabular diff")
async def get_demo_diff(
    table_name: str = Query("raw_orders", description="Source table name"),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns real cell-level diff matrix comparing PostgreSQL raw_orders against staging_orders."""
    return data_diff_service.generate_demo_diff(table_name=table_name)


@router.post("/compare-tables", summary="Compare two physical database tables cell-by-cell")
async def compare_tables(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Compares source_table and target_table from PostgreSQL, returning fine-grained cell diffs."""
    source_table = payload.get("source_table", "raw_orders")
    target_table = payload.get("target_table", "staging_orders")
    key_columns = payload.get("key_columns", ["order_id"])

    return data_diff_service.compare_database_tables(
        source_table=source_table,
        target_table=target_table,
        key_columns=key_columns
    )


@router.post("/compare-records", summary="Compare two record batches cell-by-cell")
async def compare_custom_records(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Compares source_records and target_records, returning fine-grained cell diffs."""
    source_records = payload.get("source_records", [])
    target_records = payload.get("target_records", [])
    key_columns = payload.get("key_columns", [])
    compare_columns = payload.get("compare_columns")

    if not source_records and not target_records:
        raise HTTPException(status_code=400, detail="Must provide at least source or target records.")

    return data_diff_service.compare_records(
        source_records=source_records,
        target_records=target_records,
        key_columns=key_columns,
        compare_columns=compare_columns
    )
