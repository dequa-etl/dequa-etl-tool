import sys
import os
import sqlite3
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

# Set up paths so we can import app modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "app")))
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.database import models
from app.services.validation_engine import execute_validation_job

SAAS_DB_URL = "sqlite:///test_inc_saas.db"
SRC_DB_PATH = "test_src_inc.db"
TGT_DB_PATH = "test_tgt_inc.db"

def setup_dbs():
    if os.path.exists(SRC_DB_PATH): os.remove(SRC_DB_PATH)
    if os.path.exists(TGT_DB_PATH): os.remove(TGT_DB_PATH)

    src_conn = sqlite3.connect(SRC_DB_PATH)
    tgt_conn = sqlite3.connect(TGT_DB_PATH)

    src_cur = src_conn.cursor()
    tgt_cur = tgt_conn.cursor()

    src_cur.execute("CREATE TABLE src_inc (id INTEGER PRIMARY KEY, val TEXT, updated_at TEXT);")
    tgt_cur.execute("CREATE TABLE tgt_inc (id INTEGER PRIMARY KEY, val TEXT, updated_at TEXT);")

    # Baseline data
    # Row 1: Old row (timestamp <= watermark), values match. Should be ignored.
    src_cur.execute("INSERT INTO src_inc VALUES (1, 'old_match', '2026-06-01 10:00:00');")
    tgt_cur.execute("INSERT INTO tgt_inc VALUES (1, 'old_match', '2026-06-01 10:00:00');")
    
    # Row 2: New row (timestamp > watermark), values match. Should be processed (matched).
    src_cur.execute("INSERT INTO src_inc VALUES (2, 'new_match', '2026-06-02 10:00:00');")
    tgt_cur.execute("INSERT INTO tgt_inc VALUES (2, 'new_match', '2026-06-02 10:00:00');")
    
    # Row 3: New row (timestamp > watermark), values MISMATCH. Should be processed and trigger failure/anomaly.
    src_cur.execute("INSERT INTO src_inc VALUES (3, 'new_src_mismatch', '2026-06-02 10:00:00');")
    tgt_cur.execute("INSERT INTO tgt_inc VALUES (3, 'new_tgt_diff', '2026-06-02 10:00:00');")
    
    # Row 4: Old row (timestamp <= watermark), values MISMATCH. Should be ignored (no anomaly).
    src_cur.execute("INSERT INTO src_inc VALUES (4, 'old_src_mismatch', '2026-06-01 10:00:00');")
    tgt_cur.execute("INSERT INTO tgt_inc VALUES (4, 'old_tgt_diff', '2026-06-01 10:00:00');")

    src_conn.commit()
    tgt_conn.commit()
    src_conn.close()
    tgt_conn.close()
    print("✅ Test data seeded successfully!")

def cleanup():
    for f in [SRC_DB_PATH, TGT_DB_PATH, "test_inc_saas.db"]:
        if os.path.exists(f):
            try: os.remove(f)
            except Exception: pass

def run_incremental_tests():
    print("=====================================================================")
    print("🚀 Aegis ETL SaaS — Incremental Validation SQLite E2E Verification 🚀")
    print("=====================================================================")

    cleanup()
    setup_dbs()

    engine = create_engine(SAAS_DB_URL)
    models.Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    db = Session()

    # Connections
    src_conn = models.DataConnection(name="Src", db_type="sqlite", connection_details={"database": SRC_DB_PATH}, tenant_id=1)
    tgt_conn = models.DataConnection(name="Tgt", db_type="sqlite", connection_details={"database": TGT_DB_PATH}, tenant_id=1)
    db.add(src_conn)
    db.add(tgt_conn)
    db.commit()

    # Create Pipeline in Incremental Mode
    pipeline = models.Pipeline(
        name="Incremental Test Pipeline",
        description="Verify incremental mode, filtering, and watermark advancement.",
        source_conn_id=src_conn.id,
        target_conn_id=tgt_conn.id,
        source_table="src_inc",
        target_table="tgt_inc",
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
    print(f"   Pipeline Watermark Value: {pipeline.last_watermark_value} (Expected: '2026-06-01 12:00:00', i.e. no change)")
    
    assert job.status == "failed", f"Job 1 should fail because of value mismatch on Row 3! Got status: {job.status}"
    assert pipeline.last_watermark_value == "2026-06-01 12:00:00", "Watermark should not advance on failed run."
    
    # 5. Fix Mismatch (Update Row 3 to match) and rerun
    print("\n🔧 Fixing Row 3 value mismatch in Target...")
    tgt_conn_db = sqlite3.connect(TGT_DB_PATH)
    tgt_cur_db = tgt_conn_db.cursor()
    tgt_cur_db.execute("UPDATE tgt_inc SET val = 'new_src_mismatch' WHERE id = 3;")
    tgt_conn_db.commit()
    tgt_conn_db.close()
        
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
    
    wm_val = str(pipeline.last_watermark_value)
    assert "2026-06-02 10:00:00" in wm_val, f"Watermark should advance to '2026-06-02 10:00:00'. Got: {wm_val}"
    
    print("\n✅ All E2E Incremental Validation tests PASSED successfully!")
    db.close()
    cleanup()

if __name__ == "__main__":
    run_incremental_tests()
