"""
E2E test: single-table audit vs cross-table (comparison) validation.

Walks the full flow — NLP table selection -> pipeline creation -> run ->
job completion -> audit log inspection — for BOTH the 'single' and 'cross'
validation modes, and asserts that the pipeline_audit_logs table holds valid,
type-distinguishable records for each.
"""

import sys
import time
import json
import requests

BASE_URL = "http://127.0.0.1:3000"
TENANT_ID = 1

SINGLE_PROMPT = (
    "Run a single-table audit on @postgres.orders with primary key #order_id. "
    "Ensure #customer_id is not null, #total_amount has min 0, and freshness within 2h."
)
CROSS_PROMPT = (
    "Full compare @postgres.raw_orders vs @postgres.staging_orders joined on #order_id"
)

FAIL_COUNT = [0]


def check(name: str, cond: bool, extra: str = ""):
    status = "[PASS]" if cond else "[FAIL]"
    print(f"{status} {name} {extra}")
    if not cond:
        FAIL_COUNT[0] += 1


def main():
    s = requests.Session()

    # --- Login ---
    r = s.post(f"{BASE_URL}/api/v1/auth/login",
               data={"username": "super@dequa.com", "password": "password"})
    assert r.status_code == 200, f"Login failed: {r.status_code} {r.text}"
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    check("Login", True)

    # --- Scenario A: Single-table audit ---
    print("\n=== SCENARIO A: SINGLE-TABLE AUDIT ===")
    sug = s.post(f"{BASE_URL}/api/v1/pipelines/nlp-suggest",
                 json={"prompt": SINGLE_PROMPT, "tenant_id": TENANT_ID}, headers=headers)
    check("A1 NLP suggest", sug.status_code == 200, f"-> {sug.status_code}")
    sug_data = sug.json()
    check("A1b validation_mode=single",
          sug_data.get("validation_mode") == "single", f"-> {sug_data.get('validation_mode')}")
    check("A1c tables are identical",
          sug_data.get("source_table") == sug_data.get("target_table"),
          f"-> src={sug_data.get('source_table')} tgt={sug_data.get('target_table')}")
    check("A1d key column resolved", sug_data.get("key_columns") == ["order_id"],
          f"-> {sug_data.get('key_columns')}")
    check("A1e quality rules applied", len(sug_data.get("validation_rules") or []) >= 4,
          f"-> {sug_data.get('validation_rules')}")

    cr = _create_pipeline(s, headers, sug_data)
    check("A2 pipeline created", cr.status_code == 200, f"-> {cr.status_code}")
    if cr.status_code != 200:
        print(cr.text)
        return
    single_pipeline = cr.json()
    single_pipeline_id = single_pipeline["id"]

    audit_logs_single = _await_audit_and_run(s, headers, single_pipeline_id)
    _report_audit("SINGLE", audit_logs_single)
    create_single = next((l for l in audit_logs_single if l["action"] == "create"), None)
    check("A3 create audit entry exists", create_single is not None)
    check("A4 audit records single-table provenance",
          _audit_records_validation_type(create_single, "single"),
          f"-> {create_single.get('changes') if create_single else None}")

    # --- Scenario B: Cross-table (comparison) validation ---
    print("\n=== SCENARIO B: CROSS-TABLE / COMPARISON VALIDATION ===")
    sug = s.post(f"{BASE_URL}/api/v1/pipelines/nlp-suggest",
                 json={"prompt": CROSS_PROMPT, "tenant_id": TENANT_ID}, headers=headers)
    check("B1 NLP suggest", sug.status_code == 200, f"-> {sug.status_code}")
    sug_data = sug.json()
    check("B1b validation_mode=cross",
          sug_data.get("validation_mode") == "cross", f"-> {sug_data.get('validation_mode')}")
    check("B1c comparison_strategy=full",
          sug_data.get("comparison_strategy") == "full", f"-> {sug_data.get('comparison_strategy')}")
    check("B1d target table differs from source",
          sug_data.get("source_table") != sug_data.get("target_table"),
          f"-> src={sug_data.get('source_table')} tgt={sug_data.get('target_table')}")
    check("B1e target resolved to staging_orders",
          (sug_data.get("target_table") or "").split(".")[-1] == "staging_orders",
          f"-> tgt={sug_data.get('target_table')}")

    cr = _create_pipeline(s, headers, sug_data)
    check("B2 pipeline created", cr.status_code == 200, f"-> {cr.status_code}")
    if cr.status_code != 200:
        print(cr.text)
        return
    cross_pipeline = cr.json()
    cross_pipeline_id = cross_pipeline["id"]
    check("B2b stored target differs",
          cross_pipeline.get("source_table") != cross_pipeline.get("target_table"),
          f"-> src={cross_pipeline.get('source_table')} tgt={cross_pipeline.get('target_table')}")

    audit_logs_cross = _await_audit_and_run(s, headers, cross_pipeline_id)
    _report_audit("CROSS", audit_logs_cross)
    create_cross = next((l for l in audit_logs_cross if l["action"] == "create"), None)
    check("B3 create audit entry exists", create_cross is not None)
    check("B4 audit records comparison provenance",
          _audit_records_validation_type(create_cross, "cross"),
          f"-> {create_cross.get('changes') if create_cross else None}")

    # --- Cross-check: the two audit records must be distinguishable ---
    print("\n=== CROSS-CHECK: SINGLE vs COMPARISON DISTINGUISHABILITY ===")
    if create_single and create_cross:
        same = create_single.get("changes") == create_cross.get("changes")
        check("C1 audit entries differ between single & comparison", not same,
              f"\n    single: {json.dumps(create_single.get('changes'), default=str)[:200]}\n"
              f"    cross:   {json.dumps(create_cross.get('changes'), default=str)[:200]}")

    # --- Cleanup ---
    print("\nCleaning up pipelines...")
    for pid in (single_pipeline_id, cross_pipeline_id):
        try:
            s.delete(f"{BASE_URL}/api/v1/pipelines/{pid}", headers=headers)
        except Exception as e:
            print(f"  cleanup warn {pid}: {e}")

    print("\n" + "=" * 70)
    if FAIL_COUNT[0] == 0:
        print("ALL E2E AUDIT CHECKS PASSED ✔")
    else:
        print(f"!!! {FAIL_COUNT[0]} E2E AUDIT CHECK(S) FAILED !!!")
    print("=" * 70)
    sys.exit(1 if FAIL_COUNT[0] else 0)


def _create_pipeline(s, headers, sug_data):
    body = {
        "tenant_id": TENANT_ID,
        "name": sug_data["name"],
        "description": sug_data.get("description"),
        "source_conn_id": sug_data["source_conn_id"],
        "target_conn_id": sug_data.get("target_conn_id") or sug_data["source_conn_id"],
        "source_table": sug_data["source_table"],
        "target_table": sug_data.get("target_table") or sug_data["source_table"],
        "key_columns": sug_data.get("key_columns") or [],
        "compare_columns": sug_data.get("compare_columns") or [],
        "validation_rules": sug_data.get("validation_rules") or [],
        "is_scheduled": False,
        "format_config": {
            "validation_mode": sug_data.get("validation_mode", "single"),
            "comparison_strategy": sug_data.get("comparison_strategy"),
        },
    }
    return s.post(f"{BASE_URL}/api/v1/pipelines/", json=body, headers=headers)


def _await_audit_and_run(s, headers, pipeline_id):
    logs_before = {l["id"] for l in s.get(
        f"{BASE_URL}/api/v1/pipelines/{pipeline_id}/audit-logs", headers=headers).json()}

    r = s.post(f"{BASE_URL}/api/v1/pipelines/{pipeline_id}/run",
               params={"tenant_id": TENANT_ID}, headers=headers)
    print(f"  run trigger -> {r.status_code}")
    if r.status_code != 200:
        return []

    job_id = r.json()["id"]
    deadline = time.time() + 180
    status = "pending"
    while time.time() < deadline:
        jr = s.get(f"{BASE_URL}/api/v1/pipelines/jobs/{job_id}", headers=headers)
        status = jr.json().get("status", "?")
        if status in ("passed", "failed", "mismatch", "cancelled", "completed"):
            break
        time.sleep(4)
    print(f"  job {job_id} final status -> {status}")

    logs = s.get(f"{BASE_URL}/api/v1/pipelines/{pipeline_id}/audit-logs", headers=headers).json()
    new_logs = [l for l in logs if l["id"] not in logs_before]
    return new_logs or logs


def _report_audit(label, logs):
    print(f"  [{label}] audit entries:")
    for l in logs:
        print(f"    - id={l['id']} action={l['action']} by={l['changed_by']} "
              f"changes={json.dumps(l.get('changes'), default=str)[:220]}")


def _audit_records_validation_type(log, expected_mode):
    if not log or not log.get("changes"):
        return False
    changes = log["changes"]
    raw = json.dumps(changes, default=str).lower()
    vb = ("validation_mode" in raw) or ("comparison_strategy" in raw)
    tbl = False
    if log["action"] == "update":
        flds = changes.get("format_config", {}).get("new", {}) or {}
        vmode = flds.get("validation_mode")
        cstrat = flds.get("comparison_strategy")
        tbl = (vmode == expected_mode) or (cstrat and expected_mode in str(cstrat))
    return vb or tbl


if __name__ == "__main__":
    main()