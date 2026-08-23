import sys
import os
import sqlite3
from datetime import datetime, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Set up paths so we can import app modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "app")))
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.database import models
from app.services.validation_engine import execute_validation_job

SAAS_DB_URL = "sqlite:///test_freshness_temp.db"
SRC_DB_PATH = "test_src_freshness.db"
TGT_DB_PATH = "test_tgt_freshness.db"

def setup_dbs(src_delay_mins):
    """Seed databases with update timestamp."""
    if os.path.exists(SRC_DB_PATH): os.remove(SRC_DB_PATH)
    if os.path.exists(TGT_DB_PATH): os.remove(TGT_DB_PATH)

    src_conn = sqlite3.connect(SRC_DB_PATH)
    tgt_conn = sqlite3.connect(TGT_DB_PATH)

    src_cur = src_conn.cursor()
    tgt_cur = tgt_conn.cursor()

    src_cur.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, updated_at TEXT);")
    tgt_cur.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, updated_at TEXT);")

    # Seed update timestamps
    src_time = (datetime.utcnow() - timedelta(minutes=src_delay_mins)).strftime("%Y-%m-%d %H:%M:%S")
    tgt_time = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")

    src_cur.execute("INSERT INTO orders VALUES (1, ?);", (src_time,))
    tgt_cur.execute("INSERT INTO orders VALUES (1, ?);", (tgt_time,))

    src_conn.commit()
    tgt_conn.commit()
    src_conn.close()
    tgt_conn.close()

def cleanup():
    for f in [SRC_DB_PATH, TGT_DB_PATH, "test_freshness_temp.db"]:
        if os.path.exists(f):
            try: os.remove(f)
            except Exception: pass

def run_tests():
    print("=====================================================================")
    print("🚀 Dequa ETL SaaS — Freshness Check Backend Verification 🚀")
    print("=====================================================================")

    cleanup()
    
    # 1. Delay is 30 minutes, threshold is 10 minutes (expected FAIL)
    setup_dbs(src_delay_mins=30)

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

    # Pipeline with Freshness Validation Rule (10 minutes limit)
    pipeline = models.Pipeline(
        name="Freshness Test Pipeline",
        source_conn_id=src_conn.id,
        target_conn_id=tgt_conn.id,
        source_table="orders",
        target_table="orders",
        key_columns=["id"],
        compare_columns=[],
        validation_rules=[
            {"column": "updated_at", "rule": "freshness", "value": "10m", "target": "Source"}
        ],
        tenant_id=1
    )
    db.add(pipeline)
    db.commit()

    print("\n⚡ Running Validation Job 1 (Expecting failure since delay 30m > threshold 10m)...")
    job1 = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job1)
    db.commit()

    execute_validation_job(job1.id, db)
    db.refresh(job1)

    print(f"📊 Job 1 Status: {job1.status}")
    print(f"   Mismatch samples: {job1.mismatch_samples}")
    assert job1.status == "failed", "Job 1 should fail due to fresh check breach"
    assert len(job1.mismatch_samples) == 1
    assert "Last update was 30." in job1.mismatch_samples[0]["source_value"]

    # 2. Delay is 5 minutes, threshold is 10 minutes (expected PASS)
    print("\n🔧 Updating source database with fresh update (5 minutes delay)...")
    setup_dbs(src_delay_mins=5)

    print("\n⚡ Running Validation Job 2 (Expecting PASS since delay 5m <= threshold 10m)...")
    job2 = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job2)
    db.commit()

    execute_validation_job(job2.id, db)
    db.refresh(job2)

    print(f"📊 Job 2 Status: {job2.status}")
    print(f"   Mismatch samples: {job2.mismatch_samples}")
    assert job2.status == "passed", f"Job 2 should pass! Got: {job2.status}"

    print("\n✅ All Backend Freshness Check tests passed successfully!")
    db.close()
    cleanup()

if __name__ == "__main__":
    run_tests()
