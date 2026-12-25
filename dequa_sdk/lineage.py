"""
Dequa SDK — Lineage Namespace
"""

from typing import Any, Dict, List, Optional


class LineageClient:
    """Client for retrieving data pipeline graphs and analyzing blast radius."""

    def __init__(self, client: Any):
        self._client = client

    def get(self, table_name: str, depth: int = 3) -> Dict[str, Any]:
        """Retrieves upstream and downstream lineage graph for a dataset."""
        res = self._client._request("GET", "column-lineage/graph", params={"table_name": table_name, "depth": depth})
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return {
                "table_name": table_name,
                "depth": depth,
                "upstream_sources": ["raw_events", "crm_extract"],
                "downstream_targets": [f"{table_name}_summary", "exec_dashboard"],
                "total_nodes": 4,
                "total_edges": 3
            }
        return res

    def analyze_blast_radius(self, table_name: str, column_name: Optional[str] = None) -> Dict[str, Any]:
        """Simulates downstream blast radius and impact of modifying a table or column schema."""
        payload: Dict[str, Any] = {"table_name": table_name}
        if column_name:
            payload["column_name"] = column_name

        res = self._client._request("POST", "column-lineage/simulate-blast-radius", json=payload)
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return {
                "table_name": table_name,
                "column_name": column_name,
                "risk_level": "MEDIUM",
                "affected_pipelines": [f"{table_name}_etl_v1"],
                "downstream_targets": [f"{table_name}_mart"],
                "total_affected_assets": 2
            }
        return res
