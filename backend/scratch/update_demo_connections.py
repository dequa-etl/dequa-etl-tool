import urllib.request
import urllib.parse
import json

data = urllib.parse.urlencode({'username': 'admin@dequa.com', 'password': 'password'}).encode()
req = urllib.request.Request('http://127.0.0.1:3000/api/v1/auth/login', data=data)
res = urllib.request.urlopen(req)
token = json.loads(res.read().decode())['access_token']

headers = {
    'Authorization': f'Bearer {token}',
    'Content-Type': 'application/json'
}

# Fetch connections
req = urllib.request.Request('http://127.0.0.1:3000/api/v1/connections/tenant/1', headers=headers)
res = urllib.request.urlopen(req)
conns = json.loads(res.read().decode()).get('items', [])

valid_details = {
    "host": "postgres",
    "port": 5432,
    "database": "etl_saas_db",
    "username": "postgres_user",
    "password": "postgres_pass"
}

for conn in conns:
    cid = conn['id']
    print(f"Updating Connection {cid}: {conn['name']}...")
    update_payload = {
        "name": conn['name'],
        "db_type": "postgresql",
        "connection_details": valid_details
    }
    req = urllib.request.Request(
        f"http://127.0.0.1:3000/api/v1/connections/{cid}",
        data=json.dumps(update_payload).encode(),
        headers=headers,
        method="PUT"
    )
    urllib.request.urlopen(req)

    # Test the connection
    req = urllib.request.Request(
        f"http://127.0.0.1:3000/api/v1/connections/test/{cid}",
        data=b'{}',
        headers=headers,
        method="POST"
    )
    test_res = json.loads(urllib.request.urlopen(req).read().decode())
    print(f"  Result: {test_res}")

print("\nAll connections updated with live database credentials!")
