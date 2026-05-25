import sqlite3
import time
import requests
import json

BASE_URL = "http://localhost:8000"
DB_PATH = "./etl_saas.db"

def setup_test_sqlite_tables():
    """
    Creates target and source sales tables in the local SQLite DB to simulate 
    reconciliation data sources. Injects data anomalies to trigger AI analysis.
    """
    print("🔧 Setting up mock ETL tables in local SQLite database...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # 1. Create Bronze Sales Table (Source)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS BRONZE_SALES (
        id INTEGER PRIMARY KEY,
        amount REAL,
        date TEXT
    );
    """)
    
    # 2. Create Gold Sales Table (Target)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS GOLD_SALES_AGG (
        id INTEGER PRIMARY KEY,
        total_amount REAL,
        date TEXT
    );
    """)
    
    # 3. Clear existing test data
    cursor.execute("DELETE FROM BRONZE_SALES;")
    cursor.execute("DELETE FROM GOLD_SALES_AGG;")
    
    # 4. Insert Source data (Bronze)
    cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (1, 100.50, '2026-05-15');")
    cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (2, 200.75, '2026-05-15');")
    cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (3, 300.00, '2026-05-15');") # Value mismatch downstream
    cursor.execute("INSERT INTO BRONZE_SALES (id, amount, date) VALUES (4, 150.25, '2026-05-15');") # Missing in Gold
    
    # 5. Insert Target data (Gold)
    cursor.execute("INSERT INTO GOLD_SALES_AGG (id, total_amount, date) VALUES (1, 100.50, '2026-05-15');")
    cursor.execute("INSERT INTO GOLD_SALES_AGG (id, total_amount, date) VALUES (2, 200.75, '2026-05-15');")
    cursor.execute("INSERT INTO GOLD_SALES_AGG (id, total_amount, date) VALUES (3, 250.00, '2026-05-15');") # Anomaly: 300.00 vs 250.00
    
    conn.commit()
    conn.close()
    print("✅ Setup complete: BRONZE_SALES (4 rows) & GOLD_SALES_AGG (3 rows) created.")

def run_integration_verification():
    print("\n=======================================================")
    # 1. Setup Tenant and Connections via API
    # Create Tenant if it doesn't exist
    tenant_payload = {"name": "Phase 4 Test Tenant", "subscription_tier": "enterprise"}
    try:
        r = requests.post(f"{BASE_URL}/api/v1/tenants/", json=tenant_payload)
        tenant = r.json()
        print(f"✅ Registered Tenant: '{tenant.get('name')}' (ID: {tenant.get('id')})")
    except Exception as e:
        print(f"❌ Failed to create tenant: {e}. If it already exists, that is fine.")
        tenant = {"id": 1}

    tenant_id = tenant.get("id", 1)

    # Register Data Connections
    conn_src_payload = {
        "name": "SQLite Bronze Source",
        "db_type": "sqlite",
        "connection_details": {"host": "localhost"},
        "tenant_id": tenant_id
    }
    conn_tgt_payload = {
        "name": "SQLite Gold Target",
        "db_type": "sqlite",
        "connection_details": {"host": "localhost"},
        "tenant_id": tenant_id
    }
    
    try:
        r_src = requests.post(f"{BASE_URL}/api/v1/connections/", json=conn_src_payload)
        src_conn = r_src.json()
        r_tgt = requests.post(f"{BASE_URL}/api/v1/connections/", json=conn_tgt_payload)
        tgt_conn = r_tgt.json()
        print(f"✅ Registered Connection (Src): {src_conn.get('id')}")
        print(f"✅ Registered Connection (Tgt): {tgt_conn.get('id')}")
    except Exception as e:
        print(f"❌ Connection creation failed: {e}")
        return

    # 2. Register Pipeline
    pipeline_payload = {
        "name": "Sales Bronze to Gold Reconciliation",
        "description": "Validates sales figures between Bronze landing and Gold aggregations",
        "source_conn_id": src_conn.get("id"),
        "target_conn_id": tgt_conn.get("id"),
        "source_table": "BRONZE_SALES",
        "target_table": "GOLD_SALES_AGG",
        "key_columns": ["id"],
        "compare_columns": [{"source": "amount", "target": "total_amount"}, "date"],
        "tenant_id": tenant_id
    }

    try:
        r = requests.post(f"{BASE_URL}/api/v1/pipelines/", json=pipeline_payload)
        pipeline = r.json()
        print(f"✅ Created Validation Pipeline: '{pipeline.get('name')}' (ID: {pipeline.get('id')})")
    except Exception as e:
        print(f"❌ Pipeline creation failed: {e}")
        return

    pipeline_id = pipeline.get("id")

    # 3. Trigger Async Validation Run
    print(f"\n🚀 Launching Validation Execution for Pipeline {pipeline_id}...")
    try:
        r = requests.post(f"{BASE_URL}/api/v1/pipelines/{pipeline_id}/run?tenant_id={tenant_id}")
        job = r.json()
        print(f"✅ Initialized Job (ID: {job.get('id')}) Status: '{job.get('status')}'")
    except Exception as e:
        print(f"❌ Run trigger failed: {e}")
        return

    job_id = job.get("id")

    # 4. Wait & Poll Database for Results
    print("\n⏳ Sleeping 4 seconds to let the background validation task execute...")
    time.sleep(4)
    
    print("🔍 Fetching validation job results...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Verify Job Status
    cursor.execute("SELECT status, started_at, completed_at, ai_root_cause_analysis FROM validation_jobs WHERE id = ?;", (job_id,))
    job_row = cursor.fetchone()
    
    if job_row:
        status, started, completed, ai_analysis = job_row
        print(f"\n📊 JOB RUN STATUS: {status.upper()}")
        print(f"   Started: {started} | Completed: {completed}")
        
        # Verify Metrics and Anomalies
        print("\n📈 CAPTURED VALIDATION METRICS:")
        cursor.execute("SELECT metric_name, source_value, target_value, is_anomaly FROM validation_results WHERE job_id = ?;", (job_id,))
        results = cursor.fetchall()
        for metric, src, tgt, is_anomaly in results:
            indicator = "❌ ANOMALY" if is_anomaly else "✅ OK"
            print(f"   [{indicator}] {metric}: Source: {src} | Target: {tgt}")
            
        # Verify AI Insights
        print("\n🧠 AI INSIGHTS DIAGNOSTIC:")
        cursor.execute("SELECT insight_type, description FROM ai_insights WHERE job_id = ?;", (job_id,))
        insights = cursor.fetchall()
        for ins_type, desc in insights:
            print(f"   [{ins_type.upper()}] Details:\n{desc}\n")
    else:
        print("❌ Validation job record was not found in SQLite database!")
        
    conn.close()

if __name__ == "__main__":
    setup_test_sqlite_tables()
    run_integration_verification()
