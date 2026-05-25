import os
import logging
from datetime import datetime

logger = logging.getLogger(__name__)

# Base path of airflow dags folder relative to this file
DAGS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "airflow", "dags"))

class AirflowService:
    @staticmethod
    def generate_dag_file(pipeline_id: int, pipeline_name: str, schedule_interval: str, tenant_id: int = 1):
        """
        Generates a dynamic, fully valid Airflow Python DAG file inside the DAGs folder.
        """
        try:
            os.makedirs(DAGS_DIR, exist_ok=True)
        except Exception as e:
            logger.error(f"Failed to create Airflow DAGs directory: {e}")
            return False

        file_path = os.path.join(DAGS_DIR, f"dag_pipeline_{pipeline_id}.py")
        
        # Standard templated DAG content
        dag_content = f"""\"\"\"
Dynamically generated validation DAG for Aegis Pipeline: {pipeline_name} (ID: {pipeline_id})
Generated at: {datetime.utcnow().isoformat()}Z
\"\"\"

from datetime import datetime, timedelta
import json
import requests
from airflow import DAG
from airflow.operators.python import PythonOperator

DEFAULT_ARGS = {{
    'owner': 'aegis_etl_system',
    'depends_on_past': False,
    'start_date': datetime(2026, 5, 1),
    'email_on_failure': False,
    'email_on_retry': False,
    'retries': 1,
    'retry_delay': timedelta(minutes=2),
}}

def trigger_validation_run():
    \"\"\"
    Sends a POST request to Aegis FastAPI backend to trigger asynchronous data validation and AI insights.
    \"\"\"
    api_hosts = ["http://localhost:8000", "http://backend:8000", "http://127.0.0.1:8000"]
    triggered = False
    last_err = None
    
    for host in api_hosts:
        url = f"{{host}}/api/v1/pipelines/{pipeline_id}/run?tenant_id={tenant_id}"
        headers = {{"Content-Type": "application/json"}}
        try:
            print(f"Attempting to trigger Aegis API at: {{url}}")
            res = requests.post(url, headers=headers, timeout=15)
            if res.status_code == 200:
                print("🎉 Validation job successfully triggered in the background!")
                print(f"Response: {{res.json()}}")
                triggered = True
                break
            else:
                print(f"Server returned status code {{res.status_code}}: {{res.text}}")
                last_err = f"Status {{res.status_code}}: {{res.text}}"
        except Exception as e:
            print(f"Connection failed to {{host}}: {{e}}")
            last_err = str(e)
            
    if not triggered:
        raise Exception(f"Failed to communicate with Aegis ETL Backend. Diagnostics: {{last_err}}")

with DAG(
    dag_id='aegis_pipeline_validation_{pipeline_id}',
    default_args=DEFAULT_ARGS,
    description='Automated AI reconciliation pipeline for {pipeline_name}',
    schedule_interval='{schedule_interval}',
    catchup=False,
    tags=['aegis', 'scheduled', 'pipeline_{pipeline_id}'],
) as dag:

    trigger_job_task = PythonOperator(
        task_id='trigger_job_task',
        python_callable=trigger_validation_run,
    )
"""

        try:
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(dag_content)
            logger.info(f"Successfully generated dynamic Airflow DAG file: {file_path}")
            return True
        except Exception as e:
            logger.error(f"Failed to write Airflow DAG file for pipeline {pipeline_id}: {e}")
            return False

    @staticmethod
    def remove_dag_file(pipeline_id: int):
        """
        Safely removes a dynamically generated Airflow DAG file from the filesystem.
        """
        file_path = os.path.join(DAGS_DIR, f"dag_pipeline_{pipeline_id}.py")
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
                logger.info(f"Successfully removed Airflow DAG file: {file_path}")
                return True
            except Exception as e:
                logger.error(f"Failed to delete Airflow DAG file {file_path}: {e}")
                return False
        return True
