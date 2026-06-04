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

SAAS_DB_URL = "sqlite:///test_drift_temp.db"
SRC_DB_PATH = "test_src_drift.db"
TGT_DB_PATH = "test_tgt_drift.db"

def setup_dbs():
    if os.path.exists(SRC_DB_PATH): os.remove(SRC_DB_PATH)
    if os.path.exists(TGT_DB_PATH): os.remove(TGT_DB_PATH)

    src_conn = sqlite3.connect(SRC_DB_PATH)
    tgt_conn = sqlite3.connect(TGT_DB_PATH)

    src_cur = src_conn.cursor()
    tgt_cur = tgt_conn.cursor()

    src_cur.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, amount REAL);")
    tgt_cur.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, amount REAL);")

    # Seed amounts: Source has min=100.5, max=500.2, distinct count=3
    src_cur.execute("INSERT INTO orders VALUES (1, 100.5);")
    src_cur.execute("INSERT INTO orders VALUES (2, 250.0);")
    src_cur.execute("INSERT INTO orders VALUES (3, 500.2);")

    # Target has min=100.5, max=600.0, distinct count=3
    tgt_cur.execute("INSERT INTO orders VALUES (1, 100.5);")
    tgt_cur.execute("INSERT INTO orders VALUES (2, 250.0);")
    tgt_cur.execute("INSERT INTO orders VALUES (3, 600.0);")

    src_conn.commit()
    tgt_conn.commit()
    src_conn.close()
    tgt_conn.close()

def cleanup():
    for f in [SRC_DB_PATH, TGT_DB_PATH, "test_drift_temp.db"]:
        if os.path.exists(f):
            try: os.remove(f)
            except Exception: pass

def run_tests():
    print("=====================================================================")
    print("🚀 Aegis ETL SaaS — Column-level Drift Backend Verification 🚀")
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

    # Pipeline with compare_columns=["amount"]
    pipeline = models.Pipeline(
        name="Drift Test Pipeline",
        source_conn_id=src_conn.id,
        target_conn_id=tgt_conn.id,
        source_table="orders",
        target_table="orders",
        key_columns=["id"],
        compare_columns=["amount"],
        tenant_id=1
    )
    db.add(pipeline)
    db.commit()

    print("\n⚡ Running Validation Job...")
    job = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=1, status="pending")
    db.add(job)
    db.commit()

    execute_validation_job(job.id, db)
    
    # Query validation results for the job
    results = db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).all()
    
    print("\n📊 Verification Results:")
    found_metrics = {}
    for r in results:
        print(f"   Metric: {r.metric_name} | Source: {r.source_value} | Target: {r.target_value}")
        found_metrics[r.metric_name] = (r.source_value, r.target_value)

    # Asserts
    assert "source_col_amount_min" in found_metrics, "Missing source_col_amount_min metric"
    assert "source_col_amount_max" in found_metrics, "Missing source_col_amount_max metric"
    assert "source_col_amount_distinct" in found_metrics, "Missing source_col_amount_distinct metric"
    assert "target_col_amount_min" in found_metrics, "Missing target_col_amount_min metric"
    assert "target_col_amount_max" in found_metrics, "Missing target_col_amount_max metric"
    assert "target_col_amount_distinct" in found_metrics, "Missing target_col_amount_distinct metric"

    # Value checks
    assert found_metrics["source_col_amount_min"] == ("100.5", "N/A"), f"Unexpected source min: {found_metrics['source_col_amount_min']}"
    assert found_metrics["source_col_amount_max"] == ("500.2", "N/A"), f"Unexpected source max: {found_metrics['source_col_amount_max']}"
    assert found_metrics["source_col_amount_distinct"] == ("3", "N/A"), f"Unexpected source distinct: {found_metrics['source_col_amount_distinct']}"
    assert found_metrics["target_col_amount_min"] == ("N/A", "100.5"), f"Unexpected target min: {found_metrics['target_col_amount_min']}"
    assert found_metrics["target_col_amount_max"] == ("N/A", "600.0"), f"Unexpected target max: {found_metrics['target_col_amount_max']}"
    assert found_metrics["target_col_amount_distinct"] == ("N/A", "3"), f"Unexpected target distinct: {found_metrics['target_col_amount_distinct']}"

    print("\n✅ All Column-level Drift Backend tests passed successfully!")
    db.close()
    cleanup()

if __name__ == "__main__":
    run_tests()
