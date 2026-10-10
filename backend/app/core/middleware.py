import logging
import time
import uuid
import threading
from collections import defaultdict
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, JSONResponse

from app.core.logging_config import request_id_var

logger = logging.getLogger(__name__)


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


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Injects security response headers on every outbound response.
    - Content-Security-Policy: Mitigates XSS by restricting script sources.
    - X-Frame-Options: Prevents clickjacking.
    - X-Content-Type-Options: Prevents MIME-sniffing.
    - Referrer-Policy: Limits referrer info sent to external sites.
    - Strict-Transport-Security: Enforces HTTPS (production/staging only).
    - Permissions-Policy: Restricts browser feature access.
    """

    def __init__(self, app, environment: str = "development"):
        super().__init__(app)
        self._environment = environment

    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=(), payment=()"
        )
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data: blob:; "
            "connect-src 'self' http: https: ws: wss:; "
            "frame-ancestors 'none';"
        )
        # Only add HSTS in production/staging (behind TLS termination)
        if self._environment in ("production", "staging"):
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains; preload"
            )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Sliding-window per-IP rate limiter applied globally.

    Defaults: 200 requests / 60 seconds per client IP.
    Exempt paths: /health, /api/docs, /openapi.json (avoid blocking monitoring probes).
    """

    _EXEMPT = {"/health", "/api/docs", "/api/redoc", "/openapi.json", "/healthz", "/readyz", "/metrics"}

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


import fnmatch
from app.database.session import SessionLocal
from app.database import models

class IPAllowlistMiddleware(BaseHTTPMiddleware):
    """
    SEC3: Tenant IP Allowlist Middleware.
    Validates client IP against tenant's ip_allowlist if configured.
    """
    async def dispatch(self, request: Request, call_next):
        # Exempt routes (docs, health checks, login, sso callbacks, websockets, local assets, public setup)
        exempt_prefixes = [
            "/api/docs", "/api/redoc", "/openapi.json", "/health",
            "/api/v1/auth", "/api/v1/setup", "/api/v1/license",
            "/api/v1/pipelines/webhook", "/ws"
        ]
        if any(request.url.path.startswith(prefix) for prefix in exempt_prefixes):
            return await call_next(request)
            
        client_ip = request.client.host if request.client else "unknown"
        
        # Try to resolve tenant_id from request headers, query params or JWT token
        tenant_id = None
        
        # 1. Check header
        tenant_id_hdr = request.headers.get("X-Tenant-ID")
        if tenant_id_hdr and tenant_id_hdr.isdigit():
            tenant_id = int(tenant_id_hdr)
            
        # 2. Check query params
        if not tenant_id:
            t_id_qp = request.query_params.get("tenant_id")
            if t_id_qp and t_id_qp.isdigit():
                tenant_id = int(t_id_qp)
                
        # 3. Check JWT token
        if not tenant_id:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                token = auth_header.replace("Bearer ", "")
                try:
                    from jose import jwt
                    from app.core.config import settings
                    payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
                    user_id = payload.get("sub")
                    if user_id:
                        db = SessionLocal()
                        try:
                            user = db.query(models.User).filter(models.User.id == user_id).first()
                            if user:
                                tenant_id = user.tenant_id
                        finally:
                            db.close()
                except Exception as exc:
                    logger.warning("Middleware operation skipped: %s", exc)
                    
        # If we found a tenant_id, check allowlist
        if tenant_id:
            db = SessionLocal()
            try:
                tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
                if tenant and tenant.ip_allowlist:
                    patterns = tenant.ip_allowlist
                    if isinstance(patterns, list) and len(patterns) > 0:
                        matched = False
                        for pat in patterns:
                            if fnmatch.fnmatch(client_ip, pat):
                                matched = True
                                break
                        if not matched:
                            return JSONResponse(
                                status_code=403,
                                content={"detail": f"Forbidden: IP {client_ip} is not in the allowlist for this tenant."}
                            )
            finally:
                db.close()
                
        return await call_next(request)

