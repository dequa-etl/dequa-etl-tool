"""
Unit and Integration Tests for DEQ-501 One-Click Demo Environment Seeder
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database.session import SessionLocal
from app.database import models
from scripts.seed_demo_environment import seed_demo_environment


def test_seed_demo_environment_function():
    """Verify programmatic seed function returns correct counts and persists entities."""
    res = seed_demo_environment(tenant_id=1, reset_existing=False)
    assert res["status"] == "SUCCESS"
    assert res["counts"]["connections"] >= 3
    assert res["counts"]["pipelines"] >= 5
    assert res["counts"]["incidents"] >= 2
    assert res["counts"]["contracts"] >= 2
    assert res["trust_center"]["dqs_score"] == 98.6

    db = SessionLocal()
    try:
        conns = db.query(models.DataConnection).filter(models.DataConnection.tenant_id == 1).all()
        assert len(conns) >= 3

        pipes = db.query(models.Pipeline).filter(models.Pipeline.tenant_id == 1).all()
        assert len(pipes) >= 5

        incidents = db.query(models.Incident).filter(models.Incident.tenant_id == 1).all()
        assert len(incidents) >= 2

        contracts = db.query(models.DataContract).filter(models.DataContract.tenant_id == 1).all()
        assert len(contracts) >= 2
    finally:
        db.close()


def test_seed_demo_api_endpoint():
    """Verify POST /api/v1/setup/seed-demo triggers seeder and returns HTTP 200."""
    client = TestClient(app)
    resp = client.post("/api/v1/setup/seed-demo", json={"tenant_id": 1, "reset_existing": False})
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "SUCCESS"
    assert data["counts"]["connections"] >= 3
    assert data["counts"]["pipelines"] >= 5
    assert data["counts"]["incidents"] >= 2
