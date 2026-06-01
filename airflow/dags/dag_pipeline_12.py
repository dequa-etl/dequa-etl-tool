"""
Auto-generated validation DAG for pipeline: Log Entry to Log Entry Reconciliation (id=12)
Generated: 2026-05-30T11:38:05.286954Z  — do not edit by hand.
"""

import json
import time
from datetime import datetime, timedelta

import requests
from airflow import DAG
from airflow.providers.standard.operators.python import PythonOperator

_API_HOSTS = [
    "http://fastapi-backend:8000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]
_PIPELINE_ID = 12
_TENANT_ID   = 1
_SECRET_KEY  = "dev-secret-key-change-in-prod-abc123xyz"


def _post_run():
    """Trigger the validation job and return the job dict."""
    last_err = None
    for host in _API_HOSTS:
        url = f"{host}/api/v1/pipelines/{_PIPELINE_ID}/run?tenant_id={_TENANT_ID}"
        try:
            resp = requests.post(
                url,
                headers={"Content-Type": "application/json", "X-API-Key": _SECRET_KEY},
                timeout=15
            )
            resp.raise_for_status()
            job = resp.json()
            print(f"Job triggered — id={job.get('id')}, status={job.get('status')}")
            return job
        except Exception as exc:
            print(f"Could not reach {host}: {exc}")
            last_err = exc
    raise RuntimeError(f"All API hosts unreachable. Last error: {last_err}")


def _poll_job(ti, **_):
    """Poll GET /pipelines/jobs/{job_id} until the job reaches a terminal state."""
    job = ti.xcom_pull(task_ids="trigger_job")
    if not job:
        raise RuntimeError("No job data returned by trigger_job task.")

    job_id = job.get("id")
    if not job_id:
        raise RuntimeError(f"Trigger response missing 'id': {job}")

    max_attempts = 36   # 36 × 10 s = 6 min timeout
    interval     = 10

    for attempt in range(1, max_attempts + 1):
        time.sleep(interval)
        print(f"[{attempt}/{max_attempts}] Polling job {job_id}...")

        last_err = None
        for host in _API_HOSTS:
            url = f"{host}/api/v1/pipelines/jobs/{job_id}"
            try:
                resp = requests.get(url, headers={"X-API-Key": _SECRET_KEY}, timeout=10)
                resp.raise_for_status()
                data   = resp.json()
                status = data.get("status", "pending")
                print(f"  status = {status}")

                if status == "passed":
                    print(f"Job {job_id} passed.")
                    return

                if status == "failed":
                    analysis = data.get("ai_root_cause_analysis") or "No AI analysis."
                    raise RuntimeError(
                        f"Validation job {job_id} FAILED for pipeline 12.\n"
                        f"AI root cause: {analysis}"
                    )

                if status == "cancelled":
                    raise RuntimeError(f"Job {job_id} was cancelled externally.")

                break   # got a valid response; break host loop, continue polling
            except RuntimeError:
                raise
            except Exception as exc:
                last_err = exc
                print(f"  Network error on {host}: {exc}")

        if last_err:
            print(f"  All hosts failed this attempt — will retry.")

    raise RuntimeError(
        f"Job {job_id} did not complete within {max_attempts * interval} seconds."
    )


with DAG(
    dag_id="aegis_pipeline_validation_12",
    default_args={
        "owner": "aegis_etl_system",
        "depends_on_past": False,
        "start_date": datetime(2026, 5, 1),
        "email_on_failure": False,
        "retries": 1,
        "retry_delay": timedelta(minutes=2),
    },
    description="AI reconciliation pipeline for Log Entry to Log Entry Reconciliation",
    schedule="0 * * * *",
    catchup=False,
    is_paused_upon_creation=False,
    tags=["aegis", "scheduled", "pipeline_12"],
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
