from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Any, Dict, List, Optional
import csv, io, json as _json, os, re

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
    current_user: models.User = Depends(deps.require_data_engineer),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_write_access),
):
    deps.require_tenant_access(pipeline.tenant_id, current_user)
    deps.enforce_pipeline_quota(db, pipeline.tenant_id)

    payload_data = pipeline.model_dump()
    if payload_data.get("target_conn_id") is None:
        payload_data["target_conn_id"] = payload_data.get("source_conn_id")
    if payload_data.get("target_table") is None:
        payload_data["target_table"] = payload_data.get("source_table")
    if payload_data.get("source_conn_id") == payload_data.get("target_conn_id") and payload_data.get("source_table") == payload_data.get("target_table"):
        fmt_cfg = payload_data.get("format_config") or {}
        if "validation_mode" not in fmt_cfg:
            fmt_cfg["validation_mode"] = "single"
            payload_data["format_config"] = fmt_cfg

    db_pipeline = models.Pipeline(
        **payload_data,
        created_by=current_user.email,
        owner_user_id=current_user.id,
        environment_id=environment_id,
    )
    db.add(db_pipeline)
    db.commit()
    db.refresh(db_pipeline)

    # Persist the validation type in the audit record so single-table audits and
    # cross-table comparisons are distinguishable in the audit trail.
    fmt_cfg = db_pipeline.format_config or {}
    validation_mode = fmt_cfg.get("validation_mode")
    comparison_strategy = fmt_cfg.get("comparison_strategy")
    if not validation_mode:
        same_scope = (
            db_pipeline.source_conn_id == db_pipeline.target_conn_id
            and db_pipeline.source_table == db_pipeline.target_table
        )
        validation_mode = "single" if same_scope else "cross"

    db.add(models.PipelineAuditLog(
        pipeline_id=db_pipeline.id,
        tenant_id=db_pipeline.tenant_id,
        action="create",
        changed_by=current_user.email,
        changes={
            "name": db_pipeline.name,
            "source_table": db_pipeline.source_table,
            "target_table": db_pipeline.target_table,
            "validation_mode": validation_mode,
            "comparison_strategy": comparison_strategy,
        },
    ))
    db.commit()

    _apply_schedule(db_pipeline)
    return db_pipeline


@router.get("/", response_model=schemas.PaginatedResponse[schemas.PipelineResponse])
def get_pipelines(
    tenant_id: int,
    skip: int = 0,
    limit: int = 500,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_view_access),
):
    deps.require_tenant_access(tenant_id, current_user)

    base = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.is_deleted == False,
        models.Pipeline.environment_id == environment_id,
    )
    # Non-admins only see public pipelines + their own private ones
    if current_user.role not in ("admin", "superadmin"):
        base = base.filter(
            or_(
                models.Pipeline.is_private == False,
                models.Pipeline.owner_user_id == current_user.id,
            )
        )
    total = base.count()
    items = base.order_by(models.Pipeline.created_at.desc().nullslast(), models.Pipeline.id.desc()).offset(skip).limit(limit).all()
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

    # Scoped environment check
    env_role = deps.get_environment_role(db, current_user, db_pipeline.environment_id)
    env_role_val = env_role.value if hasattr(env_role, 'value') else str(env_role)
    if env_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to this environment.")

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

    # Scoped environment check
    env_role = deps.get_environment_role(db, current_user, db_pipeline.environment_id)
    env_role_val = env_role.value if hasattr(env_role, 'value') else str(env_role)
    if env_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to this environment.")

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

def _assert_no_active_job(db, pipeline_id: int) -> None:
    """Raise 409 if a pending or running job already exists for this pipeline."""
    active = db.query(models.ValidationJob).filter(
        models.ValidationJob.pipeline_id == pipeline_id,
        models.ValidationJob.status.in_(["pending", "running"]),
    ).first()
    if active:
        raise HTTPException(
            status_code=409,
            detail=f"A validation job (#{active.id}) is already {active.status} for this pipeline. "
                   "Wait for it to finish or cancel it before starting a new run.",
        )


@router.post("/{pipeline_id}/run", response_model=schemas.ValidationJobResponse)
def run_validation_job(
    pipeline_id: int,
    tenant_id: int = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    if tenant_id is None:
        tenant_id = current_user.tenant_id
    deps.require_tenant_access(tenant_id, current_user)
    deps.enforce_daily_job_quota(db, tenant_id)

    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.tenant_id == tenant_id,
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    _assert_no_active_job(db, pipeline_id)

    job = models.ValidationJob(pipeline_id=pipeline_id, tenant_id=tenant_id, status="pending", environment_id=pipeline.environment_id)
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        from app.services.validation_engine import broadcast_job_status
        broadcast_job_status(job)
    except Exception as _be:
        import logging; logging.getLogger(__name__).warning("broadcast_job_status failed: %s", _be)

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

    _assert_no_active_job(db, pipeline_id)

    job = models.ValidationJob(
        pipeline_id=pipeline_id,
        tenant_id=pipeline.tenant_id,
        status="pending",
        environment_id=pipeline.environment_id,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        from app.services.validation_engine import broadcast_job_status
        broadcast_job_status(job)
    except Exception as _be:
        import logging; logging.getLogger(__name__).warning("broadcast_job_status failed: %s", _be)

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
    except Exception as _be:
        import logging; logging.getLogger(__name__).warning("broadcast_job_status failed: %s", _be)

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

    _assert_no_active_job(db, original.pipeline_id)

    job = models.ValidationJob(
        pipeline_id=original.pipeline_id,
        tenant_id=original.tenant_id,
        status="pending",
        environment_id=original.environment_id,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        from app.services.validation_engine import broadcast_job_status
        broadcast_job_status(job)
    except Exception as _be:
        import logging; logging.getLogger(__name__).warning("broadcast_job_status failed: %s", _be)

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
    limit: int = 500,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
):
    deps.require_tenant_access(tenant_id, current_user)
    base = db.query(models.ValidationJob).filter(
        models.ValidationJob.tenant_id == tenant_id,
        models.ValidationJob.environment_id == environment_id,
    ).order_by(models.ValidationJob.id.desc())
    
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
# PIP-002: Pipeline Clone
# ---------------------------------------------------------------------------

@router.post("/{pipeline_id}/clone", response_model=schemas.PipelineResponse)
def clone_pipeline(
    pipeline_id: int,
    target_env_id: Optional[int] = None,
    target_source_conn_id: Optional[int] = None,
    target_target_conn_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Duplicate a pipeline with all its column mappings, quality rules and format config."""
    source = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False,
    ).first()
    if not source:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(source.tenant_id, current_user)
    deps.enforce_pipeline_quota(db, source.tenant_id)

    target_environment_id = target_env_id or source.environment_id

    # Enforce permissions on target env
    tgt_role = deps.get_environment_role(db, current_user, target_environment_id)
    tgt_role_val = tgt_role.value if hasattr(tgt_role, 'value') else str(tgt_role)
    if tgt_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to the target environment.")

    # Determine connections in target env
    src_conn_id = target_source_conn_id
    if src_conn_id is None and source.source_conn_id:
        src_conn = db.query(models.DataConnection).filter(models.DataConnection.id == source.source_conn_id).first()
        if src_conn:
            tgt_src = db.query(models.DataConnection).filter(
                models.DataConnection.tenant_id == source.tenant_id,
                models.DataConnection.name == src_conn.name,
                models.DataConnection.environment_id == target_environment_id,
                models.DataConnection.is_deleted == False,
            ).first()
            if tgt_src:
                src_conn_id = tgt_src.id
            else:
                cloned_conn = models.DataConnection(
                    tenant_id=source.tenant_id,
                    name=src_conn.name,
                    db_type=src_conn.db_type,
                    connection_details=src_conn.connection_details,
                    environment_id=target_environment_id,
                )
                db.add(cloned_conn)
                db.commit()
                db.refresh(cloned_conn)
                src_conn_id = cloned_conn.id

    tgt_conn_id = target_target_conn_id
    if tgt_conn_id is None and source.target_conn_id:
        tgt_conn = db.query(models.DataConnection).filter(models.DataConnection.id == source.target_conn_id).first()
        if tgt_conn:
            tgt_tgt = db.query(models.DataConnection).filter(
                models.DataConnection.tenant_id == source.tenant_id,
                models.DataConnection.name == tgt_conn.name,
                models.DataConnection.environment_id == target_environment_id,
                models.DataConnection.is_deleted == False,
            ).first()
            if tgt_tgt:
                tgt_conn_id = tgt_tgt.id
            else:
                cloned_conn = models.DataConnection(
                    tenant_id=source.tenant_id,
                    name=tgt_conn.name,
                    db_type=tgt_conn.db_type,
                    connection_details=tgt_conn.connection_details,
                    environment_id=target_environment_id,
                )
                db.add(cloned_conn)
                db.commit()
                db.refresh(cloned_conn)
                tgt_conn_id = cloned_conn.id

    clone = models.Pipeline(
        tenant_id=source.tenant_id,
        name=f"Copy of {source.name}" if target_environment_id == source.environment_id else source.name,
        description=source.description,
        source_conn_id=src_conn_id,
        target_conn_id=tgt_conn_id,
        source_table=source.source_table,
        target_table=source.target_table,
        key_columns=source.key_columns,
        compare_columns=source.compare_columns,
        validation_rules=source.validation_rules,
        format_config=source.format_config,
        alert_threshold_percent=source.alert_threshold_percent,
        checksum_mode=source.checksum_mode,
        is_scheduled=False,
        schedule_interval=source.schedule_interval,
        is_incremental=source.is_incremental,
        watermark_column=source.watermark_column,
        folder=source.folder,
        created_by=current_user.email,
        environment_id=target_environment_id,
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)

    db.add(models.PipelineAuditLog(
        pipeline_id=clone.id,
        tenant_id=clone.tenant_id,
        action="clone",
        changed_by=current_user.email,
        changes={"cloned_from": pipeline_id, "name": clone.name},
    ))
    db.commit()
    return clone


# ---------------------------------------------------------------------------
# PIP-003: Bulk Pipeline Run
# ---------------------------------------------------------------------------

class BulkRunRequest(BaseModel):
    pipeline_ids: List[int]
    tenant_id: int


@router.post("/bulk-run")
def bulk_run_pipelines(
    payload: BulkRunRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Trigger validation runs for multiple pipelines at once."""
    deps.require_tenant_access(payload.tenant_id, current_user)

    # Pre-check: reject the whole bulk request if it would exceed the daily quota.
    DAILY_QUOTA = 50
    tenant_id = payload.tenant_id
    current_active = db.query(models.ValidationJob).filter(
        models.ValidationJob.tenant_id == tenant_id,
        models.ValidationJob.status.in_(["pending", "running"]),
    ).count()
    if current_active + len(payload.pipeline_ids) > DAILY_QUOTA:
        raise HTTPException(
            status_code=429,
            detail=f"Bulk run would exceed daily job quota. Currently {current_active} active jobs.",
        )

    launched, errors = [], []
    for pid in payload.pipeline_ids:
        try:
            deps.enforce_daily_job_quota(db, payload.tenant_id)
            pipeline = db.query(models.Pipeline).filter(
                models.Pipeline.id == pid,
                models.Pipeline.tenant_id == payload.tenant_id,
                models.Pipeline.is_deleted == False,
            ).first()
            if not pipeline:
                errors.append({"pipeline_id": pid, "error": "Not found"})
                continue
            job = models.ValidationJob(pipeline_id=pid, tenant_id=payload.tenant_id, status="pending", environment_id=pipeline.environment_id)
            db.add(job)
            db.commit()
            db.refresh(job)
            submit_job(_run_job, job.id)
            launched.append({"pipeline_id": pid, "job_id": job.id})
        except Exception as exc:
            errors.append({"pipeline_id": pid, "error": str(exc)})
    return {"launched": launched, "errors": errors, "total": len(launched)}


# ---------------------------------------------------------------------------
# PIP-004: Pipeline Export / Import
# ---------------------------------------------------------------------------

_EXPORT_VERSION = "1.0"
_EXPORT_FIELDS = [
    "name", "description", "source_table", "target_table",
    "key_columns", "compare_columns", "validation_rules",
    "format_config", "alert_threshold_percent", "checksum_mode",
    "is_incremental", "watermark_column", "folder",
]


@router.get("/{pipeline_id}/export")
def export_pipeline(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Export pipeline configuration as a portable JSON file."""
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False,
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    payload = {"dequa_export_version": _EXPORT_VERSION}
    for field in _EXPORT_FIELDS:
        payload[field] = getattr(pipeline, field, None)

    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in pipeline.name)
    return JSONResponse(
        content=payload,
        headers={"Content-Disposition": f'attachment; filename="pipeline-{safe_name}.json"'},
    )


class PipelineImportRequest(BaseModel):
    tenant_id: int
    source_conn_id: int
    target_conn_id: int
    config: Dict[str, Any]


@router.post("/import", response_model=schemas.PipelineResponse)
def import_pipeline(
    payload: PipelineImportRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
):
    """Create a pipeline from an exported JSON config."""
    deps.require_tenant_access(payload.tenant_id, current_user)
    deps.enforce_pipeline_quota(db, payload.tenant_id)

    cfg = payload.config
    if cfg.get("dequa_export_version") != _EXPORT_VERSION:
        raise HTTPException(status_code=400, detail="Invalid or unsupported pipeline export format")

    pipeline = models.Pipeline(
        tenant_id=payload.tenant_id,
        source_conn_id=payload.source_conn_id,
        target_conn_id=payload.target_conn_id,
        created_by=current_user.email,
        environment_id=environment_id,
        **{f: cfg.get(f) for f in _EXPORT_FIELDS},
    )
    db.add(pipeline)
    db.commit()
    db.refresh(pipeline)

    db.add(models.PipelineAuditLog(
        pipeline_id=pipeline.id,
        tenant_id=pipeline.tenant_id,
        action="import",
        changed_by=current_user.email,
        changes={"name": pipeline.name},
    ))
    db.commit()
    return pipeline


# ---------------------------------------------------------------------------
# REP-002: Export job results (CSV / JSON)
# ---------------------------------------------------------------------------

@router.get("/jobs/{job_id}/export")
def export_job_results(
    job_id: int,
    format: str = "csv",
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user_flexible),
):
    """Download a completed validation run as CSV or JSON."""
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    deps.require_tenant_access(job.tenant_id, current_user)

    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == job.pipeline_id,
        models.Pipeline.is_deleted == False,
    ).first()
    pipeline_name = pipeline.name if pipeline else f"pipeline_{job.pipeline_id}"

    results = (
        db.query(models.ValidationResult)
        .filter(models.ValidationResult.job_id == job_id)
        .limit(10_000)
        .all()
    )

    if format == "json":
        data = {
            "job_id": job_id,
            "pipeline_name": pipeline_name,
            "status": job.status,
            "started_at": job.started_at.isoformat() if job.started_at else None,
            "completed_at": job.completed_at.isoformat() if job.completed_at else None,
            "metrics": [
                {
                    "metric": r.metric_name,
                    "source": r.source_value,
                    "target": r.target_value,
                    "anomaly": r.is_anomaly,
                }
                for r in results
            ],
            "mismatch_samples": job.mismatch_samples or [],
        }
        safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in pipeline_name)
        return JSONResponse(
            content=data,
            headers={"Content-Disposition": f'attachment; filename="job-{job_id}-{safe_name}.json"'},
        )

    # CSV
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["metric_name", "source_value", "target_value", "is_anomaly"])
    for r in results:
        writer.writerow([r.metric_name, r.source_value, r.target_value, r.is_anomaly])
    output.seek(0)
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in pipeline_name)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="job-{job_id}-{safe_name}.csv"'},
    )


# ---------------------------------------------------------------------------
# REP-003: Download mismatch / orphan records as CSV
# ---------------------------------------------------------------------------

@router.get("/jobs/{job_id}/download-mismatches")
def download_mismatch_file(
    job_id: int,
    category: str = "combined",
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user_flexible),
):
    """
    Stream reconciliation break records as CSV.
      - combined         : all three categories merged into one file (default)
      - value_mismatches : rows where compare-column values differ
      - not_in_target    : rows present in source but absent in target
      - not_in_source    : rows present in target but absent in source
    """
    import os as _os
    import io as _io
    import csv as _csv

    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    deps.require_tenant_access(job.tenant_id, current_user)

    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == job.pipeline_id).first()
    pipeline_name = pipeline.name if pipeline else f"pipeline_{job.pipeline_id}"
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in pipeline_name)

    path_map = {
        "value_mismatches": job.export_value_mismatches,
        "not_in_target":    job.export_not_in_target,
        "not_in_source":    job.export_not_in_source,
    }

    # Path traversal guard: ensure every export path resolves inside the allowed export dir
    export_dir = _os.path.abspath(_os.getenv("MISMATCH_EXPORT_DIR", "data/mismatch_exports"))
    for path_field in [job.export_not_in_target, job.export_not_in_source, job.export_value_mismatches]:
        if path_field:
            abs_path = _os.path.abspath(path_field)
            if not abs_path.startswith(export_dir):
                raise HTTPException(status_code=403, detail="Invalid export path")

    VALID_CATEGORIES = set(path_map.keys()) | {"combined"}
    if category not in VALID_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Unknown category '{category}'. Use combined, value_mismatches, not_in_target, or not_in_source.")

    # ── Single-category: stream the raw file directly ──────────────────────
    if category != "combined":
        file_path = path_map[category]
        if not file_path or not _os.path.isfile(file_path):
            raise HTTPException(status_code=404, detail="Export file not available for this job. Re-run the pipeline to generate it.")

        filename = f"job-{job_id}-{safe_name}-{category}.csv"

        def _stream_file():
            with open(file_path, "rb") as f:
                while True:
                    chunk = f.read(65536)
                    if not chunk:
                        break
                    yield chunk

        return StreamingResponse(
            _stream_file(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    # ── Combined: merge all available category files, add a `break_type` column ──
    LABEL = {
        "value_mismatches": "Data Mismatch",
        "not_in_target":    "Missing in Target",
        "not_in_source":    "Extra in Target",
    }

    available = {k: v for k, v in path_map.items() if v and _os.path.isfile(v)}
    if not available:
        raise HTTPException(status_code=404, detail="No export files available for this job. Re-run the pipeline to generate them.")

    def _stream_combined():
        buf = _io.StringIO()
        writer = None
        for cat_key, file_path in available.items():
            with open(file_path, newline="", encoding="utf-8") as fh:
                reader = _csv.DictReader(fh)
                if writer is None:
                    fieldnames = ["break_type"] + (reader.fieldnames or [])
                    writer = _csv.DictWriter(buf, fieldnames=fieldnames, extrasaction="ignore")
                    writer.writeheader()
                    yield buf.getvalue()
                    buf.seek(0); buf.truncate()
                for row in reader:
                    row["break_type"] = LABEL[cat_key]
                    writer.writerow(row)
                    if buf.tell() > 65536:
                        yield buf.getvalue()
                        buf.seek(0); buf.truncate()
        if buf.tell():
            yield buf.getvalue()

    filename = f"job-{job_id}-{safe_name}-exceptions.csv"
    return StreamingResponse(
        _stream_combined(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# MON-004: Quality score history (pass-rate trend per pipeline)
# ---------------------------------------------------------------------------

@router.get("/{pipeline_id}/quality-history")
def get_quality_history(
    pipeline_id: int,
    limit: int = 30,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Return pass-rate trend data for the last N completed runs of a pipeline."""
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    # Scoped environment check
    env_role = deps.get_environment_role(db, current_user, pipeline.environment_id)
    env_role_val = env_role.value if hasattr(env_role, 'value') else str(env_role)
    if env_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to this environment.")

    jobs = (
        db.query(models.ValidationJob)
        .filter(
            models.ValidationJob.pipeline_id == pipeline_id,
            models.ValidationJob.status.in_(["passed", "failed", "mismatch"]),
        )
        .order_by(models.ValidationJob.completed_at.desc())
        .limit(limit)
        .all()
    )

    # Batch-load all ValidationResults for these jobs in a single query (avoids N+1)
    job_ids = [j.id for j in jobs]
    all_results = (
        db.query(models.ValidationResult)
        .filter(models.ValidationResult.job_id.in_(job_ids))
        .all()
    )
    results_by_job: dict = {}
    for r in all_results:
        results_by_job.setdefault(r.job_id, []).append(r)

    history = []
    for job in reversed(jobs):
        results = results_by_job.get(job.id, [])
        total = len(results)
        anomalies = sum(1 for r in results if r.is_anomaly)
        score = round((total - anomalies) / total * 100, 1) if total > 0 else 100.0
        history.append({
            "job_id": job.id,
            "run_at": job.completed_at.isoformat() if job.completed_at else None,
            "status": job.status,
            "score": score,
            "total_checks": total,
            "anomalies": anomalies,
        })

    current_score = history[-1]["score"] if history else None
    return {"pipeline_id": pipeline_id, "current_score": current_score, "history": history}


# ---------------------------------------------------------------------------
# MON-005: Run comparison — diff two jobs side by side
# ---------------------------------------------------------------------------

@router.get("/jobs/compare")
def compare_jobs(
    job_a: int,
    job_b: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Compare metrics between two validation runs of the same pipeline."""
    ja = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_a).first()
    jb = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_b).first()
    if not ja or not jb:
        raise HTTPException(status_code=404, detail="One or both jobs not found")
    if ja.pipeline_id != jb.pipeline_id:
        raise HTTPException(status_code=400, detail="Jobs must belong to the same pipeline")
    deps.require_tenant_access(ja.tenant_id, current_user)

    def _load(job):
        rows = db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).all()
        return {r.metric_name: {"source": r.source_value, "target": r.target_value, "anomaly": r.is_anomaly} for r in rows}

    metrics_a = _load(ja)
    metrics_b = _load(jb)
    all_keys = sorted(set(metrics_a) | set(metrics_b))

    diff = []
    for key in all_keys:
        ma = metrics_a.get(key)
        mb = metrics_b.get(key)
        changed = ma != mb
        diff.append({
            "metric": key,
            "job_a": ma,
            "job_b": mb,
            "changed": changed,
            "new_anomaly": mb and mb.get("anomaly") and not (ma and ma.get("anomaly")),
            "fixed": ma and ma.get("anomaly") and mb and not mb.get("anomaly"),
        })

    return {
        "job_a": {"id": ja.id, "status": ja.status, "run_at": ja.completed_at.isoformat() if ja.completed_at else None},
        "job_b": {"id": jb.id, "status": jb.status, "run_at": jb.completed_at.isoformat() if jb.completed_at else None},
        "diff": diff,
        "new_anomalies": sum(1 for d in diff if d["new_anomaly"]),
        "fixed_anomalies": sum(1 for d in diff if d["fixed"]),
        "unchanged": sum(1 for d in diff if not d["changed"]),
    }


# ---------------------------------------------------------------------------
# DEV-002: CI/CD — poll a triggered job until terminal, return exit-code
# ---------------------------------------------------------------------------

@router.get("/{pipeline_id}/trigger/wait")
def wait_for_pipeline_result(
    pipeline_id: int,
    job_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user_flexible),
):
    """
    Poll endpoint for CI/CD scripts: returns job status and a non-zero exit_code
    when the job has finished. Use with the /trigger endpoint.
    """
    job = db.query(models.ValidationJob).filter(
        models.ValidationJob.id == job_id,
        models.ValidationJob.pipeline_id == pipeline_id,
    ).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    deps.require_tenant_access(job.tenant_id, current_user)

    terminal = job.status in ("passed", "failed", "mismatch", "cancelled")
    exit_code = 0 if job.status == "passed" else (1 if terminal else None)
    return {
        "job_id": job_id,
        "status": job.status,
        "finished": terminal,
        "exit_code": exit_code,
        "anomalies": sum(1 for r in job.results if r.is_anomaly) if terminal else None,
    }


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
    """Convert a single GE expectation dict to an Dequa validation rule."""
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


@router.get("/connections/{conn_id}/profile")
def profile_table_columns(
    conn_id: int,
    table: str,
    columns: str = "",  # comma-separated; empty = all
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user_flexible),
):
    """REP-003 — Return per-column profiling stats (null%, distinct, min, max, avg) for a table."""
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == conn_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_tenant_access(conn.tenant_id, current_user)

    table = table.strip().strip('"\'`')

    # Disallow directory traversal and dangerous control characters while allowing spaces, dots, hyphens, and parentheses
    if (
        ".." in table
        or "/" in table
        or "\\" in table
        or ";" in table
        or not re.match(r"^[a-zA-Z0-9_\.\-\s\(\)]+$", table)
    ):
        raise HTTPException(status_code=400, detail="Invalid table name")

    col_list = [c.strip() for c in columns.split(",") if c.strip()] if columns.strip() else []
    db_type = (conn.db_type or "").lower()

    # ── File connections: profile with DuckDB ─────────────────────────────
    if db_type == "file":
        try:
            import duckdb
            from app.core.config import resolve_file_connection_path
            details = conn.connection_details or {}
            raw_folder = details.get("folder_path") or details.get("file_path") or details.get("database") or "test_files"
            folder = resolve_file_connection_path(raw_folder)
            sanitized_name = os.path.basename(table)
            file_path = os.path.abspath(os.path.join(folder, sanitized_name)).replace("\\", "/")
            if not os.path.exists(file_path):
                raise HTTPException(status_code=404, detail=f"File '{table}' not found in folder '{folder}'")

            ext = os.path.splitext(file_path)[1].lower()
            duck = duckdb.connect()
            if ext == ".csv":
                duck.execute(f"CREATE OR REPLACE VIEW _prof AS SELECT * FROM read_csv_auto('{file_path}', header=true)")
            elif ext == ".parquet":
                duck.execute(f"CREATE OR REPLACE VIEW _prof AS SELECT * FROM read_parquet('{file_path}')")
            elif ext == ".json":
                duck.execute(f"CREATE OR REPLACE VIEW _prof AS SELECT * FROM read_json_auto('{file_path}')")
            elif ext in (".xlsx", ".xls"):
                import pandas as pd
                df = pd.read_excel(file_path)
                duck.register("_prof", df)
            else:
                duck.execute(f"CREATE OR REPLACE VIEW _prof AS SELECT * FROM read_csv_auto('{file_path}', header=true)")

            all_cols = [r[0] for r in duck.execute("DESCRIBE _prof").fetchall()]
            target_cols = [c for c in (col_list or all_cols) if c in all_cols]
            if not col_list:
                target_cols = target_cols[:50]
            total = duck.execute("SELECT COUNT(1) FROM _prof").fetchone()[0] or 0
            results = []

            # Attempt single-pass aggregation query for maximum performance
            stats_by_col = {}
            if target_cols and total > 0:
                try:
                    select_parts = []
                    for col in target_cols:
                        safe_col = col.replace('"', '""')
                        select_parts.append(
                            f'COUNT(DISTINCT "{safe_col}"), '
                            f'COUNT(*) FILTER (WHERE "{safe_col}" IS NULL), '
                            f'MIN("{safe_col}"), '
                            f'MAX("{safe_col}"), '
                            f'AVG(TRY_CAST("{safe_col}" AS DOUBLE))'
                        )
                    combined_query = f"SELECT {', '.join(select_parts)} FROM _prof"
                    batch_row = duck.execute(combined_query).fetchone()
                    if batch_row and len(batch_row) == len(target_cols) * 5:
                        for i, col in enumerate(target_cols):
                            offset = i * 5
                            c_dist = int(batch_row[offset]) if batch_row[offset] is not None else 0
                            c_null = int(batch_row[offset + 1]) if batch_row[offset + 1] is not None else 0
                            c_null_pct = round(c_null / total * 100, 1) if total else 0
                            c_min = str(batch_row[offset + 2]) if batch_row[offset + 2] is not None else None
                            c_max = str(batch_row[offset + 3]) if batch_row[offset + 3] is not None else None
                            c_avg = str(round(float(batch_row[offset + 4]), 4)) if batch_row[offset + 4] is not None else None
                            stats_by_col[col] = {
                                "column": col,
                                "distinct": c_dist,
                                "null_pct": c_null_pct,
                                "min": c_min,
                                "max": c_max,
                                "avg": c_avg,
                                "total_rows": total,
                            }
                except Exception:
                    pass

            for col in target_cols:
                if col in stats_by_col:
                    results.append(stats_by_col[col])
                    continue
                safe_col = col.replace('"', '""')
                try:
                    row = duck.execute(
                        f'SELECT COUNT(DISTINCT "{safe_col}"), COUNT(*) FILTER (WHERE "{safe_col}" IS NULL) FROM _prof'
                    ).fetchone()
                    distinct = int(row[0]) if row else 0
                    null_pct = round(int(row[1]) / total * 100, 1) if total else 0
                    num_row = duck.execute(
                        f'SELECT MIN("{safe_col}"), MAX("{safe_col}"), AVG(TRY_CAST("{safe_col}" AS DOUBLE)) FROM _prof'
                    ).fetchone()
                    mn = str(num_row[0]) if num_row and num_row[0] is not None else None
                    mx = str(num_row[1]) if num_row and num_row[1] is not None else None
                    av = str(round(float(num_row[2]), 4)) if num_row and num_row[2] is not None else None
                    results.append({
                        "column": col, "distinct": distinct, "null_pct": null_pct,
                        "min": mn, "max": mx, "avg": av, "total_rows": total
                    })
                except Exception:
                    results.append({
                        "column": col, "distinct": None, "null_pct": None,
                        "min": None, "max": None, "avg": None, "total_rows": total
                    })
            duck.close()
            return {"table": table, "total_rows": total, "columns": results}
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    # ── Database connections: profile with SQLAlchemy ──────────────────────
    try:
        from app.services.schema_extractor import get_sqlalchemy_url, ssh_tunnel_context
        from sqlalchemy import create_engine, text as sa_text, inspect as sa_inspect

        with ssh_tunnel_context(db_type, conn.connection_details) as local_port:
            url = get_sqlalchemy_url(db_type, conn.connection_details, local_port)
            if not url:
                raise HTTPException(status_code=400, detail="Cannot build connection URL for this connection type.")
            connect_args = {"connect_timeout": 10} if db_type.lower() in ("postgresql", "mysql") else {}
            if db_type.lower() == "sqlite":
                connect_args["check_same_thread"] = False
            eng = create_engine(url, connect_args=connect_args)
            with eng.connect() as c:
                insp = sa_inspect(eng)
                preparer = eng.dialect.identifier_preparer
                if "." in table:
                    schema_name, table_name_only = table.split(".", 1)
                    table_quoted = f"{preparer.quote(schema_name)}.{preparer.quote(table_name_only)}"
                else:
                    schema_name, table_name_only = None, table
                    table_quoted = preparer.quote(table_name_only)
                all_cols = [col["name"] for col in insp.get_columns(table_name_only, schema=schema_name)]
                target_cols = [col for col in (col_list or all_cols) if col in all_cols]
                if not col_list:
                    target_cols = target_cols[:50]
                total = c.execute(sa_text(f"SELECT COUNT(1) FROM {table_quoted}")).scalar() or 0
                results = []
                for col in target_cols:
                    safe_col = preparer.quote(col)
                    try:
                        row = c.execute(sa_text(
                            f"SELECT COUNT(DISTINCT {safe_col}), COUNT(CASE WHEN {safe_col} IS NULL THEN 1 END) FROM {table_quoted}"
                        )).fetchone()
                        distinct = int(row[0]) if row else 0
                        nulls = int(row[1]) if row else 0
                        null_pct = round(nulls / total * 100, 1) if total else 0
                        num_row = c.execute(sa_text(
                            f"SELECT MIN({safe_col}), MAX({safe_col}), AVG(CAST({safe_col} AS DECIMAL)) FROM {table_quoted}"
                        )).fetchone()
                        mn = str(num_row[0]) if num_row and num_row[0] is not None else None
                        mx = str(num_row[1]) if num_row and num_row[1] is not None else None
                        av = str(round(float(num_row[2]), 4)) if num_row and num_row[2] is not None else None
                        results.append({"column": col, "distinct": distinct, "null_pct": null_pct,
                                        "min": mn, "max": mx, "avg": av, "total_rows": total})
                    except Exception:
                        results.append({"column": col, "distinct": None, "null_pct": None,
                                        "min": None, "max": None, "avg": None, "total_rows": total})
        return {"table": table, "total_rows": total, "columns": results}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))



@router.post("/import-ge-suite")
def import_ge_suite(
    payload: GESuiteImportRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Parse a Great Expectations ExpectationSuite JSON and convert it to Dequa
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
        # Pipeline existence is confirmed BEFORE job creation — no orphan jobs can be created.
        raise HTTPException(status_code=404, detail="Pipeline not found")

    # Create new validation job
    job = models.ValidationJob(
        pipeline_id=pipeline.id,
        tenant_id=pipeline.tenant_id,
        status="pending",
        environment_id=pipeline.environment_id,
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
                <h1 class="title">Dequa Data Contract Docs</h1>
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
            Generated by Dequa Observability Engine &bull; Live SaaS Report Agent
        </div>
    </div>
</body>
</html>
    """
    return html

