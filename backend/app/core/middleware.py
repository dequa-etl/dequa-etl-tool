import time
import uuid
import threading
from collections import defaultdict
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, JSONResponse

from app.core.logging_config import request_id_var


class RequestIDMiddleware(BaseHTTPMiddleware):
    """
    Assigns a unique X-Request-ID to every inbound request and propagates it
    through the structured logging context var so all log lines for the same
    request share the same ID.
    """

    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        token = request_id_var.set(request_id)
        try:
            response: Response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            request_id_var.reset(token)


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Sliding-window per-IP rate limiter applied globally.

    Defaults: 200 requests / 60 seconds per client IP.
    Exempt paths: /health, /docs, /openapi.json (avoid blocking monitoring probes).
    """

    _EXEMPT = {"/health", "/docs", "/redoc", "/openapi.json"}

    def __init__(self, app, max_requests: int = 200, window_seconds: float = 60.0):
        super().__init__(app)
        self._max = max_requests
        self._window = window_seconds
        self._store: dict[str, list[float]] = defaultdict(list)
        self._lock = threading.Lock()

    async def dispatch(self, request: Request, call_next):
        if request.url.path in self._EXEMPT:
            return await call_next(request)

        client_ip = (request.client.host if request.client else "unknown")
        now = time.time()

        with self._lock:
            timestamps = self._store[client_ip]
            # Evict timestamps outside the current window
            self._store[client_ip] = [t for t in timestamps if now - t < self._window]

            if len(self._store[client_ip]) >= self._max:
                retry_after = int(self._window - (now - self._store[client_ip][0])) + 1
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please slow down."},
                    headers={"Retry-After": str(retry_after)},
                )

            self._store[client_ip].append(now)

        return await call_next(request)
