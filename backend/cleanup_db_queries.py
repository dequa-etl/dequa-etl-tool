import sys
import os
from sqlalchemy import create_engine, text

DATABASE_URL = "postgresql://postgres_user:postgres_pass@postgres:5432/etl_saas_db"

def cleanup_queries():
    engine = create_engine(DATABASE_URL)
    with engine.connect() as conn:
        print("--- ACTIVE POSTGRESQL QUERIES ---")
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
                print("No long-running active queries found.")
                return
                
            for q in queries:
                print(f"PID: {q[0]} | Duration: {q[1]} | State: {q[3]} | Query: {q[2][:300]}")
                
            print("\n⚡ Terminating long-running active validation/reconciliation queries...")
            for q in queries:
                pid = q[0]
                # Bypassing the current query check itself
                conn.execute(text(f"SELECT pg_terminate_backend({pid});"))
                print(f"  Successfully terminated PID {pid}!")
                
        except Exception as e:
            print(f"Error checking active queries: {e}")

if __name__ == "__main__":
    cleanup_queries()
