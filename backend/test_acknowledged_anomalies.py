import sys
import os
import sqlite3
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Set up paths so we can import app modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "app")))
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.database import models
from app.services.validation_engine import execute_validation_job

SAAS_DB_URL = "sqlite:///test_saas_temp.db"
SRC_DB_PATH = "test_src_ack.db"
TGT_DB_PATH = "test_tgt_ack.db"

def setup_source_target_dbs():
    """Create source and target tables with anomalies."""
    if os.path.exists(SRC_DB_PATH): os.remove(SRC_DB_PATH)
    if os.path.exists(TGT_DB_PATH): os.remove(TGT_DB_PATH)

    src_conn = sqlite3.connect(SRC_DB_PATH)
    tgt_conn = sqlite3.connect(TGT_DB_PATH)

    src_cur = src_conn.cursor()
    tgt_cur = tgt_conn.cursor()

    src_cur.execute("CREATE TABLE sales (id INTEGER PRIMARY KEY, val TEXT);")
    tgt_cur.execute("CREATE TABLE sales (id INTEGER PRIMARY KEY, val TEXT);")

    # Seed data
    # Key 1: Matches on both sides
    src_cur.execute("INSERT INTO sales VALUES (1, 'match');")
    tgt_cur.execute("INSERT INTO sales VALUES (1, 'match');")

    # Key 2: Orphan in source (missing in target)
    src_cur.execute("INSERT INTO sales VALUES (2, 'orphan_src');")

    # Key 3: Value mismatch
    src_cur.execute("INSERT INTO sales VALUES (3, 'value_src');")
    tgt_cur.execute("INSERT INTO sales VALUES (3, 'value_tgt');")

    src_conn.commit()
    tgt_conn.commit()
    src_conn.close()
    tgt_conn.close()

def cleanup_files():
    for f in [SRC_DB_PATH, TGT_DB_PATH, "test_saas_temp.db"]:
        if os.path.exists(f):
            try: os.remove(f)
            except Exception: pass

def run_tests():
    print("=====================================================================")
    print("🚀 Dequa ETL SaaS — Acknowledged Anomaly Backend Verification 🚀")
    print("=====================================================================")

    cleanup_files()
    setup_source_target_dbs()

    engine = create_engine(SAAS_DB_URL)
    models.Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    db = Session()

    # Create connections
    src_conn = models.DataConnection(
        name="Source SQLite Test",
        db_type="sqlite",
        connection_details={"database": SRC_DB_PATH},
        tenant_id=1
    )
    tgt_conn = models.DataConnection(
        name="Target SQLite Test",
        db_type="sqlite",
        connection_details={"database": TGT_DB_PATH},
        tenant_id=1
    )
    db.add(src_conn)
    db.add(tgt_conn)
    db.commit()

    # Create pipeline
    pipeline = models.Pipeline(
        name="Anomaly Acknowledge Test Pipeline",
        description="Verify that acknowledged/dismissed anomalies do not cause failures.",
        source_conn_id=src_conn.id,
        target_conn_id=tgt_conn.id,
        source_table="sales",
        target_table="sales",
        key_columns=["id"],
        compare_columns=["val"],
        is_incremental=False,
        tenant_id=1
    )
    db.add(pipeline)
    db.commit()

    # Test Run 1: Expect FAILED (Unacknowledged anomalies present)
    print("\n⚡ Running Validation Job 1 (Expecting anomalies & FAILURE)...")
    job1 = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job1)
    db.commit()

    execute_validation_job(job1.id, db)
    db.refresh(job1)

    print(f"📊 Job 1 Status: {job1.status}")
    print(f"   Mismatch samples in DB: {job1.mismatch_samples}")
    assert job1.status == "failed", "Job 1 should fail because of value mismatch and orphan rows"
    assert len(job1.mismatch_samples) == 2, "Should capture exactly 2 discrepant row samples"

    # Acknowledge the anomalies:
    # 1. Key 2 (orphan in source)
    ack_orphan = models.AcknowledgedAnomaly(
        pipeline_id=pipeline.id,
        tenant_id=1,
        key_value="2",
        column_name=None,
        reason="Expected database maintenance lag",
        acknowledged_by="test_user@dequa.com"
    )
    # 2. Key 3 (value mismatch in column 'val')
    ack_mismatch = models.AcknowledgedAnomaly(
        pipeline_id=pipeline.id,
        tenant_id=1,
        key_value="3",
        column_name="val",
        reason="Intended sandbox price override",
        acknowledged_by="test_user@dequa.com"
    )
    db.add(ack_orphan)
    db.add(ack_mismatch)
    db.commit()
    print("\n🛡️ Acknowledged Key 2 (Orphan) and Key 3 (Value Mismatch).")

    # Test Run 2: Expect PASSED (All anomalies acknowledged)
    print("\n⚡ Running Validation Job 2 (Expecting SUCCESS since all anomalies are ignored)...")
    job2 = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job2)
    db.commit()

    execute_validation_job(job2.id, db)
    db.refresh(job2)

    print(f"📊 Job 2 Status: {job2.status}")
    print(f"   Mismatch samples in DB: {job2.mismatch_samples}")
    assert job2.status == "passed", f"Job 2 should pass! Got: {job2.status}"
    
    # Ensure they are marked as is_acknowledged in the results
    for sample in job2.mismatch_samples:
        if sample.get("type") != "Aggregate Mismatch":
            assert sample.get("is_acknowledged") is True, f"Sample {sample} should be flagged as acknowledged"

    # Revoke one anomaly and re-run
    db.delete(ack_orphan)
    db.commit()
    print("\n🔓 Revoked acknowledgement for Key 2 (Orphan).")

    # Test Run 3: Expect FAILED (Key 2 is unacknowledged again)
    print("\n⚡ Running Validation Job 3 (Expecting FAILURE since Key 2 is active again)...")
    job3 = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job3)
    db.commit()

    execute_validation_job(job3.id, db)
    db.refresh(job3)

    print(f"📊 Job 3 Status: {job3.status}")
    print(f"   Mismatch samples in DB: {job3.mismatch_samples}")
    assert job3.status == "failed", f"Job 3 should fail! Got: {job3.status}"
    
    # Verify that Key 3 is still acknowledged, but Key 2 is not
    for sample in job3.mismatch_samples:
        if sample.get("key") == "3":
            assert sample.get("is_acknowledged") is True, "Key 3 should remain acknowledged"
        elif sample.get("key") == "2":
            assert not sample.get("is_acknowledged"), "Key 2 should NOT be acknowledged"

    print("\n✅ All Backend Acknowledged Anomaly tests passed successfully!")
    db.close()
    cleanup_files()

if __name__ == "__main__":
    run_tests()
