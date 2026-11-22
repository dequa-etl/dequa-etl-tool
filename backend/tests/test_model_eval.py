"""Tests for the AI Model Validation feature (model evaluation & comparison).

The mock/offline fallback path is exercised throughout — no network or
third-party LLM credentials are required. SSRF-target URLs are rejected before
any live call, so the public-URL acceptance cases never reach a provider.
"""

import json as _json
import uuid

import pytest
from fastapi.testclient import TestClient

from app.database import models
from app.database.session import SessionLocal
from app.main import app
from app.api import deps
from app.api.v1.endpoints.model_eval import reset_rate_limits
from app.services.model_eval_service import (
    DEFAULT_EVAL_CASES,
    model_eval_service,
    validate_custom_url,
    _grade_case,
)


# ---------------------------------------------------------------------------
# Service-level tests
# ---------------------------------------------------------------------------

class TestDefaultEvalSet:
    def test_has_at_least_six_cases(self):
        assert len(DEFAULT_EVAL_CASES) >= 6
        ids = [c["id"] for c in DEFAULT_EVAL_CASES]
        assert len(ids) == len(set(ids))

    def test_covers_factual_and_json_transformation_tasks(self):
        prompts = " ".join(c["prompt"].lower() for c in DEFAULT_EVAL_CASES)
        assert ("capital" in prompts) and ("ocean" in prompts)
        json_cases = [c for c in DEFAULT_EVAL_CASES if c.get("rubric")]
        assert len(json_cases) >= 2


class TestEvaluateService:
    def test_mock_evaluate_bounds_and_shape(self):
        res = model_eval_service.evaluate_model(
            provider_key="openai", model="gpt-4o", db=None, tenant_id=None
        )
        assert res["source"] == "mock"
        summary = res["summary"]
        assert summary["total_cases"] == len(DEFAULT_EVAL_CASES)
        assert summary["correct"] + summary["incorrect"] == summary["total_cases"]
        assert 40.0 <= summary["accuracy_percent"] <= 90.0
        assert summary["avg_latency_ms"] > 0
        assert len(res["per_case"]) == summary["total_cases"]
        assert len(res["per_case"][0]) >= 5

    def test_mock_evaluate_is_deterministic(self):
        r1 = model_eval_service.evaluate_model(provider_key="gemini", model="gemini-2.5-flash")
        r2 = model_eval_service.evaluate_model(provider_key="gemini", model="gemini-2.5-flash")
        assert [pc["correct"] for pc in r1["per_case"]] == [pc["correct"] for pc in r2["per_case"]]

    def test_evaluate_with_custom_cases(self):
        custom = [
            {"id": "c1", "prompt": "2 + 2?", "expected": "4"},
            {"id": "c2", "prompt": "Sky color?", "expected": "blue"},
        ]
        res = model_eval_service.evaluate_model(
            provider_key="custom", model="eval-probe", cases=custom, db=None
        )
        assert res["summary"]["total_cases"] == 2
        assert [pc["id"] for pc in res["per_case"]] == ["c1", "c2"]
        assert res["summary"]["correct"] in (0, 1, 2)

    def test_mock_uses_both_correct_and_incorrect(self):
        res = model_eval_service.evaluate_model(provider_key="groq", model="probe-model")
        correct = [pc for pc in res["per_case"] if pc["correct"]]
        incorrect = [pc for pc in res["per_case"] if not pc["correct"]]
        assert correct and incorrect

    def test_rubric_grading_for_json_transformation(self):
        case = DEFAULT_EVAL_CASES[-2]  # json_order_transform
        good = '{"customer_id": "C-42", "order_total": 129.99, "is_priority": true}'
        ok, reason = _grade_case(case, good)
        assert ok is True and reason is not None
        bad = '{"customer_id": "C-42", "order_total": 99.0, "is_priority": false}'
        ok2, _ = _grade_case(case, bad)
        assert ok2 is False

    def test_no_secret_leak_in_response(self):
        res = model_eval_service.evaluate_model(
            provider_key="openai", model="gpt-4o", db=None
        )
        payload = _json.dumps(res)
        assert "api_key" not in payload.lower().replace(" ", "")
        assert "sk-" not in payload
        assert "Bearer" not in payload

    def test_service_history_is_tenant_scoped(self):
        tenant_a = 900_000_000 + (uuid.uuid4().int % 1_000_000)
        tenant_b = tenant_a + 1
        model_eval_service.evaluate_model(
            provider_key="openai", model="gpt-4o", db=None, tenant_id=tenant_a
        )
        summary_a = model_eval_service.get_summary(db=None, tenant_id=tenant_a)
        assert summary_a["last_run"] is not None
        assert summary_a["last_run"]["type"] == "evaluate"
        assert len(summary_a["evaluation_history"]) == 1

        summary_b = model_eval_service.get_summary(db=None, tenant_id=tenant_b)
        assert summary_b["last_run"] is None
        assert summary_b["evaluation_history"] == []

    def test_service_rejects_run_with_over_budget_cases(self):
        cases = [
            {"id": f"c{i}", "prompt": "What is 2+2?", "expected": "4"}
            for i in range(101)
        ]
        with pytest.raises(ValueError):
            model_eval_service.evaluate_model(
                provider_key="openai", model="gpt-4o", cases=cases, db=None
            )


class TestCompareService:
    def test_ranking_sorted_desc(self):
        res = model_eval_service.compare_models(
            model_specs=[
                {"provider_key": "openai", "model": "gpt-4o"},
                {"provider_key": "gemini", "model": "gemini-2.5-flash"},
                {"provider_key": "ollama", "model": "mistral"},
            ],
            db=None,
        )
        scores = [m["metrics"]["accuracy_percent"] for m in res["models"]]
        ranks = [r["accuracy_percent"] for r in res["ranking"]]
        assert ranks == sorted(ranks, reverse=True)
        assert len(res["models"]) == 3
        assert len(res["per_case"]) == len(DEFAULT_EVAL_CASES)
        assert all(len(pc["results"]) == 3 for pc in res["per_case"])

    def test_requires_two_or_more_models(self):
        with pytest.raises(ValueError):
            model_eval_service.compare_models(
                model_specs=[{"provider_key": "openai", "model": "gpt-4o"}], db=None
            )

    def test_compare_response_includes_source(self):
        res = model_eval_service.compare_models(
            model_specs=[
                {"provider_key": "openai", "model": "gpt-4o"},
                {"provider_key": "gemini", "model": "gemini-2.5-flash"},
            ],
            db=None,
        )
        assert "source" in res
        assert res["source"] in ("live", "mock", "mixed")


class TestSummaryService:
    def test_summary_shape(self):
        res = model_eval_service.get_summary(db=None, tenant_id=None)
        assert set(res.keys()) == {
            "configured_models",
            "configured_count",
            "last_run",
            "evaluation_history",
        }
        assert res["configured_count"] == len(res["configured_models"])
        assert res["configured_count"] >= 1
        assert res["last_run"] is not None  # previous service tests recorded a run
        assert isinstance(res["evaluation_history"], list)

    def test_history_records_runs(self):
        before = len(model_eval_service.get_summary(db=None)["evaluation_history"])
        model_eval_service.evaluate_model(provider_key="openai", model="gpt-4o")
        after = len(model_eval_service.get_summary(db=None)["evaluation_history"])
        assert after == before + 1


# ---------------------------------------------------------------------------
# SSRF guard — validator unit tests
# ---------------------------------------------------------------------------

SSRF_BAD_URLS = [
    "http://169.254.169.254/latest/meta-data/",
    "http://localhost:9000/v1",
    "http://10.0.0.5/v1",
    "http://192.168.1.1/v1",
    "http://172.16.0.1/v1",
    "http://127.0.0.1:8080/v1",
    "https://169.254.169.254/latest/meta-data/",
    "https://127.0.0.1:9000/v1",
    "https://10.0.0.5/v1",
    "https://192.168.1.1/v1",
    "https://172.16.0.1/v1",
    "https://0.0.0.0/v1",
    "https://[::1]:9000/v1",
    "https://localhost:9000/v1",
    "https://user:pass@api.openai.com/v1",
]


@pytest.mark.parametrize("bad_url", SSRF_BAD_URLS)
def test_validate_custom_url_rejects_ssrf_targets(bad_url):
    with pytest.raises(ValueError):
        validate_custom_url(bad_url)


def test_validate_custom_url_accepts_public_https():
    assert validate_custom_url("https://api.openai.com/v1") == "https://api.openai.com/v1"
    assert (
        validate_custom_url("https://generativelanguage.googleapis.com/v1beta/models")
        == "https://generativelanguage.googleapis.com/v1beta/models"
    )
    assert validate_custom_url(None) is None
    assert validate_custom_url("") is None


# ---------------------------------------------------------------------------
# Endpoint-level tests
# ---------------------------------------------------------------------------

@pytest.fixture()
def authed_client():
    """Create a tenant + active user and override the current-user dependency."""
    db = SessionLocal()
    tenant = models.Tenant(name=f"ModelEval Test {uuid.uuid4().hex[:8]}", subscription_tier="enterprise")
    db.add(tenant)
    db.commit()
    db.refresh(tenant)
    tenant_id = tenant.id
    user = models.User(
        email=f"modeleval-{uuid.uuid4().hex[:10]}@test.local",
        role=models.RoleEnum.SUPERADMIN,
        is_active=True,
        email_verified=True,
        tenant_id=tenant_id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    user_id = user.id

    client = TestClient(app)
    app.dependency_overrides[deps.get_current_active_user] = lambda: user
    reset_rate_limits()
    try:
        yield client
    finally:
        app.dependency_overrides.clear()
        db.query(models.User).filter(models.User.id == user_id).delete()
        db.query(models.Tenant).filter(models.Tenant.id == tenant_id).delete()
        db.commit()
        db.close()


def test_evaluate_requires_auth():
    client = TestClient(app)
    resp = client.post(
        "/api/v1/model-eval/evaluate",
        json={"provider_key": "openai", "model": "gpt-4o"},
    )
    assert resp.status_code in (401, 403)


def test_evaluate_endpoint_happy_path(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={"provider_key": "custom", "model": "eval-probe", "custom_url": "https://api.openai.com/v1"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["provider_key"] == "custom"
    assert data["source"] in ("live", "mock", "mixed")
    assert data["summary"]["total_cases"] == len(DEFAULT_EVAL_CASES)
    assert "accuracy_percent" in data["summary"]
    assert len(data["per_case"]) == data["summary"]["total_cases"]


def test_evaluate_endpoint_accepts_custom_cases(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={
            "provider_key": "ollama",
            "model": "mistral",
            "cases": [
                {"id": "x1", "prompt": "Capital of Italy?", "expected": "Rome"},
                {"id": "x2", "prompt": "Reverse of A-B-C", "expected": "C-B-A"},
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["total_cases"] == 2


def test_evaluate_accepts_public_https_custom_url(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={
            "provider_key": "openai",
            "model": "gpt-4o",
            "custom_url": "https://api.openai.com/v1",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["custom_url"] == "https://api.openai.com/v1"


@pytest.mark.parametrize("bad_url", SSRF_BAD_URLS)
def test_evaluate_rejects_ssrf_custom_urls(authed_client, bad_url):
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={"provider_key": "openai", "model": "gpt-4o", "custom_url": bad_url},
    )
    assert resp.status_code == 422


def test_compare_rejects_ssrf_custom_url(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/compare",
        json={
            "models": [
                {"provider_key": "openai", "model": "gpt-4o", "custom_url": "https://169.254.169.254/"},
                {"provider_key": "gemini", "model": "gemini-2.5-flash"},
            ]
        },
    )
    assert resp.status_code == 422


def test_evaluate_rejects_too_many_cases(authed_client):
    cases = [
        {"id": f"c{i}", "prompt": "What is 2+2?", "expected": "4"} for i in range(101)
    ]
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={"provider_key": "openai", "model": "gpt-4o", "cases": cases},
    )
    assert resp.status_code == 422


def test_evaluate_rejects_oversized_prompt(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={
            "provider_key": "openai",
            "model": "gpt-4o",
            "cases": [{"id": "x1", "prompt": "a" * 8001, "expected": "b"}],
        },
    )
    assert resp.status_code == 422


def test_evaluate_rejects_oversized_expected_and_rubric(authed_client):
    big_expected = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={
            "provider_key": "openai",
            "model": "gpt-4o",
            "cases": [{"id": "x1", "prompt": "p", "expected": "a" * 8001}],
        },
    )
    assert big_expected.status_code == 422

    big_rubric = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={
            "provider_key": "openai",
            "model": "gpt-4o",
            "cases": [{"id": "x1", "prompt": "p", "expected": "e", "rubric": "r" * 4001}],
        },
    )
    assert big_rubric.status_code == 422


def test_evaluate_rejects_oversized_custom_url(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={
            "provider_key": "openai",
            "model": "gpt-4o",
            "custom_url": "https://api.openai.com/" + "p" * 2030,
        },
    )
    assert resp.status_code == 422


def test_compare_endpoint_validation_errors(authed_client):
    one_model = authed_client.post(
        "/api/v1/model-eval/compare",
        json={"models": [{"provider_key": "openai", "model": "gpt-4o"}]},
    )
    assert one_model.status_code == 422

    dupes = authed_client.post(
        "/api/v1/model-eval/compare",
        json={
            "models": [
                {"provider_key": "openai", "model": "gpt-4o"},
                {"provider_key": "openai", "model": "gpt-4o"},
            ]
        },
    )
    assert dupes.status_code == 422


def test_compare_rejects_too_many_models(authed_client):
    models_list = [{"provider_key": "openai", "model": f"model-{i}"} for i in range(11)]
    resp = authed_client.post(
        "/api/v1/model-eval/compare",
        json={"models": models_list},
    )
    assert resp.status_code == 422


def test_compare_endpoint_happy_path(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/compare",
        json={
            "models": [
                {"provider_key": "openai", "model": "gpt-4o"},
                {"provider_key": "gemini", "model": "gemini-2.5-flash"},
            ]
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["models"]) == 2
    assert len(data["ranking"]) == 2
    assert data["ranking"][1]["rank"] == 2
    assert len(data["per_case"]) == len(DEFAULT_EVAL_CASES)
    assert all(len(pc["results"]) == 2 for pc in data["per_case"])


def test_compare_response_includes_source(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/compare",
        json={
            "models": [
                {"provider_key": "openai", "model": "gpt-4o"},
                {"provider_key": "gemini", "model": "gemini-2.5-flash"},
            ]
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "source" in data
    assert data["source"] in ("live", "mock", "mixed")


def test_summary_endpoint(authed_client):
    resp = authed_client.get("/api/v1/model-eval/summary")
    assert resp.status_code == 200
    data = resp.json()
    assert set(data.keys()) == {
        "configured_models",
        "configured_count",
        "last_run",
        "evaluation_history",
    }
    assert isinstance(data["configured_models"], list)


def test_endpoints_do_not_expose_secrets(authed_client):
    resp = authed_client.post(
        "/api/v1/model-eval/evaluate",
        json={"provider_key": "openai", "model": "gpt-4o"},
    )
    text = resp.text
    assert "api_key" not in text
    assert "sk-" not in text


def test_service_resolves_tenant_provider_config():
    """Tenant-configured LLMProviderConfig rows must be picked up by the service.

    Regression: `models` was once referenced without importing
    `app.database.models`, so the NameError was swallowed by the broad
    `except Exception` and every tenant silently fell back to the hardcoded
    provider defaults (has_api_key always False).
    """
    db = SessionLocal()
    tenant_id = 98_000_003
    tenant = models.Tenant(id=tenant_id, name=f"ModelEval Cfg {uuid.uuid4().hex[:6]}", subscription_tier="enterprise")
    db.add(tenant)
    db.commit()
    db.refresh(tenant)
    row = models.LLMProviderConfig(
        tenant_id=tenant.id,
        provider_key="openai",
        enabled=True,
        api_key="sk-test-not-a-real-key",
        model="tenant-gpt-4o-mini",
        custom_url="https://api.openai.com/v1",
        is_default=True,
    )
    db.add(row)
    db.commit()
    try:
        summary = model_eval_service.get_summary(db=db, tenant_id=tenant.id)
        configs = {c["provider_key"]: c for c in summary["configured_models"]}
        assert "openai" in configs
        assert configs["openai"]["model"] == "tenant-gpt-4o-mini"
        assert configs["openai"]["has_api_key"] is True
        assert configs["openai"]["is_default"] is True
    finally:
        db.query(models.LLMProviderConfig).filter(models.LLMProviderConfig.tenant_id == tenant.id).delete()
        db.query(models.Tenant).filter(models.Tenant.id == tenant.id).delete()
        db.commit()
        db.close()


def test_cross_tenant_summary_isolation():
    """Tenant B's summary must never leak tenant A's last_run or history."""
    db = SessionLocal()

    # Explicit, unique tenant ids: the TestClient fixtures reclaim small
    # auto-increment ids after deleting their rows, so a plain autoincrement id
    # could collide with stale in-memory history left by earlier fixture tests.
    tenant_id_a = 98_000_001
    tenant_id_b = 98_000_002

    def make_tenant(tenant_id, name):
        tenant = models.Tenant(id=tenant_id, name=name, subscription_tier="enterprise")
        db.add(tenant)
        db.commit()
        db.refresh(tenant)
        user = models.User(
            email=f"modeleval-{uuid.uuid4().hex[:10]}@test.local",
            role=models.RoleEnum.SUPERADMIN,
            is_active=True,
            email_verified=True,
            tenant_id=tenant.id,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return tenant, user

    tenant_a, user_a = make_tenant(tenant_id_a, f"ModelEval Iso A {uuid.uuid4().hex[:6]}")
    tenant_b, user_b = make_tenant(tenant_id_b, f"ModelEval Iso B {uuid.uuid4().hex[:6]}")
    client = TestClient(app)
    holder = {"user": user_a}
    app.dependency_overrides[deps.get_current_active_user] = lambda: holder["user"]
    try:
        # Tenant A records an evaluation run.
        run_a = client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o"},
        )
        assert run_a.status_code == 200

        # Tenant B's summary must be empty of A's data.
        holder["user"] = user_b
        summary_b = client.get("/api/v1/model-eval/summary")
        assert summary_b.status_code == 200
        data_b = summary_b.json()
        assert data_b["last_run"] is None
        assert data_b["evaluation_history"] == []

        # Tenant A still sees its own run.
        holder["user"] = user_a
        summary_a = client.get("/api/v1/model-eval/summary")
        assert summary_a.status_code == 200
        data_a = summary_a.json()
        assert data_a["last_run"] is not None
        assert data_a["last_run"]["type"] == "evaluate"
        assert len(data_a["evaluation_history"]) == 1
    finally:
        app.dependency_overrides.clear()
        db.query(models.LLMProviderConfig).filter(models.LLMProviderConfig.tenant_id.in_([tenant_a.id, tenant_b.id])).delete()
        db.query(models.User).filter(models.User.id.in_([user_a.id, user_b.id])).delete()
        db.query(models.Tenant).filter(models.Tenant.id.in_([tenant_a.id, tenant_b.id])).delete()
        db.commit()
        db.close()


def test_evaluate_rejects_viewer_role():
    """Viewers must not be able to trigger paid live LLM evaluation calls."""
    db = SessionLocal()
    tenant = models.Tenant(name=f"Viewer Eval {uuid.uuid4().hex[:8]}", subscription_tier="free")
    db.add(tenant)
    db.commit()
    db.refresh(tenant)
    viewer = models.User(
        email=f"viewer-{uuid.uuid4().hex[:8]}@test.local",
        role=models.RoleEnum.VIEWER,
        is_active=True,
        email_verified=True,
        tenant_id=tenant.id,
    )
    db.add(viewer)
    db.commit()
    db.refresh(viewer)

    client = TestClient(app)
    app.dependency_overrides[deps.get_current_active_user] = lambda: viewer
    try:
        resp = client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o"},
        )
        assert resp.status_code == 403, resp.text

        resp2 = client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": "openai", "model": "gpt-4o"},
                    {"provider_key": "gemini", "model": "gemini-2.5-flash"},
                ]
            },
        )
        assert resp2.status_code == 403, resp2.text
    finally:
        app.dependency_overrides.clear()
        db.query(models.User).filter(models.User.id == viewer.id).delete()
        db.query(models.Tenant).filter(models.Tenant.id == tenant.id).delete()
        db.commit()
        db.close()


def test_evaluate_endpoint_rate_limits_per_tenant(authed_client):
    """The 11th /evaluate call within a minute for the same tenant returns 429."""
    payload = {"provider_key": "openai", "model": "gpt-4o"}
    for _ in range(10):
        resp = authed_client.post("/api/v1/model-eval/evaluate", json=payload)
        assert resp.status_code == 200, resp.text
    resp = authed_client.post("/api/v1/model-eval/evaluate", json=payload)
    assert resp.status_code == 429, resp.text


def test_compare_endpoint_rate_limits_per_tenant(authed_client):
    """The 6th /compare call within a minute for the same tenant returns 429."""
    payload = {
        "models": [
            {"provider_key": "openai", "model": "gpt-4o"},
            {"provider_key": "gemini", "model": "gemini-2.5-flash"},
        ]
    }
    for _ in range(5):
        resp = authed_client.post("/api/v1/model-eval/compare", json=payload)
        assert resp.status_code == 200, resp.text
    resp = authed_client.post("/api/v1/model-eval/compare", json=payload)
    assert resp.status_code == 429, resp.text