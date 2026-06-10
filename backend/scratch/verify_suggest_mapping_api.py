import sys
import os

# Adjust paths to make sure we can import app modules
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(__file__))))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(__file__))))

from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)

def verify_api():
    print("Logging in to get JWT token...")
    # Form data login
    login_response = client.post(
        "/api/v1/auth/login",
        data={"username": "admin@aegis.com", "password": "admin_password"}
    )
    print("Login status:", login_response.status_code)
    if login_response.status_code != 200:
        print("❌ Login failed:", login_response.text)
        return
        
    token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    print("\nCalling suggest-mapping endpoint...")
    mapping_response = client.post(
        "/api/v1/pipelines/suggest-mapping",
        headers=headers,
        json={
            "source_columns": ["id", "amount", "created_date", "cust_id"],
            "target_columns": ["id", "total_amount", "created_at", "customer_uuid"]
        }
    )
    print("Mapping status:", mapping_response.status_code)
    if mapping_response.status_code != 200:
        print("❌ Mapping failed:", mapping_response.text)
        return

    mappings = mapping_response.json()["mappings"]
    print("\nSuggested Mappings:")
    for m in mappings:
        print(f"  - {m['source']} ➔ {m['target']} | Conf={m['confidence']} | Key={m['is_key']} | Reason: {m['reason']}")

    print("\n✅ Smart column mapping API verified successfully E2E!")

if __name__ == '__main__':
    verify_api()
