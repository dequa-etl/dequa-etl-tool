import requests
import json
import asyncio
import websockets

BASE_URL = "http://localhost:8000"

def run_tests():
    print("========================================")
    print("🚀 ETL AI Agent SaaS API Test Suite 🚀")
    print("========================================")
    
    results = []

    # 1. Health Check
    try:
        r = requests.get(f"{BASE_URL}/health")
        results.append(("GET /health", r.status_code == 200, r.json()))
    except Exception as e:
        results.append(("GET /health", False, str(e)))

    # 2. Auth Login (Expect 400 because database has no users yet)
    try:
        r = requests.post(f"{BASE_URL}/api/v1/auth/login", data={"username": "test@test.com", "password": "bad"})
        # 400 is expected because the user doesn't exist. This proves the logic works.
        results.append(("POST /api/v1/auth/login", r.status_code == 400, r.json())) 
    except Exception as e:
        results.append(("POST /api/v1/auth/login", False, str(e)))

    # 3. Tenants GET (Expect 401 Unauthorized because no JWT token is provided)
    try:
        r = requests.get(f"{BASE_URL}/api/v1/tenants/")
        # 401 is expected. This proves our get_current_user dependency injection works!
        results.append(("GET /api/v1/tenants/", r.status_code == 401, r.json()))
    except Exception as e:
        results.append(("GET /api/v1/tenants/", False, str(e)))

    # 4. Create Connection (Expect 200 Success)
    conn_payload = {
        "name": "Test Script Connection",
        "db_type": "oracle",
        "connection_details": {"host": "localhost"},
        "tenant_id": 1
    }
    try:
        r = requests.post(f"{BASE_URL}/api/v1/connections/", json=conn_payload)
        results.append(("POST /api/v1/connections/", r.status_code == 200, r.json()))
    except Exception as e:
        results.append(("POST /api/v1/connections/", False, str(e)))
        
    # 5. Get Connections for Tenant (Expect 200 Success)
    try:
        r = requests.get(f"{BASE_URL}/api/v1/connections/tenant/1")
        results.append(("GET /api/v1/connections/tenant/1", r.status_code == 200, r.json()))
    except Exception as e:
        results.append(("GET /api/v1/connections/tenant/1", False, str(e)))

    # Print Results nicely
    print("\n📊 TEST RESULTS:\n")
    for endpoint, passed, detail in results:
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"{status} - {endpoint}")
        print(f"   Response: {detail}\n")

if __name__ == "__main__":
    # Ensure requests library is installed before running
    try:
        import requests
    except ImportError:
        print("Please run: pip install requests")
        exit(1)
        
    run_tests()
