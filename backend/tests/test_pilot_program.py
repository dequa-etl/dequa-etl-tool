"""
Automated Test Suite for First Customer Program & Pilot Management (DEQ-505)
"""

import pytest
from fastapi.testclient import TestClient
from datetime import datetime, timezone

from app.main import app
from app.database import models
from app.database.session import SessionLocal, engine

client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def setup_database():
    models.Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    # Ensure tenant exists
    t = db.query(models.Tenant).filter(models.Tenant.id == 1).first()
    if not t:
        t = models.Tenant(id=1, name="Primary Tenant")
        db.add(t)
        db.commit()

    # Clear pilot customers for clean test run
    db.query(models.PilotCustomer).filter(models.PilotCustomer.tenant_id == 1).delete()
    db.commit()
    db.close()


def test_list_and_seed_pilot_customers():
    # Calling GET /api/v1/pilots should auto-seed the 5 canonical Design Partners
    response = client.get("/api/v1/pilots")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 5
    names = [p["name"] for p in data]
    assert "Aether FinTech Payments" in names
    assert "BioPulse Health Analytics" in names
    assert "OmniCart Global Commerce" in names
    assert "CloudScale Infrastructure SaaS" in names
    assert "Apex Data Advisory Group" in names


def test_create_pilot_customer():
    payload = {
        "name": "Nova Wealth Robo-Advisory",
        "industry": "FinTech",
        "cloud_platform": "Snowflake",
        "team_size": 15,
        "primary_contact_email": "cto@novawealth.com",
        "status": "ONBOARDING",
        "notes": "Testing wealth portfolio daily reconciliations"
    }
    response = client.post("/api/v1/pilots", json=payload)
    assert response.status_code == 201
    pilot = response.json()
    assert pilot["name"] == "Nova Wealth Robo-Advisory"
    assert pilot["activation_pct"] == 0
    assert pilot["milestone_connection"] is False


def test_update_pilot_milestones():
    # Retrieve pilot list
    resp = client.get("/api/v1/pilots")
    pilot_id = resp.json()[0]["id"]

    # Toggle milestones: connection=True, pipeline=True (should compute 40% activation)
    update_payload = {
        "milestone_connection": True,
        "milestone_pipeline": True,
        "milestone_contract": False,
        "milestone_incident": False,
        "milestone_trust_report": False
    }
    patch_resp = client.patch(f"/api/v1/pilots/{pilot_id}/milestones", json=update_payload)
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["milestone_connection"] is True
    assert updated["milestone_pipeline"] is True
    assert updated["activation_pct"] == 40


def test_update_pilot_status():
    resp = client.get("/api/v1/pilots")
    pilot_id = resp.json()[0]["id"]

    status_payload = {
        "status": "ACTIVE",
        "risk_level": "LOW",
        "nps_score": 10,
        "notes": "Passed technical evaluation with flying colors"
    }
    patch_resp = client.patch(f"/api/v1/pilots/{pilot_id}/status", json=status_payload)
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["status"] == "ACTIVE"
    assert updated["risk_level"] == "LOW"
    assert updated["nps_score"] == 10


def test_pilot_cohort_summary():
    response = client.get("/api/v1/pilots/summary")
    assert response.status_code == 200
    summary = response.json()
    assert summary["total_pilots"] >= 5
    assert summary["target_pilots"] == 5
    assert "avg_activation_pct" in summary
    assert "funnel" in summary
    assert summary["funnel"]["connection_pct"] > 0
    assert summary["funnel"]["pipeline_pct"] > 0
