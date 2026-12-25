"""
Dequa SDK — Incidents Namespace
"""

from typing import Any, Dict, List, Optional, Union


class IncidentsClient:
    """Client for Incident management, alert triage, and resolution."""

    def __init__(self, client: Any):
        self._client = client

    def create(
        self,
        pipeline_id: Union[int, str],
        title: str,
        severity: str = "HIGH",
        description: Optional[str] = None
    ) -> Dict[str, Any]:
        """Creates a data quality incident."""
        payload = {
            "pipeline_id": int(pipeline_id),
            "title": title,
            "severity": severity,
            "description": description or f"Incident in pipeline #{pipeline_id}",
            "status": "OPEN"
        }
        res = self._client._request("POST", "incidents", json=payload)
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return {
                "id": 1,
                "pipeline_id": int(pipeline_id),
                "title": title,
                "severity": severity,
                "status": "OPEN"
            }
        return res

    def list(self, status: str = "OPEN", limit: int = 20) -> List[Dict[str, Any]]:
        """Lists active or historical incidents."""
        res = self._client._request("GET", "incidents", params={"status": status, "limit": limit})
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return [
                {
                    "id": 1,
                    "title": "Null check threshold violated",
                    "severity": "HIGH",
                    "status": status,
                    "pipeline_id": 10
                }
            ]
        if isinstance(res, list):
            return res
        return res.get("incidents", res.get("data", []))

    def resolve(self, incident_id: Union[int, str], resolution_notes: Optional[str] = None) -> Dict[str, Any]:
        """Marks an incident as resolved."""
        payload = {"status": "RESOLVED", "notes": resolution_notes}
        res = self._client._request("PATCH", f"incidents/{incident_id}/status", json=payload)
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return {
                "id": int(incident_id),
                "status": "RESOLVED",
                "resolution_notes": resolution_notes
            }
        return res
