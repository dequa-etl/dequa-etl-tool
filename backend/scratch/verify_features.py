import sys
import os
import time

# Set PYTHONPATH so we can import app modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.database.session import SessionLocal
from app.database import models
from app.services.validation_engine import execute_validation_job

def run_verification():
    db = SessionLocal()
    try:
        # Get or create a test pipeline
        pipeline = db.query(models.Pipeline).first()
        if not pipeline:
            print("No pipeline found in the database. Creating a mock pipeline...")
            # We need a connection first
            conn = db.query(models.DataConnection).first()
            if not conn:
                conn = models.DataConnection(
                    name="Mock SQLite Source",
                    db_type="sqlite",
                    connection_details={"host": "localhost", "database": "etl_saas.db"},
                    tenant_id=1
                )
                db.add(conn)
                db.commit()
                db.refresh(conn)
            
            pipeline = models.Pipeline(
                name="Verification Test Pipeline",
                description="Pipeline used for verifying progress tracking",
                source_connection_id=conn.id,
                target_connection_id=conn.id,
                source_table="tenants",
                target_table="tenants",
                key_columns=["id"],
                compare_columns=[{"source": "name", "target": "name", "operator": "equals"}],
                is_scheduled=False,
                tenant_id=1
            )
            db.add(pipeline)
            db.commit()
            db.refresh(pipeline)

        print(f"Using pipeline: {pipeline.name} (ID: {pipeline.id})")

        # Create a validation job in pending status
        job = models.ValidationJob(
            pipeline_id=pipeline.id,
            status="pending",
            tenant_id=1
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        print(f"Created validation job: ID={job.id}")

        # Start execution
        print("\n--- Triggering execute_validation_job ---")
        execute_validation_job(job.id, db)

        # Re-fetch from DB
        db.refresh(job)
        print("\n--- Execution Finished ---")
        print(f"Job Status: {job.status}")
        print(f"Estimated Duration: {job.estimated_duration_seconds} seconds")
        print(f"Progress Percent: {job.progress_percent}%")
        print(f"Last Step: {job.current_step}")
        
        # Verify the columns are set correctly
        assert job.progress_percent == 100, f"Expected progress_percent to be 100, got {job.progress_percent}"
        assert job.current_step == "Completed", f"Expected current_step to be 'Completed', got {job.current_step}"
        print("\n✅ Verification Successful: All Phase 1 database/engine progress fields populated correctly!")

    except Exception as e:
        print(f"\n❌ Verification Failed: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    run_verification()
