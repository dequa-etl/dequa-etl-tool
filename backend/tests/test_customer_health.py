"""
Unit Tests for Customer Health & Account Telemetry (DEQ-506)

Verifies:
1. 7-factor health score calculation (0-100)
2. Automated churn risk detection (Red / Yellow / Green flags)
3. Conversion probability estimation
4. Customer Success overview endpoint
5. Accounts listing and health status filtering
6. Account health recalculation
7. Proactive intervention logging
"""

import pytest
from fastapi.testclient import TestClient
from datetime import datetime, timezone, timedelta
from app.main import app
from app.database import models
from app.database.session import SessionLocal
from app.services.customer_health_service import CustomerHealthService

client = TestClient(app)


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


def test_7_factor_health_scoring_logic():
    # 1. Ideal Top-Tier Account (Max Score)
    res_ideal = CustomerHealthService.calculate_7_factor_scores(
        days_since_last_login=0,
        pipelines_active=12,
        validations_7d=65,
        ai_interactions_7d=18,
        incidents_resolved_7d=4,
        critical_unresolved=False,
        contracts_active=4,
        active_users_7d=8,
        team_size=10
    )
    assert res_ideal["health_score"] == 100.0
    assert res_ideal["health_status"] == "HEALTHY"
    assert res_ideal["login_score"] == 20.0
    assert res_ideal["pipeline_score"] == 20.0
    assert res_ideal["validation_score"] == 20.0
    assert res_ideal["ai_score"] == 10.0
    assert res_ideal["incident_score"] == 10.0
    assert res_ideal["contract_score"] == 10.0
    assert res_ideal["engagement_score"] == 10.0

    # 2. At-Risk / Inactive Account (Red Flags)
    res_at_risk = CustomerHealthService.calculate_7_factor_scores(
        days_since_last_login=15,
        pipelines_active=0,
        validations_7d=0,
        ai_interactions_7d=0,
        incidents_resolved_7d=0,
        critical_unresolved=True,
        contracts_active=0,
        active_users_7d=0,
        team_size=10
    )
    assert res_at_risk["health_score"] < 50.0
    assert res_at_risk["health_status"] == "AT_RISK"
    assert res_at_risk["login_score"] == 0.0
    assert res_at_risk["pipeline_score"] == 0.0
    assert res_at_risk["validation_score"] == 0.0
    assert res_at_risk["incident_score"] == 0.0

    # 3. Attention Account (Moderate Activity)
    res_attention = CustomerHealthService.calculate_7_factor_scores(
        days_since_last_login=4,
        pipelines_active=3,
        validations_7d=10,
        ai_interactions_7d=3,
        incidents_resolved_7d=1,
        critical_unresolved=False,
        contracts_active=1,
        active_users_7d=3,
        team_size=10
    )
    assert 50.0 <= res_attention["health_score"] < 80.0
    assert res_attention["health_status"] == "ATTENTION"


def test_churn_risk_detection():
    # Test Red Flag Trigger
    level, flags = CustomerHealthService.detect_churn_risks(
        days_since_last_login=16,
        validations_7d=0,
        pipelines_active=0,
        nps_score=5,
        usage_trend_pct=-40.0,
        activation_pct=20,
        days_in_onboarding=20,
        critical_unresolved=True,
        contracts_active=0,
        active_users_7d=1,
        team_size=10
    )
    assert level == "HIGH"
    assert any("No user login recorded" in f for f in flags)
    assert any("Zero validation runs" in f for f in flags)
    assert any("Detractor NPS" in f for f in flags)

    # Test Clean Green Flags
    level_green, flags_green = CustomerHealthService.detect_churn_risks(
        days_since_last_login=0,
        validations_7d=120,
        pipelines_active=15,
        nps_score=10,
        usage_trend_pct=15.0,
        activation_pct=100,
        days_in_onboarding=10,
        critical_unresolved=False,
        contracts_active=5,
        active_users_7d=8,
        team_size=10
    )
    assert level_green == "LOW"
    assert len(flags_green) == 0


def test_customer_success_overview():
    # Test GET /api/v1/customer-success/overview
    response = client.get(
        "/api/v1/customer-success/overview",
        headers={"X-Tenant-ID": "1"}
    )
    assert response.status_code == 200
    data = response.json()

    assert data["total_accounts"] >= 5
    assert data["healthy_count"] >= 1
    assert data["avg_health_score"] > 0
    assert data["avg_conversion_probability"] > 0
    assert data["total_expansion_pipeline_arr"] > 0
    assert isinstance(data["top_risk_factors"], list)
    assert isinstance(data["urgent_interventions"], list)


def test_customer_success_accounts_list_and_filters():
    # 1. Fetch all accounts
    res_all = client.get(
        "/api/v1/customer-success/accounts",
        headers={"X-Tenant-ID": "1"}
    )
    assert res_all.status_code == 200
    accounts = res_all.json()
    assert len(accounts) >= 5

    sample = accounts[0]
    assert "scores" in sample
    assert "metrics" in sample
    assert "conversion_probability_pct" in sample
    assert "expansion_potential" in sample
    assert "recommended_intervention" in sample

    # 2. Filter by status=HEALTHY
    res_healthy = client.get(
        "/api/v1/customer-success/accounts?status=HEALTHY",
        headers={"X-Tenant-ID": "1"}
    )
    assert res_healthy.status_code == 200
    for acc in res_healthy.json():
        assert acc["health_status"] == "HEALTHY"
        assert acc["health_score"] >= 80.0

    # 3. Filter by search
    res_search = client.get(
        "/api/v1/customer-success/accounts?search=Aether",
        headers={"X-Tenant-ID": "1"}
    )
    assert res_search.status_code == 200
    results = res_search.json()
    assert len(results) >= 1
    assert "Aether" in results[0]["name"]


def test_recalculate_account_health():
    # Get first account
    res_list = client.get("/api/v1/customer-success/accounts", headers={"X-Tenant-ID": "1"})
    account_id = res_list.json()[0]["id"]

    # Recalculate with active high usage
    res_recalc = client.post(
        f"/api/v1/customer-success/accounts/{account_id}/recalculate",
        headers={"X-Tenant-ID": "1"},
        json={
            "days_since_last_login": 0,
            "pipelines_active": 25,
            "validations_7d": 300,
            "ai_interactions_7d": 30,
            "incidents_resolved_7d": 5,
            "contracts_active": 6,
            "active_users_7d": 25
        }
    )
    assert res_recalc.status_code == 200
    updated = res_recalc.json()
    assert updated["health_score"] >= 90.0
    assert updated["health_status"] == "HEALTHY"
    assert updated["metrics"]["validations"] == 300


def test_log_customer_intervention():
    res_list = client.get("/api/v1/customer-success/accounts", headers={"X-Tenant-ID": "1"})
    account_id = res_list.json()[0]["id"]

    res_log = client.post(
        f"/api/v1/customer-success/accounts/{account_id}/log-intervention",
        headers={"X-Tenant-ID": "1"},
        json={
            "intervention_type": "CTO_OUTREACH",
            "severity": "P1",
            "notes": "CTO scheduled 1-on-1 architecture pairing session to unblock Kafka stream connection.",
            "assigned_owner": "CTO Office"
        }
    )
    assert res_log.status_code == 200
    item = res_log.json()
    assert item["intervention_type"] == "CTO_OUTREACH"
    assert item["severity"] == "P1"
    assert item["status"] == "DISPATCHED"
    assert item["pilot_customer_id"] == account_id
