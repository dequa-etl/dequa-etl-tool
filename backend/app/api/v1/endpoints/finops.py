"""
FinOps & Warehouse Cost Analytics API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Body
from app.services.finops_service import finops_service
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/fleet-spend", summary="Consolidated fleet-wide compute spend summary")
async def get_fleet_spend(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns total monthly spend, data scanned in TB, query count, and 30-day trends."""
    return finops_service.get_fleet_spend_summary()


@router.get("/analyze", summary="Analyze spend for a specific warehouse connection")
async def analyze_connection_spend(
    connection_name: str = Query(..., description="Name of the warehouse connection"),
    engine: str = Query("snowflake", description="Engine type (snowflake, bigquery, databricks, etc.)"),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Analyzes execution logs for unpartitioned scans, query costs, and AI recommendations."""
    return finops_service.analyze_warehouse_spend(
        connection_name=connection_name,
        engine=engine
    )


@router.post("/analyze-custom", summary="Analyze custom query execution logs")
async def analyze_custom_logs(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Analyzes provided custom query logs for scan volume and compute cost."""
    connection_name = payload.get("connection_name", "custom_dwh")
    engine = payload.get("engine", "snowflake")
    query_logs = payload.get("query_logs", [])
    return finops_service.analyze_warehouse_spend(
        connection_name=connection_name,
        query_logs=query_logs,
        engine=engine
    )


@router.get("/budgets", summary="Get configured FinOps budgets")
async def get_budgets(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns configured budget limits and alerts."""
    return finops_service.get_budgets()


@router.post("/budgets/{budget_key}", summary="Create or update pipeline FinOps budget")
async def set_budget(
    budget_key: str,
    budget_data: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Sets monthly USD budget threshold and alert policy."""
    return finops_service.set_budget(budget_key, budget_data)
