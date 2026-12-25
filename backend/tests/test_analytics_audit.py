import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.api.deps import get_current_active_user
from app.database import models
from app.database.session import SessionLocal
from app.services.audit_service import audit_service
from app.services.analytics_service import analytics_service

client = TestClient(app)

mock_admin = models.User(
    id=1,
    tenant_id=1,
    email="admin@dequa.io",
    is_active=True,
    role="admin"
)

def test_analytics_record_event():
    app.dependency_overrides[get_current_active_user] = lambda: mock_admin
    try:
        res = client.post(
            "/api/v1/analytics/events",
            json={
                "event": "pipeline_created",
                "properties": {"pipeline_name": "orders_recon", "engine": "duckdb"},
                "persona": "data_engineer"
            }
        )
        assert res.status_code == 200
        data = res.json()
        assert data["event"] == "pipeline_created"
        assert data["tenant_id"] == 1
    finally:
        app.dependency_overrides.clear()

def test_analytics_batch_and_overview():
    app.dependency_overrides[get_current_active_user] = lambda: mock_admin
    try:
        res = client.post(
            "/api/v1/analytics/events/batch",
            json={
                "events": [
                    {"event": "query_executed", "properties": {"engine": "duckdb"}},
                    {"event": "ai_prompt_sent", "properties": {"persona": "data_copilot"}},
                    {"event": "ai_action_accepted", "properties": {"action": "auto_fix_sql"}}
                ]
            }
        )
        assert res.status_code == 200
        assert res.json()["recorded_count"] == 3

        overview_res = client.post("/api/v1/analytics/events", json={"event": "validation_run"})
        assert overview_res.status_code == 200

        res_overview = client.get("/api/v1/analytics/overview")
        assert res_overview.status_code == 200
        ov = res_overview.json()
        assert "kpis" in ov
        assert ov["kpis"]["dau"] >= 1
        assert "ai_adoption_rate_pct" in ov["kpis"]
        assert "time_to_first_pipeline_min" in ov["kpis"]
        assert "events_breakdown" in ov
    finally:
        app.dependency_overrides.clear()

def test_audit_service_recording():
    db = SessionLocal()
    try:
        tenant = db.query(models.Tenant).first()
        tenant_id = tenant.id if tenant else 1

        entry = audit_service.record_audit_log(
            db=db,
            tenant_id=tenant_id,
            actor_email="admin@dequa.io",
            action="role_change",
            entity_type="user",
            entity_id=42,
            changes={"before": "viewer", "after": "data_engineer"}
        )
        assert entry.id is not None
        assert entry.action == "role_change"
        assert entry.entity_type == "user"
        assert entry.actor_email == "admin@dequa.io"
    finally:
        db.close()
