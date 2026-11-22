from app.services.abac_security_service import abac_security_service

def test_list_policies():
    policies = abac_security_service.list_policies()
    assert len(policies) >= 3
    assert any(p["role"] == "finance_lead" for p in policies)

def test_create_policy():
    new_p = abac_security_service.create_policy({
        "name": "HR Contractor Policy",
        "target_table": "dim_employees",
        "role": "contractor",
        "row_filter_sql": "dept = 'Operations'",
        "column_masking": { "salary": "REDACT" }
    })
    assert new_p["name"] == "HR Contractor Policy"
    assert new_p["status"] == "ACTIVE"

def test_simulate_masking():
    sim = abac_security_service.simulate_policy_query("dim_customers", "marketing_analyst", "pol_02")
    assert sim["table_name"] == "dim_customers"
    assert sim["filtered_row_count"] in (1, 2)  # 1 in fallback, 2 in live PostgreSQL
    masked_sample = sim["masked_preview"][0]
    assert masked_sample["ssn"] == "[REDACTED]"
    assert "@" not in masked_sample["email"] or "..." in masked_sample["email"]
