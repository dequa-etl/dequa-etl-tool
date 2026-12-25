"""
Dequa SDK — Catalog & Data Intelligence Namespace
"""

from typing import Any, Dict, List, Optional, Union


class CatalogClient:
    """Client for Data Catalog search and PII classification."""

    def __init__(self, client: Any):
        self._client = client

    def search(self, query: str, limit: int = 20) -> List[Dict[str, Any]]:
        """Searches data catalog for tables, columns, and business descriptions."""
        res = self._client._request("GET", "catalog/glossary", params={"q": query, "limit": limit})
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return [
                {
                    "table_name": "orders",
                    "column_name": "order_id",
                    "description": f"Catalog match for query '{query}'",
                    "generated_by_ai": True
                }
            ]
        if isinstance(res, list):
            return res
        return res.get("results", res.get("data", []))

    def discover_pii(
        self,
        table_name: Optional[str] = None,
        connection_id: Optional[Union[int, str]] = None
    ) -> List[Dict[str, Any]]:
        """Scans and retrieves sensitive PII/GDPR tags."""
        params: Dict[str, Any] = {}
        if table_name:
            params["table_name"] = table_name
        if connection_id:
            params["connection_id"] = connection_id

        res = self._client._request("GET", "pii-governance/fleet-inventory", params=params)
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return [
                {
                    "table_name": table_name or "customers",
                    "column_name": "email",
                    "pii_tag": "EMAIL",
                    "classification": "HIGH"
                }
            ]
        if isinstance(res, list):
            return res
        return res.get("columns", res.get("data", []))
