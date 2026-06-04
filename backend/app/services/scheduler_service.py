"""
APScheduler-based pipeline scheduler.

Replaces Airflow for scheduling validation pipelines.
Jobs are persisted to PostgreSQL so they survive backend restarts.
Airflow remains available as an optional secondary mechanism via USE_AIRFLOW=true.
"""
import logging
import os
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)

# ── Shortcuts: @-style → 5-part cron ─────────────────────────────────────────
_CRON_SHORTCUTS = {
    "@yearly":   "0 0 1 1 *",
    "@annually": "0 0 1 1 *",
    "@monthly":  "0 0 1 * *",
    "@weekly":   "0 0 * * 0",
    "@daily":    "0 0 * * *",
    "@midnight": "0 0 * * *",
    "@hourly":   "0 * * * *",
}


def _parse_cron_trigger(schedule_interval: str):
    """Convert a cron string or @-shortcut into an APScheduler CronTrigger."""
    from apscheduler.triggers.cron import CronTrigger

    expr = _CRON_SHORTCUTS.get(schedule_interval.strip(), schedule_interval.strip())
    parts = expr.split()
    if len(parts) != 5:
        logger.warning("Invalid cron expression '%s', falling back to daily", schedule_interval)
        return CronTrigger(hour=0, minute=0)

    minute, hour, day, month, day_of_week = parts
    return CronTrigger(
        minute=minute,
        hour=hour,
        day=day,
        month=month,
        day_of_week=day_of_week,
        timezone="UTC",
    )


# ── Job function (runs in APScheduler thread pool) ────────────────────────────

def _execute_pipeline(pipeline_id: int, tenant_id: int) -> None:
    """
    Scheduled job entry point.
    Opens its own DB session, creates a ValidationJob, and runs the engine.
    """
    from app.database.session import SessionLocal
    from app.database import models
    from app.services.validation_engine import execute_validation_job

    db = SessionLocal()
    try:
        pipeline = db.query(models.Pipeline).filter(
            models.Pipeline.id == pipeline_id,
            models.Pipeline.is_deleted == False,
        ).first()

        if not pipeline:
            logger.warning("[Scheduler] Pipeline %d not found — skipping run", pipeline_id)
            return

        job = models.ValidationJob(
            pipeline_id=pipeline_id,
            tenant_id=tenant_id,
            status="pending",
        )
        db.add(job)
        db.commit()
        db.refresh(job)

        logger.info("[Scheduler] Triggered pipeline %d → job %d", pipeline_id, job.id)
        execute_validation_job(job.id, db)
    except Exception:
        logger.exception("[Scheduler] Pipeline %d scheduled run failed", pipeline_id)
    finally:
        db.close()


# ── Singleton scheduler ───────────────────────────────────────────────────────

class SchedulerService:
    _scheduler = None  # BackgroundScheduler instance

    # ── Lifecycle ─────────────────────────────────────────────────────────────

    @classmethod
    def _build(cls):
        from apscheduler.schedulers.background import BackgroundScheduler
        from apscheduler.jobstores.sqlalchemy import SQLAlchemyJobStore
        from apscheduler.executors.pool import ThreadPoolExecutor

        from app.core.config import settings

        jobstores = {
            "default": SQLAlchemyJobStore(url=settings.DATABASE_URL),
        }
        executors = {
            "default": ThreadPoolExecutor(max_workers=8),
        }
        job_defaults = {
            "coalesce": True,        # merge missed fire-times into one run
            "max_instances": 1,      # never double-run the same pipeline
            "misfire_grace_time": 300,
        }
        return BackgroundScheduler(
            jobstores=jobstores,
            executors=executors,
            job_defaults=job_defaults,
            timezone="UTC",
        )

    @classmethod
    def start(cls) -> None:
        if cls._scheduler is not None and cls._scheduler.running:
            return
        cls._scheduler = cls._build()
        cls._scheduler.start()
        
        # Add background check for scheduled daily/weekly reports
        try:
            cls._scheduler.add_job(
                func=cls._dispatch_scheduled_reports,
                trigger="interval",
                minutes=1,
                id="scheduled_reports_check",
                replace_existing=True,
            )
            logger.info("[Scheduler] Registered scheduled reports check job (1 min interval)")
        except Exception as e:
            logger.error("[Scheduler] Failed to register scheduled reports job: %s", e)

        # Add background check for connection health (every 60 minutes)
        try:
            cls._scheduler.add_job(
                func=cls._run_connections_health_check,
                trigger="interval",
                minutes=60,
                id="connections_health_check",
                replace_existing=True,
            )
            logger.info("[Scheduler] Registered connection health check job (60 min interval)")
        except Exception as e:
            logger.error("[Scheduler] Failed to register connection health check job: %s", e)

        logger.info("[Scheduler] APScheduler started — %d job(s) loaded from DB",
                    len(cls._scheduler.get_jobs()))

    @classmethod
    def shutdown(cls) -> None:
        if cls._scheduler and cls._scheduler.running:
            cls._scheduler.shutdown(wait=False)
            logger.info("[Scheduler] APScheduler stopped")

    @classmethod
    def is_running(cls) -> bool:
        return cls._scheduler is not None and cls._scheduler.running

    # ── Pipeline job management ───────────────────────────────────────────────

    @classmethod
    def schedule_pipeline(
        cls,
        pipeline_id: int,
        pipeline_name: str,
        schedule_interval: str,
        tenant_id: int,
    ) -> bool:
        """Add or replace the cron job for a pipeline. Returns True on success."""
        if not cls.is_running():
            logger.warning("[Scheduler] Scheduler not running — cannot schedule pipeline %d", pipeline_id)
            return False
        try:
            trigger = _parse_cron_trigger(schedule_interval)
            job_id = f"pipeline_{pipeline_id}"

            cls._scheduler.add_job(
                func=_execute_pipeline,
                trigger=trigger,
                args=[pipeline_id, tenant_id],
                id=job_id,
                name=f"Aegis | {pipeline_name}",
                replace_existing=True,
            )
            job = cls._scheduler.get_job(job_id)
            nrt = job.next_run_time.isoformat() if job and job.next_run_time else "unknown"
            logger.info("[Scheduler] Scheduled pipeline %d (%s)  next=%s", pipeline_id, schedule_interval, nrt)
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to schedule pipeline %d", pipeline_id)
            return False

    @classmethod
    def unschedule_pipeline(cls, pipeline_id: int) -> bool:
        """Remove a pipeline's scheduled job. Returns True on success."""
        if not cls.is_running():
            return False
        job_id = f"pipeline_{pipeline_id}"
        try:
            if cls._scheduler.get_job(job_id):
                cls._scheduler.remove_job(job_id)
                logger.info("[Scheduler] Unscheduled pipeline %d", pipeline_id)
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to unschedule pipeline %d", pipeline_id)
            return False

    @classmethod
    def pause_pipeline(cls, pipeline_id: int) -> bool:
        job_id = f"pipeline_{pipeline_id}"
        try:
            cls._scheduler.pause_job(job_id)
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to pause pipeline %d", pipeline_id)
            return False

    @classmethod
    def resume_pipeline(cls, pipeline_id: int) -> bool:
        job_id = f"pipeline_{pipeline_id}"
        try:
            cls._scheduler.resume_job(job_id)
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to resume pipeline %d", pipeline_id)
            return False

    # ── Introspection ─────────────────────────────────────────────────────────

    @classmethod
    def get_job(cls, pipeline_id: int) -> Optional[dict]:
        """Return job metadata for a single pipeline, or None if not scheduled."""
        if not cls.is_running():
            return None
        job = cls._scheduler.get_job(f"pipeline_{pipeline_id}")
        if not job:
            return None
        return cls._job_to_dict(job)

    @classmethod
    def get_all_jobs(cls) -> list:
        """Return metadata for all scheduled pipeline jobs."""
        if not cls.is_running():
            return []
        return [
            cls._job_to_dict(j)
            for j in cls._scheduler.get_jobs()
            if j.id.startswith("pipeline_")
        ]

    @classmethod
    def _job_to_dict(cls, job) -> dict:
        pipeline_id = int(job.id.split("_", 1)[1]) if "_" in job.id else None
        nrt = job.next_run_time
        return {
            "pipeline_id": pipeline_id,
            "job_id": job.id,
            "name": job.name,
            "next_run_time": nrt.isoformat() if nrt else None,
            "paused": nrt is None,
            "trigger": str(job.trigger),
        }

    @classmethod
    def get_next_run(cls, pipeline_id: int) -> Optional[str]:
        """Return ISO next-run-time string for a pipeline, or None."""
        info = cls.get_job(pipeline_id)
        return info["next_run_time"] if info else None

    @classmethod
    def _dispatch_scheduled_reports(cls) -> None:
        """Query database for active scheduled reports that are due to be sent and trigger them."""
        from app.database.session import SessionLocal
        from app.database import models
        from app.api.v1.endpoints.reports import send_report

        db = SessionLocal()
        try:
            now = datetime.utcnow()
            due_reports = db.query(models.ScheduledReport).filter(
                models.ScheduledReport.is_active == True,
                models.ScheduledReport.next_send_at <= now,
            ).all()

            if due_reports:
                logger.info("[Scheduler] Found %d scheduled report(s) due for dispatch", len(due_reports))
                for report in due_reports:
                    try:
                        send_report(report, db)
                    except Exception as e:
                        logger.error("[Scheduler] Failed to dispatch scheduled report ID %d: %s", report.id, e)
        except Exception as e:
            logger.exception("[Scheduler] Error in scheduled reports check background task")
        finally:
            db.close()

    @classmethod
    def _run_connections_health_check(cls) -> None:
        """Scheduled background task to test the health of active connections."""
        from app.database.session import SessionLocal
        from app.database import models
        from app.services.connection_tester import test_database_connection
        
        db = SessionLocal()
        try:
            logger.info("[Scheduler] Executing connection health check daemon...")
            conns = db.query(models.DataConnection).filter(
                models.DataConnection.is_deleted == False
            ).all()
            
            for conn in conns:
                try:
                    result = test_database_connection(conn.db_type, conn.connection_details)
                    # Update DB record with health outcomes
                    details = dict(conn.connection_details) if conn.connection_details else {}
                    details["last_test"] = {
                        "status": result["status"],
                        "message": result["message"],
                        "at": datetime.utcnow().isoformat() + "Z"
                    }
                    conn.connection_details = details
                    db.add(conn)
                    logger.info("[Scheduler] Health checked connection '%s' (ID: %d) -> %s", conn.name, conn.id, result["status"])
                except Exception as ex:
                    logger.error("[Scheduler] Failed to check connection %d: %s", conn.id, ex)
            db.commit()
        except Exception as e:
            logger.exception("[Scheduler] Error running connection health check background job")
        finally:
            db.close()
