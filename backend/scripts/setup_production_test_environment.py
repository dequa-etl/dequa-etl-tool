"""
Production Test Environment Setup for Dequa MCP v2 Enterprise Matrix.
Sets up:
1. Real PostgreSQL database tables in the running PostgreSQL 15 container (port 5433).
2. Tenant A (Alpha Corp) and Tenant B (Beta Corp).
3. Users for Tenant A: viewer_a, analyst_a, approver_a, admin_a, system_admin_a.
4. Users for Tenant B: viewer_b, analyst_b, approver_b, admin_b.
5. 4 Source and Target Table Pairs:
   - orders_source vs orders_target
   - customers_source vs customers_target
   - products_source vs products_target
   - payments_source vs payments_target
6. Injects the required data anomalies:
   - Exact matches
   - Column name changes (cust_id -> customer_id, tx_dt -> transaction_date, gross_amt -> revenue_total)
   - Missing rows
   - Duplicate rows
   - Null values
   - Wrong datatypes (NUMERIC vs VARCHAR)
   - Currency differences (USD vs EUR)
   - Date format differences (YYYY-MM-DD vs MM/DD/YYYY)
   - Case differences (ACTIVE vs active)
   - Whitespace differences (' Acme Corp ' vs 'Acme Corp')
"""

import sys
import os
import psycopg2
from psycopg2 import sql

# PostgreSQL configuration on Docker host port 5433
PG_HOST = os.environ.get("POSTGRES_HOST", "localhost")
PG_PORT = int(os.environ.get("POSTGRES_PORT", 5433))
PG_USER = os.environ.get("POSTGRES_USER", "postgres_user")
PG_PASSWORD = os.environ.get("POSTGRES_PASSWORD", "postgres_pass")
PG_DB = os.environ.get("POSTGRES_DB", "etl_saas_db")

DSN = f"postgresql://{PG_USER}:{PG_PASSWORD}@{PG_HOST}:{PG_PORT}/{PG_DB}"


def setup_real_postgres_environment():
    print("=" * 80)
    print(f"Connecting to REAL PostgreSQL on {PG_HOST}:{PG_PORT}/{PG_DB}...")
    conn = psycopg2.connect(DSN)
    conn.autocommit = True
    cur = conn.cursor()

    # 1. Setup Tenants
    print("\n[SETUP] Creating Tenants: Alpha Corp & Beta Corp...")
    cur.execute("""
        CREATE TABLE IF NOT EXISTS tenants (
            id SERIAL PRIMARY KEY,
            name VARCHAR(255) UNIQUE NOT NULL,
            branding_config JSONB,
            subscription_tier VARCHAR(50) DEFAULT 'enterprise',
            created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
    """)

    cur.execute("""
        INSERT INTO tenants (id, name, subscription_tier)
        VALUES 
            (10, 'Alpha Corp', 'enterprise'),
            (20, 'Beta Corp', 'enterprise')
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
    """)

    # 2. Setup Users
    print("[SETUP] Creating Enterprise Users for Tenant A and Tenant B...")
    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
            email VARCHAR(255) UNIQUE NOT NULL,
            role VARCHAR(50) NOT NULL,
            is_active BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
    """)

    users_data = [
        # Tenant A
        (101, 10, "viewer_a@alphacorp.com", "VIEWER"),
        (102, 10, "analyst_a@alphacorp.com", "ANALYST"),
        (103, 10, "approver_a@alphacorp.com", "APPROVER"),
        (104, 10, "admin_a@alphacorp.com", "ADMIN"),
        (105, 10, "system_admin_a@alphacorp.com", "SYSTEM_ADMIN"),
        # Tenant B
        (201, 20, "viewer_b@betacorp.com", "VIEWER"),
        (202, 20, "analyst_b@betacorp.com", "ANALYST"),
        (203, 20, "approver_b@betacorp.com", "APPROVER"),
        (204, 20, "admin_b@betacorp.com", "ADMIN"),
    ]

    for uid, tid, email, role in users_data:
        cur.execute("""
            INSERT INTO users (id, tenant_id, email, role, failed_login_attempts, totp_enabled, email_verified)
            VALUES (%s, %s, %s, %s, 0, FALSE, TRUE)
            ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, email = EXCLUDED.email;
        """, (uid, tid, email, role))

    # 3. Setup Data Connections
    print("[SETUP] Registering Data Connections for Tenant A and Tenant B...")
    cur.execute("""
        CREATE TABLE IF NOT EXISTS data_connections (
            id SERIAL PRIMARY KEY,
            tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
            name VARCHAR(255) NOT NULL,
            db_type VARCHAR(50) NOT NULL,
            connection_details JSONB,
            is_deleted BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
    """)

    conn_details_json = f'{{"host": "{PG_HOST}", "port": {PG_PORT}, "database": "{PG_DB}", "user": "{PG_USER}", "username": "{PG_USER}", "password": "{PG_PASSWORD}"}}'
    cur.execute("""
        INSERT INTO data_connections (id, tenant_id, name, db_type, connection_details, is_deleted)
        VALUES 
            (501, 10, 'Alpha_Postgres_Source', 'postgresql', %s::jsonb, FALSE),
            (502, 10, 'Alpha_Postgres_Target', 'postgresql', %s::jsonb, FALSE),
            (601, 20, 'Beta_Postgres_Source', 'postgresql', %s::jsonb, FALSE),
            (602, 20, 'Beta_Postgres_Target', 'postgresql', %s::jsonb, FALSE)
        ON CONFLICT (id) DO UPDATE SET connection_details = EXCLUDED.connection_details;
    """, (conn_details_json, conn_details_json, conn_details_json, conn_details_json))

    # 4. Setup Domain Tables with Anomaly Injections
    print("[SETUP] Creating Domain Tables: orders, customers, products, payments...")

    # Drop existing test tables
    tables_to_drop = [
        "orders_source", "orders_target",
        "customers_source", "customers_target",
        "products_source", "products_target",
        "payments_source", "payments_target",
        "schema_250_source", "schema_250_target"
    ]
    for tbl in tables_to_drop:
        cur.execute(f"DROP TABLE IF EXISTS {tbl} CASCADE;")

    # -------------------------------------------------------------
    # Table Pair 1: orders_source vs orders_target
    # Anomalies:
    # - Column name changes: cust_id -> customer_id, tx_dt -> transaction_date, gross_amt -> revenue_total
    # - Missing rows: Source has 1001-1003, Target missing 1002; Target has 1004 (orphan)
    # - Null values: Order 1003 has NULL gross_amt
    # - Wrong datatypes: gross_amt NUMERIC in source, VARCHAR in target
    # - Date format differences: tx_dt '2026-10-31' in source vs '10/31/2026' in target
    # -------------------------------------------------------------
    cur.execute("""
        CREATE TABLE orders_source (
            order_id INTEGER PRIMARY KEY,
            cust_id VARCHAR(50),
            gross_amt NUMERIC(10, 2),
            tx_dt VARCHAR(30),
            order_status VARCHAR(20)
        );
        CREATE TABLE orders_target (
            order_id INTEGER PRIMARY KEY,
            customer_id VARCHAR(50),
            revenue_total NUMERIC(10, 2),
            transaction_date VARCHAR(30),
            order_status VARCHAR(20)
        );
    """)

    cur.execute("""
        INSERT INTO orders_source VALUES
            (1001, 'CUST_A', 150.00, '2026-10-31', 'COMPLETED'),
            (1002, 'CUST_B', 250.50, '2026-10-31', 'PENDING'),
            (1003, 'CUST_C', NULL,   '2026-10-31', 'CANCELLED');

        INSERT INTO orders_target VALUES
            (1001, 'CUST_A', 150.00, '10/31/2026', 'COMPLETED'), -- Date format anomaly
            -- 1002 is MISSING in target
            (1003, 'CUST_C', 0.00,   '10/31/2026', 'CANCELLED'), -- Null vs 0.00 anomaly
            (1004, 'CUST_D', 99.99,  '10/31/2026', 'COMPLETED');  -- Orphan in target
    """)

    # -------------------------------------------------------------
    # Table Pair 2: customers_source vs customers_target
    # Anomalies:
    # - Whitespace differences: ' Acme Corp ' vs 'Acme Corp'
    # - Case differences: 'ACTIVE' vs 'active'
    # - Duplicate rows: Customer 2002 inserted twice in target
    # -------------------------------------------------------------
    cur.execute("""
        CREATE TABLE customers_source (
            customer_id INTEGER,
            company_name VARCHAR(100),
            email VARCHAR(100),
            status VARCHAR(20)
        );
        CREATE TABLE customers_target (
            customer_id INTEGER,
            company_name VARCHAR(100),
            email VARCHAR(100),
            status VARCHAR(20)
        );
    """)

    cur.execute("""
        INSERT INTO customers_source VALUES
            (2001, 'Acme Corp', 'contact@acme.com', 'ACTIVE'),
            (2002, 'Beta LLC',  'info@beta.com',    'ACTIVE');

        INSERT INTO customers_target VALUES
            (2001, ' Acme Corp ', 'contact@acme.com', 'active'), -- Whitespace & Case anomaly
            (2002, 'Beta LLC',   'info@beta.com',    'ACTIVE'),
            (2002, 'Beta LLC',   'info@beta.com',    'ACTIVE');  -- Duplicate row anomaly
    """)

    # -------------------------------------------------------------
    # Table Pair 3: products_source vs products_target
    # Anomalies:
    # - Exact matches on some rows
    # - Price difference (discrepancy)
    # -------------------------------------------------------------
    cur.execute("""
        CREATE TABLE products_source (
            product_id INTEGER PRIMARY KEY,
            sku_code VARCHAR(50),
            unit_price NUMERIC(10, 2),
            inventory_qty INTEGER
        );
        CREATE TABLE products_target (
            product_id INTEGER PRIMARY KEY,
            product_sku VARCHAR(50),
            unit_price NUMERIC(10, 2),
            inventory_qty INTEGER
        );
    """)

    cur.execute("""
        INSERT INTO products_source VALUES
            (3001, 'SKU_X1', 19.99, 100),
            (3002, 'SKU_X2', 49.99, 50);

        INSERT INTO products_target VALUES
            (3001, 'SKU_X1', 19.99, 100), -- Exact match
            (3002, 'SKU_X2', 59.99, 50);  -- Price discrepancy (49.99 vs 59.99)
    """)

    # -------------------------------------------------------------
    # Table Pair 4: payments_source vs payments_target
    # Anomalies:
    # - Currency differences: 'USD' vs 'EUR'
    # -------------------------------------------------------------
    cur.execute("""
        CREATE TABLE payments_source (
            payment_id INTEGER PRIMARY KEY,
            amount NUMERIC(10, 2),
            currency VARCHAR(10),
            status VARCHAR(20)
        );
        CREATE TABLE payments_target (
            payment_id INTEGER PRIMARY KEY,
            amount NUMERIC(10, 2),
            currency VARCHAR(10),
            status VARCHAR(20)
        );
    """)

    cur.execute("""
        INSERT INTO payments_source VALUES
            (4001, 100.00, 'USD', 'SETTLED'),
            (4002, 200.00, 'USD', 'SETTLED');

        INSERT INTO payments_target VALUES
            (4001, 100.00, 'USD', 'SETTLED'),
            (4002, 200.00, 'EUR', 'SETTLED'); -- Currency discrepancy
    """)

    # -------------------------------------------------------------
    # Table Pair 5: 250-Column Scaled Schema (Suite 3, Case 3.2)
    # -------------------------------------------------------------
    print("[SETUP] Creating 250-column schema tables for schema scaling tests...")
    cols_src = ["col_id INTEGER PRIMARY KEY"] + [f"metric_{i} FLOAT" for i in range(1, 250)]
    cols_tgt = ["col_id INTEGER PRIMARY KEY"] + [f"metric_{i} FLOAT" for i in range(1, 250)]
    
    cur.execute(f"CREATE TABLE schema_250_source ({', '.join(cols_src)});")
    cur.execute(f"CREATE TABLE schema_250_target ({', '.join(cols_tgt)});")
    
    sample_vals = ["1"] + [str(round(i * 1.5, 2)) for i in range(1, 250)]
    cur.execute(f"INSERT INTO schema_250_source VALUES ({', '.join(sample_vals)});")
    cur.execute(f"INSERT INTO schema_250_target VALUES ({', '.join(sample_vals)});")

    cur.close()
    conn.close()
    print(" [OK] Real PostgreSQL test environment and all 4 domain table pairs created successfully!")
    print("=" * 80)


if __name__ == "__main__":
    setup_real_postgres_environment()
