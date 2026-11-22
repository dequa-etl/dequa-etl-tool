"""
Dequa SDK - AI Testing & Observability Intelligence Sub-Client
"""

from typing import Any, Dict, List, Optional, Union


class AiClient:
    """Manages AI-driven data profiling, assertion generation, drift analysis, and self-healing."""

    def __init__(self, client: Any):
        self._c = client

    def profile_table(
        self,
        connection_id: int,
        table_name: str,
        sample_size: int = 5000
    ) -> Dict[str, Any]:
        """Generates statistical distribution, null rates, and type profiling for a table."""
        payload = {
            "connection_id": connection_id,
            "table_name": table_name,
            "sample_size": sample_size
        }
        return self._c._request("POST", "ai-testing/profile", json=payload)

    def suggest_rules(
        self,
        connection_id: int,
        table_name: str,
        sensitivity: str = "medium"
    ) -> List[Dict[str, Any]]:
        """AI-synthesizes suggested validation assertions based on data profile."""
        payload = {
            "connection_id": connection_id,
            "table_name": table_name,
            "sensitivity": sensitivity
        }
        res = self._c._request("POST", "ai-testing/suggest-rules", json=payload)
        return res.get("suggested_rules", res.get("rules", []))

    def detect_drift(
        self,
        source_connection_id: int,
        source_table: str,
        target_connection_id: int,
        target_table: str
    ) -> Dict[str, Any]:
        """Calculates Population Stability Index (PSI) and distribution drift."""
        payload = {
            "source_connection_id": source_connection_id,
            "source_table": source_table,
            "target_connection_id": target_connection_id,
            "target_table": target_table
        }
        return self._c._request("POST", "ai-testing/drift", json=payload)

    def triage_mismatches(self, job_id: int) -> Dict[str, Any]:
        """Clusters failure mismatches and scores false-positive likelihood."""
        return self._c._request("POST", "ai-testing/analyze-mismatches", json={"job_id": job_id})

    def apply_healing_patch(self, incident_id: int, dry_run: bool = False) -> Dict[str, Any]:
        """Synthesizes and executes an idempotent SQL patch to remediate an anomaly."""
        return self._c._request(
            "POST",
            f"self-healing/incidents/{incident_id}/apply-patch",
            json={"dry_run": dry_run}
        )
