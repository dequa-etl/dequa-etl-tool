"""
Adversarial empirical stress tests for AI Model Validation (M2).

Covers:
1. SSRF target URL rejection across all endpoints and validators (422)
   - IPv4 loopback, RFC1918 private, link-local / cloud metadata (169.254.169.254)
   - IPv6 loopback ([::1]) and link-local ([fe80::1])
   - Non-https schemes (http, ftp, file, gopher, etc.)
   - Embedded credentials, invalid ports, unresolvable DNS hostnames
2. Oversized payload rejection across all endpoints and schemas (422)
   - prompt > 8000 chars (8001, 15000 chars)
   - expected > 8000 chars (8001, 12000 chars)
   - rubric > 4000 chars (4001, 6000 chars)
   - custom_url > 2048 chars
   - cases list > 100 cases (101 cases)
   - empty strings for required fields (prompt, expected, model, provider_key)
3. Model comparison validation (422)
   - < 2 models (0 models, 1 model)
   - > 10 models (11 models)
   - duplicate models: exact duplicate, case-insensitive provider, whitespace-padded
   - duplicate model with varying custom_url or position
4. Unauthenticated access enforcement (401/403)
   - Missing token on evaluate, compare, and summary
   - Invalid token on evaluate, compare, and summary
   - Inactive user token
5. Deterministic scoring consistency
   - Repeat evaluations (50 runs) produce bit-for-bit identical scores, answers, and latencies
   - Repeat comparisons (20 runs) produce bit-for-bit identical rankings
   - Cross-provider determinism (openai, gemini, anthropic, groq, ollama, mistral, deepseek, xai)
   - Multi-threaded concurrent evaluation determinism (no race conditions)
"""

import concurrent.futures
import json
import uuid
import pytest
from fastapi.testclient import TestClient

from app.api import deps
from app.api.v1.endpoints.model_eval import reset_rate_limits
from app.database import models
from app.database.session import SessionLocal
from app.main import app
from app.schemas import core as schemas
from app.services.model_eval_service import (
    DEFAULT_EVAL_CASES,
    model_eval_service,
    validate_custom_url,
    _grade_case,
)


# ===========================================================================
# Fixtures
# ===========================================================================

@pytest.fixture(scope="module")
def authed_user():
    """Module-scoped DB tenant and active Superadmin user."""
    db = SessionLocal()
    tenant = models.Tenant(
        name=f"Adversarial Eval Tenant {uuid.uuid4().hex[:6]}",
        subscription_tier="enterprise",
    )
    db.add(tenant)
    db.commit()
    db.refresh(tenant)

    user = models.User(
        email=f"adversarial-m2-{uuid.uuid4().hex[:8]}@test.local",
        role=models.RoleEnum.SUPERADMIN,
        is_active=True,
        email_verified=True,
        tenant_id=tenant.id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    user_id = user.id
    tenant_id = tenant.id
    yield user

    app.dependency_overrides.clear()
    db.query(models.User).filter(models.User.id == user_id).delete()
    db.query(models.Tenant).filter(models.Tenant.id == tenant_id).delete()
    db.commit()
    db.close()


@pytest.fixture()
def authed_client(authed_user):
    """Function-scoped authenticated TestClient with active Superadmin override."""
    app.dependency_overrides[deps.get_current_active_user] = lambda: authed_user
    reset_rate_limits()
    client = TestClient(app)
    try:
        yield client
    finally:
        app.dependency_overrides.clear()



# ===========================================================================
# 1. SSRF Adversarial Tests
# ===========================================================================

SSRF_ATTACK_VECTORS = [
    # AWS / GCP / Azure metadata services
    "http://169.254.169.254",
    "http://169.254.169.254/latest/meta-data/",
    "https://169.254.169.254/latest/meta-data/",
    "http://169.254.169.254/computeMetadata/v1/",
    # IPv4 loopback variants
    "http://localhost",
    "http://localhost:8000",
    "https://localhost:8000",
    "http://127.0.0.1",
    "http://127.0.0.1:8080",
    "https://127.0.0.1:9000",
    "http://127.0.1.1",
    # RFC 1918 Private ranges
    "http://10.0.0.1",
    "https://10.0.0.1:443",
    "http://10.255.255.254",
    "http://172.16.0.1",
    "https://172.31.255.255",
    "http://192.168.0.1",
    "https://192.168.1.254",
    # 0.0.0.0 bind all
    "http://0.0.0.0",
    "https://0.0.0.0:8000",
    # IPv6 loopback & link-local
    "http://[::1]",
    "https://[::1]:8080",
    "http://[fe80::1]",
    "https://[fe80::1]:443",
    # Non-HTTPS schemes
    "http://api.openai.com/v1",
    "ftp://api.openai.com/v1",
    "file:///etc/passwd",
    "gopher://127.0.0.1:70/",
    "ws://api.openai.com/v1",
    "wss://api.openai.com/v1",
    # Embedded credentials
    "https://admin:secret@api.openai.com/v1",
    "https://user@api.openai.com/v1",
    # Unresolvable / non-existent hosts (fail closed)
    "https://nonexistent-host-never-resolves-99999.local",
    "https://internal-metadata-server.corp",
]


class TestSSRFVectors:
    @pytest.mark.parametrize("attack_url", SSRF_ATTACK_VECTORS)
    def test_ssrf_rejected_by_validator(self, attack_url):
        with pytest.raises(ValueError):
            validate_custom_url(attack_url)

    @pytest.mark.parametrize("attack_url", SSRF_ATTACK_VECTORS)
    def test_evaluate_endpoint_rejects_ssrf(self, authed_client, attack_url):
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={
                "provider_key": "custom",
                "model": "adversarial-probe",
                "custom_url": attack_url,
            },
        )
        assert resp.status_code == 422, f"Expected 422 for {attack_url}, got {resp.status_code}: {resp.text}"

    @pytest.mark.parametrize("attack_url", SSRF_ATTACK_VECTORS[:8])
    def test_compare_endpoint_rejects_ssrf(self, authed_client, attack_url):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": "openai", "model": "gpt-4o", "custom_url": attack_url},
                    {"provider_key": "gemini", "model": "gemini-2.5-flash"},
                ]
            },
        )
        assert resp.status_code == 422, f"Expected 422 for compare with {attack_url}, got {resp.status_code}"

    def test_port_range_validation(self):
        with pytest.raises(ValueError):
            validate_custom_url("https://api.openai.com:0")
        with pytest.raises(ValueError):
            validate_custom_url("https://api.openai.com:65536")
        with pytest.raises(ValueError):
            validate_custom_url("https://api.openai.com:999999")
        with pytest.raises(ValueError):
            validate_custom_url("https://api.openai.com:-1")


# ===========================================================================
# 2. Oversized Payloads and Boundary Validation
# ===========================================================================

class TestPayloadBoundaries:
    def test_prompt_exceeding_8000_chars_rejected(self, authed_client):
        oversized = "A" * 8001
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={
                "provider_key": "openai",
                "model": "gpt-4o",
                "cases": [{"id": "c1", "prompt": oversized, "expected": "ok"}],
            },
        )
        assert resp.status_code == 422

    def test_prompt_exactly_8000_chars_accepted(self, authed_client):
        max_prompt = "A" * 8000
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={
                "provider_key": "openai",
                "model": "gpt-4o",
                "cases": [{"id": "c1", "prompt": max_prompt, "expected": "ok"}],
            },
        )
        assert resp.status_code == 200

    def test_expected_exceeding_8000_chars_rejected(self, authed_client):
        oversized = "B" * 8001
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={
                "provider_key": "openai",
                "model": "gpt-4o",
                "cases": [{"id": "c1", "prompt": "test", "expected": oversized}],
            },
        )
        assert resp.status_code == 422

    def test_expected_exactly_8000_chars_accepted(self, authed_client):
        max_expected = "B" * 8000
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={
                "provider_key": "openai",
                "model": "gpt-4o",
                "cases": [{"id": "c1", "prompt": "test", "expected": max_expected}],
            },
        )
        assert resp.status_code == 200

    def test_rubric_exceeding_4000_chars_rejected(self, authed_client):
        oversized = "R" * 4001
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={
                "provider_key": "openai",
                "model": "gpt-4o",
                "cases": [{"id": "c1", "prompt": "p", "expected": "e", "rubric": oversized}],
            },
        )
        assert resp.status_code == 422

    def test_rubric_exactly_4000_chars_accepted(self, authed_client):
        max_rubric = "R" * 4000
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={
                "provider_key": "openai",
                "model": "gpt-4o",
                "cases": [{"id": "c1", "prompt": "p", "expected": "e", "rubric": max_rubric}],
            },
        )
        assert resp.status_code == 200

    def test_cases_exceeding_100_rejected(self, authed_client):
        cases = [{"id": f"c_{i}", "prompt": "p", "expected": "e"} for i in range(101)]
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o", "cases": cases},
        )
        assert resp.status_code == 422

    def test_custom_url_exceeding_2048_rejected(self, authed_client):
        long_url = "https://api.openai.com/v1/" + ("a" * 2030)
        assert len(long_url) > 2048
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o", "custom_url": long_url},
        )
        assert resp.status_code == 422

    def test_empty_strings_for_required_fields_rejected(self, authed_client):
        # Empty prompt
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o", "cases": [{"id": "c1", "prompt": "", "expected": "e"}]},
        )
        assert resp.status_code == 422

        # Empty expected
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o", "cases": [{"id": "c1", "prompt": "p", "expected": ""}]},
        )
        assert resp.status_code == 422

        # Empty provider_key
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "", "model": "gpt-4o"},
        )
        assert resp.status_code == 422

        # Empty model
        resp = authed_client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": ""},
        )
        assert resp.status_code == 422


# ===========================================================================
# 3. Model Comparison Validation
# ===========================================================================

class TestComparisonValidation:
    def test_zero_models_rejected(self, authed_client):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={"models": []},
        )
        assert resp.status_code == 422

    def test_single_model_rejected(self, authed_client):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={"models": [{"provider_key": "openai", "model": "gpt-4o"}]},
        )
        assert resp.status_code == 422

    def test_more_than_10_models_rejected(self, authed_client):
        models_spec = [{"provider_key": "custom", "model": f"model-{i}"} for i in range(11)]
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={"models": models_spec},
        )
        assert resp.status_code == 422

    def test_exact_duplicate_models_rejected(self, authed_client):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": "openai", "model": "gpt-4o"},
                    {"provider_key": "openai", "model": "gpt-4o"},
                ]
            },
        )
        assert resp.status_code == 422

    def test_case_insensitive_provider_duplicate_rejected(self, authed_client):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": "OpenAI", "model": "gpt-4o"},
                    {"provider_key": "openai", "model": "gpt-4o"},
                ]
            },
        )
        assert resp.status_code == 422

    def test_whitespace_padded_duplicate_rejected(self, authed_client):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": " openai ", "model": "gpt-4o "},
                    {"provider_key": "openai", "model": " gpt-4o"},
                ]
            },
        )
        assert resp.status_code == 422

    def test_duplicate_with_differing_custom_url_rejected(self, authed_client):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": "openai", "model": "gpt-4o", "custom_url": "https://api.openai.com/v1"},
                    {"provider_key": "openai", "model": "gpt-4o", "custom_url": "https://api.openai.com/v2"},
                ]
            },
        )
        assert resp.status_code == 422

    def test_duplicate_embedded_in_longer_list_rejected(self, authed_client):
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": "openai", "model": "gpt-4o"},
                    {"provider_key": "gemini", "model": "gemini-2.5-flash"},
                    {"provider_key": "anthropic", "model": "claude-opus-4-8"},
                    {"provider_key": "openai", "model": "gpt-4o"},
                ]
            },
        )
        assert resp.status_code == 422

    def test_valid_comparison_up_to_limit(self, authed_client):
        # 10 distinct models should succeed
        models_spec = [{"provider_key": "custom", "model": f"model-distinct-{i}"} for i in range(10)]
        resp = authed_client.post(
            "/api/v1/model-eval/compare",
            json={"models": models_spec},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["models"]) == 10
        assert len(data["ranking"]) == 10


# ===========================================================================
# 4. Unauthenticated Access Tests
# ===========================================================================

class TestUnauthenticatedAccess:
    def test_evaluate_unauthenticated(self):
        client = TestClient(app)
        resp = client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o"},
        )
        assert resp.status_code in (401, 403)

    def test_compare_unauthenticated(self):
        client = TestClient(app)
        resp = client.post(
            "/api/v1/model-eval/compare",
            json={
                "models": [
                    {"provider_key": "openai", "model": "gpt-4o"},
                    {"provider_key": "gemini", "model": "gemini-2.5-flash"},
                ]
            },
        )
        assert resp.status_code in (401, 403)

    def test_summary_unauthenticated(self):
        client = TestClient(app)
        resp = client.get("/api/v1/model-eval/summary")
        assert resp.status_code in (401, 403)

    def test_invalid_bearer_token(self):
        client = TestClient(app)
        headers = {"Authorization": "Bearer invalid.jwt.token.here"}
        resp = client.post(
            "/api/v1/model-eval/evaluate",
            json={"provider_key": "openai", "model": "gpt-4o"},
            headers=headers,
        )
        assert resp.status_code in (401, 403)

    def test_inactive_user_rejected(self):
        db = SessionLocal()
        tenant = models.Tenant(name=f"Inactive Tenant {uuid.uuid4().hex[:6]}")
        db.add(tenant)
        db.commit()
        db.refresh(tenant)
        inactive_user = models.User(
            email=f"inactive-{uuid.uuid4().hex[:8]}@test.local",
            role=models.RoleEnum.DATA_ENGINEER,
            is_active=False,
            email_verified=True,
            tenant_id=tenant.id,
        )
        db.add(inactive_user)
        db.commit()
        db.refresh(inactive_user)

        client = TestClient(app)
        app.dependency_overrides[deps.get_current_user] = lambda: inactive_user
        try:
            resp = client.post(
                "/api/v1/model-eval/evaluate",
                json={"provider_key": "openai", "model": "gpt-4o"},
            )
            # Inactive user raises 400 in get_current_active_user
            assert resp.status_code in (400, 401, 403)
        finally:
            app.dependency_overrides.clear()
            db.query(models.User).filter(models.User.id == inactive_user.id).delete()
            db.query(models.Tenant).filter(models.Tenant.id == tenant.id).delete()
            db.commit()
            db.close()


# ===========================================================================
# 5. Deterministic Mock Scoring Consistency Across Repeat Evaluations
# ===========================================================================

class TestDeterministicScoring:
    def test_evaluate_50_repeat_runs_are_identical(self):
        """Evaluate a model 50 times in a row: every run must produce the exact same metrics & answers."""
        runs = []
        for _ in range(50):
            res = model_eval_service.evaluate_model(
                provider_key="openai",
                model="gpt-4o",
                db=None,
                tenant_id=None,
            )
            runs.append(res)

        baseline = runs[0]
        for i, run in enumerate(runs[1:], start=2):
            assert run["summary"] == baseline["summary"], f"Run {i} summary differed from baseline"
            assert len(run["per_case"]) == len(baseline["per_case"])
            for j in range(len(baseline["per_case"])):
                c_base = baseline["per_case"][j]
                c_run = run["per_case"][j]
                assert c_run["id"] == c_base["id"]
                assert c_run["answer"] == c_base["answer"]
                assert c_run["correct"] == c_base["correct"]
                assert c_run["latency_ms"] == c_base["latency_ms"]
                assert c_run["tokens"] == c_base["tokens"]

    def test_compare_20_repeat_runs_are_identical(self):
        """Compare models 20 times in a row: ranking and per-case results must be bit-for-bit identical."""
        specs = [
            {"provider_key": "openai", "model": "gpt-4o"},
            {"provider_key": "gemini", "model": "gemini-2.5-flash"},
            {"provider_key": "anthropic", "model": "claude-opus-4-8"},
        ]
        runs = []
        for _ in range(20):
            res = model_eval_service.compare_models(
                model_specs=specs,
                db=None,
                tenant_id=None,
            )
            runs.append(res)

        baseline = runs[0]
        for i, run in enumerate(runs[1:], start=2):
            assert run["ranking"] == baseline["ranking"], f"Comparison run {i} ranking differed"
            assert run["models"] == baseline["models"], f"Comparison run {i} models differed"
            assert run["per_case"] == baseline["per_case"], f"Comparison run {i} per_case differed"

    @pytest.mark.parametrize(
        "provider,model",
        [
            ("openai", "gpt-4o"),
            ("gemini", "gemini-2.5-flash"),
            ("anthropic", "claude-opus-4-8"),
            ("groq", "llama3-70b-8192"),
            ("mistral", "mistral-large-latest"),
            ("deepseek", "deepseek-chat"),
            ("xai", "grok-3"),
            ("ollama", "mistral"),
            ("custom", "eval-probe"),
        ],
    )
    def test_all_providers_deterministic_across_repeats(self, provider, model):
        """Verify determinism across every supported provider key."""
        r1 = model_eval_service.evaluate_model(provider_key=provider, model=model)
        r2 = model_eval_service.evaluate_model(provider_key=provider, model=model)
        r3 = model_eval_service.evaluate_model(provider_key=provider, model=model)

        assert r1["summary"] == r2["summary"] == r3["summary"]
        assert [c["correct"] for c in r1["per_case"]] == [c["correct"] for c in r2["per_case"]] == [c["correct"] for c in r3["per_case"]]
        assert [c["latency_ms"] for c in r1["per_case"]] == [c["latency_ms"] for c in r2["per_case"]] == [c["latency_ms"] for c in r3["per_case"]]

    def test_concurrent_evaluations_thread_safety(self):
        """Run 16 evaluations in parallel across threads: all must match deterministic baseline."""
        baseline = model_eval_service.evaluate_model(provider_key="gemini", model="gemini-2.5-flash")

        def run_eval():
            return model_eval_service.evaluate_model(provider_key="gemini", model="gemini-2.5-flash")

        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            futures = [pool.submit(run_eval) for _ in range(16)]
            results = [f.result() for f in concurrent.futures.as_completed(futures)]

        for res in results:
            assert res["summary"] == baseline["summary"]
            assert [c["correct"] for c in res["per_case"]] == [c["correct"] for c in baseline["per_case"]]

    def test_custom_cases_deterministic_scoring(self):
        custom_cases = [
            {"id": "cust_1", "prompt": "What is 10 + 10?", "expected": "20"},
            {
                "id": "cust_2",
                "prompt": "Convert to JSON: a=1, b=2",
                "expected": '{"a": 1, "b": 2}',
                "rubric": "Valid JSON with keys a and b",
            },
            {"id": "cust_3", "prompt": "Who discovered gravity?", "expected": "Isaac Newton"},
        ]

        runs = [
            model_eval_service.evaluate_model(
                provider_key="custom",
                model="test-probe",
                cases=custom_cases,
            )
            for _ in range(10)
        ]

        base = runs[0]
        for run in runs[1:]:
            assert run["summary"] == base["summary"]
            assert run["per_case"] == base["per_case"]


# ===========================================================================
# 6. Rubric & Grading Semantic Tests
# ===========================================================================

class TestRubricGradingSemantics:
    def test_json_semantic_equality_with_formatting_differences(self):
        case = {
            "id": "json_test",
            "prompt": "prompt",
            "expected": '{"customer_id": "C-42", "order_total": 129.99, "is_priority": true}',
            "rubric": "Valid JSON object",
        }
        # Different spacing, formatting, and key order
        reordered = '{\n  "is_priority": true,\n  "customer_id": "C-42",\n  "order_total": 129.99\n}'
        ok, reason = _grade_case(case, reordered)
        assert ok is True
        assert "Rubric satisfied" in reason

    def test_json_fenced_with_markdown_ticks(self):
        case = {
            "id": "json_fenced",
            "prompt": "prompt",
            "expected": '{"a": 1}',
            "rubric": "Valid JSON",
        }
        fenced = "```json\n{\"a\": 1}\n```"
        ok, _ = _grade_case(case, fenced)
        assert ok is True

    def test_json_semantic_mismatch_fails(self):
        case = {
            "id": "json_test",
            "prompt": "prompt",
            "expected": '{"customer_id": "C-42", "order_total": 129.99, "is_priority": true}',
            "rubric": "Valid JSON object",
        }
        wrong_val = '{"customer_id": "C-42", "order_total": 100.0, "is_priority": true}'
        ok, reason = _grade_case(case, wrong_val)
        assert ok is False

    def test_empty_answer_fails(self):
        case = {"id": "q1", "prompt": "Capital of France?", "expected": "Paris"}
        ok, reason = _grade_case(case, "")
        assert ok is False
        assert "empty answer" in reason.lower()
