import sys
import os
import time
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

# Set up paths so we can import app modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "app")))
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.database import models
from app.services.validation_engine import execute_validation_job

DATABASE_URL = "postgresql://postgres_user:postgres_pass@postgres:5432/etl_saas_db"

def setup_and_seed_data(engine):
    print("⏳ Setting up test tables in postgres (test.src_inc and test.tgt_inc)...")
    with engine.begin() as conn:
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS test;"))
        conn.execute(text("""
            DROP TABLE IF EXISTS test.src_inc CASCADE;
            DROP TABLE IF EXISTS test.tgt_inc CASCADE;
        """))
        conn.execute(text("""
            CREATE TABLE test.src_inc (
                id INT PRIMARY KEY,
                val VARCHAR(255),
                updated_at TIMESTAMP
            );
        """))
        conn.execute(text("""
            CREATE TABLE test.tgt_inc (
                id INT PRIMARY KEY,
                val VARCHAR(255),
                updated_at TIMESTAMP
            );
        """))
        
        # Seed baseline data
        # Row 1: Old row (timestamp <= watermark), values match. Should be ignored.
        conn.execute(text("INSERT INTO test.src_inc VALUES (1, 'old_match', '2026-06-01 10:00:00');"))
        conn.execute(text("INSERT INTO test.tgt_inc VALUES (1, 'old_match', '2026-06-01 10:00:00');"))
        
        # Row 2: New row (timestamp > watermark), values match. Should be processed (matched).
        conn.execute(text("INSERT INTO test.src_inc VALUES (2, 'new_match', '2026-06-02 10:00:00');"))
        conn.execute(text("INSERT INTO test.tgt_inc VALUES (2, 'new_match', '2026-06-02 10:00:00');"))
        
        # Row 3: New row (timestamp > watermark), values MISMATCH. Should be processed and trigger failure/anomaly.
        conn.execute(text("INSERT INTO test.src_inc VALUES (3, 'new_src_mismatch', '2026-06-02 10:00:00');"))
        conn.execute(text("INSERT INTO test.tgt_inc VALUES (3, 'new_tgt_diff', '2026-06-02 10:00:00');"))
        
        # Row 4: Old row (timestamp <= watermark), values MISMATCH. Should be ignored (no anomaly).
        conn.execute(text("INSERT INTO test.src_inc VALUES (4, 'old_src_mismatch', '2026-06-01 10:00:00');"))
        conn.execute(text("INSERT INTO test.tgt_inc VALUES (4, 'old_tgt_diff', '2026-06-01 10:00:00');"))

    print("✅ Test data seeded successfully!")

def run_incremental_tests():
    print("=====================================================================")
    print("🚀 Aegis ETL SaaS — Incremental Validation E2E Verification 🚀")
    print("=====================================================================")
    
    engine = create_engine(DATABASE_URL)
    Session = sessionmaker(bind=engine)
    db = Session()
    
    # 1. Setup and Seed Table Data
    setup_and_seed_data(engine)
    
    # 2. Get/Create DataConnection for test
    conn = db.query(models.DataConnection).filter(models.DataConnection.name == "Postgres-Internal").first()
    if not conn:
        conn = models.DataConnection(
            name="Postgres-Internal",
            db_type="postgresql",
            connection_details={
                "host": "postgres",
                "port": 5432,
                "username": "postgres_user",
                "password": "postgres_pass",
                "database": "etl_saas_db"
            },
            tenant_id=1
        )
        db.add(conn)
        db.commit()
        db.refresh(conn)
        print(f"✅ Created connection: ID {conn.id}")
    else:
        print(f"✅ Found existing connection: ID {conn.id}")

    # 3. Create Pipeline in Incremental Mode
    # Clean up old run pipeline if exists
    old_pipe = db.query(models.Pipeline).filter(models.Pipeline.name == "Incremental Test Pipeline").first()
    if old_pipe:
        db.delete(old_pipe)
        db.commit()
        
    pipeline = models.Pipeline(
        name="Incremental Test Pipeline",
        description="Verify incremental mode, filtering, and watermark advancement.",
        source_conn_id=conn.id,
        target_conn_id=conn.id,
        source_table="test.src_inc",
        target_table="test.tgt_inc",
        key_columns=["id"],
        compare_columns=["val"],
        is_incremental=True,
        watermark_column="updated_at",
        last_watermark_value="2026-06-01 12:00:00", # Cut-off is 12:00
        tenant_id=1
    )
    db.add(pipeline)
    db.commit()
    db.refresh(pipeline)
    print(f"✅ Created Incremental Pipeline: ID {pipeline.id}")
    
    # 4. Trigger Validation Job (Expect FAILED because Row 3 has mismatch)
    print("\n⚡ Running Validation Job 1 (Expecting anomalies)...")
    job = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job)
    db.commit()
    db.refresh(job)
    
    execute_validation_job(job.id, db)
    
    db.refresh(job)
    db.refresh(pipeline)
    print(f"\n📊 Job 1 Finish Status: {job.status}")
    print(f"   AI Insights: {job.ai_root_cause_analysis}")
    print(f"   Pipeline Watermark Value: {pipeline.last_watermark_value} (Expected: '2026-06-01 12:00:00', i.e. no change)")
    
    assert job.status == "failed", "Job 1 should fail because of value mismatch on Row 3!"
    assert pipeline.last_watermark_value == "2026-06-01 12:00:00", "Watermark should not advance on failed run."
    
    # 5. Fix Mismatch (Update Row 3 to match) and rerun
    print("\n🔧 Fixing Row 3 value mismatch in Target...")
    with engine.begin() as conn_fix:
        conn_fix.execute(text("UPDATE test.tgt_inc SET val = 'new_src_mismatch' WHERE id = 3;"))
        
    print("\n⚡ Running Validation Job 2 (Expecting passed)...")
    job2 = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job2)
    db.commit()
    db.refresh(job2)
    
    execute_validation_job(job2.id, db)
    
    db.refresh(job2)
    db.refresh(pipeline)
    print(f"\n📊 Job 2 Finish Status: {job2.status}")
    print(f"   Pipeline Watermark Value: {pipeline.last_watermark_value} (Expected: '2026-06-02 10:00:00', i.e. advanced!)")
    
    assert job2.status == "passed", f"Job 2 should pass! Got status: {job2.status}"
    
    # Note: postgres returns datetime object or string. Let's cast to string to check.
    wm_val = str(pipeline.last_watermark_value)
    assert "2026-06-02 10:00:00" in wm_val, f"Watermark should advance to '2026-06-02 10:00:00'. Got: {wm_val}"
    
    print("\n✅ All E2E Incremental Validation tests PASSED successfully!")
    
    # Clean up test database data/pipelines
    db.delete(pipeline)
    db.commit()
    db.close()

if __name__ == "__main__":
    run_incremental_tests()
