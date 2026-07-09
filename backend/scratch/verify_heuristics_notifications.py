import os
import sys

# Self-heal schema patches for the database files
db_paths = ["backend/etl_saas.db", "etl_saas.db", "etl_saas.db"]
for path in db_paths:
    if os.path.exists(path):
        import sqlite3
        conn = sqlite3.connect(path)
        cursor = conn.cursor()
        try:
            cursor.execute("ALTER TABLE alert_feeds ADD COLUMN recipient_email VARCHAR;")
            conn.commit()
            print(f"Applied recipient_email patch to database at {path}")
        except sqlite3.OperationalError as e:
            # Column already exists or table doesn't exist
            print(f"Database patch info for {path}: {e}")
        conn.close()

# Set PYTHONPATH so we can import app modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.database.session import SessionLocal
from app.database import models
from app.api.v1.endpoints.ai import chat_with_assistant, ChatRequest
from app.api.v1.endpoints.notifications import clear_read_feeds, get_tenant_alert_feeds
from app.api.v1.endpoints.incidents import comment_mention_endpoint, CommentMentionRequest
from fastapi import HTTPException
from unittest.mock import patch

def run_tests():
    print("=================================================================")
    print("🧪 Testing Heuristic Early-Routing & Notifications Restructuring 🧪")
    print("=================================================================")

    db = SessionLocal()
    try:
        # ----------------------------------------------------
        # 1. Test Heuristic Early-Routing
        # ----------------------------------------------------
        print("\n🤖 1. Testing Heuristic Early-Routing Chat responses...")
        
        # Test a greeting query
        req_greeting = ChatRequest(query="who are you", provider="gemini")
        res_greeting = chat_with_assistant(req_greeting, db, current_user=models.User(tenant_id=1, email="admin@dequa.com"))
        
        print(f"   Query: 'who are you'")
        print(f"   Response: '{res_greeting['text'][:100]}...'")
        print(f"   Estimated Cost: ${res_greeting['token_usage']['estimated_cost']}")
        
        assert "Dequa" in res_greeting['text'] or "assistant" in res_greeting['text'] or "generate" in res_greeting['text']
        assert res_greeting['token_usage']['estimated_cost'] == 0.0, "Expected cost to be 0 for heuristic routing"

        # Test an ETL definition query
        req_etl = ChatRequest(query="what is etl", provider="openai")
        res_etl = chat_with_assistant(req_etl, db, current_user=models.User(tenant_id=1, email="admin@dequa.com"))
        
        print(f"   Query: 'what is etl'")
        print(f"   Response: '{res_etl['text'][:100]}...'")
        print(f"   Estimated Cost: ${res_etl['token_usage']['estimated_cost']}")
        
        assert "Extract" in res_etl['text']
        assert res_etl['token_usage']['estimated_cost'] == 0.0, "Expected cost to be 0 for heuristic routing"

        print("✅ Heuristic early routing works with zero cost!")

        # ----------------------------------------------------
        # 2. Test Notifications Mentions Filtering
        # ----------------------------------------------------
        print("\n🔔 2. Testing Mention and Assignment Alert Filtering...")
        
        # Ensure a tenant exists
        tenant = db.query(models.Tenant).first()
        if not tenant:
            print("❌ No tenant found in the database. Please seed the database first.")
            return

        # Ensure a pipeline exists
        pipeline = db.query(models.Pipeline).filter(models.Pipeline.tenant_id == tenant.id).first()
        if not pipeline:
            print("Creating a mock pipeline...")
            conn = db.query(models.DataConnection).filter(models.DataConnection.tenant_id == tenant.id).first()
            if not conn:
                conn = models.DataConnection(
                    name="Mock Conn",
                    db_type="sqlite",
                    connection_details={"host": "localhost", "database": "etl_saas.db"},
                    tenant_id=tenant.id
                )
                db.add(conn)
                db.commit()
                db.refresh(conn)
            pipeline = models.Pipeline(
                name="Mock Pipeline",
                source_connection_id=conn.id,
                target_connection_id=conn.id,
                source_table="tenants",
                target_table="tenants",
                key_columns=["id"],
                compare_columns=[{"source": "name", "target": "name", "operator": "equals"}],
                tenant_id=tenant.id
            )
            db.add(pipeline)
            db.commit()
            db.refresh(pipeline)

        # Get or create an incident
        incident = db.query(models.Incident).filter(models.Incident.tenant_id == tenant.id).first()
        if not incident:
            print("Creating a mock incident...")
            incident = models.Incident(
                title="Mock Incident",
                description="Mock Incident Description",
                severity="critical",
                status="triggered",
                pipeline_id=pipeline.id,
                tenant_id=tenant.id
            )
            db.add(incident)
            db.commit()
            db.refresh(incident)

        # Mock three users:
        # - User A: Sender
        # - User B: mentioned@test.com
        # - User C: other@test.com
        sender_user = models.User(tenant_id=tenant.id, email="sender@test.com", role=models.RoleEnum.TENANT_ADMIN)
        mentioned_user = models.User(tenant_id=tenant.id, email="mentioned@test.com", role=models.RoleEnum.VIEWER)
        other_user = models.User(tenant_id=tenant.id, email="other@test.com", role=models.RoleEnum.VIEWER)

        # Trigger comment mention
        mention_req = CommentMentionRequest(
            mentioned_emails=["mentioned@test.com"],
            commenter="Sender User",
            comment_text="Please look into this @mentioned@test.com"
        )
        
        # Mock SMTP check and send methods in app.services.alert_service to allow alert_feeds creation in DB
        with patch("app.services.alert_service._validate_smtp", return_value=None), \
             patch("app.services.alert_service._send_smtp_email", return_value=None):
            comment_mention_endpoint(incident.id, mention_req, db, sender_user)

        # Query the alert feeds for mentioned_user
        print("   Fetching alerts for mentioned_user (mentioned@test.com)...")
        res_mentioned = get_tenant_alert_feeds(tenant.id, skip=0, limit=10, db=db, current_user=mentioned_user)
        mentioned_alerts = [a for a in res_mentioned["items"] if "@mention notification" in a.message]
        print(f"   Found {len(mentioned_alerts)} mention alerts for mentioned_user")
        assert len(mentioned_alerts) > 0, "Mentioned user should see the alert"
        
        # Query the alert feeds for other_user
        print("   Fetching alerts for other_user (other@test.com)...")
        res_other = get_tenant_alert_feeds(tenant.id, skip=0, limit=10, db=db, current_user=other_user)
        other_alerts = [a for a in res_other["items"] if "@mention notification" in a.message]
        print(f"   Found {len(other_alerts)} mention alerts for other_user")
        assert len(other_alerts) == 0, "Other user should NOT see the mention alert"

        print("✅ Alerts correctly filtered by recipient_email!")

        # ----------------------------------------------------
        # 3. Test Clear Read Feeds
        # ----------------------------------------------------
        print("\n🗑️ 3. Testing Clear Read Feeds...")
        
        # Mark the alert as read
        alert_item = db.query(models.AlertFeed).filter(
            models.AlertFeed.recipient_email == "mentioned@test.com"
        ).first()
        assert alert_item is not None
        alert_item.is_read = True
        db.commit()
        
        alert_id = alert_item.id

        # Clear read feeds for mentioned_user
        clear_read_feeds(tenant.id, db=db, current_user=mentioned_user)

        # Check that the alert is deleted
        cleared_alert = db.query(models.AlertFeed).filter(
            models.AlertFeed.id == alert_id
        ).first()
        assert cleared_alert is None, "Read notification should have been deleted"
        print("✅ Clear Read notifications deletes read alerts successfully!")

        print("\n✨ ALL TESTS PASSED SUCCESSFULLY! ✨\n")

    except Exception as e:
        print(f"\n❌ Verification failed with exception: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        db.close()

if __name__ == "__main__":
    run_tests()
