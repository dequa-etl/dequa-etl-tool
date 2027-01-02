import logging
import uuid

from app.core.logging_config import request_id_var


_logger = logging.getLogger("app.api.errors")


def get_correlation_id() -> str:
    request_id = request_id_var.get()
    return request_id if request_id and request_id != "-" else str(uuid.uuid4())


def public_error_detail(
    exc: BaseException | None = None,
    *,
    message: str = "Internal server error",
    log_message: str = "Unhandled API error",
) -> str:
    correlation_id = get_correlation_id()
    if exc is None:
        _logger.error("%s (correlation_id=%s)", log_message, correlation_id)
    else:
        _logger.error(
            "%s (correlation_id=%s)",
            log_message,
            correlation_id,
            exc_info=(type(exc), exc, exc.__traceback__),
        )
    return f"{message} (correlation ID: {correlation_id})"


def public_error_payload(
    exc: BaseException | None = None,
    *,
    message: str = "Internal server error",
    log_message: str = "Unhandled API error",
) -> dict:
    correlation_id = get_correlation_id()
    if exc is None:
        _logger.error("%s (correlation_id=%s)", log_message, correlation_id)
    else:
        _logger.error(
            "%s (correlation_id=%s)",
            log_message,
            correlation_id,
            exc_info=(type(exc), exc, exc.__traceback__),
        )
    return {"error": message, "correlation_id": correlation_id}
