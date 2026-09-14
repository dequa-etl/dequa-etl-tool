import sqlite3
import json

conn = sqlite3.connect('etl_saas.db')
cursor = conn.cursor()

tables = [r[0] for r in cursor.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
print("Tables in etl_saas.db:", tables)

for t in tables:
    count = cursor.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
    print(f"Table: {t}, count: {count}")
    if "user" in t.lower() or "auth" in t.lower():
        rows = cursor.execute(f"SELECT * FROM {t}").fetchall()
        print(f"Rows in {t}:", rows)
