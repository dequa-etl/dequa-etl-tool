"""
Dequa SDK Client Core

Client interface for connecting Python data pipelines, PySpark jobs, and notebooks
to the Dequa ETL backend control plane.
"""

from typing import Any, Dict, Optional
import os
import requests


class Client:
    """Dequa SDK Client for pipeline validation and observability sync."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        control_plane_url: Optional[str] = None,
        offline_mode: bool = False
    ):
        self.api_key = api_key or os.getenv("DEQUA_API_KEY", "")
        self.control_plane_url = (control_plane_url or os.getenv("DEQUA_API_URL", "http://localhost:8000/api/v1")).rstrip("/")
        self.offline_mode = offline_mode

    def _headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["X-API-Key"] = self.api_key
        return headers

    def sync_validation_report(self, pipeline_id: str, report_data: Dict[str, Any]) -> bool:
        """Sends inline SDK validation results to Dequa Control Plane."""
        if self.offline_mode:
            return True

        endpoint = f"{self.control_plane_url}/pipelines/{pipeline_id}/sdk-report"
        try:
            resp = requests.post(endpoint, json=report_data, headers=self._headers(), timeout=10)
            return resp.status_code in [200, 201]
        except Exception:
            return False
