import sqlite3
import os
from datetime import datetime

# Remove old db and create fresh
if os.path.exists('etl_saas.db'):
    os.remove('etl_saas.db')

conn = sqlite3.connect('etl_saas.db')
c = conn.cursor()

from sqlalchemy import create_engine
from app.database.models import Base
engine = create_engine('sqlite:///./etl_saas.db')
Base.metadata.create_all(bind=engine)

# Drop and recreate incidents table with proper schema
c.execute("DROP TABLE IF EXISTS incidents")

c.execute("""
CREATE TABLE incidents (
    id INTEGER PRIMARY KEY,
    pipeline_id INTEGER NOT NULL,
    job_id INTEGER,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL,
    severity TEXT NOT NULL,
    assigned_to TEXT,
    jira_ticket_id TEXT,
    servicenow_ticket_id TEXT,
    ticket_provider TEXT,
    ticket_url TEXT,
    is_archived INTEGER DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    ai_suggested_severity TEXT,
    environment_id INTEGER,
    tenant_id INTEGER NOT NULL
)
""")

# Insert incidents
inc1 = (1, 1, None, 'Recon mismatch detected', 'Order reconciliation mismatch between raw and staging', 'open', 'CRITICAL', 'admin@dequa.com', 'INC-001', None, 'jira', 'https://jira.example.com/INC-001', 0, datetime.utcnow(), datetime.utcnow(), 'critical', 1, 1)
inc2 = (2, 1, None, 'Schema drift alert', 'Column count mismatch in dim_customers', 'open', 'WARNING', 'data_eng@dequa.com', 'INC-002', None, 'jira', 'https://jira.example.com/INC-002', 0, datetime.utcnow(), datetime.utcnow(), 'warning', 1, 1)
inc3 = (3, 2, None, 'Pipeline timeout', 'Validation pipeline exceeded time limit', 'open', 'HIGH', 'team@dequa.com', 'INC-003', None, 'servicenow', 'https://servicenow.example.com/INC-003', 0, datetime.utcnow(), datetime.utcnow(), 'high', 1, 1)

c.execute("INSERT INTO incidents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", inc1)
c.execute("INSERT INTO incidents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", inc2)
c.execute("INSERT INTO incidents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", inc3)

# Create other needed tables
c.execute("""CREATE TABLE raw_orders (
    order_id INTEGER PRIMARY KEY,
    total_amount REAL,
    order_status TEXT,
    order_date TEXT,
    customer_id INTEGER
)""")

c.execute("""CREATE TABLE staging_orders (
    order_id INTEGER PRIMARY KEY,
    total_amount REAL,
    order_status TEXT,
    order_date TEXT,
    customer_id INTEGER
)""")

c.execute("""CREATE TABLE dim_customers (
    customer_id INTEGER PRIMARY KEY,
    full_name TEXT,
    email TEXT,
    phone TEXT,
    ssn TEXT,
    credit_card TEXT,
    country TEXT,
    total_spend REAL
)""")

# Insert raw_orders data
raw_data = [
    (1, 150.00, 'completed', '2026-09-01', 101),
    (2, 200.50, 'pending', '2026-09-02', 102),
    (3, 75.00, 'completed', '2026-09-03', 103),
    (4, 300.00, 'shipped', '2026-09-04', 104),
    (5, 125.75, 'cancelled', '2026-09-05', 105),
    (1002, 500.00, 'completed', '2026-09-10', 201),
    (1006, 350.50, 'pending', '2026-09-11', 202),
]
c.executemany('INSERT INTO raw_orders VALUES (?, ?, ?, ?, ?)', raw_data)

# Insert staging_orders data (with discrepancies)
staging_data = [
    (1, 150.00, 'completed', '2026-09-01', 101),
    (2, 200.00, 'pending', '2026-09-02', 102),
    (3, 75.00, 'completed', '2026-09-03', 103),
    (4, 300.00, 'shipped', '2026-09-04', 104),
    (5, 125.75, 'active', '2026-09-05', 105),
    (1002, 500.00, 'completed', '2026-09-10', 201),
    (1006, 300.00, 'pending', '2026-09-11', 202),
]
c.executemany('INSERT INTO staging_orders VALUES (?, ?, ?, ?, ?)', staging_data)

# Insert dim_customers data
cust_data = [
    (1, 'Alice Johnson', 'alice.j@enterprise.com', '+1-555-0199', '987-65-4321', '4532-7590-1234-5678', 'United States', 1450.00),
    (2, 'Bob Smith', 'bob.smith@techcorp.io', '+1-555-0144', '987-65-8899', '5412-8800-9876-5432', 'Canada', 820.50),
    (3, 'Carol Williams', 'carol.w@data.com', '+1-555-0188', '111-22-3344', '4111-1111-1111-1111', 'United States', 2100.00),
]
c.executemany('INSERT INTO dim_customers VALUES (?, ?, ?, ?, ?, ?, ?, ?)', cust_data)

conn.commit()

print('incidents count:', c.execute('SELECT count(*) FROM incidents').fetchone()[0])
print('raw_orders count:', c.execute('SELECT count(*) FROM raw_orders').fetchone()[0])
print('staging_orders count:', c.execute('SELECT count(*) FROM staging_orders').fetchone()[0])
print('dim_customers count:', c.execute('SELECT count(*) FROM dim_customers').fetchone()[0])

conn.close()
print('Database seeded successfully!')