# Workaround for passlib + bcrypt >= 4.1.0 compatibility issue
try:
    import bcrypt
    if not hasattr(bcrypt, "__about__"):
        class About:
            __version__ = getattr(bcrypt, "__version__", "4.0.0")
        bcrypt.__about__ = About()
except ImportError:
    pass

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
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
app.add_middleware(RateLimitMiddleware, max_requests=200, window_seconds=60.0)  # ↑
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
)


def _tenant_license_valid(tenant_id: int) -> bool:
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
    
    return Response(content="\n".join(metrics_lines) + "\n", media_type="text/plain; version=0.0.4")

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
    Returns 200 OK if the database is reachable. Used for readiness probes.
    """
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Database connection failed: {str(e)}"
        )

# ---------------------------------------------------------------------------
# Global exception handler — ensures CORS headers are always present even on
# unhandled 500 errors. BaseHTTPMiddleware can swallow exceptions and return
# a plain-text 500 that bypasses CORSMiddleware; this handler catches them
# at the FastAPI level before they hit the middleware layer.
# ---------------------------------------------------------------------------
from fastapi import Request as _Request
from fastapi.responses import JSONResponse as _JSONResponse

@app.exception_handler(Exception)
async def global_exception_handler(request: _Request, exc: Exception) -> _JSONResponse:
    origin = request.headers.get("origin", "")
    cors_origin = origin if origin else "*"
    headers = {
        "Access-Control-Allow-Origin": cors_origin,
        "Access-Control-Allow-Credentials": "true",
        "Vary": "Origin",
    }
    import traceback, logging
    logging.getLogger("app.errors").error(
        "Unhandled exception on %s %s: %s\n%s",
        request.method, request.url.path, exc,
        traceback.format_exc(),
    )
    return _JSONResponse(
        status_code=500,
        content={"detail": "Internal server error. Please try again or contact support."},
        headers=headers,
    )

# ---------------------------------------------------------------------------
# Database seeding helpers
# ---------------------------------------------------------------------------
from app.database.session import SessionLocal
from app.core import security


def seed_db():
    db = SessionLocal()
    try:
        tenant = db.query(models.Tenant).first()
        if not tenant:
            tenant = models.Tenant(
                name="Dequa Enterprise",
                branding_config={"primary_color": "#6366f1"},
                subscription_tier="enterprise",
            )
            db.add(tenant)
            db.commit()
            db.refresh(tenant)

        if db.query(models.User).count() == 0:
            for email, password, role in [
                ("super@dequa.com", "super_password", models.RoleEnum.SUPERADMIN),
                ("admin@dequa.com", "admin_password", models.RoleEnum.TENANT_ADMIN),
                ("engineer@dequa.com", "engineer_password", models.RoleEnum.DATA_ENGINEER),
                ("viewer@dequa.com", "viewer_password", models.RoleEnum.VIEWER),
            ]:
                db.add(models.User(
                    email=email,
                    hashed_password=security.get_password_hash(password),
                    role=role,
                    is_active=True,
                    tenant_id=tenant.id,
                ))
            db.commit()

        if db.query(models.DataConnection).count() == 0:
            for conn in [
                models.DataConnection(name="SQLite Bronze Source", db_type="sqlite",
                    connection_details={"host": "localhost", "database": "etl_saas.db"}, tenant_id=tenant.id),
                models.DataConnection(name="SQLite Gold Target", db_type="sqlite",
                    connection_details={"host": "localhost", "database": "etl_saas.db"}, tenant_id=tenant.id),
                models.DataConnection(name="Oracle Ingestion ERP", db_type="oracle",
                    connection_details={"host": "oracle-db.internal", "username": "admin", "service_name": "ORCL"}, tenant_id=tenant.id),
                models.DataConnection(name="Snowflake Marketing Lake", db_type="snowflake",
                    connection_details={"host": "snowflake.com", "username": "sales_eng"}, tenant_id=tenant.id),
            ]:
                db.add(conn)
            db.commit()
            print("Database seeded with default tenant, users, and connections.")
    except Exception as e:
        print(f"Error seeding DB: {e}")
        import traceback; traceback.print_exc()
        db.rollback()
    finally:
        db.close()


def seed_sqlite_db():
    import sqlite3
    db_file = "etl_saas.db"
    try:
        conn = sqlite3.connect(db_file)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='BRONZE_SALES'")
        has_bronze = cursor.fetchone()
        
        if not has_bronze:
            print("[Startup] Seeding SQLite database 'etl_saas.db' with test tables...")
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS BRONZE_SALES (
                id INTEGER PRIMARY KEY,
                amount REAL,
                date TEXT
            );
            """)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS GOLD_SALES_AGG (
                id INTEGER PRIMARY KEY,
                total_amount REAL,
                date TEXT
            );
            """)
            cursor.execute("DELETE FROM BRONZE_SALES;")
            cursor.execute("DELETE FROM GOLD_SALES_AGG;")
            
            cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (1, 100.50, '2026-05-15');")
            cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (2, 200.75, '2026-05-15');")
            cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (3, 300.00, '2026-05-15');")
            cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (4, 150.25, '2026-05-15');")
            
            cursor.execute("INSERT INTO GOLD_SALES_AGG (id, total_amount, date) VALUES (1, 100.50, '2026-05-15');")
            cursor.execute("INSERT INTO GOLD_SALES_AGG (id, total_amount, date) VALUES (2, 200.75, '2026-05-15');")
            cursor.execute("INSERT INTO GOLD_SALES_AGG (id, total_amount, date) VALUES (3, 250.00, '2026-05-15');")
            
            conn.commit()
            print("[Startup] SQLite database 'etl_saas.db' successfully seeded.")
        conn.close()
    except Exception as e:
        print(f"[Startup] Failed to seed SQLite database: {e}")


@app.on_event("startup")
def on_startup():
    # Capture running event loop for WebSocket ConnectionManager
    try:
        import asyncio
        from app.core.websocket import manager
        manager.loop = asyncio.get_running_loop()
    except Exception as exc:
        print(f"Failed to capture main event loop for WS manager: {exc}")

    # Guaranteed migration for is_paused — runs every startup, idempotent
    try:
        with engine.connect() as conn:
            conn.execute(text("ALTER TABLE pipelines ADD COLUMN is_paused BOOLEAN DEFAULT FALSE"))
            conn.commit()
    except Exception:
        try:
            with engine.connect() as conn:
                conn.rollback()
        except Exception:
            pass

    # Boot-time license validation — logs each tenant's license state so expired
    # installs are visible in the container logs immediately.
    try:
        from datetime import datetime as _dt, timezone as _tz
        db = SessionLocal()
        try:
            for tenant in db.query(models.Tenant).all():
                exp = tenant.license_expires_at
                if exp is None:
                    print(f"[License] Tenant '{tenant.name}' (id={tenant.id}): no expiry set — treated as valid.")
                    continue
                if exp.tzinfo is None:
                    exp = exp.replace(tzinfo=_tz.utc)
                days = (exp - _dt.now(tz=_tz.utc)).days
                tier = tenant.license_tier or "trial"
                if days < 0:
                    print(f"[License] ⚠ Tenant '{tenant.name}' (id={tenant.id}): {tier} license EXPIRED "
                          f"{-days} day(s) ago — write operations are blocked until a new key is activated.")
                elif days <= 14:
                    print(f"[License] Tenant '{tenant.name}' (id={tenant.id}): {tier} license expires in {days} day(s).")
                else:
                    print(f"[License] Tenant '{tenant.name}' (id={tenant.id}): {tier} license valid ({days} days remaining).")
        finally:
            db.close()
    except Exception as exc:
        print(f"[License] Boot check failed (non-fatal): {exc}")

    # Only seed demo data when explicitly enabled (default in dev, disabled in prod)
    if settings.SEED_DEV_DATA:
        seed_db()
        seed_sqlite_db()
    else:
        # Still ensure at least one tenant and admin exist for first-boot
        db = SessionLocal()
        try:
            if db.query(models.Tenant).count() == 0 or db.query(models.User).count() == 0:
                print("[Startup] No users found and SEED_DEV_DATA=false. "
                      "Create your first admin via the CLI or API.")
        finally:
            db.close()

    db = SessionLocal()
    try:
        users = db.query(models.User).all()
        print("=" * 40)
        print(f"USERS IN DATABASE ({len(users)})")
        for u in users:
            print(f"  {u.email} | {u.role} | active={u.is_active}")
        print("=" * 40)
    finally:
        db.close()

    # Ensure upload directory exists with write permission
    import os as _os
    _upload_dir = _os.environ.get("UPLOAD_BASE_DIR", _os.path.join(_os.getcwd(), "test_files"))
    try:
        _os.makedirs(_upload_dir, mode=0o777, exist_ok=True)
        _os.chmod(_upload_dir, 0o777)
    except Exception as _e:
        print(f"[Startup] Could not ensure upload dir {_upload_dir}: {_e}")

    # ── Start APScheduler and re-sync all scheduled pipelines ──────────────
    from app.services.scheduler_service import SchedulerService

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
                # Restore persisted pause state — pipeline was paused before restart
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

    # ── Mark stale running/pending jobs as failed ───────────────────────────
    # If the server was restarted (or crashed) while jobs were running, those
    # jobs are stuck forever in 'running' or 'pending' state because their
    # worker threads died without updating the DB. Clean them up on startup.
    from datetime import datetime as _dt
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


@app.get("/debug-db", tags=["System"])
def debug_db():
    # Disabled in production — this endpoint exposes user data
    if settings.ENVIRONMENT != "development":
        return {"error": "This endpoint is only available in development mode."}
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
        return {"error": str(e)}
    finally:
        db.close()


@app.get("/force-seed", tags=["System"])
def force_seed_endpoint():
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
    # Serve static assets (js, css, images) directly
    assets_dir = os.path.join(_DIST_DIR, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    # Catch-all route to serve index.html for React SPA client-side routing
    @app.get("/{path_name:path}")
    def serve_frontend(path_name: str):
        # Prevent intercepting API routes, healthcheck, docs, etc.
        api_prefix = settings.API_V1_STR.lstrip("/")
        if (path_name.startswith(api_prefix) or 
            path_name.startswith("health") or 
            path_name.startswith("docs") or 
            path_name.startswith("openapi.json") or 
            path_name.startswith("debug-db") or 
            path_name.startswith("force-seed")):
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Not Found")

        file_path = os.path.join(_DIST_DIR, path_name)
        if os.path.exists(file_path) and os.path.isfile(file_path):
            response = FileResponse(file_path)
            if path_name.lower().endswith("index.html"):
                response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
                response.headers["Pragma"] = "no-cache"
                response.headers["Expires"] = "0"
            return response
            
        response = FileResponse(os.path.join(_DIST_DIR, "index.html"))
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
        return response
