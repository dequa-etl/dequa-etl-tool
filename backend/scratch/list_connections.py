import urllib.request
import urllib.parse
import json

data = urllib.parse.urlencode({'username': 'admin@dequa.com', 'password': 'password'}).encode()
req = urllib.request.Request('http://127.0.0.1:3000/api/v1/auth/login', data=data)
res = urllib.request.urlopen(req)
token = json.loads(res.read().decode())['access_token']

req = urllib.request.Request('http://127.0.0.1:3000/api/v1/connections/tenant/1', headers={'Authorization': f'Bearer {token}'})
res = urllib.request.urlopen(req)
data = json.loads(res.read().decode())
print(f"Total Connections for Tenant 1: {data.get('total')}")
for c in data.get('items', []):
    print(f"ID: {c.get('id')} | Name: {c.get('name')} | Type: {c.get('db_type')} | Details: {c.get('connection_details')}")
