import sys
import os
import unittest
from fastapi.testclient import TestClient

# Setup Python paths
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))
sys.path.insert(0, os.path.dirname(__file__))

from app.main import app
from app.database import models
from app.database.session import SessionLocal, engine
from app.api import deps

class TestBillingEndpoints(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        models.Base.metadata.create_all(bind=engine)

        # 1. Ensure test tenant exists
        self.tenant = self.db.query(models.Tenant).filter(models.Tenant.name == "Billing Test Tenant").first()
        if not self.tenant:
            self.tenant = models.Tenant(
                name="Billing Test Tenant",
                subscription_tier="free"
            )
            self.db.add(self.tenant)
            self.db.commit()
            self.db.refresh(self.tenant)
        self.tenant_id = self.tenant.id

        # 2. Ensure test user exists
        self.user = self.db.query(models.User).filter(models.User.email == "billing_test_admin@dequa.com").first()
        if not self.user:
            self.user = models.User(
                email="billing_test_admin@dequa.com",
                role="TENANT_ADMIN",
                tenant_id=self.tenant_id,
                is_active=True,
                hashed_password="mock"
            )
            self.db.add(self.user)
            self.db.commit()
            self.db.refresh(self.user)

        # Override dependency
        app.dependency_overrides[deps.get_current_active_user] = lambda: self.user
        self.client = TestClient(app)

    def tearDown(self):
        # Clear override
        app.dependency_overrides.clear()
        
        # Clean up
        if hasattr(self, 'tenant_id'):
            self.db.query(models.User).filter(models.User.tenant_id == self.tenant_id).delete()
            self.db.query(models.SupportTicket).filter(models.SupportTicket.tenant_id == self.tenant_id).delete()
            self.db.query(models.FeedbackRequest).filter(models.FeedbackRequest.tenant_id == self.tenant_id).delete()
            self.db.query(models.PipelineAuditLog).filter(models.PipelineAuditLog.tenant_id == self.tenant_id).delete()
            self.db.query(models.Tenant).filter(models.Tenant.id == self.tenant_id).delete()
            self.db.commit()
        self.db.close()

    def test_billing_status_endpoint(self):
        print("Testing GET /api/v1/billing/status...")
        response = self.client.get("/api/v1/billing/status")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["subscription_tier"], "free")
        self.assertEqual(data["status"], "active")
        self.assertIn("metrics", data)
        self.assertEqual(len(data["metrics"]), 4)  # Pipelines, Connections, Team Members, Daily Runs
        print("  ✅ GET /api/v1/billing/status successful")

    def test_billing_checkout_endpoint(self):
        print("Testing POST /api/v1/billing/checkout...")
        payload = {"tier": "pro", "billing_cycle": "annual"}
        response = self.client.post("/api/v1/billing/checkout", json=payload)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["success"])
        self.assertIn("session_url", data)

        # Check tenant tier updated in DB
        self.db.refresh(self.tenant)
        self.assertEqual(self.tenant.subscription_tier, "pro")
        self.assertEqual(self.tenant.stripe_status, "active")
        print("  ✅ POST /api/v1/billing/checkout successful")

    def test_billing_invoices_endpoint(self):
        print("Testing GET /api/v1/billing/invoices...")
        # Free tier shouldn't show invoices
        self.tenant.subscription_tier = "free"
        self.db.commit()
        response = self.client.get("/api/v1/billing/invoices")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

        # Upgrade and check invoices
        self.tenant.subscription_tier = "pro"
        self.tenant.stripe_price_id = "price_pro_annual"
        self.db.commit()

        response = self.client.get("/api/v1/billing/invoices")
        self.assertEqual(response.status_code, 200)
        invoices = response.json()
        self.assertGreater(len(invoices), 0)
        self.assertEqual(invoices[0]["tier"], "Pro")
        print("  ✅ GET /api/v1/billing/invoices successful")

    def test_setup_status_exposes_deployment_mode(self):
        print("Testing GET /api/v1/setup/status for deployment_mode...")
        response = self.client.get("/api/v1/setup/status")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("deployment_mode", data)
        self.assertEqual(data["deployment_mode"], "on-premise")
        print("  ✅ GET /api/v1/setup/status for deployment_mode successful")

    def test_support_tickets_endpoints(self):
        print("Testing support tickets APIs...")
        # 1. Create a ticket
        payload = {
            "subject": "Introspection Connection Mismatch",
            "severity": "high",
            "description": "Introspection fails on custom schemas when using standard port overrides.",
            "diagnostics": {"userAgent": "Mozilla", "timeZone": "UTC"}
        }
        response = self.client.post("/api/v1/support/tickets", json=payload)
        self.assertEqual(response.status_code, 200)
        ticket = response.json()
        self.assertEqual(ticket["subject"], "Introspection Connection Mismatch")
        self.assertEqual(ticket["severity"], "high")
        self.assertEqual(ticket["status"], "Open")

        # Verify ticket was stored in database
        db_ticket = self.db.query(models.SupportTicket).filter(models.SupportTicket.id == ticket["id"]).first()
        self.assertIsNotNone(db_ticket)
        self.assertEqual(db_ticket.subject, "Introspection Connection Mismatch")

        # 2. Get tickets
        response = self.client.get("/api/v1/support/tickets")
        self.assertEqual(response.status_code, 200)
        tickets = response.json()
        self.assertGreater(len(tickets), 0)
        self.assertEqual(tickets[0]["subject"], "Introspection Connection Mismatch")
        print("  ✅ Support ticketing endpoints verified successfully")

    def test_feedback_endpoints(self):
        print("Testing feedback & voting APIs...")
        # 1. Get features (may be empty on clean CI DB without dev seed data)
        response = self.client.get("/api/v1/feedback/features")
        self.assertEqual(response.status_code, 200)
        features = response.json()
        self.assertIsInstance(features, list)

        # 2. Ensure at least one feature exists, then vote for it
        if not features:
            seed_resp = self.client.post("/api/v1/feedback/features", json={
                "title": "Kubernetes Spark Executor Clustering",
                "description": "Seeded test feature for voting verification.",
                "category": "performance"
            })
            self.assertEqual(seed_resp.status_code, 200)
            features = [seed_resp.json()]
        feature_id = features[0]["id"]
        initial_votes = features[0]["votes"]
        response = self.client.post(f"/api/v1/feedback/features/{feature_id}/vote")
        self.assertEqual(response.status_code, 200)
        updated = response.json()
        self.assertEqual(updated["votes"], initial_votes + 1)

        # 3. Create a feature
        payload = {
            "title": "Alembic DB migrations dashboard",
            "description": "Show list of database schema migrations and run alembic upgrade directly from settings.",
            "category": "security"
        }
        response = self.client.post("/api/v1/feedback/features", json=payload)
        self.assertEqual(response.status_code, 200)
        custom_feat = response.json()
        self.assertEqual(custom_feat["title"], "Alembic DB migrations dashboard")
        self.assertEqual(custom_feat["votes"], 1)

        # Verify total count increased by 1 after creating custom feature
        response = self.client.get("/api/v1/feedback/features")
        self.assertEqual(len(response.json()), len(features) + 1)
        print("  ✅ Feedback & voting endpoints verified successfully")

    def test_signup_and_email_verification(self):
        print("Testing signup & email verification...")
        payload = {
            "email": "new_admin@acme.com",
            "password": "SecurePassword123!",
            "company_name": "Acme Industrial"
        }
        
        from app.core.config import settings as app_settings
        orig_verify = app_settings.REQUIRE_EMAIL_VERIFICATION
        app_settings.REQUIRE_EMAIL_VERIFICATION = True
        
        try:
            response = self.client.post("/api/v1/auth/signup", json=payload)
            self.assertEqual(response.status_code, 202)
            data = response.json()
            
            # Simulate admin approval and email verification token generation
            user = self.db.query(models.User).filter(models.User.email == "new_admin@acme.com").first()
            self.assertIsNotNone(user)
            user.is_active = True
            user.email_verified = False
            user.email_verification_token = "mock_verification_token_12345"
            self.db.commit()
            
            login_payload = {
                "username": "new_admin@acme.com",
                "password": "SecurePassword123!"
            }
            app.dependency_overrides.clear()
            
            response = self.client.post("/api/v1/auth/login", data=login_payload)
            self.assertEqual(response.status_code, 401)
            self.assertIn("not been verified", response.json()["detail"])
            
            verify_payload = {"token": "mock_verification_token_12345"}
            response = self.client.post("/api/v1/auth/verify-email", json=verify_payload)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["status"], "success")
            
            response = self.client.post("/api/v1/auth/login", data=login_payload)
            self.assertEqual(response.status_code, 200)
            self.assertIn("access_token", response.json())
            print("  ✅ Signup & email verification verification successful")
            
        finally:
            app_settings.REQUIRE_EMAIL_VERIFICATION = orig_verify
            new_user = self.db.query(models.User).filter(models.User.email == "new_admin@acme.com").first()
            if new_user:
                tenant_id = new_user.tenant_id
                self.db.query(models.User).filter(models.User.tenant_id == tenant_id).delete()
                self.db.query(models.Tenant).filter(models.Tenant.id == tenant_id).delete()
                self.db.commit()

    def test_prometheus_metrics(self):
        print("Testing prometheus metrics endpoint...")
        response = self.client.get("/metrics")
        self.assertEqual(response.status_code, 200)
        self.assertIn("text/plain", response.headers["content-type"])
        
        content = response.text
        self.assertIn("dequa_cpu_usage_percent", content)
        self.assertIn("dequa_memory_rss_bytes", content)
        self.assertIn("dequa_memory_vms_bytes", content)
        self.assertIn("dequa_active_threads_count", content)
        print("  ✅ Prometheus metrics endpoint verified successfully")

    def test_public_healthz_readyz(self):
        print("Testing public /healthz and /readyz endpoints...")
        response = self.client.get("/healthz")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "healthy")
        
        response = self.client.get("/readyz")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ready")
        print("  ✅ Public health and readiness endpoints verified successfully")

if __name__ == "__main__":
    unittest.main()
