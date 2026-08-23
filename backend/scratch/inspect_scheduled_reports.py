import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), ".."))

from app.database.session import SessionLocal
from app.database import models

db = SessionLocal()

reports = db.query(models.ScheduledReport).all()
print(f"Total scheduled reports found: {len(reports)}")
for r in reports:
    print(f"\n==========================================")
    print(f"Report ID: {r.id}")
    print(f"Name: {r.name}")
    print(f"Frequency: {r.frequency}")
    print(f"Recipients: {r.recipients}")
    print(f"Is Active: {r.is_active}")
    print(f"Include Failed Only: {r.include_failed_only}")
    print(f"Created At: {r.created_at}")
    print(f"Last Sent At: {r.last_sent_at}")
    print(f"Next Send At: {r.next_send_at}")

db.close()
