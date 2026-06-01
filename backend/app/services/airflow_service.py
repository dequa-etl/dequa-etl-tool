import os
import logging
from datetime import datetime
from app.core.config import settings

logger = logging.getLogger(__name__)

# Prefer an explicit env var so the path works identically in Docker and locally.
# Fallback: resolve relative to this file (works for local dev where the repo
# layout is backend/ and airflow/ sitting side-by-side).
DAGS_DIR = os.environ.get(
    "AIRFLOW_DAGS_DIR",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "airflow", "dags")),
)

# Base URL the generated DAG calls back to (host only, no path suffix).
# AIRFLOW_VAR_API_URL in .env may include /api/v1 — strip it so the generated
# DAG doesn't double-up the prefix when it appends /api/v1/pipelines/...
_raw_url = os.environ.get("AIRFLOW_VAR_API_URL", "http://fastapi-backend:8000")
_API_URL = _raw_url.rstrip("/").removesuffix("/api/v1")


class AirflowService:
    @staticmethod
    def generate_dag_file(pipeline_id: int, pipeline_name: str, schedule_interval: str | None, tenant_id: int = 1) -> bool:
        """
        Generates a self-contained Airflow DAG file that:
          1. Triggers the validation job via POST /pipelines/{id}/run
          2. Polls GET /pipelines/jobs/{job_id} every 10 s until terminal state
          3. Raises an exception on failure so Airflow marks the run failed
        """
        try:
            os.makedirs(DAGS_DIR, exist_ok=True)
        except Exception as exc:
            logger.error("Failed to create Airflow DAGs directory: %s", exc)
            return False

        file_path = os.path.join(DAGS_DIR, f"dag_pipeline_{pipeline_id}.py")

        # None → no automatic schedule (manual trigger only); otherwise quoted string
        schedule_expr = "None" if not schedule_interval else f'"{schedule_interval}"'

        dag_content = f'''"""
Auto-generated validation DAG for pipeline: {pipeline_name} (id={pipeline_id})
Generated: {datetime.utcnow().isoformat()}Z  — do not edit by hand.
"""

import json
import time
from datetime import datetime, timedelta

import requests
from airflow import DAG
from airflow.providers.standard.operators.python import PythonOperator

_API_HOSTS = [
    "{_API_URL}",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]
_PIPELINE_ID = {pipeline_id}
_TENANT_ID   = {tenant_id}
_SECRET_KEY  = "{settings.SECRET_KEY}"


def _post_run():
    """Trigger the validation job and return the job dict."""
    last_err = None
    for host in _API_HOSTS:
        url = f"{{host}}/api/v1/pipelines/{{_PIPELINE_ID}}/run?tenant_id={{_TENANT_ID}}"
        try:
            resp = requests.post(
                url,
                headers={{"Content-Type": "application/json", "X-API-Key": _SECRET_KEY}},
                timeout=15
            )
            resp.raise_for_status()
            job = resp.json()
            print(f"Job triggered — id={{job.get('id')}}, status={{job.get('status')}}")
            return job
        except Exception as exc:
            print(f"Could not reach {{host}}: {{exc}}")
            last_err = exc
    raise RuntimeError(f"All API hosts unreachable. Last error: {{last_err}}")


def _poll_job(ti, **_):
    """Poll GET /pipelines/jobs/{{job_id}} until the job reaches a terminal state."""
    job = ti.xcom_pull(task_ids="trigger_job")
    if not job:
        raise RuntimeError("No job data returned by trigger_job task.")

    job_id = job.get("id")
    if not job_id:
        raise RuntimeError(f"Trigger response missing 'id': {{job}}")

    max_attempts = 36   # 36 × 10 s = 6 min timeout
    interval     = 10

    for attempt in range(1, max_attempts + 1):
        time.sleep(interval)
        print(f"[{{attempt}}/{{max_attempts}}] Polling job {{job_id}}...")

        last_err = None
        for host in _API_HOSTS:
            url = f"{{host}}/api/v1/pipelines/jobs/{{job_id}}"
            try:
                resp = requests.get(url, headers={{"X-API-Key": _SECRET_KEY}}, timeout=10)
                resp.raise_for_status()
                data   = resp.json()
                status = data.get("status", "pending")
                print(f"  status = {{status}}")

                if status == "passed":
                    print(f"Job {{job_id}} passed.")
                    return

                if status == "failed":
                    analysis = data.get("ai_root_cause_analysis") or "No AI analysis."
                    raise RuntimeError(
                        f"Validation job {{job_id}} FAILED for pipeline {pipeline_id}.\\n"
                        f"AI root cause: {{analysis}}"
                    )

                if status == "cancelled":
                    raise RuntimeError(f"Job {{job_id}} was cancelled externally.")

                break   # got a valid response; break host loop, continue polling
            except RuntimeError:
                raise
            except Exception as exc:
                last_err = exc
                print(f"  Network error on {{host}}: {{exc}}")

        if last_err:
            print(f"  All hosts failed this attempt — will retry.")

    raise RuntimeError(
        f"Job {{job_id}} did not complete within {{max_attempts * interval}} seconds."
    )


with DAG(
    dag_id="aegis_pipeline_validation_{pipeline_id}",
    default_args={{
        "owner": "aegis_etl_system",
        "depends_on_past": False,
        "start_date": datetime(2026, 5, 1),
        "email_on_failure": False,
        "retries": 1,
        "retry_delay": timedelta(minutes=2),
    }},
    description="AI reconciliation pipeline for {pipeline_name}",
    schedule={schedule_expr},
    catchup=False,
    is_paused_upon_creation=False,
    tags=["aegis", "scheduled", "pipeline_{pipeline_id}"],
) as dag:

    trigger_job = PythonOperator(
        task_id="trigger_job",
        python_callable=_post_run,
    )

    poll_job = PythonOperator(
        task_id="poll_job",
        python_callable=_poll_job,
    )

    trigger_job >> poll_job
'''

        try:
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(dag_content)
            logger.info("Generated Airflow DAG: %s", file_path)
            return True
        except Exception as exc:
            logger.error("Failed to write DAG file for pipeline %d: %s", pipeline_id, exc)
            return False

    @staticmethod
    def remove_dag_file(pipeline_id: int) -> bool:
        """Remove the dynamically generated DAG file for a pipeline."""
        file_path = os.path.join(DAGS_DIR, f"dag_pipeline_{pipeline_id}.py")
        if not os.path.exists(file_path):
            return True
        try:
            os.remove(file_path)
            logger.info("Removed Airflow DAG: %s", file_path)
            return True
        except Exception as exc:
            logger.error("Failed to remove DAG file %s: %s", file_path, exc)
            return False
