import sys
import json
from app.database.session import SessionLocal
from app.database import models
from app.services.validation_engine import execute_validation_job

def test_checksum_e2e():
    db = SessionLocal()
    try:
        print("Creating test pipeline with checksum mode enabled...")
        tenant = db.query(models.Tenant).first()
        if not tenant:
            print("❌ No tenant found in DB!")
            return
            
        # SQLite Bronze Source connection is ID 1
        conn = db.query(models.DataConnection).filter(models.DataConnection.id == 1).first()
        if not conn:
            print("❌ SQLite Bronze Source connection 1 not found in DB!")
            return

        # Create temporary pipeline
        pipeline = models.Pipeline(
            name="TEMP_CHECKSUM_TEST_PIPELINE",
            description="Temporary pipeline for checksum-based fast fail comparison E2E tests",
            source_conn_id=1,
            target_conn_id=1,
            source_table="BRONZE_SALES",
            target_table="GOLD_SALES_AGG",
            key_columns=["id"],
            compare_columns=["amount"],
            checksum_mode=True,
            tenant_id=tenant.id,
            is_deleted=False
        )
        db.add(pipeline)
        db.commit()
        db.refresh(pipeline)
        print(f"✅ Created temp pipeline ID: {pipeline.id}")

        # Create validation job
        job = models.ValidationJob(
            pipeline_id=pipeline.id,
            tenant_id=tenant.id,
            status="pending",
            current_step="Pending start"
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        print(f"✅ Created validation job ID: {job.id}")

        # Execute validation job
        print("Running execute_validation_job...")
        execute_validation_job(job.id, db)
        
        # Refresh and inspect job
        db.refresh(job)
        print("Job status after execution:", job.status.upper())
        print("AI Root Cause Analysis:", job.ai_root_cause_analysis)
        
        # Fetch metrics/results
        results = db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).all()
        print("\nCaptured Results:")
        for r in results:
            print(f"  - {r.metric_name}: Source={r.source_value} | Target={r.target_value} | Anomaly={r.is_anomaly}")
            
        print("\nMismatch Samples:")
        samples = job.mismatch_samples or []
        print(json.dumps(samples, indent=2))

        # Assertions
        assert job.status == "failed", f"Expected job status to be failed, got {job.status}"
        
        fingerprint_metric = next((r for r in results if r.metric_name == "hash_fingerprint_match"), None)
        assert fingerprint_metric is not None, "Expected hash_fingerprint_match metric to exist"
        assert fingerprint_metric.is_anomaly is True, "Expected fingerprint mismatch to trigger anomaly"
        
        # Verify value_mismatch_row_count is NOT in results (indicating we bypassed Tier 3 streaming)
        val_mismatch_metric = next((r for r in results if r.metric_name == "value_mismatch_row_count"), None)
        assert val_mismatch_metric is None, "Expected value_mismatch_row_count metric to be absent (bypassed streaming)"
        
        assert len(samples) == 1, f"Expected exactly 1 mismatch sample, got {len(samples)}"
        sample = samples[0]
        assert sample["key"] == "N/A"
        assert sample["column"] == "Table Checksum"
        assert sample["type"] == "Checksum Mismatch"
        
        print("\n✅ End-to-End Checksum Fast Fail comparison test passed successfully!")
        
    except Exception as e:
        print("\n❌ End-to-End test failed!")
        import traceback
        traceback.print_exc()
        raise e
    finally:
        # Clean up database
        print("\nCleaning up temp pipeline and job records...")
        try:
            db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).delete()
            db.delete(job)
            db.delete(pipeline)
            db.commit()
            print("✅ Database cleaned up.")
        except Exception as cleanup_err:
            print("Failed to clean up records:", cleanup_err)
            db.rollback()
        db.close()

if __name__ == '__main__':
    test_checksum_e2e()
