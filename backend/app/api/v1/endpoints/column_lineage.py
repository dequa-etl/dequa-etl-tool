"""
Column Lineage & Blast Radius Simulation API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Body
from app.services.column_lineage_service import column_lineage_service
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/graph", summary="Get complete column lineage dependency graph")
async def get_lineage_graph(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns column-to-column DAG nodes and transformation edges."""
    return column_lineage_service.get_column_graph()


@router.post("/simulate-blast-radius", summary="Simulate blast radius impact for column change")
async def simulate_blast_radius(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Recursively computes all downstream marts, reports, and syncs affected by a schema change."""
    target_table = payload.get("target_table", "raw_orders")
    target_column = payload.get("target_column", "total_amount")
    mutation_type = payload.get("mutation_type", "DROP_COLUMN")

    return column_lineage_service.simulate_blast_radius(
        target_table=target_table,
        target_column=target_column,
        mutation_type=mutation_type
    )
