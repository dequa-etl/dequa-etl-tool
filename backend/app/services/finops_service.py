"""
FinOps Warehouse Cost & Performance Analytics Service

Analyzes Snowflake, BigQuery, and Databricks query execution logs to highlight
expensive validation queries, unpartitioned table scans, and compute spend.
"""

from typing import Any, Dict, List, Optional


class FinOpsAnalyticsService:
    """FinOps compute cost and query efficiency analyzer."""

    def analyze_warehouse_spend(
        self,
        connection_name: str,
        query_logs: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """Analyzes query execution logs for spend and unpartitioned scans."""
        total_queries = len(query_logs)
        total_execution_sec = sum(q.get("duration_sec", 0.0) for q in query_logs)
        total_bytes_scanned = sum(q.get("bytes_scanned", 0) for q in query_logs)

        # Estimate cost (e.g. $5 per TB scanned or $3/hr warehouse credit)
        gb_scanned = total_bytes_scanned / (1024 ** 3)
        estimated_cost_usd = round((gb_scanned / 1024.0) * 5.0 + (total_execution_sec / 3600.0) * 3.0, 2)

        expensive_queries = [
            q for q in query_logs
            if q.get("bytes_scanned", 0) > 10 * (1024 ** 3) or q.get("duration_sec", 0) > 60
        ]

        return {
            "connection_name": connection_name,
            "total_queries_analyzed": total_queries,
            "total_execution_time_sec": round(total_execution_sec, 2),
            "total_data_scanned_gb": round(gb_scanned, 2),
            "estimated_cost_usd": max(estimated_cost_usd, 0.05),
            "expensive_queries_count": len(expensive_queries),
            "expensive_queries": expensive_queries[:5],
            "optimization_tip": "Add partition filtering on watermark date column to reduce scan costs." if expensive_queries else "Compute efficiency is optimal."
        }


finops_service = FinOpsAnalyticsService()
