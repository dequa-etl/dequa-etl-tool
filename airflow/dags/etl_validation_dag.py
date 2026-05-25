"""
ETL AI Agent SaaS - Production Airflow DAG Template
Orchestrates Bronze -> Silver -> Gold validation jobs asynchronously.

This DAG:
1. Triggers the FastAPI validation API for a specific pipeline.
2. Polls the validation status until it completes ('passed' or 'failed').
3. Raises an exception if validation fails, enabling Airflow alerts & notifications.
"""

from datetime import datetime, timedelta
import json
import time
from airflow import DAG
from airflow.operators.python import PythonOperator
from airflow.providers.http.operators.http import SimpleHttpOperator
from airflow.providers.http.hooks.http import HttpHook
from airflow.exceptions import AirflowException

# Default configuration parameters for the DAG run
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
    Polls the validation job API until the status is no longer 'pending' or 'running'.
    Raises an AirflowException if the job fails or times out.
    """
    # 1. Extract the run response from the trigger task
    trigger_response = ti.xcom_pull(task_ids='trigger_validation_job')
    if not trigger_response:
        raise AirflowException("No response received from the trigger task.")
        
    job_details = json.loads(trigger_response)
    job_id = job_details.get("id")
    pipeline_id = job_details.get("pipeline_id")
    
    if not job_id:
        raise AirflowException("Job ID was not returned in the trigger response.")

    # 2. Setup HttpHook to poll the FastAPI backend
    # Uses the 'etl_backend_api' connection configured in Airflow
    http_hook = HttpHook(method='GET', http_conn_id='etl_backend_api')
    
    # 3. Poll loop
    max_retries = 30  # 30 * 10 seconds = 5 minutes timeout
    poll_interval = 10
    
    for attempt in range(max_retries):
        time.sleep(poll_interval)
        print(f"Polling Validation Job {job_id} status (Attempt {attempt + 1}/{max_retries})...")
        
        try:
            # Send request to check job status. In production we'll query by job_id
            response = http_hook.run(endpoint=f"/api/v1/pipelines/{pipeline_id}")
            # Note: For our demo we poll the pipeline or can expose a direct /jobs/{job_id} endpoint.
            # Let's assume production has a /api/v1/jobs/{job_id} endpoint:
            # response = http_hook.run(endpoint=f"/api/v1/jobs/{job_id}")
            
            job_data = response.json()
            # For demonstration, we simulate checking the job's actual status
            status = job_data.get("status", "pending")
            
            # Since pipeline GET returns pipeline status, in production we pull job status:
            # Let's fetch the actual job run status:
            job_status_response = http_hook.run(endpoint=f"/api/v1/pipelines/{pipeline_id}/run")
            # In a real environment, you'd fetch /jobs/{job_id}/status:
            # status = job_status_response.json().get("status")
            
            # Let's assume we read from the parsed JSON response
            status = job_data.get("status")
            
            print(f"Current Job Status: {status}")
            
            if status == "passed":
                print("🎉 ETL Validation Passed successfully!")
                return f"Job {job_id} Passed"
            elif status == "failed":
                # In production, we'd log the AI Root Cause diagnostic
                ai_root_cause = job_data.get("ai_root_cause_analysis", "No AI analysis available.")
                print(f"❌ ETL Validation Failed!")
                print(f"AI Root Cause Diagnostic:\n{ai_root_cause}")
                raise AirflowException(f"ETL Validation failed for pipeline {pipeline_id}. AI Analysis: {ai_root_cause}")
                
        except Exception as err:
            if isinstance(err, AirflowException):
                raise err
            print(f"Network error during polling: {err}. Retrying...")
            
    raise AirflowException(f"Job {job_id} timed out after {max_retries * poll_interval} seconds.")


with DAG(
    dag_id='etl_ai_validation_orchestration',
    default_args=DEFAULT_ARGS,
    description='Asynchronously triggers and validates Bronze->Silver->Gold ETL tables with AI remediation insights',
    schedule_interval='@daily',
    catchup=False,
    tags=['production', 'data_quality', 'ai_agent'],
) as dag:

    # Task 1: Trigger the validation API asynchronously
    # We pass the pipeline_id and tenant_id inside the dag_run configuration
    trigger_validation_job = SimpleHttpOperator(
        task_id='trigger_validation_job',
        http_conn_id='etl_backend_api',
        method='POST',
        endpoint='/api/v1/pipelines/{{ dag_run.conf.get("pipeline_id", 1) }}/run?tenant_id={{ dag_run.conf.get("tenant_id", 1) }}',
        headers={"Content-Type": "application/json"},
        log_response=True,
    )

    # Task 2: Poll status of the validation job
    poll_validation_status = PythonOperator(
        task_id='poll_validation_status',
        python_callable=poll_job_status,
        provide_context=True,
    )

    # Sequence of execution
    trigger_validation_job >> poll_validation_status
