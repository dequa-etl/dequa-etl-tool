from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.error_handling import public_error_payload
from app.core.logging_config import setup_logging
from app.core.middleware import RequestIDMiddleware, RateLimitMiddleware, IPAllowlistMiddleware, SecurityHeadersMiddleware
from app.api.router import api_router
from app.database.session import engine, SessionLocal
from app.database import models

# Boot structured JSON logging before anything else emits log lines
setup_logging()

# Auto-create tables for local dev. New deployments should run: alembic upgrade head
models.Base.metadata.create_all(bind=engine)

# Self-healing schema patches for databases that predate Alembic migrations.
# These are idempotent; failures are swallowed silently.
from sqlalchemy import text
try:
    with engine.connect() as conn:
        _patches = [
            ("notification_channels", [
                ("max_retries", "INTEGER DEFAULT 3"),
                ("retry_delay_ms", "INTEGER DEFAULT 5000"),
                ("payload_template", "TEXT"),
                ("digest_mode", "VARCHAR DEFAULT 'instant'"),
                ("digest_buffer", "JSON"),
                ("last_digest_sent_at", "TIMESTAMP"),
                ("rate_limit_max", "INTEGER"),
                ("rate_limit_window_hours", "INTEGER"),
                ("rate_limit_tracker", "JSON"),
            ]),
            ("pipelines", [
                ("validation_rules", "JSON"),
                ("alert_threshold_percent", "FLOAT DEFAULT 0.0"),
                ("parent_pipeline_id", "INTEGER"),
                ("is_deleted", "BOOLEAN DEFAULT FALSE"),
                ("is_paused", "BOOLEAN DEFAULT FALSE"),
                ("is_incremental", "BOOLEAN DEFAULT FALSE"),
                ("watermark_column", "VARCHAR"),
                ("last_watermark_value", "VARCHAR"),
                ("checksum_mode", "BOOLEAN DEFAULT FALSE"),
                ("contract_yaml", "TEXT"),
                ("dead_letter_conn_id", "INTEGER"),
                ("dead_letter_table", "VARCHAR"),
                ("format_config", "JSON"),
                ("last_run_status", "VARCHAR"),
                ("last_run_at", "TIMESTAMP"),
                ("is_private", "BOOLEAN DEFAULT FALSE"),
                ("owner_user_id", "INTEGER"),
                ("folder", "VARCHAR"),
                ("tags", "JSON"),
                ("schedule_cron", "VARCHAR"),
                ("schedule_timezone", "VARCHAR"),
                ("version", "INTEGER DEFAULT 1"),
                ("git_commit_sha", "VARCHAR"),
                ("git_branch", "VARCHAR"),
                ("format_profile_id", "INTEGER"),
                ("run_count", "INTEGER DEFAULT 0"),
                ("pass_rate", "FLOAT DEFAULT 100.0"),
                ("mean_duration_seconds", "FLOAT DEFAULT 0.0"),
                ("environment_id", "INTEGER"),
            ]),
            ("validation_jobs", [
                ("mismatch_samples", "JSON"),
                ("progress_percent", "INTEGER DEFAULT 0"),
                ("current_step", "VARCHAR"),
                ("estimated_duration_seconds", "INTEGER"),
                ("export_not_in_target", "VARCHAR"),
                ("export_not_in_source", "VARCHAR"),
                ("export_value_mismatches", "VARCHAR"),
                ("environment_id", "INTEGER"),
            ]),
            ("data_connections", [
                ("is_deleted", "BOOLEAN DEFAULT FALSE"),
                ("environment_id", "INTEGER"),
            ]),
            ("custom_agents", [
                ("api_key", "VARCHAR"),
                ("custom_api_url", "VARCHAR"),
                ("custom_headers", "JSON"),
                ("is_deployed", "BOOLEAN DEFAULT FALSE"),
            ]),
            ("users", [
                ("last_login_at", "TIMESTAMP"),
                ("failed_login_attempts", "INTEGER DEFAULT 0"),
                ("locked_until", "TIMESTAMP"),
                ("password_reset_token_hash", "VARCHAR"),
                ("password_reset_expires_at", "TIMESTAMP"),
                ("totp_secret", "VARCHAR"),
                ("totp_enabled", "BOOLEAN DEFAULT FALSE"),
                ("oauth_provider", "VARCHAR"),
                ("oauth_id", "VARCHAR"),
                ("email_verified", "BOOLEAN DEFAULT TRUE"),
                ("email_verification_token", "VARCHAR"),
                ("environment_permissions", "JSON"),
            ]),
            ("scheduled_reports", [
                ("environment_id", "INTEGER"),
            ]),
            ("alert_feeds", [
                ("recipient_email", "VARCHAR"),
                ("environment_id", "INTEGER"),
                ("channel_id", "INTEGER"),
            ]),
            ("table_observability_configs", [
                ("trend_type", "VARCHAR DEFAULT 'daily'"),
                ("lookback_days", "INTEGER DEFAULT 7"),
                ("max_drop_percent", "FLOAT DEFAULT 20.0"),
                ("max_increase_percent", "FLOAT"),
                ("email_recipients", "JSON"),
                ("schedule_cron", "VARCHAR"),
                ("schedule_enabled", "BOOLEAN DEFAULT FALSE"),
                ("next_run_at", "TIMESTAMP"),
                ("last_run_at", "TIMESTAMP"),
                ("environment_id", "INTEGER"),
            ]),
            ("tenants", [
                ("ip_allowlist", "JSON"),
                ("license_key", "VARCHAR"),
                ("license_tier", "VARCHAR DEFAULT 'trial'"),
                ("license_expires_at", "TIMESTAMP"),
                ("license_max_users", "INTEGER DEFAULT 4"),
                ("license_customer_name", "VARCHAR"),
            ]),
            ("incidents", [
                ("ai_suggested_severity", "VARCHAR"),
                ("is_archived", "BOOLEAN DEFAULT FALSE"),
                ("ticket_provider", "VARCHAR"),
                ("ticket_url", "VARCHAR"),
                ("jira_ticket_id", "VARCHAR"),
                ("servicenow_ticket_id", "VARCHAR"),
                ("environment_id", "INTEGER"),
            ]),
            ("ticket_integrations", [
                ("webhook_secret", "VARCHAR"),
                ("status_mapping", "JSON"),
                ("sync_status", "BOOLEAN DEFAULT TRUE"),
                ("sync_comments", "BOOLEAN DEFAULT TRUE"),
                ("sync_assignee", "BOOLEAN DEFAULT TRUE"),
            ]),
            ("chat_sessions", [
                ("is_shared", "BOOLEAN DEFAULT FALSE"),
            ]),
        ]
        for table, cols in _patches:
            for col_name, col_type in cols:
                try:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_type}"))
                    conn.commit()
                except Exception:
                    try:
                        conn.rollback()
                    except Exception:
                        pass
except Exception as exc:
    print(f"[Startup] Schema migration patch failed: {exc}")

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="SaaS Backend for the ETL Validation AI Agent",
    version="1.0.0",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    # Swagger/ReDoc live under /api/docs + /api/redoc so the frontend's
    # full-page Documentation screen keeps ownership of the /docs route.
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# ---------------------------------------------------------------------------
# CORS: In production, use explicit ALLOWED_ORIGINS. In dev, allow localhost.
# ---------------------------------------------------------------------------
_cors_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost",
    "http://localhost:80",
]
if settings.ALLOWED_ORIGINS:
    # Production: only allow explicitly listed origins
    _cors_origins = [o.strip() for o in settings.ALLOWED_ORIGINS.split(",") if o.strip()]

# ---------------------------------------------------------------------------
# Middleware stack — Starlette executes in REVERSE order of add_middleware():
#   Last added = outermost wrapper = runs FIRST on every request/response.
#
# Correct execution order (outermost → innermost):
#   CORSMiddleware → SecurityHeaders → RateLimit → IPAllowlist → RequestID → App
#
# CORSMiddleware MUST be outermost so Access-Control-Allow-Origin is present
# on ALL responses, including 403/429 errors from inner middlewares.
# ---------------------------------------------------------------------------
app.add_middleware(RequestIDMiddleware)                                          # innermost
app.add_middleware(IPAllowlistMiddleware)                                        # ↑
app.add_middleware(RateLimitMiddleware, max_requests=1000, window_seconds=60.0)  # ↑
app.add_middleware(SecurityHeadersMiddleware, environment=settings.ENVIRONMENT) # ↑
app.add_middleware(                                                              # outermost
    CORSMiddleware,
    allow_origins=_cors_origins,
    # Allow all localhost and preview ports in dev
    allow_origin_regex=(
        r"https?://(localhost|127\.0\.0\.1):(3000|5173|8080|8899|9090|8000)" if settings.ENVIRONMENT == "development" else None
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# License enforcement — write operations are blocked once the tenant's license
# has expired. Read paths, auth, license activation, and setup stay open so an
# admin can always log in and activate a new key. Tenant lookups are cached to
# keep the per-request cost near zero.
# ---------------------------------------------------------------------------
import time as _time
from jose import jwt as _jwt

_LICENSE_CACHE: dict = {}          # tenant_id -> (is_valid, checked_at)
_TOKEN_TENANT_CACHE: dict = {}     # user_id -> (tenant_id, cached_at)
_LICENSE_TTL = 300                 # seconds

_LICENSE_EXEMPT_PREFIXES = (
    f"{settings.API_V1_STR}/auth",
    f"{settings.API_V1_STR}/license",
    f"{settings.API_V1_STR}/setup",
    f"{settings.API_V1_STR}/admin",
    f"{settings.API_V1_STR}/ai",
)


_LICENSE_DISABLED_WARNED = False


def _tenant_license_valid(tenant_id: int) -> bool:
    global _LICENSE_DISABLED_WARNED
    if settings.LICENSE_ENFORCEMENT_DISABLED:
        if not _LICENSE_DISABLED_WARNED:
            print(
                "\n" + "!" * 72 + "\n"
                "  WARNING: LICENSE_ENFORCEMENT_DISABLED=true — expired tenant\n"
                "  licenses will NOT block write operations. This bypass is an\n"
                "  explicit opt-in and MUST be false in production.\n"
                + "!" * 72 + "\n"
            )
            _LICENSE_DISABLED_WARNED = True
        return True
    cached = _LICENSE_CACHE.get(tenant_id)
    if cached and (_time.time() - cached[1]) < _LICENSE_TTL:
        return cached[0]
    from datetime import datetime as _dt, timezone as _tz
    valid = True
    db = SessionLocal()
    try:
        tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
        if tenant and tenant.license_expires_at is not None:
            exp = tenant.license_expires_at
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=_tz.utc)
            valid = exp > _dt.now(tz=_tz.utc)
    except Exception:
        valid = True  # fail open — enforcement must never take the API down
    finally:
        db.close()
    _LICENSE_CACHE[tenant_id] = (valid, _time.time())
    return valid


@app.middleware("http")
async def license_guard(request, call_next):
    path = request.url.path
    if (
        request.method in ("POST", "PUT", "PATCH", "DELETE")
        and path.startswith(settings.API_V1_STR)
        and not any(path.startswith(p) for p in _LICENSE_EXEMPT_PREFIXES)
    ):
        auth_header = request.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            try:
                payload = _jwt.decode(
                    auth_header[7:], settings.SECRET_KEY, algorithms=["HS256"]
                )
                user_id = int(payload.get("sub", 0))
                cached = _TOKEN_TENANT_CACHE.get(user_id)
                if cached and (_time.time() - cached[1]) < _LICENSE_TTL:
                    tenant_id = cached[0]
                else:
                    db = SessionLocal()
                    try:
                        user = db.query(models.User).filter(models.User.id == user_id).first()
                        tenant_id = user.tenant_id if user else None
                    finally:
                        db.close()
                    if tenant_id is not None:
                        _TOKEN_TENANT_CACHE[user_id] = (tenant_id, _time.time())
                if tenant_id is not None and not _tenant_license_valid(tenant_id):
                    from fastapi.responses import JSONResponse
                    return JSONResponse(
                        status_code=402,
                        content={
                            "detail": "License expired. An administrator must activate a new "
                                      "license key under Settings → License to re-enable changes."
                        },
                    )
            except Exception:
                pass  # invalid/absent token — let normal auth handle it
    return await call_next(request)


app.include_router(api_router, prefix=settings.API_V1_STR)

# ---------------------------------------------------------------------------
# Model Context Protocol (MCP v2) Server Mount
# ---------------------------------------------------------------------------
try:
    from app.mcp.server import mcp_server
    app.mount("/mcp", mcp_server.sse_app())
except Exception as _mcp_err:
    import logging
    logging.getLogger(__name__).warning("Failed to mount MCP v2 server: %s", _mcp_err)


# ---------------------------------------------------------------------------
# Prometheus Metrics Endpoint (I11 Application Monitoring)
# ---------------------------------------------------------------------------
import os
import psutil
from fastapi.responses import Response

@app.get("/metrics")
def get_metrics():
    """
    Exposes system-level and application telemetry scraped by Prometheus.
    """
    try:
        process = psutil.Process(os.getpid())
        memory_info = process.memory_info()
        cpu_percent = psutil.cpu_percent(interval=None)
        threads = process.num_threads()
    except Exception:
        memory_info = type("Mem", (), {"rss": 0, "vms": 0})()
        cpu_percent = 0.0
        threads = 1

    metrics_lines = [
        "# HELP dequa_cpu_usage_percent CPU usage percentage of the application process.",
        "# TYPE dequa_cpu_usage_percent gauge",
        f"dequa_cpu_usage_percent {cpu_percent}",

        "# HELP dequa_memory_rss_bytes Resident Set Size (RSS) memory consumption in bytes.",
        "# TYPE dequa_memory_rss_bytes gauge",
        f"dequa_memory_rss_bytes {memory_info.rss}",

        "# HELP dequa_memory_vms_bytes Virtual Memory Size (VMS) consumption in bytes.",
        "# TYPE dequa_memory_vms_bytes gauge",
        f"dequa_memory_vms_bytes {memory_info.vms}",

        "# HELP dequa_active_threads_count Total number of active threads running in the server process.",
        "# TYPE dequa_active_threads_count gauge",
        f"dequa_active_threads_count {threads}",
    ]

    try:
        from app.mcp.telemetry import generate_prometheus_metrics
        mcp_metrics = generate_prometheus_metrics()
    except Exception:
        mcp_metrics = ""

    body = "\n".join(metrics_lines) + "\n"
    if mcp_metrics:
        body += mcp_metrics.rstrip("\n") + "\n"
    return Response(content=body, media_type="text/plain; version=0.0.4; charset=utf-8")

# ---------------------------------------------------------------------------
# Public Health Checks (I12 External Uptime Monitoring)
# ---------------------------------------------------------------------------
from fastapi import Depends, HTTPException
from sqlalchemy.orm import Session
from app.database.session import get_db

@app.get("/healthz", summary="Simple unauthenticated liveness check")
def healthz():
    """
    Returns 200 OK if the application process is running. Used for liveness probes.
    """
    return {"status": "healthy", "service": "dequa-backend"}

@app.get("/readyz", summary="Unauthenticated database readiness check")
def readyz(db: Session = Depends(get_db)):
    """
    Returns 200 OK if the database is reachable, or 503 Service Unavailable if not.
    """
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except Exception as e:
        from fastapi.responses import JSONResponse
        error = public_error_payload(e, log_message="Database readiness check failed")
        return JSONResponse(
            status_code=503,
            content={
                "status": "not ready",
                "database": "unreachable",
                "error": error["error"],
                "correlation_id": error["correlation_id"],
            }
        )
    finally:
        db.close()


@app.on_event("startup")
def on_startup():
    from datetime import datetime as _dt
    from app.services.scheduler_service import SchedulerService

    # Ensure upload directory exists. Do NOT chmod it world-writable here: in
    # containers the entrypoint owns the bind-mounted dir (chown + 0770), and a
    # startup chmod 0o777 would widen host-side permissions unnecessarily.
    _upload_dir = os.environ.get("UPLOAD_BASE_DIR", os.path.join(os.getcwd(), "test_files"))
    try:
        os.makedirs(_upload_dir, exist_ok=True)
    except Exception as _e:
        print(f"[Startup] Could not ensure upload dir {_upload_dir}: {_e}")

    # Start APScheduler and re-sync all scheduled pipelines
    SchedulerService.start()

    db = SessionLocal()
    try:
        scheduled = db.query(models.Pipeline).filter(
            models.Pipeline.is_scheduled == True,
            models.Pipeline.is_deleted == False,
            models.Pipeline.schedule_interval != None,
        ).all()

        synced = 0
        paused_count = 0
        for p in scheduled:
            ok = SchedulerService.schedule_pipeline(
                pipeline_id=p.id,
                pipeline_name=p.name,
                schedule_interval=p.schedule_interval,
                tenant_id=p.tenant_id,
            )
            if ok:
                synced += 1
                try:
                    if getattr(p, "is_paused", False):
                        SchedulerService.pause_pipeline(p.id)
                        paused_count += 1
                except Exception as exc:
                    print(f"[Scheduler] Failed to restore pause state for pipeline {p.id}: {exc}")
        print(f"[Scheduler] Re-synced {synced}/{len(scheduled)} pipeline schedule(s), {paused_count} restored as paused")
    except Exception as exc:
        print(f"[Scheduler] Failed to sync pipeline schedules: {exc}")
    finally:
        db.close()

    # Mark stale running/pending jobs as failed
    db = SessionLocal()
    try:
        stale_jobs = db.query(models.ValidationJob).filter(
            models.ValidationJob.status.in_(["running", "pending"])
        ).all()
        if stale_jobs:
            print(f"[Startup] Found {len(stale_jobs)} stale job(s) stuck in running/pending — marking as interrupted.")
            for stale in stale_jobs:
                stale.status = "failed"
                stale.completed_at = stale.completed_at or _dt.utcnow()
                stale.ai_root_cause_analysis = (
                    "Job was interrupted: the server restarted or crashed while this job "
                    "was executing. The validation did not complete. Please re-run the pipeline."
                )
            db.commit()
            print(f"[Startup] Cleaned up {len(stale_jobs)} stale job(s).")
    except Exception as exc:
        print(f"[Startup] Failed to clean up stale jobs: {exc}")
        db.rollback()
    finally:
        db.close()


@app.on_event("shutdown")
def on_shutdown():
    from app.core.task_queue import shutdown as drain_jobs
    from app.services.scheduler_service import SchedulerService

    SchedulerService.shutdown()
    drain_jobs(wait=True)


# ---------------------------------------------------------------------------
# Utility / debug endpoints
# ---------------------------------------------------------------------------

@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok", "message": "ETL AI Agent SaaS API is up and running!"}


from app.api import deps as _deps


@app.get("/debug-db", tags=["System"])
def debug_db(current_user: models.User = Depends(_deps.require_admin)):
    # Dev-only debugging aid — requires an authenticated admin and development
    # mode. Returns 404 in every other environment so it is never reachable in
    # production.
    if settings.ENVIRONMENT != "development":
        raise HTTPException(status_code=404, detail="Not Found")
    db = SessionLocal()
    try:
        users = [
            {"id": u.id, "email": u.email,
             "role": u.role.value if hasattr(u.role, "value") else str(u.role),
             "is_active": u.is_active}
            for u in db.query(models.User).all()
        ]
        tenants = [{"id": t.id, "name": t.name} for t in db.query(models.Tenant).all()]
        return {"users": users, "tenants": tenants, "user_count": len(users)}
    except Exception as e:
        error = public_error_payload(e, log_message="Debug database endpoint failed")
        return {"error": error["error"], "correlation_id": error["correlation_id"]}
    finally:
        db.close()


@app.get("/force-seed", tags=["System"])
def force_seed_endpoint(current_user: models.User = Depends(_deps.require_admin)):
    # Dev-only, and permanently disabled even then. Returns 404 outside
    # development so it is never reachable in production.
    if settings.ENVIRONMENT != "development":
        raise HTTPException(status_code=404, detail="Not Found")
    # Disabled: this endpoint wiped all data. Use the seed_db() path on fresh deploys only.
    return {"status": "disabled", "message": "Force-seed endpoint is disabled to prevent accidental data loss."}


# ---------------------------------------------------------------------------
# Serve static frontend files in production
# ---------------------------------------------------------------------------
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os

# Dynamic resolution of frontend dist directory (supports local dev and container paths)
_DIST_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))
if not os.path.exists(_DIST_DIR):
    _DIST_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend", "dist"))
if not os.path.exists(_DIST_DIR):
    _DIST_DIR = "/app/frontend/dist"

if os.path.exists(_DIST_DIR):
    _DIST_ROOT = os.path.realpath(_DIST_DIR)
    _DIST_INDEX = os.path.realpath(os.path.join(_DIST_ROOT, "index.html"))

    # Serve static assets (js, css, images) directly
    assets_dir = os.path.join(_DIST_DIR, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    # Catch-all route to serve index.html for React SPA client-side routing
    @app.get("/{path_name:path}")
    def serve_frontend(path_name: str):
        from urllib.parse import unquote

        # Prevent intercepting API routes, healthcheck, openapi, etc.
        # NOTE: /docs is intentionally served by the SPA (Documentation page).
        # Swagger UI lives at /api/docs (see FastAPI(docs_url=...) above).
        api_prefix = settings.API_V1_STR.lstrip("/")
        if (path_name.startswith(api_prefix) or
            path_name.startswith("health") or
            path_name.startswith("metrics") or
            path_name.startswith("mcp") or
            path_name.startswith("openapi.json") or
            path_name.startswith("debug-db") or
            path_name.startswith("force-seed")):
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Not Found")

        # Reject path traversal before touching the filesystem. The ASGI server
        # usually decodes one level of percent-encoding (TestClient passes the
        # raw form), so inspect the raw path plus every unquote level down to a
        # fixed point.
        candidates = []
        decoded = path_name
        seen = set()
        while decoded not in seen:
            seen.add(decoded)
            candidates.append(decoded)
            decoded = unquote(decoded)
        for candidate in candidates:
            normalized = candidate.replace("\\", "/")
            if ("\x00" in normalized
                    or normalized.startswith("/")
                    or ".." in normalized.split("/")):
                from fastapi import HTTPException
                raise HTTPException(status_code=404, detail="Not Found")

        # Confine to the dist root: an absolute path or an escaped relative path
        # must never resolve outside _DIST_DIR.
        dist_root = _DIST_ROOT
        try:
            real = os.path.realpath(os.path.join(dist_root, path_name))
        except (ValueError, OSError):
            # e.g. embedded NUL bytes -> reject rather than surface a 500
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Not Found")
        try:
            confined = os.path.commonpath((dist_root, real)) == dist_root
        except ValueError:
            confined = False
        if not confined:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Not Found")

        if os.path.isfile(real):
            response = FileResponse(real)
            if path_name.lower().endswith("index.html"):
                response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
                response.headers["Pragma"] = "no-cache"
                response.headers["Expires"] = "0"
            return response

        response = FileResponse(_DIST_INDEX)
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
        return response
