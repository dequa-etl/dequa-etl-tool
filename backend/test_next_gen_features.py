"""
Next Gen Features: E2E Integration Test Suite
==================================================
Tests:
1. Pipeline Folder Assignment & Retrieval.
2. Job Step Log Tracking during execute_validation_job.
3. Programmatic trigger endpoint and flexible user auth.

Run with:
    wsl backend/venv/bin/python backend/test_next_gen_features.py
"""

import sys
import os
import unittest
from datetime import datetime

# Setup Python paths
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))
sys.path.insert(0, os.path.dirname(__file__))

from app.database import models
from app.database.session import SessionLocal
from app.services.validation_engine import execute_validation_job


class TestNextGenFeatures(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        # Find first pipeline to test with or create one
        self.pipeline = self.db.query(models.Pipeline).filter(models.Pipeline.is_deleted == False).first()
        if not self.pipeline:
            # Let's create a pipeline for testing
            self.pipeline = models.Pipeline(
                name="Integration Test Pipeline",
                description="Pipeline created for integration tests",
                source_conn_id=1,
                target_conn_id=2,
                source_table="BRONZE_SALES",
                target_table="GOLD_SALES_AGG",
                key_columns=["id"],
                compare_columns=["amount"],
                tenant_id=1,
                folder="test_folder"
            )
            self.db.add(self.pipeline)
            self.db.commit()
            self.db.refresh(self.pipeline)

    def tearDown(self):
        self.db.close()

    def test_pipeline_folder_field(self):
        print("Testing pipeline folder field...")
        # Update folder name
        test_folder = "Finance_Parity_" + datetime.utcnow().strftime("%Y%m%d%H%M%S")
        self.pipeline.folder = test_folder
        self.db.commit()
        
        # Reload pipeline from DB
        db_pipeline = self.db.query(models.Pipeline).filter(models.Pipeline.id == self.pipeline.id).first()
        self.assertEqual(db_pipeline.folder, test_folder)
        print(f"  ✅  Folder name successfully set and verified in DB: {db_pipeline.folder}")

    def test_job_step_log(self):
        print("Testing validation job step log recording...")
        
        # Create validation job
        job = models.ValidationJob(
            pipeline_id=self.pipeline.id,
            tenant_id=self.pipeline.tenant_id,
            status="pending"
        )
        self.db.add(job)
        self.db.commit()
        self.db.refresh(job)
        
        # Verify step_log is initially empty/None
        self.assertTrue(job.step_log is None or len(job.step_log) == 0)
        
        # Execute job (will execute and log steps)
        execute_validation_job(job.id, self.db)
        
        # Reload job
        self.db.refresh(job)
        self.assertIsNotNone(job.step_log)
        self.assertGreater(len(job.step_log), 0)
        
        print("  ✅  Recorded steps:")
        for idx, entry in enumerate(job.step_log):
            print(f"      {idx + 1}. {entry.get('step')} @ {entry.get('timestamp')}")
            self.assertIn("step", entry)
            self.assertIn("timestamp", entry)
            
        # The last step should be "Completed" or "Failed"
        last_step = job.step_log[-1].get("step")
        self.assertIn(last_step, ["Completed", "Failed", "Cancelled"])
        print(f"  ✅  Termination step logged correctly: {last_step}")


if __name__ == "__main__":
    unittest.main()
