from app.database.session import SessionLocal
from app.database import models

db = SessionLocal()
jobs = db.query(models.ValidationJob).all()
print(f"Total jobs: {len(jobs)}")
for j in jobs:
    print(f"Job ID: {j.id}, Pipeline ID: {j.pipeline_id}, Status: {j.status}, Started At: {j.started_at} (type: {type(j.started_at)})")
