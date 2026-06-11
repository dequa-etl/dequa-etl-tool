import duckdb
import os
conn = duckdb.connect(":memory:")
fpath = os.path.join("test_files", "Cost_Source.csv").replace("\\", "/")
conn.execute(f"CREATE OR REPLACE VIEW \"Cost_Source.csv\" AS SELECT * FROM read_csv_auto('{fpath}')")
print("View created.")
try:
    print(conn.execute('SELECT COUNT(*) FROM "Cost_Source.csv"').fetchone())
except Exception as e:
    print("Error querying view:", e)
