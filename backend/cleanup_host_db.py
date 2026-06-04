import sys
import os
import json
from sqlalchemy import create_engine, text

DATABASE_URL = "postgresql://postgres_user:postgres_pass@postgres:5432/etl_saas_db"

def cleanup_host_queries():
    # 1. Fetch unmasked credentials from connection ID 5
    engine = create_engine(DATABASE_URL)
    with engine.connect() as conn:
        row = conn.execute(text("SELECT connection_details FROM public.data_connections WHERE id = 5;")).fetchone()
        if not row:
            print("Connection ID 5 not found!")
            return
        details = json.loads(row[0]) if isinstance(row[0], str) else row[0]
        
    host = details.get("host", "host.docker.internal")
    port = details.get("port", 5432)
    db_name = details.get("database", "postgres")
    user = details.get("username", "postgres")
    password = details.get("password")
    
    # 2. Connect to the host database
    host_db_url = f"postgresql://{user}:{password}@{host}:{port}/{db_name}"
    print(f"Connecting to host database at {host}:{port}/{db_name}...")
    host_engine = create_engine(host_db_url)
    
    with host_engine.connect() as conn:
        print("--- ACTIVE HOST DATABASE QUERIES ---")
        try:
            # List all active queries running for more than 5 seconds (excluding pg_stat_activity queries)
            queries = conn.execute(text("""
                SELECT pid, now() - query_start AS duration, query, state 
                FROM pg_stat_activity 
                WHERE state = 'active' 
                  AND query NOT LIKE '%pg_stat_activity%'
                  AND now() - query_start > interval '5 seconds';
            """)).fetchall()
            
            if not queries:
                print("No long-running active queries found on host database.")
                return
                
            for q in queries:
                print(f"PID: {q[0]} | Duration: {q[1]} | State: {q[3]} | Query: {q[2][:300]}")
                
            print("\n⚡ Terminating long-running active queries on host database...")
            for q in queries:
                pid = q[0]
                conn.execute(text(f"SELECT pg_terminate_backend({pid});"))
                print(f"  Successfully terminated PID {pid} on host database!")
                
        except Exception as e:
            print(f"Error checking active queries on host: {e}")

if __name__ == "__main__":
    cleanup_host_queries()
