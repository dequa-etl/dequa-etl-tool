"""
System Health & Metrics Endpoint
Provides live service status polling and basic system resource metrics
for the System Health monitoring dashboard.
Also exposes:
  POST /system/digest/trigger  — trigger a weekly pipeline health email digest
  POST /slack/events           — Slack slash-command receiver (/dequa status|run)
"""
import asyncio
import collections
import time
import threading
import logging
import httpx
import psutil
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, BackgroundTasks, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.database.session import get_db
from app.core.config import settings
from app.core.error_handling import public_error_payload
from app.api import deps
from app.database import models


router = APIRouter()
logger = logging.getLogger(__name__)

# ── In-memory log ring buffer (last 500 records) ──────────────────────────────
_LOG_BUFFER: collections.deque = collections.deque(maxlen=500)

class _BufferHandler(logging.Handler):
    def emit(self, record: logging.LogRecord):
        try:
            _LOG_BUFFER.append({
                "ts": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(),
                "level": record.levelname,
                "service": record.name.split(".")[-1] if record.name else "app",
                "message": record.getMessage(),
            })
        except Exception:
            pass

_buf_handler = _BufferHandler()
_buf_handler.setLevel(logging.INFO)
logging.getLogger().addHandler(_buf_handler)



async def _ping_ai_provider() -> dict:
    """Probe the active LLM provider's health."""
    provider = settings.LLM_PROVIDER.lower()
    start = time.monotonic()

    if provider == "openai":
        if settings.OPENAI_API_KEY == "NA" or not settings.OPENAI_API_KEY:
            return {
                "status": "degraded",
                "latency_ms": None,
                "error": "OpenAI API Key is not configured."
            }
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                headers = {"Authorization": f"Bearer {settings.OPENAI_API_KEY}"}
                resp = await client.get("https://api.openai.com/v1/models", headers=headers)
                latency_ms = round((time.monotonic() - start) * 1000)
                return {
                    "status": "healthy" if resp.status_code == 200 else "degraded",
                    "latency_ms": latency_ms,
                    "error": None if resp.status_code == 200 else f"HTTP {resp.status_code}: {resp.text}"
                }
        except Exception as e:
            error = public_error_payload(e, log_message="AI provider health check failed")
            return {"status": "unreachable", "latency_ms": None, "error": error["error"], "correlation_id": error["correlation_id"]}

    elif provider == "gemini":
        if settings.GEMINI_API_KEY == "NA" or not settings.GEMINI_API_KEY:
            return {
                "status": "degraded",
                "latency_ms": None,
                "error": "Gemini API Key is not configured."
            }
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                headers = {"Authorization": f"Bearer {settings.GEMINI_API_KEY}"}
                resp = await client.get("https://generativelanguage.googleapis.com/v1beta/openai/models", headers=headers)
                latency_ms = round((time.monotonic() - start) * 1000)
                return {
                    "status": "healthy" if resp.status_code == 200 else "degraded",
                    "latency_ms": latency_ms,
                    "error": None if resp.status_code == 200 else f"HTTP {resp.status_code}: {resp.text}"
                }
        except Exception as e:
            error = public_error_payload(e, log_message="Gemini health check failed")
            return {"status": "unreachable", "latency_ms": None, "error": error["error"], "correlation_id": error["correlation_id"]}

    else: # ollama
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{settings.OLLAMA_BASE_URL}/")
                latency_ms = round((time.monotonic() - start) * 1000)
                return {
                    "status": "healthy" if resp.status_code < 400 else "degraded",
                    "latency_ms": latency_ms,
                    "error": None if resp.status_code < 400 else f"HTTP {resp.status_code}"
                }
        except Exception as e:
            error = public_error_payload(e, log_message="Ollama health check failed")
            return {"status": "unreachable", "latency_ms": None, "error": error["error"], "correlation_id": error["correlation_id"]}


def _ping_database(db: Session) -> dict:
    """Probe the PostgreSQL database health."""
    start = time.monotonic()
    try:
        db.execute(text("SELECT 1"))
        latency_ms = round((time.monotonic() - start) * 1000)
        return {"status": "healthy", "latency_ms": latency_ms}
    except Exception as e:
        error = public_error_payload(e, log_message="Database health check failed")
        return {"status": "unreachable", "latency_ms": None, "error": error["error"], "correlation_id": error["correlation_id"]}




def _probe_apscheduler() -> dict:
    """Probe the in-process APScheduler instance."""
    start = time.monotonic()
    try:
        from app.services.scheduler_service import SchedulerService
        running = SchedulerService.is_running()
        jobs = SchedulerService.get_all_jobs() if running else []
        latency_ms = round((time.monotonic() - start) * 1000)
        next_run = None
        for j in jobs:
            if j.get("next_run_time"):
                if next_run is None or j["next_run_time"] < next_run:
                    next_run = j["next_run_time"]
        return {
            "status": "healthy" if running else "degraded",
            "latency_ms": latency_ms,
            "error": None if running else "Scheduler not running — restart the backend.",
            "metadata": {
                "engine": "APScheduler 3.x",
                "running": "yes" if running else "no",
                "job_count": str(len(jobs)),
                "next_run": next_run,
                "jobstore": "PostgreSQL (persistent)",
            },
        }
    except Exception as exc:
        error = public_error_payload(exc, log_message="Scheduler health check failed")
        return {
            "status": "unreachable",
            "latency_ms": None,
            "error": error["error"],
            "correlation_id": error["correlation_id"],
            "metadata": {"engine": "APScheduler 3.x"},
        }


@router.get("/health", summary="Aggregate health status of all services")
async def system_health(db: Session = Depends(get_db), current_user: models.User = Depends(deps.require_admin)):
    """
    Returns live health status for every internal service:
    - FastAPI Backend (self)
    - PostgreSQL Database
    - LLM Inference Provider (Ollama/OpenAI/Gemini)
    """
    api_start = time.monotonic()

    db_status, ai_status, scheduler_status = await asyncio.gather(
        asyncio.to_thread(_ping_database, db),
        _ping_ai_provider(),
        asyncio.to_thread(_probe_apscheduler),
    )

    api_latency_ms = round((time.monotonic() - api_start) * 1000)

    services = [
        {
            "name": "FastAPI Backend",
            "key": "backend",
            "status": "healthy",
            "latency_ms": api_latency_ms,
            "description": "Core REST API & WebSocket server",
            "version": "1.0.0",
        },
        {
            "name": "PostgreSQL Database",
            "key": "postgres",
            "status": db_status["status"],
            "latency_ms": db_status.get("latency_ms"),
            "description": "Primary relational data store",
            "error": db_status.get("error"),
        },
        {
            "name": f"AI Inference ({settings.LLM_PROVIDER.upper()})",
            "key": "ollama",
            "status": ai_status["status"],
            "latency_ms": ai_status.get("latency_ms"),
            "description": f"AI Engine running on {settings.LLM_PROVIDER.upper()}",
            "error": ai_status.get("error"),
        },
        {
            "name": "APScheduler",
            "key": "apscheduler",
            "status": scheduler_status["status"],
            "latency_ms": scheduler_status.get("latency_ms"),
            "description": "Built-in pipeline scheduler — no extra container needed",
            "error": scheduler_status.get("error"),
            "metadata": scheduler_status.get("metadata", {}),
        },
    ]

    critical_statuses = [s["status"] for s in services if s["key"] in ("backend", "postgres")]
    overall = "healthy" if all(s == "healthy" for s in critical_statuses) else "degraded"

    return {
        "overall_status": overall,
        "checked_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "services": services,
        "scheduler_engine": "apscheduler",
    }


@router.get("/metrics", summary="System resource utilization metrics")
def system_metrics(current_user: models.User = Depends(deps.require_admin)):
    """
    Returns CPU, memory, and disk utilization via psutil.
    Falls back to zeros gracefully if psutil is unavailable.
    """
    try:
        cpu_percent = psutil.cpu_percent(interval=0.1)
        mem = psutil.virtual_memory()
        disk = psutil.disk_usage("/")

        return {
            "cpu": {
                "usage_percent": cpu_percent,
                "core_count": psutil.cpu_count(logical=True)
            },
            "memory": {
                "usage_percent": mem.percent,
                "used_gb": round(mem.used / (1024 ** 3), 2),
                "total_gb": round(mem.total / (1024 ** 3), 2)
            },
            "disk": {
                "usage_percent": disk.percent,
                "used_gb": round(disk.used / (1024 ** 3), 2),
                "total_gb": round(disk.total / (1024 ** 3), 2)
            }
        }
    except Exception as e:
        error = public_error_payload(e, log_message="Failed to collect system metrics")
        return {
            "cpu": {"usage_percent": 0, "core_count": 0},
            "memory": {"usage_percent": 0, "used_gb": 0, "total_gb": 0},
            "disk": {"usage_percent": 0, "used_gb": 0, "total_gb": 0},
            "error": error["error"],
            "correlation_id": error["correlation_id"],
        }


# ---------------------------------------------------------------------------
# #104 — Weekly Health Digest Trigger
# ---------------------------------------------------------------------------

def _compute_digest_summary(db: Session) -> dict:
    """Gather pipeline health stats for digest email body."""
    try:
        pipeline_rows = db.execute(text("SELECT id, name FROM pipelines WHERE is_deleted IS NOT TRUE LIMIT 100")).fetchall()
        job_rows = db.execute(text(
            "SELECT pipeline_id, status FROM validation_jobs ORDER BY id DESC LIMIT 500"
        )).fetchall()
    except Exception as e:
        logger.warning("Digest DB query failed: %s", e)
        pipeline_rows = []
        job_rows = []

    total_pipelines = len(pipeline_rows)
    total_jobs = len(job_rows)
    passed_jobs = sum(1 for j in job_rows if j[1] == "passed")
    failed_jobs = sum(1 for j in job_rows if j[1] == "failed")
    pass_rate = round((passed_jobs / total_jobs * 100) if total_jobs else 100, 1)

    # Determine top-failing pipelines
    fail_counts: dict = {}
    for j in job_rows:
        if j[1] == "failed":
            fail_counts[j[0]] = fail_counts.get(j[0], 0) + 1
    pipe_name_map = {r[0]: r[1] for r in pipeline_rows}
    top_failing = sorted(fail_counts.items(), key=lambda x: x[1], reverse=True)[:3]
    top_failing_names = [f"{pipe_name_map.get(pid, f'Pipeline #{pid}')} ({cnt} failures)" for pid, cnt in top_failing]

    return {
        "total_pipelines": total_pipelines,
        "total_jobs": total_jobs,
        "passed_jobs": passed_jobs,
        "failed_jobs": failed_jobs,
        "pass_rate": pass_rate,
        "top_failing": top_failing_names,
    }


def _send_digest_email(summary: dict) -> dict:
    """Attempt to send a digest email via SMTP using the existing email utilities."""
    try:
        import smtplib
        from email.mime.multipart import MIMEMultipart
        from email.mime.text import MIMEText

        smtp_host = getattr(settings, "SMTP_HOST", None) or "smtp.gmail.com"
        smtp_port = int(getattr(settings, "SMTP_PORT", 587))
        smtp_user = getattr(settings, "SMTP_USERNAME", None) or ""
        smtp_pass = getattr(settings, "SMTP_PASSWORD", None) or ""
        from_email = getattr(settings, "SMTP_FROM_EMAIL", None) or smtp_user or "alerts@dequa-etl.io"
        to_email = getattr(settings, "DIGEST_RECIPIENT_EMAIL", None) or from_email

        if not smtp_user or not smtp_pass:
            logger.info("SMTP credentials not configured — digest email skipped (logged to console).")
            logger.info("=== WEEKLY HEALTH DIGEST ===\n%s", summary)
            return {"status": "skipped", "reason": "SMTP not configured", "summary": summary}

        from app.services.email_template_service import build_system_digest_html
        html_body = build_system_digest_html(summary)

        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"Dequa ETL — Weekly Health Digest — {summary['pass_rate']}% Pass Rate"
        msg["From"] = from_email
        msg["To"] = to_email
        msg.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(from_email, [to_email], msg.as_string())

        logger.info("Weekly digest sent to %s", to_email)
        return {"status": "sent", "to": to_email, "summary": summary}
    except Exception as e:
        error = public_error_payload(e, log_message="Digest email failed")
        return {"status": "error", "error": error["error"], "correlation_id": error["correlation_id"], "summary": summary}


@router.get("/logs", summary="Recent application log lines")
def get_logs(limit: int = 50, _current_user: models.User = Depends(deps.get_current_user)):
    """Return the last *limit* log records captured in the in-memory buffer."""
    entries = list(_LOG_BUFFER)
    return entries[-limit:] if len(entries) > limit else entries


@router.get("/db-stats", summary="Database table row counts and sizes")
def get_db_stats(db: Session = Depends(get_db), _current_user: models.User = Depends(deps.get_current_user)):
    """Return per-table row counts and on-disk sizes for the application database."""
    try:
        db_url = str(db.get_bind().url)
        if "sqlite" in db_url:
            tables = db.execute(text(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
            )).fetchall()
            result = []
            for (tbl,) in tables:
                count = db.execute(text(f'SELECT COUNT(1) FROM "{tbl}"')).scalar() or 0
                result.append({"table": tbl, "rows": int(count), "size_kb": 0})
            return result
        else:
            rows = db.execute(text("""
                SELECT
                    t.relname                                                          AS "table",
                    GREATEST(t.n_live_tup, 0)                                         AS rows,
                    ROUND(pg_total_relation_size(c.oid) / 1024.0, 1)                  AS size_kb
                FROM pg_stat_user_tables t
                JOIN pg_class           c ON c.relname = t.relname
                ORDER BY pg_total_relation_size(c.oid) DESC
            """)).fetchall()
            return [{"table": r[0], "rows": int(r[1]), "size_kb": float(r[2])} for r in rows]
    except Exception as exc:
        logger.error("db-stats query failed: %s", exc)
        return []


@router.get("/ai-usage", summary="AI API usage statistics for the current tenant")
def get_ai_usage(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_user),
):
    """
    Returns aggregate and time-series AI API usage (calls, tokens, cost) for the
    System Health dashboard. Scoped to the caller's tenant.
    """
    from sqlalchemy import func
    from datetime import timedelta

    tid = current_user.tenant_id

    def _row(q):
        r = q.first()
        return int(r[0] or 0), int(r[1] or 0), round(float(r[2] or 0), 6)

    base = db.query(
        func.count(models.AIApiUsageLog.id),
        func.sum(models.AIApiUsageLog.total_tokens),
        func.sum(models.AIApiUsageLog.estimated_cost),
    ).filter(models.AIApiUsageLog.tenant_id == tid)

    calls_all, tokens_all, cost_all = _row(base)

    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    month_start = datetime.utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    calls_today, tokens_today, cost_today = _row(
        base.filter(models.AIApiUsageLog.called_at >= today_start)
    )
    calls_month, tokens_month, cost_month = _row(
        base.filter(models.AIApiUsageLog.called_at >= month_start)
    )

    thirty_ago = datetime.utcnow() - timedelta(days=30)

    daily = db.execute(text("""
        SELECT DATE(called_at) AS day,
               COUNT(*)                    AS calls,
               COALESCE(SUM(total_tokens), 0) AS tokens,
               COALESCE(SUM(estimated_cost), 0.0) AS cost
        FROM ai_api_usage_logs
        WHERE tenant_id = :tid AND called_at >= :since
        GROUP BY DATE(called_at)
        ORDER BY day ASC
    """), {"tid": tid, "since": thirty_ago}).fetchall()

    by_provider = db.execute(text("""
        SELECT provider,
               COUNT(*) AS calls,
               COALESCE(SUM(total_tokens), 0) AS tokens,
               COALESCE(SUM(estimated_cost), 0.0) AS cost
        FROM ai_api_usage_logs
        WHERE tenant_id = :tid
        GROUP BY provider
        ORDER BY calls DESC
    """), {"tid": tid}).fetchall()

    by_type = db.execute(text("""
        SELECT call_type,
               COUNT(*) AS calls,
               COALESCE(SUM(total_tokens), 0) AS tokens,
               COALESCE(SUM(estimated_cost), 0.0) AS cost
        FROM ai_api_usage_logs
        WHERE tenant_id = :tid
        GROUP BY call_type
        ORDER BY calls DESC
    """), {"tid": tid}).fetchall()

    return {
        "all_time":   {"calls": calls_all,   "tokens": tokens_all,   "cost": cost_all},
        "today":      {"calls": calls_today,  "tokens": tokens_today,  "cost": cost_today},
        "this_month": {"calls": calls_month,  "tokens": tokens_month,  "cost": cost_month},
        "daily_series": [
            {"date": str(r[0]), "calls": int(r[1]), "tokens": int(r[2]), "cost": round(float(r[3]), 6)}
            for r in daily
        ],
        "by_provider": [
            {"provider": r[0], "calls": int(r[1]), "tokens": int(r[2]), "cost": round(float(r[3]), 6)}
            for r in by_provider
        ],
        "by_call_type": [
            {"call_type": r[0], "calls": int(r[1]), "tokens": int(r[2]), "cost": round(float(r[3]), 6)}
            for r in by_type
        ],
    }


@router.post("/digest/trigger", summary="Trigger weekly pipeline health digest email")
def trigger_digest(background_tasks: BackgroundTasks, db: Session = Depends(get_db), current_user: models.User = Depends(deps.require_admin)):
    """
    Computes a pipeline health summary and dispatches it as an email digest.
    The email is sent asynchronously in a background task so the endpoint
    returns immediately with the computed summary for UI preview.
    """
    summary = _compute_digest_summary(db)
    background_tasks.add_task(_send_digest_email, summary)
    return {
        "message": "Digest triggered — email delivery in progress",
        "summary": summary
    }


# ---------------------------------------------------------------------------
# #110 — Slack Bot Slash-Command Receiver
# ---------------------------------------------------------------------------

@router.post("/slack/events", summary="Slack slash-command receiver (/dequa status | run <name>)")
async def slack_events(request: Request, db: Session = Depends(get_db)):
    """
    Handles Slack slash-command payloads.

    Supported commands:
      /dequa status           — Returns a compact pipeline health table
      /dequa run <name>       — Triggers a validation run for matching pipeline

    Responds with Slack Block Kit-formatted messages within 200ms.
    """
    try:
        body = await request.form()
        text_cmd = str(body.get("text", "")).strip().lower()
        user_name = str(body.get("user_name", "unknown"))
    except Exception:
        return JSONResponse({"text": "⚠️ Could not parse Slack payload."}, status_code=200)

    if text_cmd == "" or text_cmd == "status":
        # Return pipeline status overview
        try:
            pipeline_rows = db.execute(text(
                "SELECT p.id, p.name, j.status, j.started_at "
                "FROM pipelines p "
                "LEFT JOIN validation_jobs j ON j.id = ("
                "  SELECT id FROM validation_jobs WHERE pipeline_id = p.id ORDER BY id DESC LIMIT 1"
                ") "
                "WHERE p.is_deleted IS NOT TRUE LIMIT 20"
            )).fetchall()
        except Exception as e:
            pipeline_rows = []
            logger.warning("Slack status DB query failed: %s", e)

        if not pipeline_rows:
            return JSONResponse({
                "response_type": "in_channel",
                "text": "🛡️ *Dequa ETL Status* — No pipelines found."
            }, status_code=200)

        lines = ["🛡️ *Dequa ETL — Pipeline Status*\n"]
        for row in pipeline_rows:
            pid, name, status, started_at = row
            emoji = "✅" if status == "passed" else "❌" if status == "failed" else "⏳" if status in ("pending", "running") else "❓"
            ts = str(started_at)[:16].replace("T", " ") if started_at else "Never"
            lines.append(f"{emoji} `{name}` — *{status or 'no runs'}* — {ts}")

        return JSONResponse({
            "response_type": "in_channel",
            "text": "\n".join(lines)
        }, status_code=200)

    elif text_cmd.startswith("run "):
        pipeline_name_query = text_cmd[4:].strip()

        try:
            pipeline_rows = db.execute(text(
                "SELECT id, name FROM pipelines WHERE is_deleted IS NOT TRUE LIMIT 100"
            )).fetchall()
        except Exception as e:
            pipeline_rows = []
            logger.warning("Slack run DB query failed: %s", e)

        # Fuzzy match by name (case-insensitive substring)
        matched = [r for r in pipeline_rows if pipeline_name_query in r[1].lower()]
        if not matched:
            return JSONResponse({
                "response_type": "ephemeral",
                "text": f"❓ No pipeline found matching *{pipeline_name_query}*. Use `/dequa status` to list available pipelines."
            }, status_code=200)

        pid, pname = matched[0]
        # Trigger run in background thread so we respond within 200ms
        def _run_bg():
            try:
                from app.database.session import SessionLocal
                from app.api.v1.endpoints.pipelines import _execute_pipeline_run
                db2 = SessionLocal()
                try:
                    _execute_pipeline_run(pid, 1, db2)
                except Exception as e2:
                    logger.error("Slack-triggered run failed for pipeline %d: %s", pid, e2)
                finally:
                    db2.close()
            except Exception as e3:
                logger.error("Slack run background error: %s", e3)

        t = threading.Thread(target=_run_bg, daemon=True)
        t.start()

        return JSONResponse({
            "response_type": "in_channel",
            "text": f"🚀 *Dequa ETL* — Run triggered for *{pname}* by @{user_name}. Check back in a moment for results."
        }, status_code=200)

    else:
        return JSONResponse({
            "response_type": "ephemeral",
            "text": "🛡️ *Dequa ETL Bot* — Unknown command.\n\nUsage:\n• `/dequa status` — View pipeline health\n• `/dequa run <name>` — Trigger a pipeline run"
        }, status_code=200)

