"""
Lightweight thread-pool task queue for background validation jobs.

Replaces FastAPI's built-in BackgroundTasks for CPU-bound validation work so
that jobs run on a dedicated pool and don't block the async event loop or tie
up the server shutdown path.
"""
import logging
from concurrent.futures import ThreadPoolExecutor, Future
from typing import Callable, Any

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(
    max_workers=4,
    thread_name_prefix="aegis-job",
)


def submit_job(fn: Callable, *args: Any, **kwargs: Any) -> Future:
    """
    Submit a callable to the background thread pool.

    Returns a Future that callers may inspect, but in the normal validation
    flow the result is ignored — the job writes its own status to the DB.
    """
    future = _executor.submit(fn, *args, **kwargs)

    def _log_exception(f: Future):
        exc = f.exception()
        if exc:
            logger.error("Background job raised an unhandled exception", exc_info=exc)

    future.add_done_callback(_log_exception)
    return future


def shutdown(wait: bool = True) -> None:
    """Gracefully drain the pool on application shutdown."""
    _executor.shutdown(wait=wait)
