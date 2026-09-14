import duckdb

con = duckdb.connect(':memory:')
con.execute('CREATE VIEW "customers.csv" AS SELECT 1 AS id, \'admin@dequa.com\' AS email')
res = con.execute('SELECT "id", MD5(COALESCE(CAST("id" AS TEXT), \'NULL\') || \'|\' || COALESCE(CAST("email" AS TEXT), \'NULL\')) AS rhash FROM "customers.csv"').fetchall()
print("DuckDB MD5 result:", res)
