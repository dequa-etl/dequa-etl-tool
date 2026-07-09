import sys
import os
import time
from datetime import datetime, date
from sqlalchemy import create_engine, text

# Set up paths
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.services.hash_recon import run_tiered_hash_recon

# PostgreSQL Docker Host URI (running inside the compose network)
DATABASE_URL = "postgresql://postgres_user:postgres_pass@postgres:5432/etl_saas_db"

def seed_postgres_wide_data(engine):
    print("⏳ Seeding 100,000 records with a WIDE 20-COLUMN SCHEMA in PostgreSQL...")
    start_time = time.time()
    
    with engine.begin() as conn:
        # Create schema 'test'
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS test;"))
        
        # Create tables
        conn.execute(text("""
            DROP TABLE IF EXISTS test.sample_data CASCADE;
            DROP TABLE IF EXISTS test.sample_data_copy CASCADE;
        """))
        
        # 20 Columns of diverse types (Strings, Decimals, Integers, Dates, Timestamps)
        conn.execute(text("""
            CREATE TABLE test.sample_data (
                id INT PRIMARY KEY,
                col_str1 VARCHAR(100), col_str2 VARCHAR(100), col_str3 VARCHAR(100), col_str4 VARCHAR(100), col_str5 VARCHAR(100),
                col_str6 VARCHAR(100), col_str7 VARCHAR(100), col_str8 VARCHAR(100), col_str9 VARCHAR(100), col_str10 VARCHAR(100),
                col_num1 NUMERIC(12, 2), col_num2 NUMERIC(12, 2), col_num3 INT, col_num4 INT, col_num5 INT,
                col_date1 DATE, col_date2 DATE, col_date3 TIMESTAMP, col_date4 TIMESTAMP
            );
        """))
        
        conn.execute(text("""
            CREATE TABLE test.sample_data_copy (
                id INT PRIMARY KEY,
                col_str1 VARCHAR(100), col_str2 VARCHAR(100), col_str3 VARCHAR(100), col_str4 VARCHAR(100), col_str5 VARCHAR(100),
                col_str6 VARCHAR(100), col_str7 VARCHAR(100), col_str8 VARCHAR(100), col_str9 VARCHAR(100), col_str10 VARCHAR(100),
                col_num1 NUMERIC(12, 2), col_num2 NUMERIC(12, 2), col_num3 INT, col_num4 INT, col_num5 INT,
                col_date1 DATE, col_date2 DATE, col_date3 TIMESTAMP, col_date4 TIMESTAMP
            );
        """))
        
        batch_size = 15000
        src_rows = []
        tgt_rows = []
        
        for i in range(1, 100001):
            # Generate wide record values
            row_vals = {
                "col_str1": f"str_val1_{i}", "col_str2": f"str_val2_{i}", "col_str3": f"str_val3_{i}", "col_str4": f"str_val4_{i}", "col_str5": f"str_val5_{i}",
                "col_str6": f"str_val6_{i}", "col_str7": f"str_val7_{i}", "col_str8": f"str_val8_{i}", "col_str9": f"str_val9_{i}", "col_str10": f"str_val10_{i}",
                "col_num1": 1000.50 + i, "col_num2": 250.75 + i, "col_num3": i, "col_num4": i * 2, "col_num5": i * 3,
                "col_date1": date(2026, 5, 15), "col_date2": date(2026, 5, 20), 
                "col_date3": datetime(2026, 5, 15, 12, 0, 0), "col_date4": datetime(2026, 5, 15, 18, 30, 0)
            }
            
            if i <= 99990:
                # Match perfectly, except 5 value mismatches
                if i in (100, 200, 300, 400, 500):
                    src_val_row = row_vals.copy()
                    tgt_val_row = row_vals.copy()
                    
                    # Inject mismatch in col_str5 and col_num2
                    src_val_row["col_str5"] = f"mismatch_src_{i}"
                    src_val_row["col_num2"] = 9999.99
                    
                    tgt_val_row["col_str5"] = f"mismatch_tgt_{i}"
                    tgt_val_row["col_num2"] = 8888.88
                    
                    src_rows.append((i, src_val_row))
                    tgt_rows.append((i, tgt_val_row))
                else:
                    src_rows.append((i, row_vals))
                    tgt_rows.append((i, row_vals))
            elif i <= 99995:
                # Present in Source only (Orphan in Source / Missing in Target)
                src_rows.append((i, row_vals))
            else:
                # Present in Target only (Orphan in Target / Missing in Source)
                tgt_rows.append((i, row_vals))
                
            # Perform bulk inserts
            if len(src_rows) >= batch_size:
                _bulk_insert(conn, "test.sample_data", src_rows)
                src_rows.clear()
                
            if len(tgt_rows) >= batch_size:
                _bulk_insert(conn, "test.sample_data_copy", tgt_rows)
                tgt_rows.clear()
                
        # Insert remaining rows
        if src_rows:
            _bulk_insert(conn, "test.sample_data", src_rows)
        if tgt_rows:
            _bulk_insert(conn, "test.sample_data_copy", tgt_rows)
            
    end_time = time.time()
    print(f"✅ Wide-schema seeding complete in {end_time - start_time:.2f} seconds!")

def _bulk_insert(conn, table_name, rows):
    sql = text(f"""
        INSERT INTO {table_name} (
            id, col_str1, col_str2, col_str3, col_str4, col_str5, col_str6, col_str7, col_str8, col_str9, col_str10,
            col_num1, col_num2, col_num3, col_num4, col_num5, col_date1, col_date2, col_date3, col_date4
        ) VALUES (
            :id, :col_str1, :col_str2, :col_str3, :col_str4, :col_str5, :col_str6, :col_str7, :col_str8, :col_str9, :col_str10,
            :col_num1, :col_num2, :col_num3, :col_num4, :col_num5, :col_date1, :col_date2, :col_date3, :col_date4
        )
    """)
    params = []
    for id_val, vals in rows:
        p = {"id": id_val}
        p.update(vals)
        params.append(p)
    conn.execute(sql, params)

def run_performance_test():
    print("=====================================================================")
    print("🚀 Dequa 3-Tier Hashing Engine — Wide 20-Column Schema Benchmark 🚀")
    print("=====================================================================")
    
    engine = create_engine(DATABASE_URL)
    
    # 1. Seed wide tables
    seed_postgres_wide_data(engine)
    
    # 2. Run Reconciliation Benchmark
    print("\n⚡ Triggering 3-Tier Hash Reconciliation across ALL 20 COLUMNS...")
    anomalies = []
    mismatch_samples = []
    results = []
    
    def log(msg):
        print(f"   [LOG] {msg}")
        
    def add_result(**kwargs):
        results.append(kwargs)
        
    start_recon = time.time()
    
    # Map all 19 compared columns
    compare_columns = [
        "col_str1", "col_str2", "col_str3", "col_str4", "col_str5",
        "col_str6", "col_str7", "col_str8", "col_str9", "col_str10",
        "col_num1", "col_num2", "col_num3", "col_num4", "col_num5",
        "col_date1", "col_date2", "col_date3", "col_date4"
    ]
    
    all_schema_columns = ["id"] + compare_columns
    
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
        compare_cols=compare_columns,
        src_count=100000,
        tgt_count=100000,
        src_schema_cols=all_schema_columns,
        tgt_schema_cols=all_schema_columns,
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
    for a in anomalies:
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
        # Handle string truncation for pretty printing
        if len(sv) > 13: sv = sv[:10] + "..."
        if len(tv) > 13: tv = tv[:10] + "..."
        t = m["type"].ljust(16)
        print(f"   | {key} | {col} | {sv} | {tv} | {t} |")
    print("   -------------------------------------------------------------------")
    
if __name__ == "__main__":
    run_performance_test()
