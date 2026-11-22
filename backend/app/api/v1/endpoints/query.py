import time
from typing import Optional, Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api import deps
from app.database import models
from app.database.session import get_db
from app.services.query_federation_service import query_federation_service
from app.services.db_helper import assert_read_only_sql

router = APIRouter()

class QueryExecutionRequest(BaseModel):
    engine: str = Field(default="direct", description="'direct' for pushdown, 'federated' for DuckDB")
    sql: str = Field(..., description="Read-only SQL query to execute")
    connection_id: Optional[int] = Field(default=None, description="Target database connection for direct mode")
    limit: Optional[int] = Field(default=200, description="Max result rows")

@router.post("/execute")
def execute_unified_query(
    req: QueryExecutionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    DEQ-102 Unified Query Execution Router.
    Routes queries to either:
    - DuckDB vectorized cross-source virtual engine (federated)
    - Database connection native pushdown engine (direct)
    """
    clean_sql = req.sql.strip()
    if not clean_sql:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    try:
        assert_read_only_sql(clean_sql)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    start_time = time.time()

    if req.engine == "federated":
        result = query_federation_service.execute_query(clean_sql)
        return {
            "status": "success",
            "engine": "federated",
            "columns": result.get("columns", []),
            "rows": result.get("data", []),
            "execution_time_ms": result.get("execution_time_ms", int((time.time() - start_time) * 1000)),
            "engine_used": result.get("engine_used", "DuckDB 1.0 (Vectorized In-Memory)")
        }

    # Direct pushdown execution
    if not req.connection_id:
        raise HTTPException(status_code=400, detail="connection_id is required for direct pushdown engine.")

    from app.api.v1.endpoints.connections import run_connection_test_query
    from app.schemas.connections import QueryRunnerRequest

    res = run_connection_test_query(
        connection_id=req.connection_id,
        req=QueryRunnerRequest(query=clean_sql),
        db=db,
        current_user=current_user
    )
    return {
        "status": "success",
        "engine": "direct",
        "columns": res.get("columns", []),
        "rows": res.get("rows", []),
        "execution_time_ms": res.get("execution_time_ms", int((time.time() - start_time) * 1000)),
        "engine_used": "Native Database Pushdown"
    }
