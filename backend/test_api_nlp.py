import requests
import json


def main():
    # Login as admin to get token
    login_data = {
        "username": "super@dequa.com",
        "password": "password"
    }
    session = requests.Session()
    res = session.post("http://localhost:8000/api/v1/auth/login", data=login_data)
    if res.status_code != 200:
        print("Login failed:", res.status_code, res.text)
        raise SystemExit(1)

    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Test 1: User prompt
    prompt1 = "Run a single-table audit on @postgres.orders with primary key #order_id. Ensure #customer_id is not null, #total_amount has min 0, and freshness within 2h. use this and test"
    r1 = session.post("http://localhost:8000/api/v1/pipelines/nlp-suggest", json={"prompt": prompt1, "tenant_id": 1}, headers=headers)
    print("--- Test 1 Response (User prompt) ---")
    print("Status:", r1.status_code)
    print(json.dumps(r1.json(), indent=2))

    # Test 2: Invalid DB
    prompt2 = "Run audit on @fake_database.orders"
    r2 = session.post("http://localhost:8000/api/v1/pipelines/nlp-suggest", json={"prompt": prompt2, "tenant_id": 1}, headers=headers)
    print("\n--- Test 2 Response (Invalid DB) ---")
    print("Status:", r2.status_code)
    print(json.dumps(r2.json(), indent=2))

    # Test 3: Invalid Table
    prompt3 = "Run audit on @postgres.fake_table_xyz"
    r3 = session.post("http://localhost:8000/api/v1/pipelines/nlp-suggest", json={"prompt": prompt3, "tenant_id": 1}, headers=headers)
    print("\n--- Test 3 Response (Invalid Table) ---")
    print("Status:", r3.status_code)
    print(json.dumps(r3.json(), indent=2))

    # Test 4: Invalid PK
    prompt4 = "Run audit on @postgres.orders with primary key #fake_column"
    r4 = session.post("http://localhost:8000/api/v1/pipelines/nlp-suggest", json={"prompt": prompt4, "tenant_id": 1}, headers=headers)
    print("\n--- Test 4 Response (Invalid Column) ---")
    print("Status:", r4.status_code)
    print(json.dumps(r4.json(), indent=2))


if __name__ == "__main__":
    main()