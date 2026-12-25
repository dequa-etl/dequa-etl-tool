"""
Dequa SDK — Trust & Observability Telemetry Namespace
"""

from typing import Any, Dict, List, Optional


class TrustClient:
    """Client for Executive Data Trust Center, DQS scores, and Domain League metrics."""

    def __init__(self, client: Any):
        self._client = client

    def get_dqs(self, time_window: str = "24h") -> Dict[str, Any]:
        """Retrieves Data Quality Score (DQS) breakdown and SLA compliance."""
        res = self._client._request("GET", "observability-intelligence/dashboard", params={"time_window": time_window})
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return {
                "data_quality_score": 98.6,
                "sla_compliance_percent": 99.7,
                "time_window": time_window,
                "trend": "+1.2%"
            }
        return res

    def get_domain_league(self) -> List[Dict[str, Any]]:
        """Retrieves Domain Trust League ranking table."""
        res = self._client._request("GET", "observability/domain-league")
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            return [
                {"domain": "Core Banking", "dqs": 99.4, "status": "PLATINUM", "rank": 1},
                {"domain": "Risk & Fraud", "dqs": 98.8, "status": "GOLD", "rank": 2},
                {"domain": "Marketing & CRM", "dqs": 95.1, "status": "SILVER", "rank": 3}
            ]
        if isinstance(res, list):
            return res
        return res.get("rankings", res.get("data", []))
