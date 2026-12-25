"""
Lightweight task queue supporting both local ThreadPoolExecutor (with concurrency capping)
and Celery+Redis distributed task execution.

Implements S2 (Celery + Redis) and S5 (Concurrency limits / queuing).
"""
import logging
import os
import threading
import collections
from concurrent.futures import ThreadPoolExecutor, Future
from typing import Callable, Any

try:
    from celery import Celery
    CELERY_AVAILABLE = True
except ImportError:
    CELERY_AVAILABLE = False

from app.database.session import SessionLocal
from app.database import models

logger = logging.getLogger(__name__)

# Config options
USE_CELERY = os.getenv("USE_CELERY", "false").lower() == "true"
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

# ── Celery Initialization ───────────────────────────────────────────────────
celery_app = None
if CELERY_AVAILABLE:
    celery_app = Celery("dequa_tasks")
    celery_app.conf.update(
        broker_url=REDIS_URL,
        result_backend=REDIS_URL,
        task_ignore_result=True,
    )

    @celery_app.task(name="dequa.run_validation_job")
    def celery_run_validation_job(job_id: int):
        from app.database.session import SessionLocal
        from app.services.validation_engine import execute_validation_job
        db = SessionLocal()
        try:
            logger.info(f"[Celery] Starting execution for job {job_id}")
            execute_validation_job(job_id, db)
        except Exception as e:
            logger.error(f"[Celery] Error running validation job {job_id}", exc_info=e)
        finally:
            db.close()


# ── Local ThreadPoolExecutor ───────────────────────────────────────────────
_executor = ThreadPoolExecutor(
    max_workers=4,
    thread_name_prefix="dequa-job",
)

# Concurrency tracking state
_lock = threading.Lock()
# tenant_id -> set of active job_ids
_active_runs = collections.defaultdict(set)
# tenant_id -> list of (job_id, fn, args, kwargs)
_queued_runs = collections.defaultdict(list)

CONCURRENCY_LIMIT = 2  # Max 2 concurrent validation jobs per tenant
_MAX_SUBMIT_RETRIES = 1  # Requeue a popped queued job at the front once on submit failure


def _job_completed(tenant_id: int, job_id: int):
    # Pop the next queued job (if any) WITHOUT holding the lock across
    # executor.submit(): submitting under _lock can deadlock when the
    # ThreadPoolExecutor blocks the calling worker thread on pool exhaustion.
    next_job = None
    with _lock:
        _active_runs[tenant_id].discard(job_id)
        logger.info(f"Job {job_id} completed. Tenant {tenant_id} active jobs: {len(_active_runs[tenant_id])}")

        # If there are queued jobs for this tenant, trigger the next one
        if _queued_runs[tenant_id]:
            next_job_id, next_fn, next_args, next_kwargs, next_retries = _queued_runs[tenant_id].pop(0)
            _active_runs[tenant_id].add(next_job_id)
            logger.info(f"Triggering queued job {next_job_id} for tenant {tenant_id}")
            next_job = (next_job_id, next_fn, next_args, next_kwargs, next_retries)

    if next_job is None:
        return
    next_job_id, next_fn, next_args, next_kwargs, retries = next_job
    try:
        future = _executor.submit(next_fn, *next_args, **next_kwargs)
    except Exception as e:  # pool failure (e.g. transient shutdown): requeue at the FRONT
        if retries < _MAX_SUBMIT_RETRIES:
            logger.error(
                f"Failed to submit queued job {next_job_id}: {e}. "
                f"Re-queueing at the front (retry {retries + 1}/{_MAX_SUBMIT_RETRIES})."
            )
            with _lock:
                _active_runs[tenant_id].discard(next_job_id)
                _queued_runs[tenant_id].insert(0, (next_job_id, next_fn, next_args, next_kwargs, retries + 1))
        else:
            logger.error(
                f"Failed to submit queued job {next_job_id}: {e}. "
                f"Giving up after {_MAX_SUBMIT_RETRIES} retries."
            )
            with _lock:
                _active_runs[tenant_id].discard(next_job_id)
        return

    def _done_callback(f: Future, tid=tenant_id, jid=next_job_id):
        exc = f.exception()
        if exc:
            logger.error(f"Queued job {jid} raised an unhandled exception", exc_info=exc)
        _job_completed(tid, jid)

    future.add_done_callback(_done_callback)


def submit_job(fn: Callable, *args: Any, **kwargs: Any) -> Future:
    """
    Submit a validation job to the background execution queue.
    If USE_CELERY is active, dispatches to Celery + Redis.
    Otherwise, enforces local per-tenant concurrency limits via ThreadPoolExecutor.
    """
    # Extract job_id from args
    job_id = args[0] if args else None
    if job_id is None:
        # Fallback to direct submission if no job_id is present
        return _executor.submit(fn, *args, **kwargs)

    # Celery dispatch path
    if USE_CELERY and CELERY_AVAILABLE:
        logger.info(f"Dispatching job {job_id} to Celery worker queue.")
        # Trigger task asynchronously
        celery_run_validation_job.delay(job_id)
        # Return resolved future so FastAPI can respond instantly without blocking
        dummy_future = Future()
        dummy_future.set_result(True)
        return dummy_future

    # Local Concurrency Queuing path
    # Get tenant_id from database
    db = SessionLocal()
    try:
        job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
        tenant_id = job.tenant_id if job else 1
    except Exception as e:
        logger.error(f"Error querying job tenant_id: {e}")
        tenant_id = 1
    finally:
        db.close()

    # Reserve capacity under the lock, then submit OUTSIDE the lock so a
    # blocked ThreadPoolExecutor.submit() can never stall queue processing.
    with _lock:
        if len(_active_runs[tenant_id]) < CONCURRENCY_LIMIT:
            _active_runs[tenant_id].add(job_id)
        else:
            _queued_runs[tenant_id].append((job_id, fn, args, kwargs, 0))
            logger.info(f"Tenant {tenant_id} concurrency limit reached. Queuing job {job_id}. Queue length: {len(_queued_runs[tenant_id])}")

            # Return a resolved dummy future (callers may await it) so
            # future.result() never hangs.
            dummy_future = Future()
            dummy_future.set_result(None)
            return dummy_future

    logger.info(f"Submitting job {job_id} immediately. Tenant {tenant_id} active jobs: {len(_active_runs[tenant_id])}")
    try:
        future = _executor.submit(fn, *args, **kwargs)
    except Exception as e:
        logger.error(f"Failed to submit job {job_id}: {e}")
        with _lock:
            _active_runs[tenant_id].discard(job_id)
        raise

    def _done_callback(f: Future):
        exc = f.exception()
        if exc:
            logger.error(f"Job {job_id} raised an unhandled exception", exc_info=exc)
        _job_completed(tenant_id, job_id)

    future.add_done_callback(_done_callback)
    return future


def shutdown(wait: bool = True) -> None:
    """Gracefully drain the pool on application shutdown."""
    _executor.shutdown(wait=wait)

