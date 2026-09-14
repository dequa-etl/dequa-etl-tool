import urllib.request
import urllib.parse
import json
import traceback

BASE_URL = "http://localhost:3000"

def run_tests():
    print("=" * 70)
    print("      DEQUA ETL — COMPREHENSIVE END-TO-END API AUDIT        ")
    print("=" * 70)

    # 1. Health checks
    for path in ["/healthz", "/readyz"]:
        try:
            res = urllib.request.urlopen(f"{BASE_URL}{path}", timeout=5)
            print(f"[OK] {path}: {res.status} {res.read().decode()}")
        except Exception as e:
            print(f"[FAIL] {path}: {e}")

    # 2. Login to obtain token
    token = None
    try:
        data = urllib.parse.urlencode({"username": "admin@dequa.com", "password": "password"}).encode()
        req = urllib.request.Request(f"{BASE_URL}/api/v1/auth/login", data=data)
        res = urllib.request.urlopen(req, timeout=5)
        body = json.loads(res.read().decode())
        token = body.get("access_token")
        print(f"[OK] /api/v1/auth/login: 200 OK (Token length: {len(token) if token else 0})")
    except Exception as e:
        print(f"[FAIL] /api/v1/auth/login FAILED: {e}")
        return

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "X-Environment-Id": "0"
    }

    # 3. Fetch OpenAPI schema
    try:
        req = urllib.request.Request(f"{BASE_URL}/api/v1/openapi.json", headers=headers)
        res = urllib.request.urlopen(req, timeout=5)
        spec = json.loads(res.read().decode())
        paths = spec.get("paths", {})
        print(f"[OK] Loaded OpenAPI spec: {len(paths)} unique endpoint paths found.\n")
    except Exception as e:
        print(f"[FAIL] Could not load openapi.json: {e}")
        return

    results = []

    # 4. Test endpoints
    for path_template, methods in sorted(paths.items()):
        for method, details in methods.items():
            if method.upper() not in ["GET", "POST"]:
                continue
            
            # Skip routes requiring path parameters we don't have unless we can mock them
            if "{" in path_template and not any(p in path_template for p in ["{table_name}", "{connection_id}", "{id}", "{tenant_id}"]):
                continue

            test_path = path_template
            test_path = test_path.replace("{table_name}", "silver_customer_orders")
            test_path = test_path.replace("{connection_id}", "1")
            test_path = test_path.replace("{tenant_id}", "1")
            test_path = test_path.replace("{id}", "1")

            url = f"{BASE_URL}/api/v1{test_path}" if not test_path.startswith("/api/v1") else f"{BASE_URL}{test_path}"

            body = None
            if method.upper() == "POST":
                # Sample payload heuristics
                if "suggest-rules" in test_path or "analyze-error" in test_path or "playground" in test_path:
                    body = json.dumps({"prompt": "test prompt", "connection_id": 1}).encode()
                elif "evaluate-pr" in test_path:
                    body = json.dumps({"pr_number": 42, "pr_title": "test", "changed_models": ["orders"]}).encode()
                elif "generate" in test_path:
                    body = json.dumps({"domain": "ecommerce", "row_count": 10}).encode()
                elif "inject-chaos" in test_path:
                    body = json.dumps({"chaos_recipe": "null_spikes", "data": [{"id": 1, "amt": 100}]}).encode()
                elif "apply-masking" in test_path:
                    body = json.dumps({"data": [{"email": "test@test.com"}], "policies": {}}).encode()
                elif "simulate-blast-radius" in test_path:
                    body = json.dumps({"table_name": "raw_orders", "column_name": "user_id"}).encode()
                elif "time-travel-diff" in test_path:
                    body = json.dumps({"table_name": "iceberg_orders", "snapshot_a": "s1", "snapshot_b": "s2"}).encode()
                elif "replay" in test_path:
                    body = json.dumps({"message_ids": ["dlq-001"]}).encode()
                elif "purge" in test_path:
                    body = json.dumps({"message_ids": ["dlq-001"]}).encode()
                elif "compare-records" in test_path:
                    body = json.dumps({"source_records": [{"id": 1, "v": 10}], "target_records": [{"id": 1, "v": 20}], "key_columns": ["id"]}).encode()
                elif "budgets" in test_path:
                    body = json.dumps({"warehouse_name": "SNOWFLAKE_PROD_WH", "monthly_quota_usd": 5000.0}).encode()
                else:
                    body = json.dumps({}).encode()

            try:
                req = urllib.request.Request(url, data=body, headers=headers, method=method.upper())
                res = urllib.request.urlopen(req, timeout=5)
                status = res.status
                results.append((method.upper(), test_path, status, "OK"))
                print(f"  [{status}] {method.upper()} {test_path}")
            except urllib.error.HTTPError as e:
                status = e.code
                detail = ""
                try:
                    detail = e.read().decode()[:80]
                except:
                    pass
                results.append((method.upper(), test_path, status, detail))
                print(f"  [{status}] {method.upper()} {test_path} -> {detail}")
            except Exception as e:
                results.append((method.upper(), test_path, 0, str(e)))
                print(f"  [ERR] {method.upper()} {test_path} -> {e}")

    print("\n" + "=" * 70)
    print("                    AUDIT SUMMARY RESULTS                     ")
    print("=" * 70)
    total = len(results)
    success = [r for r in results if 200 <= r[2] < 300]
    client_err = [r for r in results if 400 <= r[2] < 500]
    server_err = [r for r in results if r[2] >= 500 or r[2] == 0]

    print(f"Total endpoints tested: {total}")
    print(f"[PASS] Success (2xx): {len(success)}")
    print(f"[INFO] Client input validation (4xx expected for dummy inputs): {len(client_err)}")
    print(f"[FAIL] Server errors (5xx/failures): {len(server_err)}")

    if server_err:
        print("\n--- Critical Failures (5xx / Crashes) ---")
        for m, p, s, d in server_err:
            print(f"  [{s}] {m} {p} -> {d}")

if __name__ == "__main__":
    run_tests()
