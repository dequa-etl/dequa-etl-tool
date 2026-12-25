"""
Dequa SDK - Reverse ETL Sub-Client
"""

from typing import Any, Dict, List, Optional, Union


class ReverseEtlClient:
    """Manages Reverse ETL sync pipelines from data warehouses to business apps."""

    def __init__(self, client: Any):
        self._c = client

    def create(
        self,
        name: str,
        source_connection_id: int,
        source_query: str,
        destination_type: str,
        destination_config: Dict[str, Any],
        sync_mode: str = "upsert",
        primary_key_columns: Optional[List[str]] = None,
        field_mapping: Optional[Dict[str, str]] = None,
        description: Optional[str] = None,
        batch_size: int = 1000,
        **kwargs
    ) -> Dict[str, Any]:
        """Registers a new Reverse ETL operational synchronization pipeline."""
        payload = {
            "name": name,
            "description": description,
            "source_connection_id": source_connection_id,
            "source_query": source_query,
            "destination_type": destination_type,
            "destination_config": destination_config,
            "sync_mode": sync_mode,
            "primary_key_columns": primary_key_columns or [],
            "field_mapping": field_mapping or {},
            "batch_size": batch_size,
            **kwargs
        }
        return self._c._request("POST", "reverse-etl", json=payload)

    def list(self, limit: int = 50, offset: int = 0) -> List[Dict[str, Any]]:
        """Lists configured Reverse ETL sync models."""
        res = self._c._request("GET", "reverse-etl", params={"limit": limit, "offset": offset})
        if self._c.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return [
                {"id": 1, "name": "HubSpot Customer Sync", "destination_type": "hubspot", "status": "ACTIVE"},
                {"id": 2, "name": "Salesforce Lead Sync", "destination_type": "salesforce", "status": "ACTIVE"}
            ]
        if isinstance(res, list):
            return res
        return res.get("items", res.get("data", []))

    def get(self, sync_id: Union[int, str]) -> Dict[str, Any]:
        """Retrieves details of a Reverse ETL sync model."""
        return self._c._request("GET", f"reverse-etl/{sync_id}")

    def trigger(self, sync_id: Union[int, str]) -> Dict[str, Any]:
        """Triggers an immediate execution run for a Reverse ETL sync."""
        return self._c._request("POST", f"reverse-etl/{sync_id}/trigger")

    def get_runs(self, sync_id: Union[int, str], limit: int = 10) -> List[Dict[str, Any]]:
        """Retrieves execution history and sync status records."""
        res = self._c._request("GET", f"reverse-etl/{sync_id}/runs", params={"limit": limit})
        if isinstance(res, list):
            return res
        return res.get("runs", res.get("data", []))
