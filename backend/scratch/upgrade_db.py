import sqlite3
import os

db_paths = ["backend/etl_saas.db", "etl_saas.db"]

COLUMNS_TO_ADD = [
    ("tenants", "ip_allowlist", "JSON"),
    ("tenants", "stripe_customer_id", "VARCHAR"),
    ("tenants", "stripe_subscription_id", "VARCHAR"),
    ("tenants", "stripe_price_id", "VARCHAR"),
    ("tenants", "stripe_status", "VARCHAR DEFAULT 'active'"),
    ("tenants", "trial_ends_at", "DATETIME"),
    ("tenants", "license_key", "VARCHAR"),
    ("tenants", "license_tier", "VARCHAR DEFAULT 'trial'"),
    ("tenants", "license_expires_at", "DATETIME"),
    ("tenants", "license_max_users", "INTEGER DEFAULT 4"),
    ("tenants", "license_customer_name", "VARCHAR"),
    ("pipeline_audit_logs", "previous_hash", "VARCHAR"),
    ("pipeline_audit_logs", "entry_hash", "VARCHAR")
]

for path in db_paths:
    if os.path.exists(path):
        print(f"Upgrading database: {path}")
        conn = sqlite3.connect(path)
        cursor = conn.cursor()
        
        for table, col, col_type in COLUMNS_TO_ADD:
            try:
                cursor.execute(f"ALTER TABLE {table} ADD COLUMN {col} {col_type};")
                print(f"  Added {col} to {table}")
            except sqlite3.OperationalError as e:
                print(f"  {table} {col}: {e}")
                
        conn.commit()
        conn.close()
    else:
        print(f"Database not found: {path}")
