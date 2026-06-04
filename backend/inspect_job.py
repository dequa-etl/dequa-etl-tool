import sys
import os
import json
from sqlalchemy import create_engine, text

DATABASE_URL = "postgresql://postgres_user:postgres_pass@postgres:5432/etl_saas_db"

def inspect_all_job_results():
    engine = create_engine(DATABASE_URL)
    with engine.connect() as conn:
        print("--- ALL VALIDATION RESULTS FOR JOB #83 ---")
        results = conn.execute(text("SELECT * FROM public.validation_results WHERE job_id = 83;")).fetchall()
        cols = conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'validation_results';")).fetchall()
        col_names = [c[0] for c in cols]
        
        for r in results:
            print("----------------------------------------")
            for name, val in zip(col_names, r):
                print(f"  {name}: {val}")
                
        print("\n--- PIPELINE ID 16 CONFIG ---")
        pipeline = conn.execute(text("SELECT * FROM public.pipelines WHERE id = 16;")).fetchone()
        if pipeline:
            p_cols = conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'pipelines';")).fetchall()
            p_col_names = [c[0] for c in p_cols]
            for name, val in zip(p_col_names, pipeline):
                print(f"  {name}: {val}")
                
            # Also get connection info
            src_conn_id = pipeline[p_col_names.index("source_conn_id")]
            tgt_conn_id = pipeline[p_col_names.index("target_conn_id")]
            
            for conn_label, conn_id in [("SOURCE", src_conn_id), ("TARGET", tgt_conn_id)]:
                print(f"\n--- {conn_label} CONNECTION INFO (ID: {conn_id}) ---")
                connection = conn.execute(text(f"SELECT * FROM public.data_connections WHERE id = {conn_id};")).fetchone()
                if connection:
                    c_cols = conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'data_connections';")).fetchall()
                    c_col_names = [c[0] for c in c_cols]
                    for name, val in zip(c_col_names, connection):
                        if name == "connection_details":
                            details = json.loads(val) if isinstance(val, str) else val
                            if "password" in details:
                                details["password"] = "********"
                            print(f"  {name}: {details}")
                        else:
                            print(f"  {name}: {val}")

if __name__ == "__main__":
    inspect_all_job_results()
