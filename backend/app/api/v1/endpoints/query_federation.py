from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.core.error_handling import public_error_detail
from app.services.query_federation_service import query_federation_service

router = APIRouter()

class QueryRequest(BaseModel):
    query_sql: str

@router.get("/engines")
def get_query_engines(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List online query federation engines and acceleration status."""
    return query_federation_service.list_engines()

@router.get("/templates")
def get_query_templates(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Retrieve pre-built cross-source SQL query examples."""
    return query_federation_service.get_templates()

@router.post("/explain")
def explain_federated_plan(
    req: QueryRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Generate distributed execution plan and predicate pushdown breakdown."""
    return query_federation_service.explain_query_plan(req.query_sql)

@router.post("/execute")
def execute_federated_query(
    req: QueryRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Execute cross-database federated SQL query via DuckDB vectorized engine.

    Only read-only SELECT/WITH/EXPLAIN statements are accepted; anything else
    is rejected with a 400 before it reaches any query engine.
    """
    from app.services.db_helper import assert_read_only_sql
    try:
        assert_read_only_sql(req.query_sql)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=public_error_detail(
                exc,
                message="Invalid federated query: only read-only SELECT, WITH, or EXPLAIN statements are allowed",
                log_message="Federated query validation failed",
            ),
        ) from exc
    return query_federation_service.execute_query(req.query_sql)
