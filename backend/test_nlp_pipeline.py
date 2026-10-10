import sys
import os
import shutil
import tempfile
import sqlite3
import pytest
sys.path.append(os.path.join(os.path.dirname(__file__), "app"))
sys.path.insert(0, os.path.dirname(__file__))

from app.database.session import SessionLocal
from app.database import models
from app.services.nlp_service import suggest_pipeline_from_nlp

TABLES = {
    "BRONZE_SALES": "id INTEGER PRIMARY KEY, customer_id INTEGER, amount REAL, order_status TEXT, order_date TEXT, email TEXT",
    "GOLD_SALES_AGG": "id INTEGER PRIMARY KEY, customer_id INTEGER, amount REAL, order_status TEXT, order_date TEXT, email TEXT",
}

def _make_demo_sqlite(path, table):
    con = sqlite3.connect(path)
    con.execute(f"CREATE TABLE {table} ({TABLES[table]})")
    con.commit()
    con.close()

def _seed_demo_connections(db, prefix):
    """Create two temp sqlite connections (ids 1 and 2) and return the temp dir."""
    tmpdir = tempfile.mkdtemp(prefix=prefix)
    bronze_path = os.path.join(tmpdir, "bronze.db")
    gold_path = os.path.join(tmpdir, "gold.db")
    _make_demo_sqlite(bronze_path, "BRONZE_SALES")
    _make_demo_sqlite(gold_path, "GOLD_SALES_AGG")
    db.add_all([
        models.DataConnection(id=1, tenant_id=1, name="Bronze Source", db_type="sqlite",
                              connection_details={"database": bronze_path}, is_deleted=False),
        models.DataConnection(id=2, tenant_id=1, name="Gold Target", db_type="sqlite",
                              connection_details={"database": gold_path}, is_deleted=False),
    ])
    db.commit()
    return tmpdir

@pytest.fixture
def demo_connections():
    db = SessionLocal()
    existing = {r.id for r in db.query(models.DataConnection).all()}
    if 1 in existing or 2 in existing:
        db.close()
        pytest.skip("test_nlp_pipeline requires DataConnection ids 1 and 2 to be unoccupied")
    tmpdir = _seed_demo_connections(db, "nlp_demo_")
    try:
        yield db
    finally:
        db.query(models.DataConnection).filter(models.DataConnection.id.in_([1, 2])).delete()
        db.commit()
        db.close()
        shutil.rmtree(tmpdir, ignore_errors=True)

def run_heuristics(db):
    # Prompt 1: SQLite connection types, specific tables and columns
    prompt = "Create a validation pipeline from SQLite Bronze Source to SQLite Gold Target for table BRONZE_SALES and GOLD_SALES_AGG, join on id, check amount and date. Run this daily."
    suggestion = suggest_pipeline_from_nlp(db=db, tenant_id=1, prompt=prompt, provider="none")

    print("\n[Test 1 Suggestions]")
    print(f"Name: {suggestion.get('name')}")
    print(f"Source Connection ID: {suggestion.get('source_conn_id')}")
    print(f"Target Connection ID: {suggestion.get('target_conn_id')}")
    print(f"Source Table: {suggestion.get('source_table')}")
    print(f"Target Table: {suggestion.get('target_table')}")
    print(f"Key Columns: {suggestion.get('key_columns')}")
    print(f"Compare Columns: {suggestion.get('compare_columns')}")
    print(f"Is Scheduled: {suggestion.get('is_scheduled')}")
    print(f"Schedule Interval: {suggestion.get('schedule_interval')}")
    print(f"Validation Rules: {suggestion.get('validation_rules')}")

    assert suggestion.get("source_conn_id") == 1
    assert suggestion.get("target_conn_id") == 2
    assert suggestion.get("source_table") == "BRONZE_SALES"
    assert suggestion.get("target_table") == "GOLD_SALES_AGG"
    assert "id" in suggestion.get("key_columns", [])
    assert "amount" in suggestion.get("compare_columns", [])

    # Prompt 2: Incremental matching with custom checks
    prompt2 = "Setup delta validation for customers joining on customer_id, checking email and status. Add null checks and row counts, run hourly."
    suggestion2 = suggest_pipeline_from_nlp(db=db, tenant_id=1, prompt=prompt2, provider="none")

    print("\n[Test 2 Suggestions]")
    print(f"Name: {suggestion2.get('name')}")
    print(f"Source Table: {suggestion2.get('source_table')}")
    print(f"Target Table: {suggestion2.get('target_table')}")
    print(f"Key Columns: {suggestion2.get('key_columns')}")
    print(f"Compare Columns: {suggestion2.get('compare_columns')}")
    print(f"Is Scheduled: {suggestion2.get('is_scheduled')}")
    print(f"Schedule Interval: {suggestion2.get('schedule_interval')}")
    print(f"Validation Rules: {suggestion2.get('validation_rules')}")
    print(f"Is Incremental: {suggestion2.get('is_incremental')}")
    print(f"Watermark Column: {suggestion2.get('watermark_column')}")

    assert "customer_id" in suggestion2.get("key_columns", [])
    assert "email" in suggestion2.get("compare_columns", [])
    assert suggestion2.get("is_scheduled") is True
    assert suggestion2.get("schedule_interval") == "0 * * * *"
    assert suggestion2.get("is_incremental") is True

    print("\n✅ NLP Pipeline Heuristics verified successfully!")

def test_nlp_pipeline_heuristics(demo_connections):
    run_heuristics(demo_connections)

if __name__ == "__main__":
    db = SessionLocal()
    tmpdir = None
    try:
        tmpdir = _seed_demo_connections(db, "nlp_demo_main_")
        run_heuristics(db)
    finally:
        db.query(models.DataConnection).filter(models.DataConnection.id.in_([1, 2])).delete()
        db.commit()
        db.close()
        if tmpdir:
            shutil.rmtree(tmpdir, ignore_errors=True)