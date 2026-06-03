from app.database.session import SessionLocal
from app.database import models
from datetime import datetime, date

db = SessionLocal()
today = date(2026, 6, 2)

jobs = db.query(models.ValidationJob).filter(
    models.ValidationJob.status == "failed"
).all()

print(f"Failed jobs found: {len(jobs)}")
for j in jobs:
    # check if started today
    if j.started_at.date() == today:
        print(f"\n==========================================")
        print(f"🔴 Job ID: {j.id} | Pipeline ID: {j.pipeline_id}")
        print(f"Started At: {j.started_at} | Completed At: {j.completed_at}")
        print(f"AI Root Cause Analysis: {j.ai_root_cause_analysis}")
        print(f"Results Count: {len(j.results)}")
        for r in j.results:
            if r.is_anomaly:
                print(f"  - ANOMALY Metric: {r.metric_name} | Src: {r.source_value} | Tgt: {r.target_value}")
