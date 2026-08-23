import math
import statistics
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.database import models

# Phase 10 (AT6): how many same-weekday samples we need before trusting a
# seasonal baseline over the flat all-runs baseline.
_SEASONAL_MIN_SAMPLES = 3
_HISTORY_WINDOW = 60  # jobs scanned for seasonal bucketing (15 was too few to ever fill a weekday)


class AnomalyDetector:
    @staticmethod
    def detect_anomalies(db: Session, pipeline_id: int, current_metrics: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        E18 + AT6/AT8: Statistical anomaly detection over historical runs.

        AT6 — Seasonality-aware baselines: history is bucketed by day-of-week;
        when the current weekday has enough samples, mean/σ are computed from
        the same-weekday subset so a recurring Monday spike is not flagged
        against a flat all-days mean.

        AT8 — Cross-metric correlation checks run after the per-metric pass
        (see detect_correlation_anomalies).
        """
        past_jobs = db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == pipeline_id,
            models.ValidationJob.status.in_(["passed", "failed"]),
            models.ValidationJob.completed_at.isnot(None)
        ).order_by(models.ValidationJob.completed_at.desc()).limit(_HISTORY_WINDOW).all()

        if len(past_jobs) < 3:
            return []

        anomalies = []
        today_weekday = datetime.utcnow().weekday()

        # value history per metric: list of (value, weekday)
        historical_metrics: Dict[str, List[tuple]] = {}
        for job in past_jobs:
            weekday = job.completed_at.weekday() if job.completed_at else None
            for res in job.results:
                m_name = res.metric_name
                if m_name == "row_count" or m_name.startswith("null_count_") or "freshness" in m_name or "distinct" in m_name:
                    try:
                        val = float(res.source_value) if res.source_value and res.source_value != "N/A" else None
                        if val is not None:
                            historical_metrics.setdefault(m_name, []).append((val, weekday))
                    except ValueError:
                        pass

        for m_name, current_val in current_metrics.items():
            try:
                curr_float = float(current_val)
            except (ValueError, TypeError):
                continue

            if m_name not in historical_metrics or len(historical_metrics[m_name]) < 3:
                continue

            pairs = historical_metrics[m_name]

            # AT6: prefer the same-weekday seasonal baseline when available
            seasonal = [v for v, wd in pairs if wd == today_weekday]
            if len(seasonal) >= _SEASONAL_MIN_SAMPLES:
                history = seasonal[:15]
                baseline_kind = f"seasonal ({datetime.utcnow().strftime('%A')}s only, {len(history)} runs)"
            else:
                history = [v for v, _ in pairs][:15]
                baseline_kind = f"all runs ({len(history)})"

            n = len(history)
            mean = sum(history) / n

            if n > 1:
                variance = sum((x - mean) ** 2 for x in history) / (n - 1)
                std_dev = math.sqrt(variance)
            else:
                std_dev = 0

            if std_dev == 0:
                if abs(curr_float - mean) > (mean * 0.2 if mean != 0 else 5.0):
                    anomalies.append({
                        "metric_name": m_name,
                        "current_value": curr_float,
                        "mean": mean,
                        "std_dev": 0.0,
                        "z_score": 99.0,
                        "baseline": baseline_kind,
                        "reason": f"Outlier detected: Value changed from absolute historical constant {mean} to {curr_float} (baseline: {baseline_kind})."
                    })
                continue

            z_score = abs(curr_float - mean) / std_dev
            if z_score > 3.0:
                anomalies.append({
                    "metric_name": m_name,
                    "current_value": curr_float,
                    "mean": round(mean, 2),
                    "std_dev": round(std_dev, 2),
                    "z_score": round(z_score, 2),
                    "baseline": baseline_kind,
                    "reason": f"Statistical anomaly: Value {curr_float} is {z_score:.1f} standard deviations away from the historical mean of {mean:.1f} (baseline: {baseline_kind})."
                })

        # AT8: cross-metric correlation checks
        anomalies.extend(
            AnomalyDetector.detect_correlation_anomalies(historical_metrics, current_metrics)
        )

        return anomalies

    @staticmethod
    def detect_correlation_anomalies(historical_metrics: Dict[str, List[tuple]],
                                     current_metrics: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        AT8: Flag metric *relationships* that break even when each metric alone
        looks plausible:

        1. Null-rate inflation — null_count_X / row_count more than doubles vs
           its historical average (and exceeds 1% absolute).
        2. Duplicate inflation — row_count grows >25% while a distinct-count
           metric stays flat (<5% growth): classic duplicate-load signature.
        """
        anomalies: List[Dict[str, Any]] = []

        def hist_values(name: str) -> List[float]:
            return [v for v, _ in historical_metrics.get(name, [])][:15]

        def to_float(val: Any) -> Optional[float]:
            try:
                return float(val)
            except (TypeError, ValueError):
                return None

        curr_rows = to_float(current_metrics.get("row_count"))
        hist_rows = hist_values("row_count")

        # 1. Null-rate inflation
        if curr_rows and curr_rows > 0 and hist_rows:
            for m_name, curr_val in current_metrics.items():
                if not m_name.startswith("null_count_"):
                    continue
                curr_null = to_float(curr_val)
                hist_nulls = hist_values(m_name)
                if curr_null is None or len(hist_nulls) < 3 or len(hist_rows) < 3:
                    continue
                paired = list(zip(hist_nulls, hist_rows))
                hist_rates = [nl / rw for nl, rw in paired if rw and rw > 0]
                if not hist_rates:
                    continue
                hist_rate = sum(hist_rates) / len(hist_rates)
                curr_rate = curr_null / curr_rows
                if curr_rate > 0.01 and curr_rate > max(hist_rate * 2, hist_rate + 0.01):
                    col = m_name.replace("null_count_", "")
                    anomalies.append({
                        "metric_name": m_name,
                        "current_value": curr_null,
                        "mean": round(hist_rate * 100, 2),
                        "std_dev": None,
                        "z_score": None,
                        "baseline": "correlation (null rate vs row count)",
                        "reason": (
                            f"Correlation anomaly: null rate of '{col}' jumped to {curr_rate * 100:.2f}% "
                            f"of rows (historical average {hist_rate * 100:.2f}%) even though the raw counts "
                            f"may look normal — possible upstream column breakage."
                        ),
                    })

        # 2. Duplicate inflation: rows up sharply, distinct keys flat
        if curr_rows and len(hist_rows) >= 3:
            hist_row_mean = sum(hist_rows) / len(hist_rows)
            if hist_row_mean > 0:
                row_growth = (curr_rows - hist_row_mean) / hist_row_mean
                if row_growth > 0.25:
                    for m_name, curr_val in current_metrics.items():
                        if "distinct" not in m_name:
                            continue
                        curr_distinct = to_float(curr_val)
                        hist_distinct = hist_values(m_name)
                        if curr_distinct is None or len(hist_distinct) < 3:
                            continue
                        hist_d_mean = sum(hist_distinct) / len(hist_distinct)
                        if hist_d_mean <= 0:
                            continue
                        distinct_growth = (curr_distinct - hist_d_mean) / hist_d_mean
                        if distinct_growth < 0.05:
                            anomalies.append({
                                "metric_name": "row_count",
                                "current_value": curr_rows,
                                "mean": round(hist_row_mean, 2),
                                "std_dev": None,
                                "z_score": None,
                                "baseline": f"correlation (row_count vs {m_name})",
                                "reason": (
                                    f"Correlation anomaly: row count grew {row_growth * 100:.0f}% above its "
                                    f"historical mean while '{m_name}' grew only {max(distinct_growth, 0) * 100:.0f}% "
                                    f"— classic duplicate-load signature."
                                ),
                            })
                            break

        return anomalies

    # ------------------------------------------------------------------ #
    # AT12: Data freshness breach forecast                                #
    # ------------------------------------------------------------------ #

    @staticmethod
    def forecast_freshness(db: Session, pipeline_id: int) -> Dict[str, Any]:
        """
        AT12: Learn the pipeline's run cadence from job history and predict
        when the next run/data arrival is due — flagging a breach risk *before*
        a freshness SLA fires.
        """
        jobs = db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == pipeline_id,
            models.ValidationJob.started_at.isnot(None)
        ).order_by(models.ValidationJob.started_at.desc()).limit(40).all()
        return AnomalyDetector._compute_freshness_from_jobs(jobs, pipeline_id)

    @staticmethod
    def _compute_freshness_from_jobs(jobs: list, pipeline_id: int) -> Dict[str, Any]:
        """Pure computation — no DB access. Accepts pre-loaded jobs list."""

        if len(jobs) < 3:
            return {
                "pipeline_id": pipeline_id,
                "status": "insufficient_history",
                "runs_analyzed": len(jobs),
                "message": "Need at least 3 historical runs to learn a cadence.",
            }

        starts = sorted(j.started_at for j in jobs)
        intervals = [
            (b - a).total_seconds()
            for a, b in zip(starts, starts[1:])
            if (b - a).total_seconds() > 30  # ignore immediate retries
        ]
        if len(intervals) < 2:
            return {
                "pipeline_id": pipeline_id,
                "status": "insufficient_history",
                "runs_analyzed": len(jobs),
                "message": "Run history is too bursty to learn a cadence.",
            }

        median_interval = statistics.median(intervals)
        q1 = statistics.median([i for i in intervals if i <= median_interval] or intervals)
        q3 = statistics.median([i for i in intervals if i >= median_interval] or intervals)
        iqr = max(q3 - q1, median_interval * 0.1)

        last_run = max(starts)
        now = datetime.utcnow()
        expected_next = last_run + timedelta(seconds=median_interval)
        breach_at = last_run + timedelta(seconds=median_interval + 1.5 * iqr)
        overdue_seconds = (now - expected_next).total_seconds()

        if now > breach_at:
            status, risk = "overdue", 0.95
        elif overdue_seconds > 0:
            status = "at_risk"
            risk = round(min(0.9, 0.5 + (overdue_seconds / (1.5 * iqr)) * 0.4), 2) if iqr else 0.7
        else:
            status = "on_schedule"
            cycle_pos = 1.0 - max(0.0, -overdue_seconds) / max(median_interval, 1)
            risk = round(max(0.02, cycle_pos * 0.3), 2)

        # success-rate weighting: a flaky pipeline is more likely to breach
        recent = jobs[:10]
        failure_rate = sum(1 for j in recent if j.status == "failed") / len(recent)
        risk = round(min(0.99, risk + failure_rate * 0.2), 2)

        return {
            "pipeline_id": pipeline_id,
            "status": status,
            "breach_risk": risk,
            "runs_analyzed": len(jobs),
            "median_interval_seconds": int(median_interval),
            "median_interval_human": _humanize_seconds(median_interval),
            "last_run_at": last_run.isoformat(),
            "expected_next_run_at": expected_next.isoformat(),
            "breach_threshold_at": breach_at.isoformat(),
            "overdue_seconds": int(max(0, overdue_seconds)),
            "recent_failure_rate": round(failure_rate, 2),
            "message": _freshness_message(status, expected_next, breach_at, median_interval),
        }


def _humanize_seconds(seconds: float) -> str:
    seconds = int(seconds)
    if seconds < 3600:
        return f"{seconds // 60} min"
    if seconds < 86400:
        return f"{round(seconds / 3600, 1)} h"
    return f"{round(seconds / 86400, 1)} d"


def _freshness_message(status: str, expected_next: datetime, breach_at: datetime,
                       median_interval: float) -> str:
    if status == "overdue":
        return (f"Pipeline normally runs every {_humanize_seconds(median_interval)} but the expected run "
                f"({expected_next.strftime('%Y-%m-%d %H:%M')} UTC) has not arrived — past the breach threshold. Investigate now.")
    if status == "at_risk":
        return (f"Expected run at {expected_next.strftime('%Y-%m-%d %H:%M')} UTC has not arrived yet. "
                f"Breach threshold is {breach_at.strftime('%Y-%m-%d %H:%M')} UTC — keep an eye on it.")
    return (f"On schedule. Next run expected around {expected_next.strftime('%Y-%m-%d %H:%M')} UTC "
            f"(cadence: every {_humanize_seconds(median_interval)}).")
