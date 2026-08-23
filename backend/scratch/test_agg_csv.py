import os
import sys

# Set PYTHONPATH so we can import app modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.database.session import SessionLocal
from app.database import models
from app.services.validation_engine import execute_validation_job

def run_test():
    print("==========================================================")
    print("🧪 Running CSV Aggregation Validation Job E2E Test 🧪")
    print("==========================================================")

    db = SessionLocal()
    try:
        # 1. Ensure Tenant exists
        tenant = db.query(models.Tenant).first()
        if not tenant:
            print("❌ No tenant found.")
            return
        
        # 2. Create Source File Connection if not exists
        src_conn = db.query(models.DataConnection).filter(
            models.DataConnection.name == "CSV Source Folder",
            models.DataConnection.tenant_id == tenant.id
        ).first()
        if not src_conn:
            src_conn = models.DataConnection(
                name="CSV Source Folder",
                db_type="file",
                connection_details={"folder_path": "test_files"},
                tenant_id=tenant.id
            )
            db.add(src_conn)
            db.commit()
            db.refresh(src_conn)
            print(f"Created source file connection ID: {src_conn.id}")
        else:
            print(f"Using source file connection ID: {src_conn.id}")

        # 3. Create Target File Connection if not exists
        tgt_conn = db.query(models.DataConnection).filter(
            models.DataConnection.name == "CSV Target Folder",
            models.DataConnection.tenant_id == tenant.id
        ).first()
        if not tgt_conn:
            tgt_conn = models.DataConnection(
                name="CSV Target Folder",
                db_type="file",
                connection_details={"folder_path": "test_files"},
                tenant_id=tenant.id
            )
            db.add(tgt_conn)
            db.commit()
            db.refresh(tgt_conn)
            print(f"Created target file connection ID: {tgt_conn.id}")
        else:
            print(f"Using target file connection ID: {tgt_conn.id}")

        # 4. Create or Update Pipeline with Shape-3 Aggregation Mappings
        pipeline = db.query(models.Pipeline).filter(
            models.Pipeline.name == "CSV Sum Aggregation Pipeline",
            models.Pipeline.tenant_id == tenant.id
        ).first()
        
        compare_cols = [
            {
                "sources": ["Amount_1", "Amount_2", "Amount_3"],
                "target": "Amount",
                "formula": "SUM"
            }
        ]

        if not pipeline:
            pipeline = models.Pipeline(
                name="CSV Sum Aggregation Pipeline",
                description="Verify that Amount_1 + Amount_2 + Amount_3 equals target Amount",
                source_conn_id=src_conn.id,
                target_conn_id=tgt_conn.id,
                source_table="test-1_agg.csv",
                target_table="test-2_agg.csv",
                key_columns=["ID"],
                compare_columns=compare_cols,
                tenant_id=tenant.id
            )
            db.add(pipeline)
            db.commit()
            db.refresh(pipeline)
            print(f"Created pipeline ID: {pipeline.id}")
        else:
            pipeline.source_conn_id = src_conn.id
            pipeline.target_conn_id = tgt_conn.id
            pipeline.source_table = "test-1_agg.csv"
            pipeline.target_table = "test-2_agg.csv"
            pipeline.key_columns = ["ID"]
            pipeline.compare_columns = compare_cols
            db.commit()
            db.refresh(pipeline)
            print(f"Updated pipeline ID: {pipeline.id}")

        # 5. Create a Validation Job
        job = models.ValidationJob(
            pipeline_id=pipeline.id,
            status="pending",
            tenant_id=tenant.id
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        print(f"Created validation job ID: {job.id}")

        # 6. Execute Job
        print("\n🚀 Executing validation job...")
        execute_validation_job(job.id, db)
        
        # 7. Refresh and Print Results
        db.refresh(job)
        print("\n=================== JOB EXECUTION RESULTS ===================")
        print(f"Job Status: {job.status}")
        print(f"Progress: {job.progress_percent}% - {job.current_step}")
        print("\n--- Results Metrics ---")
        for r in job.results:
            print(f"Metric: {r.metric_name} | Source: {r.source_value} | Target: {r.target_value} | Anomaly: {r.is_anomaly}")
        
        print("\n--- Mismatch Samples ---")
        for sample in job.mismatch_samples or []:
            print(f"Key: {sample.get('key')} | Column: {sample.get('column')} | Source Sum: {sample.get('source_value')} | Target: {sample.get('target_value')} | Type: {sample.get('type')}")
        
        print("\n--- AI Root Cause Analysis ---")
        print(job.ai_root_cause_analysis)
        print("=============================================================")

    except Exception as e:
        print(f"\n❌ Test failed with exception: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    run_test()
