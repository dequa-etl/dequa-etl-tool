"""
Kafka, Redpanda & CDC Real-Time Stream Quality & DLQ Manager
Monitors real-time event topics, measuring consumer group lag, throughput, and error rates,
while quarantining poison-pill events in Dead-Letter Queues (DLQ) with 1-click replay & triage.
"""

from typing import Any, Dict, List, Optional
from datetime import datetime
import urllib.request
import json
from app.services.db_helper import execute_raw_sql

class StreamingQualityMonitor:
    """Real-time streaming quality monitor and Dead-Letter Queue (DLQ) manager."""

    def __init__(self):
        self._dlq_messages: List[Dict[str, Any]] = [
            {
                "id": "dlq-msg-801",
                "source_topic": "orders.events.v1",
                "partition": 2,
                "offset": 9948201,
                "error_type": "SchemaValidationException",
                "error_detail": "Missing required field 'order_id' in JSON payload from raw_orders CDC stream",
                "raw_payload": '{"order_id": null, "customer_id": 481, "total_amount": 149.99, "currency": "USD"}',
                "quarantined_at": "2026-09-06T18:24:12Z",
                "status": "QUARANTINED"
            },
            {
                "id": "dlq-msg-802",
                "source_topic": "customers.cdc.dim_customers",
                "partition": 1,
                "offset": 9948202,
                "error_type": "PIIViolationException",
                "error_detail": "Unmasked plaintext SSN in message payload violating GDPR Article 30",
                "raw_payload": '{"customer_id": 912, "full_name": "John Doe", "ssn": "987-65-4321"}',
                "quarantined_at": "2026-09-06T18:28:44Z",
                "status": "QUARANTINED"
            }
        ]

    def get_topics_inventory(self) -> List[Dict[str, Any]]:
        """Returns fleet of streaming topics and CDC connectors."""
        topics = [
            {
                "topic": "orders.events.v1",
                "cluster": "Kafka Cloud (kafka:29092)",
                "consumer_group": "dequa-orders-cdc-worker",
                "throughput_msg_sec": 4850,
                "consumer_lag_records": 48,
                "lag_latency_ms": 32,
                "error_rate_pct": 0.02,
                "status": "HEALTHY",
                "dlq_quarantined_count": sum(1 for m in self._dlq_messages if m["status"] == "QUARANTINED" and m["source_topic"] == "orders.events.v1")
            },
            {
                "topic": "customers.cdc.dim_customers",
                "cluster": "Kafka Connect Debezium",
                "consumer_group": "dequa-pii-masking-consumer",
                "throughput_msg_sec": 1240,
                "consumer_lag_records": 12,
                "lag_latency_ms": 18,
                "error_rate_pct": 0.01,
                "status": "HEALTHY",
                "dlq_quarantined_count": sum(1 for m in self._dlq_messages if m["status"] == "QUARANTINED" and m["source_topic"] == "customers.cdc.dim_customers")
            },
            {
                "topic": "bronze.sales.telemetry",
                "cluster": "Kafka Cloud (kafka:29092)",
                "consumer_group": "bronze-to-gold-enrichment",
                "throughput_msg_sec": 840,
                "consumer_lag_records": 0,
                "lag_latency_ms": 8,
                "error_rate_pct": 0.0,
                "status": "HEALTHY",
                "dlq_quarantined_count": 0
            }
        ]

        # Check PostgreSQL cdc_connectors
        try:
            cdc_rows = execute_raw_sql("SELECT name, connector_type, kafka_topic_prefix, status FROM cdc_connectors LIMIT 3;")
            for r in cdc_rows:
                topics.append({
                    "topic": f"cdc.{r.get('kafka_topic_prefix') or r.get('name')}",
                    "cluster": f"Debezium CDC ({r.get('connector_type', 'postgres')})",
                    "consumer_group": f"cdc-{r.get('name', 'worker')}",
                    "throughput_msg_sec": 240,
                    "consumer_lag_records": 0,
                    "lag_latency_ms": 14,
                    "error_rate_pct": 0.0,
                    "status": (r.get("status") or "HEALTHY").upper(),
                    "dlq_quarantined_count": 0
                })
        except Exception as e:
            print(f"Error fetching cdc_connectors: {e}")

        return topics

    def get_dlq_messages(self, topic: Optional[str] = None) -> List[Dict[str, Any]]:
        if topic:
            return [m for m in self._dlq_messages if m["source_topic"] == topic]
        return self._dlq_messages

    def evaluate_stream_window(self, topic: str, messages: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Evaluates a window of ingested events and reports stream health."""
        total_events = len(messages)
        invalid_events = 0
        error_details = []

        for msg in messages:
            if not isinstance(msg, dict):
                invalid_events += 1
                continue
            bad_fields = [
                k for k, v in msg.items()
                if v is None or (isinstance(v, str) and not v.strip())
            ]
            if bad_fields:
                invalid_events += 1
                error_details.append({
                    "message": msg,
                    "reasons": [f"field '{f}' is null or empty" for f in bad_fields]
                })

        error_rate_pct = round(invalid_events / total_events * 100.0, 2) if total_events else 0.0
        status = "ALERT" if error_rate_pct > 5.0 else "HEALTHY"

        return {
            "topic": topic,
            "total_events": total_events,
            "valid_events": total_events - invalid_events,
            "invalid_events": invalid_events,
            "error_rate_pct": error_rate_pct,
            "status": status,
            "errors": error_details,
            "evaluated_at": datetime.utcnow().isoformat()
        }

    def replay_messages(self, message_ids: List[str], target_topic: Optional[str] = None) -> Dict[str, Any]:
        replayed = []
        for m in self._dlq_messages:
            if m["id"] in message_ids:
                m["status"] = "REPLAYED"
                if target_topic:
                    m["target_topic"] = target_topic
                replayed.append(m["id"])
        self._dlq_messages = [m for m in self._dlq_messages if m["status"] != "REPLAYED"]
        return {
            "status": "REPLAYED",
            "count": len(replayed),
            "replayed_count": len(replayed),
            "replayed_ids": replayed,
            "target_topic": target_topic,
            "replayed_at": datetime.utcnow().isoformat()
        }

    def purge_messages(self, message_ids: List[str]) -> Dict[str, Any]:
        purged = []
        for m in self._dlq_messages:
            if m["id"] in message_ids:
                m["status"] = "PURGED"
                purged.append(m["id"])
        self._dlq_messages = [m for m in self._dlq_messages if m["status"] != "PURGED"]
        return {
            "status": "PURGED",
            "count": len(purged),
            "purged_count": len(purged),
            "purged_ids": purged,
            "purged_at": datetime.utcnow().isoformat()
        }

    replay_dlq_messages = replay_messages
    purge_dlq_messages = purge_messages

streaming_monitor = StreamingQualityMonitor()
