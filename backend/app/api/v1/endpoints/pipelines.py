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
    deps.enforce_pipeline_quota(db, pipeline.tenant_id)

    db_pipeline = models.Pipeline(**pipeline.model_dump(), created_by=current_user.email)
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
    deps.enforce_daily_job_quota(db, tenant_id)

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


import re

def _mask_pii_value(val: str, pii_type: str) -> str:
    if not val:
        return val
    val_str = str(val).strip()
    if pii_type == "EMAIL":
        if "@" in val_str:
            parts = val_str.split("@", 1)
            local = parts[0]
            domain = parts[1]
            if len(local) > 2:
                return f"{local[0]}***{local[-1]}@{domain}"
            elif len(local) > 0:
                return f"{local[0]}***@{domain}"
            return f"***@{domain}"
        return "******"
    if pii_type == "SSN":
        return "***-**-****"
    if pii_type == "CREDIT_CARD":
        return "****-****-****-" + val_str[-4:] if len(val_str) >= 4 else "****"
    if pii_type == "PHONE":
        return val_str[:3] + "-***-****" if len(val_str) >= 7 else "***-***-***"
    return "[MASKED]"

def mask_mismatch_samples(samples: list, user_role: str) -> list:
    if not samples:
        return samples
    
    masked = []
    for s in samples:
        if not isinstance(s, dict):
            masked.append(s)
            continue
            
        col_name = str(s.get("column", ""))
        src_val = str(s.get("source_value", ""))
        tgt_val = str(s.get("target_value", ""))
        
        pii_type = None
        col_lower = col_name.lower()
        if "email" in col_lower:
            pii_type = "EMAIL"
        elif "phone" in col_lower or "telephone" in col_lower or "mobile" in col_lower:
            pii_type = "PHONE"
        elif "ssn" in col_lower or "social" in col_lower or "security" in col_lower:
            pii_type = "SSN"
        elif "card" in col_lower or "credit" in col_lower or "cc_num" in col_lower:
            pii_type = "CREDIT_CARD"
            
        # Regex checks on value patterns if column name didn't identify PII
        if not pii_type:
            for val in (src_val, tgt_val):
                if re.match(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$", val):
                    pii_type = "EMAIL"
                    break
                elif re.match(r"^\d{3}-\d{2}-\d{4}$", val):
                    pii_type = "SSN"
                    break
                elif re.match(r"^(?:\d{4}-){3}\d{4}$|^\d{16}$", val):
                    pii_type = "CREDIT_CARD"
                    break
                    
        if pii_type and user_role in ("viewer", "data_engineer"):
            s_copy = dict(s)
            s_copy["source_value"] = _mask_pii_value(src_val, pii_type)
            s_copy["target_value"] = _mask_pii_value(tgt_val, pii_type)
            masked.append(s_copy)
        else:
            masked.append(s)
    return masked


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
    
    job_resp = schemas.ValidationJobResponse.model_validate(job)
    user_role = current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)
    if user_role in ("viewer", "data_engineer") and job_resp.mismatch_samples:
        job_resp.mismatch_samples = mask_mismatch_samples(job_resp.mismatch_samples, user_role)
    return job_resp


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
    
    total = base.count()
    jobs = base.offset(skip).limit(limit).all()
    
    user_role = current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)
    
    job_items = []
    for job in jobs:
        job_resp = schemas.ValidationJobResponse.model_validate(job)
        if user_role in ("viewer", "data_engineer") and job_resp.mismatch_samples:
            job_resp.mismatch_samples = mask_mismatch_samples(job_resp.mismatch_samples, user_role)
        job_items.append(job_resp)
        
    return {"total": total, "items": job_items}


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
    db: Session = Depends(get_db),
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
        provider=payload.provider,
        db=db,
        tenant_id=current_user.tenant_id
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



class DbtRunRequest(BaseModel):
    project_dir: str
    target: Optional[str] = "dev"

@router.post("/run-dbt")
def run_dbt_project(
    payload: DbtRunRequest,
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    E5: Runs dbt build on the specified project directory.
    """
    from app.services.dbt_service import DbtService
    result = DbtService.run_dbt_build(payload.project_dir, payload.target)
    if result["status"] == "error":
        raise HTTPException(status_code=400, detail=result["message"])
    return result

class WebhookPayload(BaseModel):
    event: Optional[str] = None
    eventType: Optional[str] = None
    pipeline_name: Optional[str] = None
    pipeline_id: Optional[int] = None
    data: Optional[Dict[str, Any]] = None



@router.post("/webhook/trigger")
def webhook_trigger_pipeline(
    payload: WebhookPayload,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user_flexible)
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

    query = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == current_user.tenant_id,
        models.Pipeline.is_deleted == False
    )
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


from fastapi.responses import HTMLResponse
import yaml
docs_router = APIRouter()

@docs_router.get("/static-site", response_class=HTMLResponse)
def get_static_site_docs(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    E17: Auto-Generated Data Docs endpoint.
    Returns a premium standalone HTML page representation of the pipeline's contract and validation status.
    """
    import html as _html
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)
        
    contract_yaml = pipeline.contract_yaml or ""
    constraints = []
    db_type = "unknown"
    table = pipeline.source_table or "unknown"
    
    if contract_yaml:
        try:
            contract = yaml.safe_load(contract_yaml)
            if isinstance(contract, dict):
                constraints = contract.get("constraints", [])
                conn_def = contract.get("connection", {})
                db_type = conn_def.get("db_type", "unknown")
                table = contract.get("table", table)
        except Exception:
            pass
            
    latest_job = db.query(models.ValidationJob).filter(
        models.ValidationJob.pipeline_id == pipeline.id
    ).order_by(models.ValidationJob.started_at.desc()).first()
    
    results = []
    if latest_job:
        for r in latest_job.results:
            results.append({
                "column": r.metric_name.replace("mismatch_", "").replace("null_count_", ""),
                "check": r.metric_name,
                "status": "PASSED" if not r.is_anomaly else "FAILED",
                "message": f"Source: {r.source_value} | Target: {r.target_value}"
            })
            
    def getPipelineStatusBadge(status):
        if status == "passed":
            return '<span class="badge badge-passed">Passed</span>'
        elif status == "failed":
            return '<span class="badge badge-failed">Failed</span>'
        else:
            return f'<span class="badge badge-info">{status}</span>'

    badge_status = getPipelineStatusBadge(latest_job.status if latest_job else "none")

    safe_table = _html.escape(table)
    safe_pipeline_name = _html.escape(pipeline.name)
    safe_db_type = _html.escape(db_type)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Data Contract Report: {safe_table}</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&family=JetBrains+Mono:wght@400;700&display=swap');
        body {{
            background-color: #030712;
            color: #f3f4f6;
            font-family: 'Plus Jakarta Sans', sans-serif;
            margin: 0;
            padding: 2rem;
            line-height: 1.5;
        }}
        .container {{
            max-width: 900px;
            margin: 0 auto;
        }}
        .header {{
            border-bottom: 1px solid #1f2937;
            padding-bottom: 1.5rem;
            margin-bottom: 2rem;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }}
        .title {{
            font-size: 1.8rem;
            font-weight: 800;
            margin: 0;
            background: linear-gradient(to right, #3b82f6, #6366f1);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }}
        .subtitle {{
            color: #9ca3af;
            font-size: 0.875rem;
            margin-top: 0.25rem;
        }}
        .card {{
            background-color: #111827;
            border: 1px solid #1f2937;
            border-radius: 12px;
            padding: 1.5rem;
            margin-bottom: 1.5rem;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
        }}
        .card-title {{
            font-size: 1rem;
            font-weight: 700;
            margin-top: 0;
            margin-bottom: 1rem;
            color: #ffffff;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }}
        table {{
            width: 100%;
            border-collapse: collapse;
            font-size: 0.875rem;
        }}
        th, td {{
            text-align: left;
            padding: 0.75rem;
            border-bottom: 1px solid #1f2937;
        }}
        th {{
            color: #9ca3af;
            font-weight: 600;
        }}
        .badge {{
            display: inline-block;
            font-size: 0.75rem;
            font-weight: 700;
            padding: 0.25rem 0.5rem;
            border-radius: 4px;
            text-transform: uppercase;
        }}
        .badge-passed {{
            background-color: rgba(16, 185, 129, 0.15);
            color: #10b981;
            border: 1px solid rgba(16, 185, 129, 0.3);
        }}
        .badge-failed {{
            background-color: rgba(239, 68, 68, 0.15);
            color: #ef4444;
            border: 1px solid rgba(239, 68, 68, 0.3);
        }}
        .badge-info {{
            background-color: rgba(59, 130, 246, 0.15);
            color: #3b82f6;
            border: 1px solid rgba(59, 130, 246, 0.3);
        }}
        .font-mono {{
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.8rem;
            background-color: #030712;
            padding: 0.125rem 0.25rem;
            border-radius: 4px;
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div>
                <h1 class="title">Aegis Data Contract Docs</h1>
                <p class="subtitle">Declarative testing and specifications</p>
            </div>
            <span class="badge badge-info font-mono">{safe_db_type}</span>
        </div>

        <div class="card">
            <h2 class="card-title">Specification Target</h2>
            <table>
                <tr><th>Pipeline Name</th><td>{safe_pipeline_name}</td></tr>
                <tr><th>Table Name</th><td class="font-mono">{safe_table}</td></tr>
                <tr><th>Rules Defined</th><td>{len(constraints)} rule(s)</td></tr>
                <tr><th>Last Run Status</th><td>{badge_status}</td></tr>
            </table>
        </div>

        <div class="card">
            <h2 class="card-title">Live Validation Results</h2>
            {"<table>" if results else "<p>No validation execution logs available. Run validation to update.</p>"}
            {"" if not results else f'''
                <thead>
                    <tr>
                        <th>Metric</th>
                        <th>Status</th>
                        <th>Diagnostic Details</th>
                    </tr>
                </thead>
                <tbody>
            '''}
    """
    
    if results:
        for res in results:
            badge_html = getPipelineStatusBadge(res["status"].lower())
            html += f"""
                <tr>
                    <td class="font-mono">{_html.escape(res["check"])}</td>
                    <td>{badge_html}</td>
                    <td>{_html.escape(res["message"])}</td>
                </tr>
            """
        html += "</tbody></table>"
        
    html += """
        </div>
        
        <div class="card">
            <h2 class="card-title">Defined Assertions</h2>
            <table>
                <thead>
                    <tr>
                        <th>Column Name</th>
                        <th>Constraint Rules</th>
                    </tr>
                </thead>
                <tbody>
    """
    for c in constraints:
        rules = []
        for k, v in c.items():
            if k != "column":
                rules.append(_html.escape(f"{k}: {v}"))
        html += f"""
            <tr>
                <td class="font-mono">{_html.escape(str(c.get("column", "")))}</td>
                <td>{" | ".join(f'<span class="font-mono">{r}</span>' for r in rules)}</td>
            </tr>
        """
        
    html += """
                </tbody>
            </table>
        </div>
        
        <div style="text-align: center; color: #4b5563; font-size: 0.75rem; margin-top: 3rem;">
            Generated by Aegis Observability Engine &bull; Live SaaS Report Agent
        </div>
    </div>
</body>
</html>
    """
    return html

