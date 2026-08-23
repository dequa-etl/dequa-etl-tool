import sys
import os
import unittest
from fastapi.testclient import TestClient

# Setup Python paths
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))
sys.path.insert(0, os.path.dirname(__file__))

from app.main import app
from app.database import models
from app.database.session import SessionLocal

class TestPhase6Features(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.db = SessionLocal()
        
        # Ensure there is a test tenant with subscription_tier "free"
        self.tenant = self.db.query(models.Tenant).filter(models.Tenant.name == "Phase 6 Test Tenant").first()
        if not self.tenant:
            self.tenant = models.Tenant(
                name="Phase 6 Test Tenant",
                subscription_tier="free"
            )
            self.db.add(self.tenant)
            self.db.commit()
            self.db.refresh(self.tenant)

    def tearDown(self):
        # Clean up any pipelines or connections created during testing
        if self.tenant:
            # delete pipelines
            self.db.query(models.Pipeline).filter(models.Pipeline.tenant_id == self.tenant.id).delete()
            # delete connections
            self.db.query(models.DataConnection).filter(models.DataConnection.tenant_id == self.tenant.id).delete()
            # delete tenant
            self.db.query(models.Tenant).filter(models.Tenant.id == self.tenant.id).delete()
            self.db.commit()
        self.db.close()

    def test_graphql_endpoint(self):
        print("Testing GraphQL endpoint...")
        # Check if POST /api/v1/graphql works
        query = """
        query {
          dashboardSummary(tenantId: %d) {
            totalPipelines
            totalConnections
            totalJobs
          }
        }
        """ % self.tenant.id
        
        response = self.client.post("/api/v1/graphql", json={"query": query})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("data", data)
        self.assertIn("dashboardSummary", data["data"])
        summary = data["data"]["dashboardSummary"]
        self.assertIn("totalPipelines", summary)
        self.assertIn("totalConnections", summary)
        print("  ✅ GraphQL endpoint successfully queried and verified")

    def test_pipeline_quota_enforcement(self):
        print("Testing Tiered Tenant Quota enforcement...")
        
        # 1. Create a dummy data connection to associate with pipelines
        conn = models.DataConnection(
            name="Quota Dummy Conn",
            db_type="postgresql",
            connection_details={"host": "localhost", "database": "dummy", "username": "user", "password": "pwd"},
            tenant_id=self.tenant.id
        )
        self.db.add(conn)
        self.db.commit()
        self.db.refresh(conn)

        # 2. Add pipelines up to the "free" limit (max 3)
        for i in range(3):
            pipe = models.Pipeline(
                name=f"Quota Pipe {i}",
                source_conn_id=conn.id,
                target_conn_id=conn.id,
                source_table="src",
                target_table="tgt",
                tenant_id=self.tenant.id
            )
            self.db.add(pipe)
        self.db.commit()

        # 3. Trying to add a 4th pipeline via the API should fail with 403 Forbidden
        from app.api import deps
        from fastapi import HTTPException
        
        # Since count is 3, and limit is 3, enforce_pipeline_quota should RAISE because 3 >= 3.
        with self.assertRaises(HTTPException) as ctx:
            deps.enforce_pipeline_quota(self.db, self.tenant.id)
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertIn("Pipeline limit reached", ctx.exception.detail)
        
        print("  ✅ Pipeline quota enforcement successfully verified")

    def test_connection_quota_enforcement(self):
        print("Testing Connection quota enforcement...")
        from app.api import deps
        from fastapi import HTTPException

        # Create connections up to the "free" limit (max 3)
        for i in range(3):
            conn = models.DataConnection(
                name=f"Quota Conn {i}",
                db_type="postgresql",
                connection_details={"host": "localhost"},
                tenant_id=self.tenant.id
            )
            self.db.add(conn)
        self.db.commit()

        # Check that enforcing connection quota raises 403
        with self.assertRaises(HTTPException) as ctx:
            deps.enforce_connection_quota(self.db, self.tenant.id)
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertIn("Connection limit reached", ctx.exception.detail)

        print("  ✅ Connection quota enforcement successfully verified")

    def test_markdown_to_html_code_blocks(self):
        print("Testing markdown_to_html code blocks...")
        from app.services.email_template_service import markdown_to_html

        md = """### AI-Suggested Fix Actions
Below are copyable SQL queries to execute on your database console:

```sql
SELECT src.*
FROM BRONZE_SALES src
LEFT JOIN GOLD_SALES_AGG tgt ON src.id = tgt.id
WHERE tgt.id IS NULL;
```

And some inline `code` and **bold** text.
"""
        html = markdown_to_html(md)
        self.assertIn("<h3", html)
        self.assertIn("AI-Suggested Fix Actions", html)
        self.assertIn("<pre", html)
        self.assertIn("<code>", html)
        self.assertIn("SELECT src.*", html)
        self.assertIn("FROM BRONZE_SALES src", html)
        self.assertNotIn("```", html)
        self.assertNotIn("`", html)
        self.assertIn("<strong", html)
        self.assertIn("<code style=", html)

        print("  ✅ markdown_to_html code blocks successfully verified")

if __name__ == "__main__":
    unittest.main()
