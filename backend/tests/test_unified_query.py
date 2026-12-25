import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.api.deps import get_current_active_user
from app.database import models

client = TestClient(app)

def test_unified_query_unauthorized():
    # Without dependency override or token, access is forbidden/unauthorized
    app.dependency_overrides.clear()
    res = client.post("/api/v1/query/execute", json={"engine": "federated", "sql": "SELECT 1;"})
    assert res.status_code in (401, 403)

def test_unified_query_federated_authorized():
    mock_user = models.User(
        id=1,
        tenant_id=1,
        email="engineer@dequa.io",
        is_active=True,
        role="data_engineer"
    )
    app.dependency_overrides[get_current_active_user] = lambda: mock_user
    try:
        res = client.post("/api/v1/query/execute", json={"engine": "federated", "sql": "SELECT 1 as val;"})
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "success"
        assert data["engine"] == "federated"
    finally:
        app.dependency_overrides.clear()

def test_unified_query_rejects_dml():
    mock_user = models.User(
        id=1,
        tenant_id=1,
        email="engineer@dequa.io",
        is_active=True,
        role="data_engineer"
    )
    app.dependency_overrides[get_current_active_user] = lambda: mock_user
    try:
        res = client.post("/api/v1/query/execute", json={"engine": "federated", "sql": "DELETE FROM users;"})
        assert res.status_code == 400
        assert "read-only" in res.json().get("detail", "").lower() or "forbidden" in res.json().get("detail", "").lower()
    finally:
        app.dependency_overrides.clear()
