"""
Dynamically generated validation DAG for Aegis Pipeline: postgres_test (ID: 1)
Generated at: 2026-05-24T15:26:38.353672Z
"""

from datetime import datetime, timedelta
import json
import requests
from airflow import DAG
from airflow.operators.python import PythonOperator

DEFAULT_ARGS = {
    'owner': 'aegis_etl_system',
    'depends_on_past': False,
    'start_date': datetime(2026, 5, 1),
    'email_on_failure': False,
    'email_on_retry': False,
    'retries': 1,
    'retry_delay': timedelta(minutes=2),
}

def trigger_validation_run():
    """
    Sends a POST request to Aegis FastAPI backend to trigger asynchronous data validation and AI insights.
    """
    api_hosts = ["http://localhost:8000", "http://backend:8000", "http://127.0.0.1:8000"]
    triggered = False
    last_err = None
    
    for host in api_hosts:
        url = f"{host}/api/v1/pipelines/1/run?tenant_id=1"
        headers = {"Content-Type": "application/json"}
        try:
            print(f"Attempting to trigger Aegis API at: {url}")
            res = requests.post(url, headers=headers, timeout=15)
            if res.status_code == 200:
                print("🎉 Validation job successfully triggered in the background!")
                print(f"Response: {res.json()}")
                triggered = True
                break
            else:
                print(f"Server returned status code {res.status_code}: {res.text}")
                last_err = f"Status {res.status_code}: {res.text}"
        except Exception as e:
            print(f"Connection failed to {host}: {e}")
            last_err = str(e)
            
    if not triggered:
        raise Exception(f"Failed to communicate with Aegis ETL Backend. Diagnostics: {last_err}")

with DAG(
    dag_id='aegis_pipeline_validation_1',
    default_args=DEFAULT_ARGS,
    description='Automated AI reconciliation pipeline for postgres_test',
    schedule_interval='*/5 * * * *',
    catchup=False,
    tags=['aegis', 'scheduled', 'pipeline_1'],
) as dag:

    trigger_job_task = PythonOperator(
        task_id='trigger_job_task',
        python_callable=trigger_validation_run,
    )
