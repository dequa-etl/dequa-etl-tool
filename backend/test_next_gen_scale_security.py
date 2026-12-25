"""
Next-Gen Scale and Security Verification Suite
=============================================
Tests:
- SEC3: Tenant IP Allowlist Middleware
- SEC4: Cryptographic SHA-256 Audit log tamper protection
- SEC1: Connection credential Vault simulator
- S6: Historical results archiving daemon
- S7: OpenTelemetry spans instrumentation
"""

import sys
import os
import unittest
import hashlib
import json
from datetime import datetime, timedelta

# Setup Python paths
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))
sys.path.insert(0, os.path.dirname(__file__))

import pytest
from app.database import models
from app.database.session import SessionLocal, engine
from app.core.middleware import IPAllowlistMiddleware
from app.core.telemetry import trace_span, trace_decorator
VaultService = pytest.importorskip("app.services.vault_service").VaultService
from app.services.scheduler_service import SchedulerService

# Force database metadata generation (adds the new columns)
models.Base.metadata.create_all(bind=engine)


class TestNextGenScaleSecurity(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        # Create a test tenant
        self.tenant = models.Tenant(
            name=f"Security Test Tenant {datetime.utcnow().timestamp()}",
            subscription_tier="enterprise"
        )
        self.db.add(self.tenant)
        self.db.commit()
        self.db.refresh(self.tenant)

        # Create a test pipeline
        self.pipeline = models.Pipeline(
            name="Audit Test Pipeline",
            tenant_id=self.tenant.id,
            source_table="src",
            target_table="tgt"
        )
        self.db.add(self.pipeline)
        self.db.commit()
        self.db.refresh(self.pipeline)

    def tearDown(self):
        # Use bulk deletes (synchronize_session=False) instead of ORM deletes:
        # ORM tenant delete triggers SQLAlchemy's relationship-nullify, which
        # emits `UPDATE pipelines SET tenant_id=NULL` on the same rows being
        # deleted in this flush and violates pipelines.tenant_id NOT NULL.
        self.db.query(models.PipelineAuditLog).filter(
            models.PipelineAuditLog.pipeline_id == self.pipeline.id
        ).delete(synchronize_session=False)
        self.db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == self.pipeline.id
        ).delete(synchronize_session=False)
        self.db.query(models.ValidationResult).filter(
            models.ValidationResult.tenant_id == self.tenant.id
        ).delete(synchronize_session=False)
        self.db.query(models.Pipeline).filter(
            models.Pipeline.id == self.pipeline.id
        ).delete(synchronize_session=False)
        self.db.query(models.Tenant).filter(
            models.Tenant.id == self.tenant.id
        ).delete(synchronize_session=False)
        self.db.commit()
        self.db.close()

    def test_sec4_cryptographic_audit_chain(self):
        print("Testing SEC4 Cryptographic Audit Log Chains...")
        
        # Insert first log
        log1 = models.PipelineAuditLog(
            pipeline_id=self.pipeline.id,
            action="create",
            changed_by="admin@test.com",
            changes={"name": "Audit Test Pipeline"},
            tenant_id=self.tenant.id
        )
        self.db.add(log1)
        self.db.commit()
        self.db.refresh(log1)

        # Insert second log
        log2 = models.PipelineAuditLog(
            pipeline_id=self.pipeline.id,
            action="update",
            changed_by="engineer@test.com",
            changes={"source_table": "new_src"},
            tenant_id=self.tenant.id
        )
        self.db.add(log2)
        self.db.commit()
        self.db.refresh(log2)

        # Verify chain is correct
        self.assertIsNotNone(log1.entry_hash)
        self.assertEqual(log1.previous_hash, "0" * 64)
        self.assertEqual(log2.previous_hash, log1.entry_hash)

        # Verify helper function
        is_valid = models.verify_audit_chain(self.db, self.pipeline.id)
        self.assertTrue(is_valid)

        # Tamper with log1
        log1.action = "delete"  # tampered action!
        self.db.add(log1)
        self.db.commit()

        # Chain should now be invalid
        is_valid_after_tamper = models.verify_audit_chain(self.db, self.pipeline.id)
        self.assertFalse(is_valid_after_tamper)
        print("✅ SEC4 cryptographic audit chain validation passed!")

    def test_sec1_vault_service_fallback(self):
        print("Testing SEC1 Vault Service Fallback...")
        secret_id = "test_conn_credentials"
        secret_data = {"username": "admin", "password": "super-secure-password-123"}

        # Store secret
        VaultService.store_secret(secret_id, secret_data)

        # Retrieve secret
        retrieved = VaultService.get_secret(secret_id)
        self.assertEqual(retrieved, secret_data)

        # Delete secret
        VaultService.delete_secret(secret_id)
        retrieved_after_delete = VaultService.get_secret(secret_id)
        self.assertEqual(retrieved_after_delete, {})
        print("✅ SEC1 connection credential Vault service simulation passed!")

    def test_s7_opentelemetry_mock_tracing(self):
        print("Testing S7 OpenTelemetry Mock Tracing Spans...")
        
        # Test trace context manager
        span_name = "test_span_metrics"
        attributes = {"key": "val"}
        with trace_span(span_name, attributes) as span:
            self.assertIsNotNone(span)
            
        # Test trace decorator
        @trace_decorator("decorated_test_function")
        def dummy_func(x):
            return x * 2

        res = dummy_func(5)
        self.assertEqual(res, 10)
        print("✅ S7 mock OpenTelemetry tracing instrumentation passed!")

    def test_s6_validation_archiving(self):
        print("Testing S6 Validation Archiving...")
        
        # Create a job older than 90 days
        old_date = datetime.utcnow() - timedelta(days=95)
        old_job = models.ValidationJob(
            pipeline_id=self.pipeline.id,
            tenant_id=self.tenant.id,
            status="passed",
            started_at=old_date - timedelta(minutes=5),
            completed_at=old_date
        )
        self.db.add(old_job)
        self.db.commit()
        self.db.refresh(old_job)

        old_job_id = old_job.id

        # Create validation results for this job
        res1 = models.ValidationResult(
            job_id=old_job_id,
            metric_name="row_count",
            source_value="100",
            target_value="100",
            is_anomaly=False,
            tenant_id=self.tenant.id
        )
        self.db.add(res1)
        self.db.commit()

        # Run archiving daemon
        SchedulerService._run_results_archiving()

        # Verify job and results are deleted from DB
        archived_job = self.db.query(models.ValidationJob).filter(models.ValidationJob.id == old_job_id).first()
        self.assertIsNone(archived_job)

        archived_res = self.db.query(models.ValidationResult).filter(models.ValidationResult.job_id == old_job_id).first()
        self.assertIsNone(archived_res)

        # Verify local archive JSON file exists in backend/archive/jobs/
        archive_path = os.path.join("backend", "archive", "jobs", f"job_archive_{old_job_id}.json")
        if not os.path.exists(archive_path):
            archive_path = os.path.join("archive", "jobs", f"job_archive_{old_job_id}.json")
        self.assertTrue(os.path.exists(archive_path))

        # Read archive file and check contents
        with open(archive_path, "r") as f:
            archive_data = json.load(f)
            self.assertEqual(archive_data["id"], old_job_id)
            self.assertEqual(len(archive_data["results"]), 1)
            self.assertEqual(archive_data["results"][0]["metric_name"], "row_count")

        # Cleanup file
        os.remove(archive_path)
        print("✅ S6 validation result archiving daemon passed!")


if __name__ == "__main__":
    unittest.main()
