"""
Orchestration API Endpoints
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from datetime import datetime
from pydantic.config import ConfigDict
from pydantic import field_serializer

from app.database.session import get_db
from app.database import models
from app.api import deps
from app.core.error_handling import public_error_detail
from app.services.orchestration_service import (
    get_orchestration_manager,
    WorkflowStatus,
    RunStatus,
    NodeType,
    NodeStatus,
)

router = APIRouter()


class WorkflowCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    definition_yaml: str = Field(..., min_length=1)
    description: str = ""
    schedule_cron: Optional[str] = None
    event_triggers: Optional[List[Dict[str, Any]]] = None


class WorkflowUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    definition_yaml: Optional[str] = None
    schedule_cron: Optional[str] = None
    event_triggers: Optional[List[Dict[str, Any]]] = None
    max_concurrent_runs: Optional[int] = None
    timeout_seconds: Optional[int] = None
    retry_policy: Optional[Dict[str, Any]] = None


class WorkflowResponse(BaseModel):
    id: int
    name: str
    description: str
    definition_yaml: str
    version: int
    status: str
    schedule_cron: Optional[str]
    event_triggers: Optional[List[Dict[str, Any]]]
    max_concurrent_runs: int
    timeout_seconds: int
    retry_policy: Optional[Dict[str, Any]]
    last_run_at: Optional[datetime] = None
    last_run_status: Optional[str]
    next_run_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[str]

    model_config = ConfigDict(from_attributes=True)

    @field_serializer('created_at', 'updated_at', 'last_run_at', 'next_run_at')
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        return dt.isoformat() if dt else None


class WorkflowRunResponse(BaseModel):
    id: int
    workflow_id: int
    status: str
    triggered_by: Optional[str]
    trigger_payload: Optional[Dict[str, Any]]
    dag_state: Optional[Dict[str, Any]]
    current_node: Optional[str]
    started_at: datetime
    completed_at: Optional[datetime] = None
    error_message: Optional[str]

    model_config = ConfigDict(from_attributes=True)

    @field_serializer('started_at', 'completed_at')
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        return dt.isoformat() if dt else None


class TriggerRequest(BaseModel):
    trigger_payload: Optional[Dict[str, Any]] = None


@router.post("/", response_model=WorkflowResponse, status_code=status.HTTP_201_CREATED)
def create_workflow(
    workflow_data: WorkflowCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Create a new orchestration workflow."""
    manager = get_orchestration_manager()

    workflow, result = manager.create_workflow(
        db=db,
        tenant_id=current_user.tenant_id,
        name=workflow_data.name,
        definition_yaml=workflow_data.definition_yaml,
        description=workflow_data.description,
        schedule_cron=workflow_data.schedule_cron,
        event_triggers=workflow_data.event_triggers,
        created_by=current_user.email,
    )

    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result.get("message", "Creation failed"))

    return workflow


@router.get("/tenant/{tenant_id}", response_model=List[WorkflowResponse])
def list_workflows(
    tenant_id: int,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all workflows for a tenant."""
    deps.require_tenant_access(tenant_id, current_user)

    manager = get_orchestration_manager()
    workflow_status = WorkflowStatus(status) if status else None
    workflows = manager.list_workflows(db, tenant_id, status=workflow_status)

    return workflows


@router.get("/runs/{run_id}", response_model=WorkflowRunResponse)
def get_workflow_run(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get a specific workflow run."""
    manager = get_orchestration_manager()
    run = manager.get_run(db, run_id)

    if not run:
        raise HTTPException(status_code=404, detail="Run not found")

    workflow = manager.get_workflow(db, run.workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    deps.require_resource_tenant(workflow.tenant_id, current_user)
    return run


@router.post("/runs/{run_id}/cancel")
def cancel_workflow_run(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Cancel a running workflow."""
    manager = get_orchestration_manager()
    result = manager.cancel_run(db, run_id)

    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result.get("message", "Cancellation failed"))

    return result


@router.post("/validate")
def validate_workflow_definition(
    definition_yaml: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Validate a workflow definition YAML without creating it."""
    manager = get_orchestration_manager()

    try:
        definition = manager.engine.parse_workflow(definition_yaml)
        dag_errors = definition.validate_dag()

        if dag_errors:
            return {"valid": False, "errors": dag_errors}

        execution_order = definition.get_execution_order()

        return {
            "valid": True,
            "name": definition.name,
            "version": definition.version,
            "node_count": len(definition.nodes),
            "execution_levels": len(execution_order),
            "nodes": [
                {"id": n.id, "name": n.name, "type": n.type.value, "dependencies": n.dependencies}
                for n in definition.nodes
            ],
        }
    except Exception as e:
        return {
            "valid": False,
            "errors": [public_error_detail(e, message="Workflow validation failed", log_message="Workflow validation failed")],
        }


@router.get("/node-types")
def list_node_types():
    """List all supported node types."""
    return {
        "node_types": [
            {"value": nt.value, "label": nt.value.replace("_", " ").title(), "description": _get_node_description(nt)}
            for nt in NodeType
        ],
        "statuses": [ns.value for ns in NodeStatus],
    }


@router.get("/{workflow_id}", response_model=WorkflowResponse)
def get_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get a workflow by ID."""
    manager = get_orchestration_manager()
    workflow = manager.get_workflow(db, workflow_id)

    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    deps.require_resource_tenant(workflow.tenant_id, current_user)
    return workflow


@router.put("/{workflow_id}", response_model=WorkflowResponse)
def update_workflow(
    workflow_id: int,
    workflow_update: WorkflowUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Update a workflow (only draft workflows)."""
    manager = get_orchestration_manager()
    workflow = manager.get_workflow(db, workflow_id)

    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    deps.require_resource_tenant(workflow.tenant_id, current_user)

    if workflow.status != WorkflowStatus.DRAFT.value:
        raise HTTPException(status_code=400, detail="Only draft workflows can be updated")

    update_data = workflow_update.model_dump(exclude_unset=True)

    # Validate YAML if provided
    if "definition_yaml" in update_data:
        try:
            manager.engine.parse_workflow(update_data["definition_yaml"])
        except Exception as e:
            raise HTTPException(
                status_code=400,
                detail=public_error_detail(e, message="Invalid workflow definition", log_message="Workflow definition parse failed"),
            )

    for key, value in update_data.items():
        setattr(workflow, key, value)

    db.commit()
    db.refresh(workflow)
    return workflow


@router.post("/{workflow_id}/deploy")
def deploy_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Deploy (activate) a workflow."""
    manager = get_orchestration_manager()
    result = manager.deploy_workflow(db, workflow_id)

    if result["status"] == "error":
        raise HTTPException(
            status_code=400,
            detail=public_error_detail(log_message="Workflow deployment failed"),
        )

    return result


@router.post("/{workflow_id}/trigger")
def trigger_workflow(
    workflow_id: int,
    request: TriggerRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Manually trigger a workflow run."""
    manager = get_orchestration_manager()
    result = manager.trigger_workflow(db, workflow_id, request.trigger_payload, triggered_by="api")

    if result["status"] == "error":
        raise HTTPException(
            status_code=400,
            detail=public_error_detail(log_message="Workflow trigger failed"),
        )

    return result


@router.post("/{workflow_id}/pause")
def pause_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Pause an active workflow."""
    workflow = db.query(models.OrchestrationWorkflow).filter(models.OrchestrationWorkflow.id == workflow_id).first()

    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    deps.require_resource_tenant(workflow.tenant_id, current_user)

    if workflow.status != WorkflowStatus.ACTIVE.value:
        raise HTTPException(status_code=400, detail="Only active workflows can be paused")

    workflow.status = WorkflowStatus.PAUSED.value
    db.commit()

    return {"status": "success", "message": "Workflow paused"}


@router.post("/{workflow_id}/resume")
def resume_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Resume a paused workflow."""
    workflow = db.query(models.OrchestrationWorkflow).filter(models.OrchestrationWorkflow.id == workflow_id).first()

    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    deps.require_resource_tenant(workflow.tenant_id, current_user)

    if workflow.status != WorkflowStatus.PAUSED.value:
        raise HTTPException(status_code=400, detail="Only paused workflows can be resumed")

    workflow.status = WorkflowStatus.ACTIVE.value
    db.commit()

    return {"status": "success", "message": "Workflow resumed"}


@router.delete("/{workflow_id}")
def delete_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    """Delete a workflow."""
    workflow = db.query(models.OrchestrationWorkflow).filter(models.OrchestrationWorkflow.id == workflow_id).first()

    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    deps.require_resource_tenant(workflow.tenant_id, current_user)

    # Delete associated runs
    db.query(models.OrchestrationRun).filter(models.OrchestrationRun.workflow_id == workflow_id).delete()

    db.delete(workflow)
    db.commit()

    return {"detail": "Workflow deleted successfully"}


@router.get("/{workflow_id}/runs", response_model=List[WorkflowRunResponse])
def get_workflow_runs(
    workflow_id: int,
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Get run history for a workflow."""
    manager = get_orchestration_manager()
    workflow = manager.get_workflow(db, workflow_id)

    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    deps.require_resource_tenant(workflow.tenant_id, current_user)
    runs = manager.get_run_history(db, workflow_id, limit)

    return runs


def _get_node_description(node_type: NodeType) -> str:
    descriptions = {
        NodeType.VALIDATION: "Run a data validation pipeline",
        NodeType.CDC_SYNC: "Control CDC connector (start/stop/status)",
        NodeType.REVERSE_ETL: "Execute a reverse ETL sync",
        NodeType.DBT_RUN: "Run dbt models",
        NodeType.SQL_SCRIPT: "Execute SQL script on a database",
        NodeType.PYTHON_SCRIPT: "Execute Python script (sandboxed)",
        NodeType.HTTP_REQUEST: "Make HTTP request to external API",
        NodeType.CONDITION: "Evaluate condition for branching",
        NodeType.WAIT: "Wait for duration or condition",
    }
    return descriptions.get(node_type, "")
