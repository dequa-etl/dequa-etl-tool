import duckdb
try:
    c = duckdb.connect(':memory:')
    c.execute('SELECT COUNT(*) FROM "Cost_Source.csv"')
except Exception as e:
    print("ERROR:", e)