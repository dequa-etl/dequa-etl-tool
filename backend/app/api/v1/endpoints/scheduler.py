"""
Scheduler management REST endpoints.

GET  /scheduler/status              — is the scheduler running + job count
GET  /scheduler/jobs                — all scheduled pipeline jobs
GET  /scheduler/jobs/{pipeline_id}  — single pipeline job info
POST /scheduler/jobs/{pipeline_id}/pause   — pause a job
POST /scheduler/jobs/{pipeline_id}/resume  — resume a paused job
POST /scheduler/sync                — re-sync all DB-scheduled pipelines into APScheduler
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.database import models
from app.api import deps
from app.services.scheduler_service import SchedulerService

router = APIRouter()


@router.get("/status")
def scheduler_status(
    current_user: models.User = Depends(deps.get_current_active_user),
):
    jobs = SchedulerService.get_all_jobs()
    return {
        "running": SchedulerService.is_running(),
        "job_count": len(jobs),
        "engine": "apscheduler",
    }


@router.get("/jobs")
def list_scheduled_jobs(
    current_user: models.User = Depends(deps.get_current_active_user),
):
    return {"jobs": SchedulerService.get_all_jobs()}


@router.get("/jobs/{pipeline_id}")
def get_pipeline_job(
    pipeline_id: int,
    current_user: models.User = Depends(deps.get_current_active_user),
):
    info = SchedulerService.get_job(pipeline_id)
    if not info:
        raise HTTPException(status_code=404, detail="No scheduled job found for this pipeline.")
    return info


@router.post("/jobs/{pipeline_id}/pause")
def pause_pipeline_job(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found.")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    ok = SchedulerService.pause_pipeline(pipeline_id)
    if not ok:
        raise HTTPException(status_code=400, detail="Could not pause job — is it scheduled?")

    # Persist pause state so it survives container restarts
    pipeline.is_paused = True
    db.commit()

    return {"detail": f"Pipeline {pipeline_id} job paused.", "is_paused": True}


@router.post("/jobs/{pipeline_id}/resume")
def resume_pipeline_job(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found.")
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    ok = SchedulerService.resume_pipeline(pipeline_id)
    if not ok:
        raise HTTPException(status_code=400, detail="Could not resume job.")

    # Clear persisted pause state
    pipeline.is_paused = False
    db.commit()

    return {"detail": f"Pipeline {pipeline_id} job resumed.", "is_paused": False}


@router.post("/sync")
def sync_schedules(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Re-register every is_scheduled pipeline with APScheduler.
    Useful after a restart or manual DB edit.
    """
    if current_user.role not in (models.RoleEnum.SUPERADMIN, models.RoleEnum.TENANT_ADMIN):
        raise HTTPException(status_code=403, detail="Admin access required.")

    pipelines = db.query(models.Pipeline).filter(
        models.Pipeline.is_scheduled == True,
        models.Pipeline.is_deleted == False,
        models.Pipeline.schedule_interval != None,
    ).all()

    synced, failed, paused_restored = 0, 0, 0
    for p in pipelines:
        ok = SchedulerService.schedule_pipeline(
            pipeline_id=p.id,
            pipeline_name=p.name,
            schedule_interval=p.schedule_interval,
            tenant_id=p.tenant_id,
        )
        if ok:
            synced += 1
            if getattr(p, "is_paused", False):
                SchedulerService.pause_pipeline(p.id)
                paused_restored += 1
        else:
            failed += 1

    return {"synced": synced, "failed": failed, "paused_restored": paused_restored, "total": len(pipelines)}
