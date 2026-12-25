from app.services.data_sla_service import data_sla_service

def test_get_dashboard_summary():
    dash = data_sla_service.get_dashboard_summary()
    assert "overall_compliance_percent" in dash
    assert dash["total_sla_contracts"] >= 4
    assert dash["mttd_minutes"] > 0

def test_list_contracts():
    contracts = data_sla_service.list_contracts()
    assert len(contracts) >= 4
    assert any(c["table_name"] == "raw_orders" for c in contracts)

def test_create_contract():
    new_c = data_sla_service.create_contract({
        "table_name": "marketing_leads",
        "tier": "Tier-2 (High Priority)",
        "freshness_threshold_minutes": 120,
        "min_accuracy_percent": 99.5,
        "owner": "growth@dequa.io",
        "business_impact_usd_per_hour": 4000
    })
    assert new_c["table_name"] == "marketing_leads"
    assert new_c["compliance_status"] == "COMPLIANT"

def test_list_breaches():
    breaches = data_sla_service.list_breaches()
    assert len(breaches) >= 1
    for breach in breaches:
        assert "id" in breach
        assert "table_name" in breach
        assert "breach_type" in breach
