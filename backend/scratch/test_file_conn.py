import requests
import json

res = requests.post('http://localhost:3000/api/v1/auth/login', data={'username': 'admin@dequa.com', 'password': 'password'})
token = res.json().get('access_token')
headers = {'Authorization': f'Bearer {token}'}

print("=== Querying customers.csv ===")
q = 'SELECT * FROM "customers.csv" LIMIT 5;'
r = requests.post('http://localhost:3000/api/v1/connections/test/9/query', headers=headers, json={'query': q})
print('Status:', r.status_code)
print('Response:', r.text)

print("\n=== Querying columns for customers.csv ===")
r_cols = requests.get('http://localhost:3000/api/v1/connections/9/tables/customers.csv/columns', headers=headers)
print('Columns status:', r_cols.status_code, r_cols.text)

print("\n=== Querying columns-with-types for customers.csv ===")
r_coltypes = requests.get('http://localhost:3000/api/v1/connections/9/tables/customers.csv/columns-with-types', headers=headers)
print('Columns with types status:', r_coltypes.status_code, r_coltypes.text)
