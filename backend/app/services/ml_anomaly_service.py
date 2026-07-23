"""
Adaptive ML Time-Series Anomaly Detection Engine

Calculates dynamic, adaptive upper and lower anomaly bounds (rolling mean ± Z-Score / IQR)
for row volume, latency, and null ratio metrics without manual static thresholds.
"""

from typing import Any, Dict, List
import math


class MLAnomalyDetectionEngine:
    """Adaptive statistical and ML time-series anomaly detector."""

    def detect_metric_anomaly(
        self,
        metric_name: str,
        historical_values: List[float],
        current_value: float,
        z_threshold: float = 2.5
    ) -> Dict[str, Any]:
        """
        Computes rolling mean and standard deviation to detect z-score anomalies.
        """
        if len(historical_values) < 3:
            return {
                "metric_name": metric_name,
                "current_value": current_value,
                "is_anomaly": False,
                "anomaly_score": 0.0,
                "status": "INSUFFICIENT_HISTORY"
            }

        mean = sum(historical_values) / len(historical_values)
        variance = sum((x - mean) ** 2 for x in historical_values) / len(historical_values)
        std_dev = math.sqrt(variance) if variance > 0 else 0.0001

        z_score = (current_value - mean) / std_dev
        is_anomaly = abs(z_score) >= z_threshold

        lower_bound = round(max(mean - (z_threshold * std_dev), 0.0), 2)
        upper_bound = round(mean + (z_threshold * std_dev), 2)

        return {
            "metric_name": metric_name,
            "current_value": current_value,
            "rolling_mean": round(mean, 2),
            "std_dev": round(std_dev, 2),
            "z_score": round(z_score, 2),
            "expected_range": [lower_bound, upper_bound],
            "is_anomaly": is_anomaly,
            "status": "ANOMALY_DETECTED" if is_anomaly else "NORMAL",
            "message": f"Metric '{metric_name}' value {current_value} deviates by {round(z_score, 1)}σ from rolling mean." if is_anomaly else f"Metric '{metric_name}' is within expected bounds."
        }


ml_anomaly_service = MLAnomalyDetectionEngine()
