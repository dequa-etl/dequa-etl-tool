import sqlite3
import os

db_paths = ["backend/etl_saas.db", "etl_saas.db"]

for path in db_paths:
    if os.path.exists(path):
        print(f"Upgrading database: {path}")
        conn = sqlite3.connect(path)
        cursor = conn.cursor()
        
        # Add ip_allowlist column to tenants if not exists
        try:
            cursor.execute("ALTER TABLE tenants ADD COLUMN ip_allowlist JSON;")
            print("  Added ip_allowlist to tenants")
        except sqlite3.OperationalError as e:
            print(f"  tenants ip_allowlist: {e}")
            
        # Add previous_hash and entry_hash columns to pipeline_audit_logs if not exists
        try:
            cursor.execute("ALTER TABLE pipeline_audit_logs ADD COLUMN previous_hash VARCHAR;")
            print("  Added previous_hash to pipeline_audit_logs")
        except sqlite3.OperationalError as e:
            print(f"  pipeline_audit_logs previous_hash: {e}")
            
        try:
            cursor.execute("ALTER TABLE pipeline_audit_logs ADD COLUMN entry_hash VARCHAR;")
            print("  Added entry_hash to pipeline_audit_logs")
        except sqlite3.OperationalError as e:
            print(f"  pipeline_audit_logs entry_hash: {e}")
            
        conn.commit()
        conn.close()
    else:
        print(f"Database not found: {path}")
