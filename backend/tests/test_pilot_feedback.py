"""
Unit and Integration Tests for DEQ-502 Pilot Feedback System
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database.session import SessionLocal
from app.database import models


def test_submit_pilot_feedback():
    client = TestClient(app)
    payload = {
        "hub": "quality-studio",
        "page": "pipeline-studio",
        "rating": 4,
        "nps_score": 9,
        "feedback_type": "confusing_ui",
        "comment": "Didn't understand primary key mapping step.",
        "user_role": "data_engineer",
        "environment": "production"
    }
    resp = client.post("/api/v1/feedback", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert "feedback_id" in data


def test_list_and_filter_feedback():
    client = TestClient(app)
    # Ensure seed items exist
    resp = client.get("/api/v1/feedback?hub=quality-studio")
    assert resp.status_code == 200
    items = resp.json()
    assert isinstance(items, list)
    assert len(items) >= 1
    assert items[0]["hub"] == "quality-studio"


def test_feedback_summary_analytics():
    client = TestClient(app)
    resp = client.get("/api/v1/feedback/summary")
    assert resp.status_code == 200
    data = resp.json()
    assert "total_feedback" in data
    assert "average_rating" in data
    assert "nps_score" in data
    assert "by_persona" in data
    assert "by_hub" in data
    assert "by_category" in data
    assert "top_complained_pages" in data
    assert data["total_feedback"] >= 1


def test_update_feedback_status():
    client = TestClient(app)
    # Fetch an item
    items = client.get("/api/v1/feedback").json()
    assert len(items) > 0
    target_id = items[0]["id"]

    resp = client.patch(f"/api/v1/feedback/{target_id}/status", json={"status": "actioned"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "actioned"
