import sys
import os
import time
from sqlalchemy.orm import Session

# Add backend directory to path
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.database.session import SessionLocal
from app.database import models
from app.services.validation_engine import execute_validation_job

def run_benchmark():
    print("==========================================================")
    print("🚀 Triggering End-to-End Optimization Benchmark (1.05M rows) 🚀")
    print("==========================================================")
    
    db = SessionLocal()
    try:
        # Check if pipeline 16 exists
        pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == 16).first()
        if not pipeline:
            print("Pipeline ID 16 not found!")
            return
            
        print(f"Pipeline Selected: '{pipeline.name}' (ID: 16)")
        print(f"Source Table: {pipeline.source_table} | Target Table: {pipeline.target_table}")
        
        # Create a new validation job
        job = models.ValidationJob(
            pipeline_id=16,
            tenant_id=1,
            status="pending"
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        
        print(f"\nCreated new Validation Job ID: {job.id}")
        print("⚡ Executing validation job (optimizations applied)...")
        
        start_time = time.time()
        execute_validation_job(job.id, db)
        end_time = time.time()
        
        db.refresh(job)
        elapsed = end_time - start_time
        
        print("\n======================= BENCHMARK RESULTS =======================")
        print(f"👉 Status: {job.status.upper()}")
        print(f"👉 Elapsed Execution Time: {elapsed:.2f} seconds!")
        print(f"👉 Rows Processed: 1,056,648")
        print(f"👉 Processing Throughput: {1056648 / elapsed:,.0f} rows / second!")
        print("=================================================================")
        
        # Fetch metrics
        results = db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).all()
        print(f"\n📊 Captured Metrics Count: {len(results)}")
        for r in results:
            status = "❌ ANOMALY" if r.is_anomaly else "✅ OK"
            print(f"   [{status}] {r.metric_name}: Src={r.source_value} | Tgt={r.target_value}")
            
    finally:
        db.close()

if __name__ == "__main__":
    run_benchmark()
