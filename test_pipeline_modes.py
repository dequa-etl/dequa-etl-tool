import requests
import json
import time

res = requests.post('http://localhost:3000/api/v1/auth/login', data={'username': 'admin@dequa.com', 'password': 'password'})
token = res.json().get('access_token')
headers = {'Authorization': f'Bearer {token}'}

def test_pipeline(name, src_conn, tgt_conn, src_tbl, tgt_tbl, keys, compare, mode):
    print(f"\n--- Testing: {name} | Mode: {mode} ---", flush=True)
    pipe_payload = {
        "name": f"{name} ({mode})",
        "source_conn_id": src_conn,
        "target_conn_id": tgt_conn,
        "source_table": src_tbl,
        "target_table": tgt_tbl,
        "key_columns": keys,
        "compare_columns": compare,
        "format_config": {"validation_mode": mode},
        "tenant_id": 1,
        "environment_id": 1
    }
    create_res = requests.post('http://localhost:3000/api/v1/pipelines/?tenant_id=1', headers=headers, json=pipe_payload)
    if create_res.status_code not in (200, 201):
        print(f"Failed to create pipeline: {create_res.status_code} {create_res.text}", flush=True)
        return
    pipe_id = create_res.json().get('id')

    run_res = requests.post(f'http://localhost:3000/api/v1/pipelines/{pipe_id}/run?tenant_id=1', headers=headers)
    if run_res.status_code != 200:
        print(f"Failed to trigger run: {run_res.status_code} {run_res.text}", flush=True)
        return
    job_id = run_res.json().get('id')

    for i in range(20):
        time.sleep(1)
        job = requests.get(f'http://localhost:3000/api/v1/pipelines/jobs/{job_id}', headers=headers).json()
        status = job.get('status')
        if status in ('passed', 'failed', 'mismatch', 'error'):
            print(f"Result: {status} (in {i+1}s)", flush=True)
            if job.get('anomalies'):
                print("Anomalies:", job.get('anomalies'), flush=True)
            # Print last few log lines
            raw_log = job.get('step_log') or []
            log_lines = raw_log if isinstance(raw_log, list) else raw_log.split('\n')
            for line in log_lines[-6:]:
                if str(line).strip():
                    print("  Log:", str(line).strip(), flush=True)
            return status
    print("Timed out! Last state:", job.get('status'), job.get('current_step'), flush=True)
    return 'timeout'

print("=== 1. FILE TO FILE MODES ===", flush=True)
for mode in ['full', 'row_count_only', 'aggregate_only', 'full_row_diff', 'schema_only']:
    test_pipeline("File-to-File", 9, 9, "customers.csv", "customers.csv", ["id"], ["name", "email", "status"], mode)

print("\n=== 2. FILE TO POSTGRESQL (CROSS-DB) MODES ===", flush=True)
# Connection 8 is Postgres (ShopFast Warehouse), let's see what tables it has
r_tables = requests.get('http://localhost:3000/api/v1/connections/8/tables', headers=headers).json()
print("Postgres tables:", r_tables, flush=True)

# Test File (9) to Postgres (8)
for mode in ['full', 'row_count_only', 'aggregate_only', 'full_row_diff', 'schema_only']:
    test_pipeline("File-to-Postgres", 9, 8, "customers.csv", "public.shopfast_customers", ["id"], ["email", "status"], mode)
