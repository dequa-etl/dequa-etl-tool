from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Any, Dict, List, Optional

from app.database.session import get_db, SessionLocal
from app.database import models
from app.schemas import core as schemas
from app.services.validation_engine import execute_validation_job, request_cancel
from app.services.scheduler_service import SchedulerService
from app.api import deps
from app.core.task_queue import submit_job


def _apply_schedule(pipeline) -> None:
    """Register or update scheduling for a pipeline in APScheduler."""
    if pipeline.is_scheduled and pipeline.schedule_interval:
        SchedulerService.schedule_pipeline(
            pipeline_id=pipeline.id,
            pipeline_name=pipeline.name,
            schedule_interval=pipeline.schedule_interval,
            tenant_id=pipeline.tenant_id,
        )
    else:
        SchedulerService.unschedule_pipeline(pipeline.id)

router = APIRouter()


def _run_job(job_id: int):
    db = SessionLocal()
    try:
        execute_validation_job(job_id, db)
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Pipeline CRUD
# ---------------------------------------------------------------------------

@router.post("/", response_model=schemas.PipelineResponse)
def create_pipeline(
    pipeline: schemas.PipelineCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(pipeline.tenant_id, current_user)

    db_pipeline = models.Pipeline(**pipeline.model_dump())
    db.add(db_pipeline)
    db.commit()
    db.refresh(db_pipeline)

    db.add(models.PipelineAuditLog(
        pipeline_id=db_pipeline.id,
        tenant_id=db_pipeline.tenant_id,
        action="create",
        changed_by=current_user.email,
        changes={"name": db_pipeline.name},
    ))
    db.commit()

    _apply_schedule(db_pipeline)
    return db_pipeline


@router.get("/", response_model=schemas.PaginatedResponse[schemas.PipelineResponse])
def get_pipelines(
    tenant_id: int,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)

    base = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.is_deleted == False,
    )
    total = base.count()
    items = base.offset(skip).limit(limit).all()
    return {"total": total, "items": items}


@router.get("/{pipeline_id}", response_model=schemas.PipelineResponse)
def get_pipeline(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False,
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)
    return pipeline


@router.put("/{pipeline_id}", response_model=schemas.PipelineResponse)
def update_pipeline(
    pipeline_id: int,
    pipeline_update: schemas.PipelineUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not db_pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(db_pipeline.tenant_id, current_user)

    changes = {}
    update_data = pipeline_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        old_val = getattr(db_pipeline, key)
        if old_val != value:
            changes[key] = {"old": old_val, "new": value}
        setattr(db_pipeline, key, value)

    db.commit()
    db.refresh(db_pipeline)

    if changes:
        db.add(models.PipelineAuditLog(
            pipeline_id=db_pipeline.id,
            tenant_id=db_pipeline.tenant_id,
            action="update",
            changed_by=current_user.email,
            changes=changes,
        ))
        db.commit()

    _apply_schedule(db_pipeline)
    return db_pipeline


@router.delete("/{pipeline_id}")
def delete_pipeline(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False,
    ).first()
    if not db_pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(db_pipeline.tenant_id, current_user)

    db.add(models.PipelineAuditLog(
        pipeline_id=pipeline_id,
        tenant_id=db_pipeline.tenant_id,
        action="delete",
        changed_by=current_user.email,
        changes={"name": db_pipeline.name},
    ))
    db_pipeline.is_deleted = True
    db.commit()
    SchedulerService.unschedule_pipeline(pipeline_id)
    return {"detail": "Pipeline soft-deleted successfully"}


# ---------------------------------------------------------------------------
# Soft-delete trash / restore
# ---------------------------------------------------------------------------

@router.get("/trash/tenant/{tenant_id}", response_model=schemas.PaginatedResponse[schemas.PipelineResponse])
def get_trash_pipelines(
    tenant_id: int,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)
    base = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.is_deleted == True,
    )
    return {"total": base.count(), "items": base.offset(skip).limit(limit).all()}


@router.post("/{pipeline_id}/restore", response_model=schemas.PipelineResponse)
def restore_pipeline(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not db_pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(db_pipeline.tenant_id, current_user)
    db_pipeline.is_deleted = False
    db.commit()
    db.refresh(db_pipeline)
    return db_pipeline


@router.delete("/{pipeline_id}/hard")
def hard_delete_pipeline(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not db_pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(db_pipeline.tenant_id, current_user)

    SchedulerService.unschedule_pipeline(pipeline_id)
    for job in db.query(models.ValidationJob).filter(models.ValidationJob.pipeline_id == pipeline_id).all():
        db.delete(job)
    db.delete(db_pipeline)
    db.commit()
    return {"detail": "Pipeline permanently deleted"}


# ---------------------------------------------------------------------------
# Validation jobs
# ---------------------------------------------------------------------------

@router.post("/{pipeline_id}/run", response_model=schemas.ValidationJobResponse)
def run_validation_job(
    pipeline_id: int,
    tenant_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)

    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.tenant_id == tenant_id,
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    job = models.ValidationJob(pipeline_id=pipeline_id, tenant_id=tenant_id, status="pending")
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        from app.services.validation_engine import broadcast_job_status
        broadcast_job_status(job)
    except Exception:
        pass

    submit_job(_run_job, job.id)
    return job


@router.post("/{pipeline_id}/trigger", response_model=schemas.ValidationJobResponse)
def trigger_pipeline_job(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user_flexible),
):
    """
    Programmatic endpoint to trigger a pipeline validation run (e.g. from GitHub Actions / CI/CD).
    Requires a valid Bearer Token or X-API-Key header.
    """
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False,
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    job = models.ValidationJob(
        pipeline_id=pipeline_id,
        tenant_id=pipeline.tenant_id,
        status="pending",
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        from app.services.validation_engine import broadcast_job_status
        broadcast_job_status(job)
    except Exception:
        pass

    submit_job(_run_job, job.id)
    return job


@router.post("/jobs/{job_id}/cancel")
def cancel_validation_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    deps.require_tenant_access(job.tenant_id, current_user)
    if job.status not in ("pending", "running"):
        raise HTTPException(status_code=400, detail=f"Cannot cancel job with status '{job.status}'")

    # Signal the running thread to stop at the next checkpoint
    request_cancel(job_id)

    # Immediately write 'cancelled' to DB so page refreshes see it right away.
    # The validation thread will also set it when it hits the next checkpoint —
    # both writes result in the same value so there is no conflict.
    from datetime import datetime
    job.status = "cancelled"
    job.completed_at = datetime.utcnow()
    db.commit()

    try:
        from app.services.validation_engine import broadcast_job_status
        broadcast_job_status(job)
    except Exception:
        pass

    return {"message": f"Cancellation requested for job {job_id}", "job_id": job_id}


@router.post("/jobs/{job_id}/rerun", response_model=schemas.ValidationJobResponse)
def rerun_validation_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    original = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not original:
        raise HTTPException(status_code=404, detail="Job not found")
    deps.require_tenant_access(original.tenant_id, current_user)
    if original.status in ("pending", "running"):
        raise HTTPException(status_code=400, detail=f"Cannot re-run job with status '{original.status}'")

    job = models.ValidationJob(
        pipeline_id=original.pipeline_id,
        tenant_id=original.tenant_id,
        status="pending",
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        from app.services.validation_engine import broadcast_job_status
        broadcast_job_status(job)
    except Exception:
        pass

    submit_job(_run_job, job.id)
    return job


@router.get("/jobs/{job_id}", response_model=schemas.ValidationJobResponse)
def get_validation_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user_flexible),
):
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    deps.require_tenant_access(job.tenant_id, current_user)
    return job


@router.get("/jobs/", response_model=schemas.PaginatedResponse[schemas.ValidationJobResponse])
def get_validation_jobs(
    tenant_id: int = 1,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)
    base = db.query(models.ValidationJob).filter(
        models.ValidationJob.tenant_id == tenant_id,
    ).order_by(models.ValidationJob.started_at.desc())
    return {"total": base.count(), "items": base.offset(skip).limit(limit).all()}


@router.delete("/jobs/{job_id}", status_code=204)
def delete_validation_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    deps.require_tenant_access(job.tenant_id, current_user)
    
    db.delete(job)
    db.commit()
    return None


class BulkDeleteRequest(BaseModel):
    job_ids: List[int]


@router.post("/jobs/bulk-delete", status_code=200)
def bulk_delete_validation_jobs(
    payload: BulkDeleteRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_admin),
):
    jobs = db.query(models.ValidationJob).filter(models.ValidationJob.id.in_(payload.job_ids)).all()
    
    for job in jobs:
        deps.require_tenant_access(job.tenant_id, current_user)
        db.delete(job)
        
    db.commit()
    return {"detail": f"Successfully deleted {len(jobs)} validation runs."}



# ---------------------------------------------------------------------------
# Audit logs
# ---------------------------------------------------------------------------

@router.get("/{pipeline_id}/audit-logs", response_model=List[schemas.PipelineAuditLogResponse])
def get_pipeline_audit_logs(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if pipeline:
        deps.require_resource_tenant(pipeline.tenant_id, current_user)
    return (
        db.query(models.PipelineAuditLog)
        .filter(models.PipelineAuditLog.pipeline_id == pipeline_id)
        .order_by(models.PipelineAuditLog.created_at.desc())
        .all()
    )


# ---------------------------------------------------------------------------
# #107 — Great Expectations suite import
# ---------------------------------------------------------------------------

class GESuiteImportRequest(BaseModel):
    suite: Dict[str, Any]          # raw GE ExpectationSuite JSON
    tenant_id: int
    pipeline_id: Optional[int] = None   # if set, merge rules into existing pipeline


GE_TYPE_MAP = {
    "expect_column_to_exist": "column_exists",
    "expect_column_values_to_not_be_null": "not_null",
    "expect_column_values_to_be_unique": "unique",
    "expect_column_values_to_be_between": "range",
    "expect_column_values_to_match_regex": "regex",
    "expect_table_row_count_to_be_between": "row_count_range",
    "expect_column_value_lengths_to_be_between": "length_range",
}


def _ge_expectation_to_rule(exp: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Convert a single GE expectation dict to an Aegis validation rule."""
    exp_type = exp.get("expectation_type", "")
    kwargs = exp.get("kwargs", {})
    rule_type = GE_TYPE_MAP.get(exp_type)
    if not rule_type:
        return None
    rule: Dict[str, Any] = {"type": rule_type}
    if "column" in kwargs:
        rule["column"] = kwargs["column"]
    if "min_value" in kwargs:
        rule["min"] = kwargs["min_value"]
    if "max_value" in kwargs:
        rule["max"] = kwargs["max_value"]
    if "regex" in kwargs:
        rule["pattern"] = kwargs["regex"]
    return rule


@router.post("/import-ge-suite")
def import_ge_suite(
    payload: GESuiteImportRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Parse a Great Expectations ExpectationSuite JSON and convert it to Aegis
    validation_rules.  If pipeline_id is provided the rules are merged into
    that pipeline; otherwise a dict of extracted rules is returned without
    persisting.
    """
    deps.require_tenant_access(payload.tenant_id, current_user)

    expectations = payload.suite.get("expectations", [])
    rules = [r for exp in expectations if (r := _ge_expectation_to_rule(exp)) is not None]
    suite_name = payload.suite.get("expectation_suite_name", "imported")

    if payload.pipeline_id:
        pipeline = db.query(models.Pipeline).filter(
            models.Pipeline.id == payload.pipeline_id,
            models.Pipeline.tenant_id == payload.tenant_id,
        ).first()
        if not pipeline:
            raise HTTPException(status_code=404, detail="Pipeline not found")
        existing = list(pipeline.validation_rules or [])
        existing.extend(rules)
        pipeline.validation_rules = existing
        db.add(models.PipelineAuditLog(
            pipeline_id=pipeline.id,
            tenant_id=pipeline.tenant_id,
            action="update",
            changed_by=current_user.email,
            changes={"ge_suite_import": suite_name, "rules_added": len(rules)},
        ))
        db.commit()
        db.refresh(pipeline)
        return {"detail": f"Imported {len(rules)} rules from '{suite_name}' into pipeline '{pipeline.name}'", "rules": rules}

    return {"detail": f"Parsed {len(rules)} rules from '{suite_name}' (dry-run — no pipeline_id provided)", "rules": rules}


# Email delivery is fully handled by the Alerts & Webhooks channel system.
# Configure an email channel in /notifications to receive pass/fail notifications.


# ---------------------------------------------------------------------------
# W7 — Acknowledged / Ignore Anomalies
# ---------------------------------------------------------------------------

@router.post("/{pipeline_id}/anomalies/acknowledge", response_model=schemas.AcknowledgedAnomalyResponse)
def acknowledge_anomaly(
    pipeline_id: int,
    anomaly: schemas.AcknowledgedAnomalyCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    # Check if this anomaly is already acknowledged
    existing = db.query(models.AcknowledgedAnomaly).filter(
        models.AcknowledgedAnomaly.pipeline_id == pipeline_id,
        models.AcknowledgedAnomaly.key_value == anomaly.key_value,
        models.AcknowledgedAnomaly.column_name == anomaly.column_name,
    ).first()
    if existing:
        return existing

    db_anomaly = models.AcknowledgedAnomaly(
        pipeline_id=pipeline_id,
        tenant_id=pipeline.tenant_id,
        key_value=anomaly.key_value,
        column_name=anomaly.column_name,
        reason=anomaly.reason,
        acknowledged_by=current_user.email,
    )
    db.add(db_anomaly)
    db.commit()
    db.refresh(db_anomaly)
    return db_anomaly


@router.get("/{pipeline_id}/anomalies/acknowledged", response_model=List[schemas.AcknowledgedAnomalyResponse])
def get_acknowledged_anomalies(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    return db.query(models.AcknowledgedAnomaly).filter(
        models.AcknowledgedAnomaly.pipeline_id == pipeline_id
    ).all()


@router.delete("/{pipeline_id}/anomalies/acknowledged/{anomaly_id}")
def revoke_acknowledged_anomaly(
    pipeline_id: int,
    anomaly_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    db_anomaly = db.query(models.AcknowledgedAnomaly).filter(
        models.AcknowledgedAnomaly.id == anomaly_id,
        models.AcknowledgedAnomaly.pipeline_id == pipeline_id
    ).first()
    if not db_anomaly:
        raise HTTPException(status_code=404, detail="Acknowledged anomaly not found")

    db.delete(db_anomaly)
    db.commit()
    return {"detail": "Ignored anomaly revoked successfully"}


@router.post("/suggest-mapping", response_model=schemas.SuggestMappingResponse)
def suggest_pipeline_mappings(
    payload: schemas.SuggestMappingRequest,
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Analyzes lists of source and target columns and returns suggested pairings
    with confidence scores and classification reasons.
    """
    from app.services.mapping_service import suggest_column_mappings
    suggestions = suggest_column_mappings(
        source_columns=payload.source_columns,
        target_columns=payload.target_columns,
        provider=payload.provider
    )
    return {"mappings": suggestions}


@router.post("/nlp-suggest", response_model=schemas.NlpPipelineSuggestionResponse)
def nlp_suggest_pipeline(
    payload: schemas.NlpPipelineSuggestionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Parses a natural language prompt to generate and suggest pipeline pre-fill fields.
    """
    deps.require_tenant_access(payload.tenant_id, current_user)
    from app.services.nlp_service import suggest_pipeline_from_nlp
    suggestion = suggest_pipeline_from_nlp(
        db=db,
        tenant_id=payload.tenant_id,
        prompt=payload.prompt,
        provider=payload.provider
    )
    return suggestion



class WebhookPayload(BaseModel):
    event: Optional[str] = None
    eventType: Optional[str] = None
    pipeline_name: Optional[str] = None
    pipeline_id: Optional[int] = None
    data: Optional[Dict[str, Any]] = None


@router.post("/webhook/trigger")
def webhook_trigger_pipeline(
    payload: WebhookPayload,
    db: Session = Depends(get_db)
):
    """
    I6: Webhook listener for Monte Carlo / dbt Cloud run completion notifications.
    Triggers validation pipeline runs automatically.
    """
    pipeline_id = payload.pipeline_id
    pipeline_name = payload.pipeline_name
    
    # Parse dbt Cloud webhook format if nested
    if payload.data and not pipeline_name:
        pipeline_name = payload.data.get("jobName") or payload.data.get("runStatus")
        
    if not pipeline_id and not pipeline_name:
        raise HTTPException(status_code=400, detail="Could not identify pipeline from payload.")
        
    query = db.query(models.Pipeline).filter(models.Pipeline.is_deleted == False)
    if pipeline_id:
        pipeline = query.filter(models.Pipeline.id == pipeline_id).first()
    else:
        pipeline = query.filter(models.Pipeline.name == pipeline_name).first()
        
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
        
    # Create new validation job
    job = models.ValidationJob(
        pipeline_id=pipeline.id,
        tenant_id=pipeline.tenant_id,
        status="pending"
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    
    submit_job(_run_job, job.id)
    return {
        "status": "success",
        "message": f"Webhook triggered pipeline '{pipeline.name}' execution.",
        "job_id": job.id
    }


@router.websocket("/ws/jobs")
async def websocket_jobs(websocket: WebSocket):
    from app.core.websocket import manager
    await manager.connect(websocket)
    try:
        while True:
            # maintain connection and listen for client disconnects
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
