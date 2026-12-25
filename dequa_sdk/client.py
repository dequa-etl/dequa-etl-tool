"""
Dequa SDK Client Core

Unified Client interface for connecting Python data pipelines, PySpark jobs, CI/CD,
and AI agents to the Dequa ETL control plane.
"""

from typing import Any, Dict, Optional, Union
import os
import requests

from dequa_sdk.pipelines import PipelinesClient
from dequa_sdk.connections import ConnectionsClient
from dequa_sdk.contracts import ContractsClient
from dequa_sdk.catalog import CatalogClient
from dequa_sdk.lineage import LineageClient
from dequa_sdk.incidents import IncidentsClient
from dequa_sdk.query import QueryClient
from dequa_sdk.trust import TrustClient
from dequa_sdk.cdc import CdcClient
from dequa_sdk.reverse_etl import ReverseEtlClient
from dequa_sdk.ai import AiClient


class Client:
    """Dequa Enterprise SDK Client with modular namespaced domain sub-clients."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        control_plane_url: Optional[str] = None,
        tenant_id: int = 1,
        offline_mode: bool = False
    ):
        self.api_key = api_key or os.getenv("DEQUA_API_KEY", "")
        self.control_plane_url = (control_plane_url or os.getenv("DEQUA_API_URL", "http://localhost:8000/api/v1")).rstrip("/")
        self.tenant_id = tenant_id
        self.offline_mode = offline_mode

        # Domain namespaces
        self.pipelines = PipelinesClient(self)
        self.connections = ConnectionsClient(self)
        self.contracts = ContractsClient(self)
        self.catalog = CatalogClient(self)
        self.lineage = LineageClient(self)
        self.incidents = IncidentsClient(self)
        self.query = QueryClient(self)
        self.trust = TrustClient(self)
        self.cdc = CdcClient(self)
        self.reverse_etl = ReverseEtlClient(self)
        self.ai = AiClient(self)

    def _headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            # A JWT has three dot-separated segments; only send X-API-Key for actual API keys
            if self.api_key.count(".") == 2:
                headers["Authorization"] = f"Bearer {self.api_key}"
            else:
                headers["X-API-Key"] = self.api_key
                headers["Authorization"] = f"Bearer {self.api_key}"
        headers["X-Tenant-ID"] = str(self.tenant_id)
        return headers

    def _request(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json: Optional[Dict[str, Any]] = None,
        timeout: int = 10
    ) -> Dict[str, Any]:
        """Executes HTTP request against the Dequa Control Plane."""
        if self.offline_mode:
            return {"offline": True, "status": "mocked", "data": json or {}}

        endpoint = f"{self.control_plane_url}/{path.lstrip('/')}"
        try:
            resp = requests.request(
                method=method.upper(),
                url=endpoint,
                headers=self._headers(),
                params=params,
                json=json,
                timeout=timeout
            )
            if resp.status_code >= 400:
                return {
                    "success": False,
                    "status_code": resp.status_code,
                    "error": resp.text
                }
            if not resp.content:
                return {"success": True}
            try:
                return resp.json()
            except ValueError:
                return {
                    "success": False,
                    "status_code": resp.status_code,
                    "error": "Non-JSON response received from server",
                    "raw_text": resp.text[:500]
                }
        except Exception as e:
            return {
                "success": False,
                "offline_fallback": True,
                "error": str(e),
                "data": json or {}
            }

    def sync_validation_report(self, pipeline_id: Union[str, int], report_data: Dict[str, Any]) -> bool:
        """Sends inline SDK validation results to Dequa Control Plane."""
        if self.offline_mode:
            return True

        res = self._request("POST", f"pipelines/{pipeline_id}/sdk-report", json=report_data)
        return bool(res.get("success", False) or res.get("status_code", 200) in [200, 201])
