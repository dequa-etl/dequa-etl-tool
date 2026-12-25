"""
OpenTelemetry and Prometheus Metrics Instrumentation for Dequa MCP v2.
Tracks strategy creation, simulations, approvals, executions, failures, schema drifts,
latencies, and memory consumption for Grafana dashboards and Prometheus scraping.
"""

import time
import os
import psutil
from typing import Dict, Any, Optional

# Try OpenTelemetry import, with safe in-process fallback
try:
    from opentelemetry import metrics
    meter = metrics.get_meter("dequa.mcp.v2", "2.0.0")

    counter_strategy_created = meter.create_counter(
        "strategy_created_total",
        unit="1",
        description="Total reconciliation strategies created"
    )
    counter_strategy_simulated = meter.create_counter(
        "strategy_simulated_total",
        unit="1",
        description="Total reconciliation strategies simulated"
    )
    counter_strategy_approved = meter.create_counter(
        "strategy_approved_total",
        unit="1",
        description="Total reconciliation strategies approved"
    )
    counter_strategy_executed = meter.create_counter(
        "strategy_executed_total",
        unit="1",
        description="Total reconciliation strategies executed"
    )
    counter_strategy_failed = meter.create_counter(
        "strategy_failed_total",
        unit="1",
        description="Total reconciliation strategies failed"
    )
    counter_schema_drift = meter.create_counter(
        "schema_drift_total",
        unit="1",
        description="Total schema drift events detected"
    )
    hist_latency = meter.create_histogram(
        "dequa_mcp_operation_duration_seconds",
        unit="s",
        description="Latency distribution for MCP operations"
    )
    HAS_OTEL = True
except Exception:
    meter = None
    HAS_OTEL = False


# In-memory metrics buffer for Grafana / Prometheus export
_in_memory_metrics = {
    "strategy_created_total": 0,
    "strategy_simulated_total": 0,
    "strategy_approved_total": 0,
    "strategy_rejected_total": 0,
    "strategy_executed_total": 0,
    "strategy_failed_total": 0,
    "schema_drift_total": 0,
    "latencies": {},
}


def record_strategy_created(tenant_id: int):
    _in_memory_metrics["strategy_created_total"] += 1
    if HAS_OTEL and counter_strategy_created:
        counter_strategy_created.add(1, {"tenant_id": str(tenant_id)})


def record_strategy_simulated(tenant_id: int):
    _in_memory_metrics["strategy_simulated_total"] += 1
    if HAS_OTEL and counter_strategy_simulated:
        counter_strategy_simulated.add(1, {"tenant_id": str(tenant_id)})


def record_strategy_approved(tenant_id: int):
    _in_memory_metrics["strategy_approved_total"] += 1
    if HAS_OTEL and counter_strategy_approved:
        counter_strategy_approved.add(1, {"tenant_id": str(tenant_id)})


def record_strategy_rejected(tenant_id: int):
    _in_memory_metrics["strategy_rejected_total"] += 1


def record_strategy_executed(tenant_id: int, status: str, duration_sec: float):
    _in_memory_metrics["strategy_executed_total"] += 1
    if HAS_OTEL and counter_strategy_executed:
        counter_strategy_executed.add(1, {"tenant_id": str(tenant_id), "status": status})
    record_latency("execute_strategy", duration_sec, tenant_id)


def record_strategy_failed(tenant_id: int, reason: str = ""):
    _in_memory_metrics["strategy_failed_total"] += 1
    if HAS_OTEL and counter_strategy_failed:
        counter_strategy_failed.add(1, {"tenant_id": str(tenant_id)})


def record_schema_drift(tenant_id: int, table_name: str):
    _in_memory_metrics["schema_drift_total"] += 1
    if HAS_OTEL and counter_schema_drift:
        counter_schema_drift.add(1, {"tenant_id": str(tenant_id), "table": table_name})


def record_latency(operation: str, duration_sec: float, tenant_id: int = 1):
    if operation not in _in_memory_metrics["latencies"]:
        _in_memory_metrics["latencies"][operation] = []
    _in_memory_metrics["latencies"][operation].append(duration_sec)
    if len(_in_memory_metrics["latencies"][operation]) > 50:
        _in_memory_metrics["latencies"][operation].pop(0)

    if HAS_OTEL and hist_latency:
        hist_latency.record(duration_sec, {"operation": operation, "tenant_id": str(tenant_id)})


def generate_prometheus_metrics() -> str:
    """
    Generates standard Prometheus Text Exposition Format (version 0.0.4)
    for scraping by Prometheus Server or OpenTelemetry Collector.
    """
    process = psutil.Process(os.getpid())
    mem_info = process.memory_info()
    cpu_percent = process.cpu_percent(interval=None)

    lines = [
        "# HELP strategy_created_total Total reconciliation strategies created",
        "# TYPE strategy_created_total counter",
        f"strategy_created_total {_in_memory_metrics['strategy_created_total']}",
        "",
        "# HELP strategy_simulated_total Total reconciliation strategies simulated",
        "# TYPE strategy_simulated_total counter",
        f"strategy_simulated_total {_in_memory_metrics['strategy_simulated_total']}",
        "",
        "# HELP strategy_approved_total Total reconciliation strategies approved",
        "# TYPE strategy_approved_total counter",
        f"strategy_approved_total {_in_memory_metrics['strategy_approved_total']}",
        "",
        "# HELP strategy_executed_total Total reconciliation strategies executed",
        "# TYPE strategy_executed_total counter",
        f"strategy_executed_total {_in_memory_metrics['strategy_executed_total']}",
        "",
        "# HELP strategy_failed_total Total reconciliation strategies failed",
        "# TYPE strategy_failed_total counter",
        f"strategy_failed_total {_in_memory_metrics['strategy_failed_total']}",
        "",
        "# HELP schema_drift_total Total schema drift events detected",
        "# TYPE schema_drift_total counter",
        f"schema_drift_total {_in_memory_metrics['schema_drift_total']}",
        "",
        "# HELP process_resident_memory_bytes Resident memory size in bytes",
        "# TYPE process_resident_memory_bytes gauge",
        f"process_resident_memory_bytes {mem_info.rss}",
        "",
        "# HELP process_cpu_percent Current process CPU percent utilization",
        "# TYPE process_cpu_percent gauge",
        f"process_cpu_percent {cpu_percent}",
        ""
    ]
    return "\n".join(lines)


def get_system_telemetry() -> Dict[str, Any]:
    """Returns memory, CPU, and execution metrics formatted for Grafana dashboards."""
    process = psutil.Process(os.getpid())
    mem_info = process.memory_info()
    return {
        "metrics": {
            "strategy_created_total": _in_memory_metrics["strategy_created_total"],
            "strategy_simulated_total": _in_memory_metrics["strategy_simulated_total"],
            "strategy_approved_total": _in_memory_metrics["strategy_approved_total"],
            "strategy_executed_total": _in_memory_metrics["strategy_executed_total"],
            "strategy_failed_total": _in_memory_metrics["strategy_failed_total"],
            "schema_drift_total": _in_memory_metrics["schema_drift_total"],
        },
        "performance": {
            "process_rss_mb": round(mem_info.rss / (1024 * 1024), 2),
            "process_vms_mb": round(mem_info.vms / (1024 * 1024), 2),
            "cpu_percent": process.cpu_percent(interval=None),
            "active_threads": process.num_threads(),
        },
        "latencies_seconds": {
            op: {
                "count": len(vals),
                "avg": round(sum(vals) / len(vals), 4) if vals else 0,
                "max": round(max(vals), 4) if vals else 0,
                "min": round(min(vals), 4) if vals else 0,
            }
            for op, vals in _in_memory_metrics["latencies"].items()
        }
    }
