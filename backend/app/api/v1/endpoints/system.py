"""
System Health & Metrics Endpoint
Provides live service status polling and basic system resource metrics
for the System Health monitoring dashboard.
Also exposes:
  POST /system/digest/trigger  — trigger a weekly pipeline health email digest
  POST /slack/events           — Slack slash-command receiver (/aegis status|run)
"""
import asyncio
import os
import time
import threading
import logging
import httpx
import psutil
from fastapi import APIRouter, Depends, BackgroundTasks, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.database.session import get_db
from app.core.config import settings

router = APIRouter()
logger = logging.getLogger(__name__)

_USE_AIRFLOW = os.getenv("USE_AIRFLOW", "false").lower() == "true"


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
            return {"status": "unreachable", "latency_ms": None, "error": str(e)}
            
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
            return {"status": "unreachable", "latency_ms": None, "error": str(e)}
            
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
            return {"status": "unreachable", "latency_ms": None, "error": str(e)}


def _ping_database(db: Session) -> dict:
    """Probe the PostgreSQL database health."""
    start = time.monotonic()
    try:
        db.execute(text("SELECT 1"))
        latency_ms = round((time.monotonic() - start) * 1000)
        return {"status": "healthy", "latency_ms": latency_ms}
    except Exception as e:
        return {"status": "unreachable", "latency_ms": None, "error": str(e)}


async def _ping_airflow() -> dict:
    """
    Probe the Airflow webserver health endpoint.
    GET /health returns metadatabase + scheduler + triggerer statuses.
    """
    url = f"{settings.AIRFLOW_BASE_URL}/api/v2/monitor/health"
    start = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url)
        latency_ms = round((time.monotonic() - start) * 1000)

        if resp.status_code != 200:
            return {
                "status": "degraded",
                "latency_ms": latency_ms,
                "error": f"HTTP {resp.status_code}",
                "metadata": {},
            }

        data = resp.json()
        db_status        = data.get("metadatabase", {}).get("status", "unknown")
        scheduler_status = data.get("scheduler",    {}).get("status", "unknown")
        heartbeat        = data.get("scheduler",    {}).get("latest_scheduler_heartbeat")

        if db_status == "healthy" and scheduler_status == "healthy":
            overall = "healthy"
        elif db_status == "unhealthy" or scheduler_status == "unhealthy":
            overall = "degraded"
        else:
            overall = "degraded"

        return {
            "status": overall,
            "latency_ms": latency_ms,
            "error": None,
            "metadata": {
                "metadatabase": db_status,
                "scheduler": scheduler_status,
                "last_heartbeat": heartbeat,
                "webserver_url": settings.AIRFLOW_BASE_URL,
            },
        }
    except Exception as exc:
        return {
            "status": "unreachable",
            "latency_ms": None,
            "error": str(exc),
            "metadata": {"webserver_url": settings.AIRFLOW_BASE_URL},
        }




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
        return {
            "status": "unreachable",
            "latency_ms": None,
            "error": str(exc),
            "metadata": {"engine": "APScheduler 3.x"},
        }


@router.get("/health", summary="Aggregate health status of all services")
async def system_health(db: Session = Depends(get_db)):
    """
    Returns live health status for every internal service:
    - FastAPI Backend (self)
    - PostgreSQL Database
    - LLM Inference Provider (Ollama/OpenAI/Gemini)
    """
    api_start = time.monotonic()

    if _USE_AIRFLOW:
        db_status, ai_status, airflow_status = await asyncio.gather(
            asyncio.to_thread(_ping_database, db),
            _ping_ai_provider(),
            _ping_airflow(),
        )
        scheduler_status = None
    else:
        db_status, ai_status, scheduler_status = await asyncio.gather(
            asyncio.to_thread(_ping_database, db),
            _ping_ai_provider(),
            asyncio.to_thread(_probe_apscheduler),
        )
        airflow_status = None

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
    ]

    if _USE_AIRFLOW and airflow_status:
        services.append({
            "name": "Apache Airflow",
            "key": "airflow",
            "status": airflow_status["status"],
            "latency_ms": airflow_status.get("latency_ms"),
            "description": "DAG Scheduler & Pipeline Orchestrator (optional)",
            "error": airflow_status.get("error"),
            "metadata": airflow_status.get("metadata", {}),
        })
    elif scheduler_status:
        services.append({
            "name": "APScheduler",
            "key": "apscheduler",
            "status": scheduler_status["status"],
            "latency_ms": scheduler_status.get("latency_ms"),
            "description": "Built-in pipeline scheduler — no extra container needed",
            "error": scheduler_status.get("error"),
            "metadata": scheduler_status.get("metadata", {}),
        })

    # Overall status: healthy only if all critical services are up
    critical_statuses = [s["status"] for s in services if s["key"] in ("backend", "postgres")]
    overall = "healthy" if all(s == "healthy" for s in critical_statuses) else "degraded"

    return {
        "overall_status": overall,
        "checked_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "services": services,
        "scheduler_engine": "airflow" if _USE_AIRFLOW else "apscheduler",
    }


@router.get("/metrics", summary="System resource utilization metrics")
def system_metrics():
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
        return {
            "cpu": {"usage_percent": 0, "core_count": 0},
            "memory": {"usage_percent": 0, "used_gb": 0, "total_gb": 0},
            "disk": {"usage_percent": 0, "used_gb": 0, "total_gb": 0},
            "error": str(e)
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
        from_email = getattr(settings, "SMTP_FROM_EMAIL", None) or smtp_user or "alerts@aegis-etl.io"
        to_email = getattr(settings, "DIGEST_RECIPIENT_EMAIL", None) or from_email

        if not smtp_user or not smtp_pass:
            logger.info("SMTP credentials not configured — digest email skipped (logged to console).")
            logger.info("=== WEEKLY HEALTH DIGEST ===\n%s", summary)
            return {"status": "skipped", "reason": "SMTP not configured", "summary": summary}

        html_body = f"""
        <html><body style="font-family:sans-serif;background:#0f172a;color:#e2e8f0;padding:24px">
        <h2 style="color:#6366f1">🛡️ Aegis ETL — Weekly Health Digest</h2>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:8px;color:#94a3b8">Total Pipelines</td><td style="padding:8px;font-weight:bold">{summary['total_pipelines']}</td></tr>
          <tr><td style="padding:8px;color:#94a3b8">Total Runs</td><td style="padding:8px">{summary['total_jobs']}</td></tr>
          <tr><td style="padding:8px;color:#94a3b8">Pass Rate</td><td style="padding:8px;color:#10b981;font-weight:bold">{summary['pass_rate']}%</td></tr>
          <tr><td style="padding:8px;color:#94a3b8">Failed Runs</td><td style="padding:8px;color:#f43f5e">{summary['failed_jobs']}</td></tr>
        </table>
        {'<h3 style="color:#f59e0b">⚠️ Top Failing Pipelines</h3><ul>' + ''.join(f'<li>{p}</li>' for p in summary['top_failing']) + '</ul>' if summary['top_failing'] else ''}
        <p style="color:#64748b;font-size:12px">Generated by Aegis ETL SaaS — {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}</p>
        </body></html>
        """

        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"[Aegis ETL] Weekly Health Digest — {summary['pass_rate']}% Pass Rate"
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
        logger.error("Digest email failed: %s", e)
        return {"status": "error", "error": str(e), "summary": summary}


@router.post("/digest/trigger", summary="Trigger weekly pipeline health digest email")
def trigger_digest(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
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

@router.post("/slack/events", summary="Slack slash-command receiver (/aegis status | run <name>)")
async def slack_events(request: Request, db: Session = Depends(get_db)):
    """
    Handles Slack slash-command payloads.

    Supported commands:
      /aegis status           — Returns a compact pipeline health table
      /aegis run <name>       — Triggers a validation run for matching pipeline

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
                "text": "🛡️ *Aegis ETL Status* — No pipelines found."
            }, status_code=200)

        lines = ["🛡️ *Aegis ETL — Pipeline Status*\n"]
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
                "text": f"❓ No pipeline found matching *{pipeline_name_query}*. Use `/aegis status` to list available pipelines."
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
            "text": f"🚀 *Aegis ETL* — Run triggered for *{pname}* by @{user_name}. Check back in a moment for results."
        }, status_code=200)

    else:
        return JSONResponse({
            "response_type": "ephemeral",
            "text": "🛡️ *Aegis ETL Bot* — Unknown command.\n\nUsage:\n• `/aegis status` — View pipeline health\n• `/aegis run <name>` — Trigger a pipeline run"
        }, status_code=200)

