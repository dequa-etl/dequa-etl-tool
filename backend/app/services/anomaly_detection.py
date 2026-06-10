import math
from typing import List, Dict, Any
from sqlalchemy.orm import Session
from app.database import models

class AnomalyDetector:
    @staticmethod
    def detect_anomalies(db: Session, pipeline_id: int, current_metrics: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        E18: Runs statistical standard deviation checks for historical row counts, freshness, and nulls.
        Uses up to the last 15 completed runs for the pipeline to establish mean and standard deviation.
        """
        past_jobs = db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == pipeline_id,
            models.ValidationJob.status.in_(["passed", "failed"]),
            models.ValidationJob.completed_at.isnot(None)
        ).order_by(models.ValidationJob.completed_at.desc()).limit(15).all()
        
        if len(past_jobs) < 3:
            return []
            
        anomalies = []
        
        historical_metrics = {}
        for job in past_jobs:
            for res in job.results:
                m_name = res.metric_name
                if m_name == "row_count" or m_name.startswith("null_count_") or "freshness" in m_name:
                    try:
                        val = float(res.source_value) if res.source_value and res.source_value != "N/A" else None
                        if val is not None:
                            if m_name not in historical_metrics:
                                historical_metrics[m_name] = []
                            historical_metrics[m_name].append(val)
                    except ValueError:
                        pass
                        
        for m_name, current_val in current_metrics.items():
            try:
                curr_float = float(current_val)
            except (ValueError, TypeError):
                continue
                
            if m_name not in historical_metrics or len(historical_metrics[m_name]) < 3:
                continue
                
            history = historical_metrics[m_name]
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
                        "reason": f"Outlier detected: Value changed from absolute historical constant {mean} to {curr_float}."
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
                    "reason": f"Statistical anomaly: Value {curr_float} is {z_score:.1f} standard deviations away from the historical mean of {mean:.1f}."
                })
                
        return anomalies
