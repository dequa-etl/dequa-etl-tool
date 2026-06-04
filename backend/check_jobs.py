from app.database.session import SessionLocal
from app.database import models

db = SessionLocal()
jobs = db.query(models.ValidationJob).order_by(models.ValidationJob.id.desc()).limit(5).all()
for j in jobs:
    print(f"Job #{j.id}: status={j.status}, started_at={j.started_at}, completed_at={j.completed_at}")
db.close()
