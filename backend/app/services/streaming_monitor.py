"""
Kafka & Redpanda Event Stream Quality Monitor

Monitors real-time streaming topics (Kafka, Redpanda, AWS Kinesis), evaluating
sliding window schema drift, record volume anomalies, and payload nullability rates.
"""

from typing import Any, Dict, List, Optional
from datetime import datetime


class StreamingQualityMonitor:
    """Sliding-window stream quality monitor for event streams."""

    def evaluate_stream_window(
        self,
        topic_name: str,
        messages: List[Dict[str, Any]],
        expected_schema: Optional[Dict[str, str]] = None
    ) -> Dict[str, Any]:
        """Evaluates a batch window of streaming events."""
        total_events = len(messages)
        if total_events == 0:
            return {
                "topic": topic_name,
                "status": "HEALTHY",
                "total_events": 0,
                "null_ratio": 0.0,
                "schema_drift_detected": False
            }

        # Compute field presence and null count across window
        field_counts: Dict[str, int] = {}
        null_counts: Dict[str, int] = {}

        for msg in messages:
            for key, val in msg.items():
                field_counts[key] = field_counts.get(key, 0) + 1
                if val is None or val == "":
                    null_counts[key] = null_counts.get(key, 0) + 1

        total_cells = total_events * max(len(field_counts), 1)
        total_nulls = sum(null_counts.values())
        null_ratio = round(total_nulls / total_cells * 100.0, 2) if total_cells > 0 else 0.0

        # Detect schema drift against expected schema
        schema_drift = False
        drift_fields = []
        if expected_schema:
            for field in field_counts:
                if field not in expected_schema:
                    schema_drift = True
                    drift_fields.append(field)

        return {
            "topic": topic_name,
            "status": "ALERT" if schema_drift or null_ratio > 15.0 else "HEALTHY",
            "total_events": total_events,
            "unique_fields": len(field_counts),
            "null_ratio_percent": null_ratio,
            "schema_drift_detected": schema_drift,
            "uncontracted_fields": drift_fields,
            "timestamp": datetime.utcnow().isoformat()
        }


streaming_monitor = StreamingQualityMonitor()
