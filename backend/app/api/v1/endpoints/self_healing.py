from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel, Field

from app.api import deps
from app.database import models
from app.services.ai_rca_service import rca_engine
from app.services.gitops_correlator import gitops_correlator
from app.services.self_healing_service import self_healing_service

router = APIRouter()

class RCARequest(BaseModel):
    pipeline_id: int
    table_name: str
    failure_timestamp_iso: Optional[str] = "2026-07-23T12:00:00Z"
    lineage_nodes: Optional[List[Dict[str, Any]]] = []
    lineage_edges: Optional[List[Dict[str, Any]]] = []
    recent_job_history: Optional[List[Dict[str, Any]]] = []
    recent_commits: Optional[List[Dict[str, Any]]] = []

class PatchRequest(BaseModel):
    table_name: str
    violated_rules: List[str]

class BackfillExecuteRequest(BaseModel):
    table_name: str
    patch_sql: str
    approved_by: str = "admin@dequa.ai"

class RollbackRequest(BaseModel):
    event_id: str

@router.get("/active-anomalies")
def get_active_anomalies(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """List active anomalies and pipeline violations eligible for self-healing."""
    return self_healing_service.list_active_anomalies()

@router.get("/audit-log")
def get_remediation_audit_log(
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Retrieve history of all applied self-healing remediations."""
    return self_healing_service.get_audit_log()

@router.post("/rca", response_model=Dict[str, Any])
async def run_root_cause_analysis(
    request: RCARequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Run autonomous RCA analysis and correlate with Git commits."""
    rca_res = rca_engine.analyze_failure(
        target_pipeline_id=request.pipeline_id,
        target_table=request.table_name,
        lineage_nodes=request.lineage_nodes or [],
        lineage_edges=request.lineage_edges or [],
        recent_job_history=request.recent_job_history or []
    )

    correlated_commits = gitops_correlator.find_correlated_commits(
        failure_timestamp_iso=request.failure_timestamp_iso or "2026-07-23T12:00:00Z",
        recent_commits=request.recent_commits or []
    )

    rca_res["correlated_commits"] = correlated_commits
    return rca_res

@router.post("/generate-patch", response_model=Dict[str, Any])
async def generate_remediation_patch(
    request: PatchRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Generate SQL patch queries to fix failing/quarantined data."""
    return self_healing_service.generate_patch(
        table_name=request.table_name,
        violated_rules=request.violated_rules
    )

@router.post("/execute-backfill", response_model=Dict[str, Any])
async def execute_backfill_remediation(
    request: BackfillExecuteRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Execute approved SQL remediation patch against target database."""
    return self_healing_service.execute_remediation(
        table_name=request.table_name,
        patch_sql=request.patch_sql,
        approved_by=request.approved_by
    )

@router.post("/rollback", response_model=Dict[str, Any])
async def rollback_remediation(
    request: RollbackRequest,
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """Safely roll back an executed remediation event."""
    return self_healing_service.rollback_remediation(request.event_id)
