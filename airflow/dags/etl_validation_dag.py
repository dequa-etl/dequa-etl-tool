"""
ETL AI Agent SaaS - Production Airflow DAG
Orchestrates Bronze -> Silver -> Gold validation jobs asynchronously.

Flow:
1. trigger_validation_job  — POSTs to /pipelines/{id}/run, captures job_id via XCom
2. poll_validation_status  — polls /pipelines/jobs/{job_id} every 10 s until terminal state
"""

import json
import time
from datetime import datetime, timedelta

from airflow import DAG
from airflow.exceptions import AirflowException
from airflow.operators.python import PythonOperator
from airflow.providers.http.hooks.http import HttpHook
from airflow.providers.http.operators.http import SimpleHttpOperator

DEFAULT_ARGS = {
    'owner': 'data_engineering_admin',
    'depends_on_past': False,
    'start_date': datetime(2026, 5, 1),
    'email_on_failure': True,
    'email_on_retry': False,
    'retries': 1,
    'retry_delay': timedelta(minutes=2),
}


def poll_job_status(ti, **context):
    """
    Pulls the job_id from XCom (written by trigger_validation_job), then polls
    GET /api/v1/pipelines/jobs/{job_id} every poll_interval seconds until the
    job reaches a terminal state (passed / failed / cancelled).

    Raises AirflowException on failure or timeout so Airflow marks the DAG run
    as failed and can send alerts.
    """
    # --- 1. Extract job_id from the trigger task response ------------------
    raw = ti.xcom_pull(task_ids='trigger_validation_job')
    if not raw:
        raise AirflowException("trigger_validation_job returned no response — cannot poll.")

    try:
        job_details = json.loads(raw) if isinstance(raw, str) else raw
    except (json.JSONDecodeError, TypeError) as exc:
        raise AirflowException(f"Could not parse trigger response as JSON: {raw!r}") from exc

    job_id = job_details.get("id")
    pipeline_id = job_details.get("pipeline_id")

    if not job_id:
        raise AirflowException(f"No 'id' field in trigger response: {job_details}")

    # --- 2. Poll loop -------------------------------------------------------
    # Uses the 'etl_backend_api' Airflow HTTP connection (set base_url to
    # http://backend:8000 in the Airflow Connections UI or via env var
    # AIRFLOW_CONN_ETL_BACKEND_API=http://backend:8000)
    http_hook = HttpHook(method='GET', http_conn_id='etl_backend_api')

    max_retries = 36       # 36 × 10 s = 6-minute timeout
    poll_interval = 10     # seconds between polls

    for attempt in range(1, max_retries + 1):
        time.sleep(poll_interval)
        print(f"[Attempt {attempt}/{max_retries}] Polling job {job_id} (pipeline {pipeline_id})...")

        try:
            response = http_hook.run(endpoint=f"/api/v1/pipelines/jobs/{job_id}")
            job_data = response.json()
        except Exception as err:
            print(f"Network error on attempt {attempt}: {err} — retrying...")
            continue

        status = job_data.get("status", "pending")
        print(f"  Job status: {status}")

        if status == "passed":
            print(f"Validation job {job_id} passed successfully.")
            return {"job_id": job_id, "status": "passed"}

        if status == "failed":
            ai_analysis = job_data.get("ai_root_cause_analysis") or "No AI analysis available."
            raise AirflowException(
                f"Validation job {job_id} failed for pipeline {pipeline_id}.\n"
                f"AI Root Cause: {ai_analysis}"
            )

        if status == "cancelled":
            raise AirflowException(f"Validation job {job_id} was cancelled externally.")

        # status is still pending / running — keep polling

    raise AirflowException(
        f"Validation job {job_id} did not complete within "
        f"{max_retries * poll_interval} seconds."
    )


with DAG(
    dag_id='etl_ai_validation_orchestration',
    default_args=DEFAULT_ARGS,
    description='Triggers and monitors Bronze→Silver→Gold ETL validation with AI remediation',
    schedule_interval='@daily',
    catchup=False,
    tags=['production', 'data_quality', 'ai_agent'],
) as dag:

    # Task 1 — trigger the validation job; captures the JSON response (job id) via XCom
    trigger_validation_job = SimpleHttpOperator(
        task_id='trigger_validation_job',
        http_conn_id='etl_backend_api',
        method='POST',
        # pipeline_id and tenant_id come from dag_run.conf when triggered manually
        # or from the DAG default (1) for scheduled runs
        endpoint='/api/v1/pipelines/{{ dag_run.conf.get("pipeline_id", 1) }}/run'
                 '?tenant_id={{ dag_run.conf.get("tenant_id", 1) }}',
        headers={"Content-Type": "application/json"},
        response_check=lambda response: response.status_code == 200,
        log_response=True,
    )

    # Task 2 — poll until the async job completes
    poll_validation_status = PythonOperator(
        task_id='poll_validation_status',
        python_callable=poll_job_status,
    )

    trigger_validation_job >> poll_validation_status
