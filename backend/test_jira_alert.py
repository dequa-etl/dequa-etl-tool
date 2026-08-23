import sys
import os
import json
from datetime import datetime

# Adjust paths to make sure we can import app modules
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))
sys.path.insert(0, os.path.dirname(__file__))

from app.database.session import SessionLocal
from app.database import models
from app.services.alert_service import AlertService

def test_jira_alert_dispatch():
    print("Initializing DB session...")
    db = SessionLocal()
    pipeline = None
    job = None
    channel = None
    
    try:
        tenant = db.query(models.Tenant).first()
        if not tenant:
            print("❌ No tenant found in DB!")
            return
            
        # SQLite Bronze Source connection is ID 1
        conn = db.query(models.DataConnection).filter(models.DataConnection.id == 1).first()
        if not conn:
            print("❌ SQLite Bronze Source connection 1 not found in DB!")
            return

        # 1. Create a temporary pipeline
        print("Creating temporary pipeline...")
        pipeline = models.Pipeline(
            name="TEMP_JIRA_TEST_PIPELINE",
            description="Temporary pipeline for Jira alert dispatch tests",
            source_conn_id=1,
            target_conn_id=1,
            source_table="BRONZE_SALES",
            target_table="GOLD_SALES_AGG",
            key_columns=["id"],
            compare_columns=["amount"],
            tenant_id=tenant.id,
            is_deleted=False
        )
        db.add(pipeline)
        db.commit()
        db.refresh(pipeline)
        print(f"✅ Created pipeline ID: {pipeline.id}")

        # 2. Create a temporary failed validation job
        print("Creating temporary failed validation job...")
        job = models.ValidationJob(
            pipeline_id=pipeline.id,
            tenant_id=tenant.id,
            status="failed",
            started_at=datetime.utcnow(),
            completed_at=datetime.utcnow(),
            current_step="Validation complete",
            ai_root_cause_analysis="### Plain English Explanation\nThe row count between bronze and gold sales does not align.\n\n### AI-Suggested Fix Actions\nCheck for write collisions."
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        print(f"✅ Created failed job ID: {job.id}")

        # 3. Create a temporary Jira notification channel
        print("Creating temporary Jira notification channel...")
        channel = models.NotificationChannel(
            name="Temp Jira Integration",
            channel_type="jira",
            destination="http://mock-jira.atlassian.net",
            is_active=True,
            smtp_host="DEQUA", # project key
            smtp_username="admin@dequa.com",
            smtp_password="API_TOKEN",
            notify_on_severities=["error"],
            tenant_id=tenant.id
        )
        db.add(channel)
        db.commit()
        db.refresh(channel)
        print(f"✅ Created Jira channel ID: {channel.id}")

        # 4. Dispatch alert
        print("Dispatching failure alert...")
        AlertService.dispatch_pipeline_alert(job.id, db)
        
        # 5. Assert AlertFeed entries
        print("Verifying AlertFeed entry...")
        feed_entry = db.query(models.AlertFeed).filter(
            models.AlertFeed.job_id == job.id,
            models.AlertFeed.channel_type == "jira"
        ).first()
        
        assert feed_entry is not None, "Expected an AlertFeed entry for the Jira channel"
        assert feed_entry.severity == "error", f"Expected severity 'error', got {feed_entry.severity}"
        expected_ticket_key = f"DEQUA-{100 + job.id}"
        assert expected_ticket_key in feed_entry.message, f"Expected ticket key {expected_ticket_key} in message, got: {feed_entry.message}"
        
        print(f"✅ Captured AlertFeed entry: {feed_entry.message}")
        print("✅ Jira ticket auto-creation alert test passed successfully!")

    except Exception as e:
        print("\n❌ test_jira_alert_dispatch failed!")
        import traceback
        traceback.print_exc()
        raise e
    finally:
        # Clean up database
        print("\nCleaning up temp pipeline, job, channel, and alert records...")
        try:
            if job:
                db.query(models.AlertFeed).filter(models.AlertFeed.job_id == job.id).delete()
                db.delete(job)
            if channel:
                db.delete(channel)
            if pipeline:
                db.delete(pipeline)
            db.commit()
            print("✅ Database cleaned up.")
        except Exception as cleanup_err:
            print("Failed to clean up records:", cleanup_err)
            db.rollback()
        db.close()

if __name__ == '__main__':
    test_jira_alert_dispatch()
