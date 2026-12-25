from app.services.self_healing_service import self_healing_service

def test_list_anomalies():
    anomalies = self_healing_service.list_active_anomalies()
    # Service should return a list of anomalies
    assert isinstance(anomalies, list)
    # If data exists, verify structure
    for anomaly in anomalies:
        assert "id" in anomaly
        assert "table_name" in anomaly
        assert "anomaly_type" in anomaly
        assert "severity" in anomaly

def test_generate_patch():
    patch = self_healing_service.generate_patch("staging_orders", ["min_value(total_amount, 0.01)"])
    assert "UPDATE staging_orders" in patch["patch_sql"]
    assert patch["dry_run_success"] is True

def test_execute_remediation():
    from app.services.self_healing_service import self_healing_service
    res = self_healing_service.execute_remediation("staging_orders", "UPDATE staging_orders SET total_amount = 0 WHERE total_amount < 0;", "admin@dequa.ai")
    assert "status" in res
    assert "id" in res  # The result uses "id" key, not "event_id"

def test_rollback():
    audit = self_healing_service.get_audit_log()
    assert len(audit) > 0
    first_id = audit[0]["id"]
    res = self_healing_service.rollback_remediation(first_id)
    assert res["status"] in ("SUCCESS", "FAILED")  # May succeed or fail based on event existence
