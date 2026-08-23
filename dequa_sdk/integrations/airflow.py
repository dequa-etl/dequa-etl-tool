"""
Dequa ETL — Apache Airflow Integration Operator
Allows seamless gating and automated quality checks within Airflow DAGs.
"""

from typing import Optional, List, Dict, Any
import time

try:
    from airflow.models import BaseOperator
    from airflow.exceptions import AirflowException
except ImportError:
    # Graceful fallback for non-Airflow execution environments
    class BaseOperator:
        def __init__(self, **kwargs):
            pass

    class AirflowException(Exception):
        pass

from dequa_sdk.client import Client


class DequaCheckOperator(BaseOperator):
    """
    Airflow Operator that triggers a Dequa pipeline validation and asserts quality SLA.

    Usage:
        from dequa_sdk.integrations.airflow import DequaCheckOperator

        check_orders = DequaCheckOperator(
            task_id="assert_orders_reconciliation",
            pipeline_id=1,
            fail_on_mismatch=True,
            dequa_url="http://dequa-backend:8000",
            api_key="your_api_key",
        )
    """

    def __init__(
        self,
        pipeline_id: int,
        dequa_url: str = "http://localhost:8000",
        api_key: Optional[str] = None,
        fail_on_mismatch: bool = True,
        timeout_seconds: int = 300,
        poll_interval: int = 5,
        **kwargs
    ):
        super().__init__(**kwargs)
        self.pipeline_id = pipeline_id
        self.dequa_url = dequa_url
        self.api_key = api_key
        self.fail_on_mismatch = fail_on_mismatch
        self.timeout_seconds = timeout_seconds
        self.poll_interval = poll_interval

    def execute(self, context: Any) -> Dict[str, Any]:
        self.log.info(f"Triggering Dequa Pipeline ID: {self.pipeline_id}")
        client = Client(base_url=self.dequa_url, api_key=self.api_key)

        job = client.trigger_pipeline(self.pipeline_id)
        job_id = job.get("id") or job.get("job_id")
        self.log.info(f"Dequa Job {job_id} initiated. Polling for completion...")

        start_time = time.time()
        while time.time() - start_time < self.timeout_seconds:
            status_data = client.get_job_status(job_id)
            status = status_data.get("status")

            if status in ("passed", "success"):
                self.log.info(f"Dequa Job {job_id} PASSED with 100% record parity.")
                return status_data
            elif status in ("failed", "warning"):
                mismatch_count = status_data.get("value_mismatches_count", 0) + status_data.get("missing_in_target_count", 0)
                msg = f"Dequa Job {job_id} failed with {mismatch_count} discrepancies."
                if self.fail_on_mismatch:
                    raise AirflowException(msg)
                else:
                    self.log.warning(msg)
                    return status_data

            time.sleep(self.poll_interval)

        raise AirflowException(f"Dequa Job {job_id} timed out after {self.timeout_seconds} seconds.")
