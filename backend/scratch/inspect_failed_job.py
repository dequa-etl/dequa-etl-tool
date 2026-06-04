from app.database.session import SessionLocal
from app.database import models

db = SessionLocal()

# Find the latest failed jobs
failed_jobs = db.query(models.ValidationJob).filter(models.ValidationJob.status == "failed").order_by(models.ValidationJob.id.desc()).limit(5).all()

print(f"Inspecting {len(failed_jobs)} latest failed jobs:")
for j in failed_jobs:
    print(f"\n==========================================")
    print(f"🔴 Job ID: {j.id} | Pipeline ID: {j.pipeline_id} | Status: {j.status}")
    print(f"Started At: {j.started_at} | Completed At: {j.completed_at}")
    print(f"AI Root Cause Analysis:\n{j.ai_root_cause_analysis}")
    print(f"Mismatch Samples: {j.mismatch_samples}")
    
    print("Results:")
    for r in j.results:
        print(f"  - Metric: {r.metric_name} | Source: {r.source_value} | Target: {r.target_value} | Is Anomaly: {r.is_anomaly}")
