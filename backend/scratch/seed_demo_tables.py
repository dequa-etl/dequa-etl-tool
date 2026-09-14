import psycopg2
from datetime import datetime, timedelta
import random

def seed_database():
    print("Connecting to live PostgreSQL container...")
    conn = psycopg2.connect(
        host="localhost",
        port=5433,
        dbname="etl_saas_db",
        user="postgres_user",
        password="postgres_pass"
    )
    cursor = conn.cursor()

    print("Creating demo tables: raw_orders, staging_orders, dim_customers, silver_orders...")

    # 1. Dim Customers (with PII for AI Governance tests)
    cursor.execute("""
        DROP TABLE IF EXISTS dim_customers CASCADE;
        CREATE TABLE dim_customers (
            customer_id SERIAL PRIMARY KEY,
            full_name VARCHAR(100),
            email VARCHAR(120),
            phone VARCHAR(30),
            ssn VARCHAR(20),
            credit_card_mask VARCHAR(30),
            country VARCHAR(50),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    """)

    customers_data = [
        ('Alice Johnson', 'alice.johnson@example.com', '+1-555-0101', '123-45-6789', '4111-XXXX-XXXX-1111', 'United States'),
        ('Bob Smith', 'bob.smith@techcorp.io', '+1-555-0102', '987-65-4321', '5500-XXXX-XXXX-2222', 'Canada'),
        ('Carlos Rodriguez', 'carlos.r@solutions.es', '+34-91-123456', '555-12-3456', '3782-XXXXXX-0005', 'Spain'),
        ('Diana Prince', 'diana.prince@amazon.co.uk', '+44-20-7946-0958', '333-22-1111', '4000-XXXX-XXXX-9999', 'United Kingdom'),
        ('Ethan Hunt', 'ethan.hunt@imf.gov', '+1-555-0199', '999-00-1122', '6011-XXXX-XXXX-4444', 'United States'),
    ]

    for c in customers_data:
        cursor.execute("""
            INSERT INTO dim_customers (full_name, email, phone, ssn, credit_card_mask, country)
            VALUES (%s, %s, %s, %s, %s, %s);
        """, c)

    # 2. Raw Orders (Source)
    cursor.execute("""
        DROP TABLE IF EXISTS raw_orders CASCADE;
        CREATE TABLE raw_orders (
            order_id INT PRIMARY KEY,
            customer_id INT,
            order_status VARCHAR(50),
            total_amount NUMERIC(10, 2),
            currency VARCHAR(10),
            order_date TIMESTAMP
        );
    """)

    # 3. Staging Orders (Target with slight discrepancies for Data Diff testing)
    cursor.execute("""
        DROP TABLE IF EXISTS staging_orders CASCADE;
        CREATE TABLE staging_orders (
            order_id INT PRIMARY KEY,
            customer_id INT,
            order_status VARCHAR(50),
            total_amount NUMERIC(10, 2),
            currency VARCHAR(10),
            order_date TIMESTAMP
        );
    """)

    orders = [
        (1001, 1, 'COMPLETED', 149.99, 'USD', datetime.now() - timedelta(days=5)),
        (1002, 2, 'PROCESSING', 89.50, 'USD', datetime.now() - timedelta(days=4)),
        (1003, 3, 'COMPLETED', 299.00, 'EUR', datetime.now() - timedelta(days=3)),
        (1004, 4, 'CANCELLED', 45.00, 'GBP', datetime.now() - timedelta(days=2)),
        (1005, 5, 'COMPLETED', 1250.00, 'USD', datetime.now() - timedelta(days=1)),
        (1006, 1, 'COMPLETED', 75.25, 'USD', datetime.now()),
    ]

    for o in orders:
        cursor.execute("""
            INSERT INTO raw_orders (order_id, customer_id, order_status, total_amount, currency, order_date)
            VALUES (%s, %s, %s, %s, %s, %s);
        """, o)

        # In staging_orders, insert with 1 value changed and 1 missing to test data diff reconciliation!
        if o[0] == 1002:
            # Price difference (89.50 vs 85.00)
            cursor.execute("""
                INSERT INTO staging_orders (order_id, customer_id, order_status, total_amount, currency, order_date)
                VALUES (%s, %s, %s, %s, %s, %s);
            """, (1002, 2, 'PROCESSING', 85.00, 'USD', o[5]))
        elif o[0] == 1006:
            # Status difference ('COMPLETED' vs 'PENDING')
            cursor.execute("""
                INSERT INTO staging_orders (order_id, customer_id, order_status, total_amount, currency, order_date)
                VALUES (%s, %s, %s, %s, %s, %s);
            """, (1006, 1, 'PENDING', 75.25, 'USD', o[5]))
        elif o[0] != 1005: # 1005 missing from staging (orphan record test)
            cursor.execute("""
                INSERT INTO staging_orders (order_id, customer_id, order_status, total_amount, currency, order_date)
                VALUES (%s, %s, %s, %s, %s, %s);
            """, o)

    conn.commit()
    cursor.close()
    conn.close()
    print("✅ Successfully seeded demo tables (dim_customers, raw_orders, staging_orders) into PostgreSQL!")

if __name__ == "__main__":
    seed_database()
