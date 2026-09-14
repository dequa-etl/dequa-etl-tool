from app.services.anomaly_rca_service import anomaly_rca_service

def test_list_incidents():
    incidents = anomaly_rca_service.list_incidents()
    # Verify it returns a list
    assert isinstance(incidents, list)
    # If incidents exist, verify structure
    for incident in incidents:
        assert "id" in incident
        assert "pipeline_name" in incident
        assert "severity" in incident

def test_cluster_breakdown():
    res = anomaly_rca_service.get_cluster_breakdown("inc_401")
    assert res["primary_driver_dimension"] == "schema_key_definition"
    assert len(res["dimensional_breakdown"]) >= 2
    assert res["entropy_score"] > 0.8

def test_timeline_events():
    events = anomaly_rca_service.get_timeline_events()
    assert len(events) >= 3
    assert any(e["event_type"] == "ANOMALY_SPIKE" for e in events)
