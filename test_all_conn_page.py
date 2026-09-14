import requests
import json
import io

res = requests.post('http://localhost:3000/api/v1/auth/login', data={'username': 'admin@dequa.com', 'password': 'password'})
token = res.json().get('access_token')
headers = {'Authorization': f'Bearer {token}'}

print("=== 1. Create a new file connection ===")
create_payload = {
    "name": "Test Local File Connection",
    "db_type": "file",
    "connection_details": {
        "folder_path": "test_files",
        "database": "test_files",
        "host": "localhost"
    },
    "tenant_id": 1,
    "environment_id": 1
}
r_create = requests.post('http://localhost:3000/api/v1/connections/', headers=headers, json=create_payload)
print("Create response:", r_create.status_code, r_create.text)
conn_id = r_create.json().get('id') if r_create.status_code in (200, 201) else None

if conn_id:
    print(f"\n=== 2. Test Connection (ID: {conn_id}) ===")
    r_test = requests.post(f'http://localhost:3000/api/v1/connections/test/{conn_id}', headers=headers)
    print("Test connection response:", r_test.status_code, r_test.text)

    print(f"\n=== 3. List Files (ID: {conn_id}) ===")
    r_files = requests.get(f'http://localhost:3000/api/v1/connections/{conn_id}/files', headers=headers)
    print("List files response:", r_files.status_code, r_files.text)

    print(f"\n=== 4. List Tables (ID: {conn_id}) ===")
    r_tables = requests.get(f'http://localhost:3000/api/v1/connections/{conn_id}/tables', headers=headers)
    print("List tables response:", r_tables.status_code, r_tables.text)

    print(f"\n=== 5. Upload File (ID: {conn_id}) ===")
    dummy_csv = "id,product,price,category\n1,Widget,9.99,Tools\n2,Gadget,19.99,Electronics\n3,Doodad,4.99,Tools\n"
    files = {'file': ('products.csv', io.BytesIO(dummy_csv.encode('utf-8')), 'text/csv')}
    r_upload = requests.post(f'http://localhost:3000/api/v1/connections/{conn_id}/upload', headers=headers, files=files)
    print("Upload response:", r_upload.status_code, r_upload.text)

    print(f"\n=== 6. Query Runner on products.csv (ID: {conn_id}) ===")
    r_query = requests.post(f'http://localhost:3000/api/v1/connections/test/{conn_id}/query', headers=headers, json={'query': 'SELECT * FROM "products.csv" LIMIT 5;'})
    print("Query response:", r_query.status_code, r_query.text)

    print(f"\n=== 7. Query Runner without quotes (SELECT * FROM products.csv LIMIT 5;) ===")
    r_query_noquote = requests.post(f'http://localhost:3000/api/v1/connections/test/{conn_id}/query', headers=headers, json={'query': 'SELECT * FROM products.csv LIMIT 5;'})
    print("Query without quotes response:", r_query_noquote.status_code, r_query_noquote.text)

    print(f"\n=== 8. Delete uploaded file (ID: {conn_id}) ===")
    r_del = requests.delete(f'http://localhost:3000/api/v1/connections/{conn_id}/files/products.csv', headers=headers)
    print("Delete file response:", r_del.status_code, r_del.text)
