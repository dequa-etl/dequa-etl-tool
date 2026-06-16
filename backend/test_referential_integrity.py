import sqlite3
import os
from sqlalchemy import create_engine, text

def test_ri():
    db_file = "ref_test.db"
    if os.path.exists(db_file):
        os.remove(db_file)
        
    print("Setting up ref_test.db sqlite database...")
    conn = sqlite3.connect(db_file)
    c = conn.cursor()
    c.execute("CREATE TABLE customers (id INTEGER PRIMARY KEY)")
    c.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER)")
    c.execute("INSERT INTO customers VALUES (1), (2), (3)")
    c.execute("INSERT INTO orders VALUES (101, 1), (102, 2), (103, 99), (104, NULL)")
    conn.commit()
    conn.close()

    # Replicate parsing & SQL generation logic from validation_engine.py
    constraint = "customers.id"
    col = "customer_id"
    tbl = "orders"

    parts = constraint.strip().split(".")
    if len(parts) == 1:
        parent_tbl = parts[0]
        parent_key = "id"
    elif len(parts) == 2:
        parent_tbl = parts[0]
        parent_key = parts[1]
    elif len(parts) == 3:
        parent_tbl = f"{parts[0]}.{parts[1]}"
        parent_key = parts[2]
    else:
        parent_tbl = parts[0]
        parent_key = "id"
        
    # SQLite quotes
    qfn = lambda x: f'"{x}"'
    qtfn = lambda x: f'"{x}"'

    q_child_col = qfn(col)
    q_parent_tbl = qtfn(parent_tbl)
    q_parent_key = qfn(parent_key)
    q_child_tbl = qtfn(tbl)

    engine = create_engine(f"sqlite:///{db_file}")
    with engine.begin() as connection:
        # Reconstruct the SQL executed in the backend
        sql_query = (
            f"SELECT COUNT(1) FROM {q_child_tbl} "
            f"WHERE {q_child_col} IS NOT NULL AND {q_child_col} NOT IN "
            f"(SELECT {q_parent_key} FROM {q_parent_tbl})"
        )
        fail_count = connection.execute(text(sql_query)).scalar()
        print("Fail count:", fail_count)
        
        assert fail_count == 1, f"Expected 1 failed row, got {fail_count}"
        
        # Reconstruct sample retrieval
        sample_sql = (
            f"SELECT {q_child_col} FROM {q_child_tbl} "
            f"WHERE {q_child_col} IS NOT NULL AND {q_child_col} NOT IN "
            f"(SELECT {q_parent_key} FROM {q_parent_tbl}) LIMIT 5"
        )
        sample_rows = connection.execute(text(sample_sql)).fetchall()
        sample_keys = [r[0] for r in sample_rows]
        print("Sample orphaned key values:", sample_keys)
        
        assert sample_keys == [99], f"Expected sample keys to be [99], got {sample_keys}"

    print("✅ Referential integrity SQL queries executed and verified successfully!")

    # Clean up test database file
    if os.path.exists(db_file):
        os.remove(db_file)
        print("Cleaned up ref_test.db")

if __name__ == '__main__':
    test_ri()
