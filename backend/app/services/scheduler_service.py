"""
APScheduler-based pipeline scheduler.

Replaces Airflow for scheduling validation pipelines.
Jobs are persisted to PostgreSQL so they survive backend restarts.
Airflow remains available as an optional secondary mechanism via USE_AIRFLOW=true.
"""
import concurrent.futures
import errno as _errno
import logging
import os
import socket as _socket
from datetime import datetime, timedelta, timezone
from typing import Optional

JOB_TIMEOUT_SECONDS = 3600  # 1 hour max per scheduled job
STALE_JOB_THRESHOLD = timedelta(hours=6)

logger = logging.getLogger(__name__)

# ── Scheduler leader election ─────────────────────────────────────────────────
# Gunicorn spawns N worker processes, each triggering FastAPI's on_startup.
# Without a guard, every worker starts its own BackgroundScheduler that reads
# from the same SQLAlchemyJobStore — resulting in N independent schedulers all
# firing the same job at the same cron time (→ N emails, N ValidationJobs).
#
# Fix: the FIRST worker to bind a loopback socket on a fixed port becomes the
# "scheduler leader" and starts APScheduler.  Every subsequent worker finds the
# port occupied and skips scheduler startup entirely.  When the leader process
# exits, the socket is released and the next worker can take over on restart.
_SCHEDULER_LEADER_PORT = 47847  # arbitrary unregistered port used as a mutex
_leader_socket: Optional[_socket.socket] = None


def _try_become_scheduler_leader() -> bool:
    """
    Attempt to acquire the scheduler-leader role for this OS process.

    Returns True  → this process should start APScheduler.
    Returns False → another process already owns the scheduler; skip startup.
    """
    global _leader_socket
    if _leader_socket is not None:
        return True  # Already leader in this process

    try:
        sock = _socket.socket(_socket.AF_INET, _socket.SOCK_STREAM)
        # Explicitly disable address reuse so the bind fails if another process
        # already holds the port (SO_REUSEADDR would let us steal it).
        sock.setsockopt(_socket.SOL_SOCKET, _socket.SO_REUSEADDR, 0)
        sock.bind(("127.0.0.1", _SCHEDULER_LEADER_PORT))
        sock.listen(0)
        _leader_socket = sock  # Keep alive — GC would release the port lock
        logger.info(
            "[Scheduler] Worker PID %d acquired scheduler leadership (port %d)",
            os.getpid(),
            _SCHEDULER_LEADER_PORT,
        )
        return True
    except OSError as exc:
        if exc.errno in (_errno.EADDRINUSE, 10048):  # 10048 = WSAEADDRINUSE on Windows
            logger.info(
                "[Scheduler] Worker PID %d: scheduler already owned by another "
                "process — skipping APScheduler startup to prevent duplicate job "
                "execution",
                os.getpid(),
            )
            return False
        # Unexpected socket error — fail open so the scheduler still runs
        logger.warning(
            "[Scheduler] Worker PID %d: leader-election socket error (%s) — "
            "proceeding as scheduler leader",
            os.getpid(),
            exc,
        )
        return True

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

        # Belt-and-suspenders duplicate guard: if a job is already pending or
        # running for this pipeline (e.g., because multiple workers each started
        # their own scheduler despite the leader-election guard), skip this
        # invocation to avoid duplicate ValidationJobs and duplicate alert emails.
        # Jobs older than STALE_JOB_THRESHOLD are considered hung and excluded
        # from the active check so they don't block new runs indefinitely.
        active_job = db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == pipeline_id,
            models.ValidationJob.status.in_(["pending", "running"]),
            models.ValidationJob.started_at >= datetime.utcnow() - STALE_JOB_THRESHOLD,
        ).first()
        if active_job:
            logger.info(
                "[Scheduler] Skipping pipeline %s — job #%s is %s",
                pipeline_id,
                active_job.id,
                active_job.status,
            )
            return

        # Mark any stale hanging jobs (older than STALE_JOB_THRESHOLD) as failed
        # so they don't accumulate as ghost records.
        stale_jobs = db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == pipeline_id,
            models.ValidationJob.status.in_(["pending", "running"]),
            models.ValidationJob.started_at < datetime.utcnow() - STALE_JOB_THRESHOLD,
        ).all()
        for stale in stale_jobs:
            stale.status = "failed"
            stale.ai_root_cause_analysis = "Job exceeded maximum duration and was marked failed by scheduler"
            stale.completed_at = datetime.utcnow()
        if stale_jobs:
            db.commit()
            logger.warning(
                "[Scheduler] Marked %d stale job(s) as failed for pipeline %s",
                len(stale_jobs),
                pipeline_id,
            )

        job = models.ValidationJob(
            pipeline_id=pipeline_id,
            tenant_id=tenant_id,
            status="pending",
        )
        db.add(job)
        db.commit()
        db.refresh(job)

        try:
            from app.services.validation_engine import broadcast_job_status
            broadcast_job_status(job)
        except Exception as exc:
            logger.warning("Scheduler operation skipped: %s", exc)

        logger.info("[Scheduler] Triggered pipeline %d → job %d", pipeline_id, job.id)
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as _exec:
            future = _exec.submit(execute_validation_job, job.id, db)
            try:
                future.result(timeout=JOB_TIMEOUT_SECONDS)
            except concurrent.futures.TimeoutError:
                logger.error(
                    "[Scheduler] Job %s exceeded %ds timeout, marking failed",
                    job.id,
                    JOB_TIMEOUT_SECONDS,
                )
                try:
                    job.status = "failed"
                    job.completed_at = datetime.utcnow()
                    job.ai_root_cause_analysis = (
                        f"Job exceeded maximum allowed duration of {JOB_TIMEOUT_SECONDS}s"
                    )
                    db.commit()
                except Exception as _te:
                    logger.error(
                        "[Scheduler] Could not mark timed-out job as failed: %s", _te
                    )
    except Exception:
        logger.exception("[Scheduler] Pipeline %d scheduled run failed", pipeline_id)
    finally:
        db.close()


def _execute_trend_check(config_id: int, tenant_id: int) -> None:
    """Scheduled job: run a single observability config's row-count check."""
    from app.database.session import SessionLocal
    from app.database import models
    from app.services.observability import run_observability_check_for_table

    db = SessionLocal()
    try:
        config = db.query(models.TableObservabilityConfig).filter(
            models.TableObservabilityConfig.id == config_id,
            models.TableObservabilityConfig.tenant_id == tenant_id,
        ).first()
        if not config:
            logger.warning("[Scheduler] Trend config %d not found — skipping", config_id)
            return
        run_observability_check_for_table(db, config)
        config.last_run_at = datetime.now(timezone.utc).replace(tzinfo=None)
        db.commit()
        logger.info("[Scheduler] Trend check completed for config %d (%s)", config_id, config.table_name)
    except Exception:
        logger.exception("[Scheduler] Trend check failed for config %d", config_id)
    finally:
        db.close()


def _execute_schema_drift_check(config_id: int, tenant_id: int) -> None:
    """Scheduled job: run a single connection's schema drift check."""
    from app.database.session import SessionLocal
    from app.database import models
    from app.services.schema_observability import run_schema_drift_check

    db = SessionLocal()
    try:
        config = db.query(models.ConnectionSchemaObservabilityConfig).filter(
            models.ConnectionSchemaObservabilityConfig.id == config_id,
            models.ConnectionSchemaObservabilityConfig.tenant_id == tenant_id,
        ).first()
        if not config:
            logger.warning("[Scheduler] Schema drift config %d not found — skipping", config_id)
            return
        run_schema_drift_check(db, config)
        logger.info("[Scheduler] Schema drift check completed for config %d (Connection: %d)", config_id, config.connection_id)
    except Exception:
        logger.exception("[Scheduler] Schema drift check failed for config %d", config_id)
    finally:
        db.close()


# ── Singleton scheduler ───────────────────────────────────────────────────────

class SchedulerService:
    _scheduler = None  # BackgroundScheduler instance
    _snowflake_refresh_cache = {}  # Cache of dynamic table last refresh times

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

        # Only the leader process runs APScheduler.  Non-leaders return here so
        # they never start a competing BackgroundScheduler instance.
        if not _try_become_scheduler_leader():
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

        # Add background check for Snowflake dynamic tables (every 1 minute)
        try:
            cls._scheduler.add_job(
                func=cls._run_snowflake_dynamic_tables_check,
                trigger="interval",
                minutes=1,
                id="snowflake_dynamic_tables_check",
                replace_existing=True,
            )
            logger.info("[Scheduler] Registered Snowflake dynamic tables check job (1 min interval)")
        except Exception as e:
            logger.error("[Scheduler] Failed to register Snowflake dynamic tables check job: %s", e)

        # Add background check for results archiving (every 24 hours)
        try:
            cls._scheduler.add_job(
                func=cls._run_results_archiving,
                trigger="interval",
                hours=24,
                id="results_archiving_check",
                replace_existing=True,
            )
            logger.info("[Scheduler] Registered validation results archiving job (24h interval)")
        except Exception as e:
            logger.error("[Scheduler] Failed to register results archiving job: %s", e)
            
        # Add background check for trend validation / observability (every 24 hours)
        try:
            cls._scheduler.add_job(
                func=cls._run_observability_checks,
                trigger="interval",
                hours=24,
                id="trend_validation_observability_check",
                replace_existing=True,
            )
            logger.info("[Scheduler] Registered trend validation observability check job (24h interval)")
        except Exception as e:
            logger.error("[Scheduler] Failed to register trend validation observability check job: %s", e)

        # Add background check for connection schema drift observability (every 24 hours)
        try:
            cls._scheduler.add_job(
                func=cls._run_schema_drift_checks,
                trigger="interval",
                hours=24,
                id="connection_schema_drift_check",
                replace_existing=True,
            )
            logger.info("[Scheduler] Registered connection schema drift check job (24h interval)")
        except Exception as e:
            logger.error("[Scheduler] Failed to register schema drift check job: %s", e)

        logger.info("[Scheduler] APScheduler started — %d job(s) loaded from DB",
                    len(cls._scheduler.get_jobs()))

    @classmethod
    def shutdown(cls) -> None:
        global _leader_socket
        if cls._scheduler and cls._scheduler.running:
            cls._scheduler.shutdown(wait=False)
            logger.info("[Scheduler] APScheduler stopped")
        if _leader_socket is not None:
            try:
                _leader_socket.close()
            except Exception as exc:
                logger.warning("Scheduler operation skipped: %s", exc)
            _leader_socket = None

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
                name=f"Dequa | {pipeline_name}",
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

    # ── Trend-check job management ────────────────────────────────────────────

    @classmethod
    def schedule_trend(
        cls,
        config_id: int,
        table_name: str,
        schedule_cron: str,
        tenant_id: int,
    ) -> Optional[datetime]:
        """Add/replace a cron job for a single observability config. Returns next_run_time or None."""
        if not cls.is_running():
            logger.warning("[Scheduler] Scheduler not running — cannot schedule trend config %d", config_id)
            return None
        try:
            trigger = _parse_cron_trigger(schedule_cron)
            job_id = f"trend_{config_id}"
            cls._scheduler.add_job(
                func=_execute_trend_check,
                trigger=trigger,
                args=[config_id, tenant_id],
                id=job_id,
                name=f"Trend | {table_name}",
                replace_existing=True,
            )
            job = cls._scheduler.get_job(job_id)
            nrt = job.next_run_time if job and job.next_run_time else None
            logger.info("[Scheduler] Scheduled trend config %d (%s) next=%s", config_id, schedule_cron, nrt)
            return nrt
        except Exception:
            logger.exception("[Scheduler] Failed to schedule trend config %d", config_id)
            return None

    @classmethod
    def unschedule_trend(cls, config_id: int) -> bool:
        """Remove the cron job for an observability config."""
        if not cls.is_running():
            return False
        job_id = f"trend_{config_id}"
        try:
            if cls._scheduler.get_job(job_id):
                cls._scheduler.remove_job(job_id)
                logger.info("[Scheduler] Unscheduled trend config %d", config_id)
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to unschedule trend config %d", config_id)
            return False

    @classmethod
    def schedule_workflow(cls, workflow_id: int, schedule_cron: str) -> bool:
        """Add or replace the cron job for an orchestration workflow. Returns True on success."""
        if not cls.is_running():
            logger.warning("[Scheduler] Scheduler not running — cannot schedule workflow %d", workflow_id)
            return False
        try:
            trigger = _parse_cron_trigger(schedule_cron)
            job_id = f"workflow_{workflow_id}"
            def _run_wf():
                from app.database.session import SessionLocal
                from app.services.orchestration_service import get_orchestration_manager
                db = SessionLocal()
                try:
                    manager = get_orchestration_manager()
                    manager.trigger_workflow(db, workflow_id, triggered_by="scheduler")
                finally:
                    db.close()

            cls._scheduler.add_job(
                func=_run_wf,
                trigger=trigger,
                id=job_id,
                name=f"Workflow_{workflow_id}",
                replace_existing=True,
            )
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to schedule workflow %d", workflow_id)
            return False

    @classmethod
    def unschedule_workflow(cls, workflow_id: int) -> bool:
        """Remove an orchestration workflow's scheduled job."""
        if not cls.is_running():
            return False
        job_id = f"workflow_{workflow_id}"
        try:
            if cls._scheduler.get_job(job_id):
                cls._scheduler.remove_job(job_id)
                logger.info("[Scheduler] Unscheduled workflow %d", workflow_id)
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to unschedule workflow %d", workflow_id)
            return False


    @classmethod
    def schedule_schema_drift(
        cls,
        config_id: int,
        connection_name: str,
        schedule_cron: str,
        tenant_id: int,
    ) -> Optional[datetime]:
        """Add/replace a cron job for a connection schema drift config. Returns next_run_time or None."""
        if not cls.is_running():
            logger.warning("[Scheduler] Scheduler not running — cannot schedule schema drift config %d", config_id)
            return None
        try:
            trigger = _parse_cron_trigger(schedule_cron)
            job_id = f"schema_drift_{config_id}"
            cls._scheduler.add_job(
                func=_execute_schema_drift_check,
                trigger=trigger,
                args=[config_id, tenant_id],
                id=job_id,
                name=f"Schema Drift | {connection_name}",
                replace_existing=True,
            )
            job = cls._scheduler.get_job(job_id)
            nrt = job.next_run_time if job and job.next_run_time else None
            logger.info("[Scheduler] Scheduled schema drift config %d (%s) next=%s", config_id, schedule_cron, nrt)
            return nrt
        except Exception:
            logger.exception("[Scheduler] Failed to schedule schema drift config %d", config_id)
            return None

    @classmethod
    def unschedule_schema_drift(cls, config_id: int) -> bool:
        """Remove the cron job for a connection schema drift config."""
        if not cls.is_running():
            return False
        job_id = f"schema_drift_{config_id}"
        try:
            if cls._scheduler.get_job(job_id):
                cls._scheduler.remove_job(job_id)
                logger.info("[Scheduler] Unscheduled schema drift config %d", config_id)
            return True
        except Exception:
            logger.exception("[Scheduler] Failed to unschedule schema drift config %d", config_id)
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
                        logger.error(
                            "[Scheduler] Failed to dispatch scheduled report: %s",
                            e,
                            exc_info=True,
                        )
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

    @classmethod
    def _run_snowflake_dynamic_tables_check(cls) -> None:
        """Scheduled background task to check Snowflake dynamic tables and trigger validations if refreshed."""
        from app.database.session import SessionLocal
        from app.database import models
        from app.services.validation_engine import _engine_ctx, execute_validation_job
        from app.core.task_queue import submit_job
        from sqlalchemy import text
        
        db = SessionLocal()
        try:
            logger.info("[Scheduler] Executing Snowflake dynamic tables refresh check...")
            pipelines = db.query(models.Pipeline).filter(
                models.Pipeline.is_deleted == False,
                models.Pipeline.status == "active"
            ).all()

            for pipeline in pipelines:
                source_conn = db.query(models.DataConnection).filter(models.DataConnection.id == pipeline.source_conn_id).first()
                target_conn = db.query(models.DataConnection).filter(models.DataConnection.id == pipeline.target_conn_id).first()
                
                is_snowflake_source = source_conn and source_conn.db_type.lower() == "snowflake"
                is_snowflake_target = target_conn and target_conn.db_type.lower() == "snowflake"
                
                if not (is_snowflake_source or is_snowflake_target):
                    continue
                
                tables_to_check = []
                if is_snowflake_source and pipeline.source_table:
                    tables_to_check.append((source_conn, pipeline.source_table))
                if is_snowflake_target and pipeline.target_table:
                    tables_to_check.append((target_conn, pipeline.target_table))
                
                for conn, tbl in tables_to_check:
                    cache_key = (pipeline.id, tbl)
                    last_refresh = None
                    
                    try:
                        query_str = f"SELECT LAST_REFRESH_TIME FROM INFORMATION_SCHEMA.DYNAMIC_TABLES WHERE DYNAMIC_TABLE_NAME = '{tbl}'"
                        with _engine_ctx(conn) as engine:
                            with engine.connect() as db_conn:
                                row = db_conn.execute(text(query_str)).fetchone()
                                if row:
                                    last_refresh = str(row[0])
                    except Exception as q_err:
                        logger.debug(f"[Scheduler] Snowflake query failed for table '{tbl}', using sandbox simulation: {q_err}")
                        if conn.connection_details.get("simulate_refresh") or conn.connection_details.get("host") == "snowflake.com":
                            import time
                            last_refresh = datetime.fromtimestamp(int(time.time() / 15) * 15).isoformat()
                    
                    if last_refresh:
                        prev_refresh = cls._snowflake_refresh_cache.get(cache_key)
                        if prev_refresh and prev_refresh != last_refresh:
                            logger.info(f"[Scheduler] Snowflake dynamic table '{tbl}' refresh detected ({prev_refresh} -> {last_refresh}). Triggering pipeline '{pipeline.name}'...")
                            
                            new_job = models.ValidationJob(
                                pipeline_id=pipeline.id,
                                tenant_id=pipeline.tenant_id,
                                status="pending",
                                progress_percent=0,
                                current_step="Queued"
                            )
                            db.add(new_job)
                            db.commit()
                            db.refresh(new_job)
                            
                            def _job_wrapper(job_id_val):
                                thread_db = SessionLocal()
                                try:
                                    execute_validation_job(job_id_val, thread_db)
                                finally:
                                    thread_db.close()
                            
                            submit_job(_job_wrapper, new_job.id)
                        
                        cls._snowflake_refresh_cache[cache_key] = last_refresh
                        
        except Exception as e:
            logger.exception("[Scheduler] Error in Snowflake dynamic tables check background task")
        finally:
            db.close()

    @classmethod
    def _run_results_archiving(cls) -> None:
        """Scheduled background task to archive validation results older than 90 days."""
        from app.database.session import SessionLocal
        from app.database import models
        from datetime import datetime, timedelta
        import os
        import json
        
        db = SessionLocal()
        try:
            logger.info("[Scheduler] Executing validation result archiving daemon...")
            cutoff_date = datetime.utcnow() - timedelta(days=90)
            
            old_jobs = db.query(models.ValidationJob).filter(
                models.ValidationJob.completed_at < cutoff_date
            ).all()
            
            if not old_jobs:
                logger.info("[Scheduler] No validation results older than 90 days found to archive.")
                return
                
            archive_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "archive", "jobs")
            os.makedirs(archive_dir, exist_ok=True)
            
            logger.info("[Scheduler] Archiving %d old job(s)...", len(old_jobs))
            for job in old_jobs:
                job_data = {
                    "id": job.id,
                    "pipeline_id": job.pipeline_id,
                    "tenant_id": job.tenant_id,
                    "status": job.status,
                    "started_at": job.started_at.isoformat() if job.started_at else None,
                    "completed_at": job.completed_at.isoformat() if job.completed_at else None,
                    "ai_root_cause_analysis": job.ai_root_cause_analysis,
                    "mismatch_samples": job.mismatch_samples,
                    "results": []
                }
                
                results = db.query(models.ValidationResult).filter(
                    models.ValidationResult.job_id == job.id
                ).all()
                for r in results:
                    job_data["results"].append({
                        "metric_name": r.metric_name,
                        "source_value": r.source_value,
                        "target_value": r.target_value,
                        "is_anomaly": r.is_anomaly
                    })
                
                filename = f"job_archive_{job.id}.json"
                filepath = os.path.join(archive_dir, filename)
                with open(filepath, "w") as f:
                    json.dump(job_data, f, indent=2)
                
                db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).delete()
                db.query(models.AIInsight).filter(models.AIInsight.job_id == job.id).delete()
                db.delete(job)
                
            db.commit()
            logger.info("[Scheduler] Archiving completed successfully.")
        except Exception as e:
            logger.exception("[Scheduler] Error running validation result archiving background job")
            db.rollback()
        finally:
            db.close()

    @classmethod
    def _run_observability_checks(cls) -> None:
        """Scheduled background task to run trend validation checks."""
        from app.database.session import SessionLocal
        from app.database import models
        from app.services.observability import run_observability_check_for_table
        
        db = SessionLocal()
        try:
            logger.info("[Scheduler] Executing trend validation observability daemon...")
            configs = db.query(models.TableObservabilityConfig).filter(
                models.TableObservabilityConfig.enabled == True
            ).all()
            
            for config in configs:
                try:
                    run_observability_check_for_table(db, config)
                except Exception as ex:
                    logger.error("[Scheduler] Failed to run observability check for config %d: %s", config.id, ex)
            
            logger.info("[Scheduler] Trend validation checks completed.")
        except Exception as e:
            logger.exception("[Scheduler] Error running trend validation background job")
        finally:
            db.close()

    @classmethod
    def _run_schema_drift_checks(cls) -> None:
        """Scheduled background task to run schema drift checks."""
        from app.database.session import SessionLocal
        from app.database import models
        from app.services.schema_observability import run_schema_drift_check
        
        db = SessionLocal()
        try:
            logger.info("[Scheduler] Executing connection schema drift observability daemon...")
            configs = db.query(models.ConnectionSchemaObservabilityConfig).filter(
                models.ConnectionSchemaObservabilityConfig.enabled == True
            ).all()
            
            for config in configs:
                try:
                    run_schema_drift_check(db, config)
                except Exception as ex:
                    logger.error("[Scheduler] Failed to run schema drift check for config %d: %s", config.id, ex)
            
            logger.info("[Scheduler] Connection schema drift checks completed.")
        except Exception as e:
            logger.exception("[Scheduler] Error running connection schema drift background job")
        finally:
            db.close()
