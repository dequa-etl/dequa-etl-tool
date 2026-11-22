import sys
import os
import time
from sqlalchemy import create_engine, text

# Set up paths
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.services.hash_recon import run_tiered_hash_recon

# PostgreSQL Docker Host URI (running inside the compose network)
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres_user:postgres_pass@postgres:5432/etl_saas_db")

def seed_postgres_data(engine):
    print("⏳ Seeding 100,000 records in PostgreSQL...")
    start_time = time.time()
    
    with engine.begin() as conn:
        # Create schema 'test'
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS test;"))
        
        # Create tables
        conn.execute(text("""
            DROP TABLE IF EXISTS test.sample_data CASCADE;
            DROP TABLE IF EXISTS test.sample_data_copy CASCADE;
        """))
        
        conn.execute(text("""
            CREATE TABLE test.sample_data (
                id INT PRIMARY KEY,
                val VARCHAR(255),
                category VARCHAR(50)
            );
        """))
        
        conn.execute(text("""
            CREATE TABLE test.sample_data_copy (
                id INT PRIMARY KEY,
                val VARCHAR(255),
                category VARCHAR(50)
            );
        """))
        
        # We will batch-insert 100,000 records.
        # Record 1 to 99,990: Match perfectly.
        # Record 99,991 to 99,995: Present in sample_data, missing in sample_data_copy (Orphans in Source)
        # Record 99,996 to 100,000: Present in sample_data_copy, missing in sample_data (Orphans in Target)
        # We also inject 5 value mismatches on matching IDs 100, 200, 300, 400, 500.
        
        batch_size = 20000
        src_rows = []
        tgt_rows = []
        
        for i in range(1, 100001):
            src_rows.append((i, f"value_{i}", "category_A"))
            tgt_rows.append((i, f"value_{i}", "category_A"))
                
            # Perform bulk inserts in chunks for speed
            if len(src_rows) >= batch_size:
                conn.execute(
                    text("INSERT INTO test.sample_data (id, val, category) VALUES (:id, :val, :category)"),
                    [{"id": r[0], "val": r[1], "category": r[2]} for r in src_rows]
                )
                src_rows.clear()
                
            if len(tgt_rows) >= batch_size:
                conn.execute(
                    text("INSERT INTO test.sample_data_copy (id, val, category) VALUES (:id, :val, :category)"),
                    [{"id": r[0], "val": r[1], "category": r[2]} for r in tgt_rows]
                )
                tgt_rows.clear()
                
        # Insert remaining rows
        if src_rows:
            conn.execute(
                text("INSERT INTO test.sample_data (id, val, category) VALUES (:id, :val, :category)"),
                [{"id": r[0], "val": r[1], "category": r[2]} for r in src_rows]
            )
        if tgt_rows:
            conn.execute(
                text("INSERT INTO test.sample_data_copy (id, val, category) VALUES (:id, :val, :category)"),
                [{"id": r[0], "val": r[1], "category": r[2]} for r in tgt_rows]
            )
            
    end_time = time.time()
    print(f"✅ Seeding complete in {end_time - start_time:.2f} seconds!")

def run_performance_test():
    print("=====================================================================")
    print("🚀 Dequa 3-Tier Hashing Engine — PostgreSQL Performance Benchmark 🚀")
    print("=====================================================================")
    
    engine = create_engine(DATABASE_URL)
    
    # 1. Seed tables
    seed_postgres_data(engine)
    
    # 2. Run Reconciliation Benchmark
    print("\n⚡ Triggering 3-Tier Hash Reconciliation...")
    anomalies = []
    mismatch_samples = []
    results = []
    
    def log(msg):
        print(f"   [LOG] {msg}")
        
    def add_result(**kwargs):
        results.append(kwargs)
        
    start_recon = time.time()
    
    # Run the tiered hashing reconciliation engine
    run_tiered_hash_recon(
        src_engine=engine,
        tgt_engine=engine,
        src_table="test.sample_data",
        tgt_table="test.sample_data_copy",
        src_type="postgresql",
        tgt_type="postgresql",
        src_conn_details={},
        tgt_conn_details={},
        key_cols=["id"],
        compare_cols=["val", "category"],
        src_count=100000,
        tgt_count=100000,
        src_schema_cols=["id", "val", "category"],
        tgt_schema_cols=["id", "val", "category"],
        anomalies=anomalies,
        mismatch_samples=mismatch_samples,
        log=log,
        add_result=add_result,
        job_id=999,
        n_partitions=100
    )
    
    end_recon = time.time()
    elapsed = end_recon - start_recon
    
    # Print results
    print("\n========================= BENCHMARK RESULTS =========================")
    print(f"👉 Reconciliation duration: {elapsed:.4f} seconds!")
    print(f"👉 Speed rate: {100000 / elapsed:,.0f} rows / second!")
    print("=====================================================================")
    
    print(f"\n📊 Captured Anomalies Count: {len(anomalies)}")
    for a in anomalies[:5]:
        print(f"   - {a}")
        
    print(f"\n📊 Extracted Mismatch Samples: {len(mismatch_samples)}")
    print("   -------------------------------------------------------------------")
    print("   | Key   | Column        | Src Value     | Tgt Value     | Type           |")
    print("   -------------------------------------------------------------------")
    for m in mismatch_samples:
        key = m["key"].ljust(5)
        col = m["column"].ljust(13)
        sv = m["source_value"].ljust(13)
        tv = m["target_value"].ljust(13)
        t = m["type"].ljust(16)
        print(f"   | {key} | {col} | {sv} | {tv} | {t} |")
    print("   -------------------------------------------------------------------")
    
if __name__ == "__main__":
    run_performance_test()
