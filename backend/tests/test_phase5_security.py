"""Regression tests for the Phase 5 security rework findings.

Covers:
- P1-1 SSRF guard on custom LLM provider URLs (PUT persistence + test endpoint),
  and the tenant-admin-only gate for custom providers / URL overrides.
- P1-1b SSRF guard on redirects (allow_redirects=False) and the crewai runtime
  choke points (get_llm / build_custom_crewai_agent re-validate custom URLs).
- P1-2 credential redaction on error/log surfaces.
- P1-3 production guard that refuses to boot with insecure SECRET_KEY /
  LICENSE_SECRET (all documented .env.example placeholders fail closed).
- P1-4 read-only SQL gate for the Query Federation execute endpoint.
- P1-6 tenant-scoped DataConnection lookups in the AI endpoints (IDOR).

No live LLM calls or network access are made by these tests.
"""

import os
import secrets
import subprocess
import sys
import uuid

import pytest
from fastapi.testclient import TestClient

from app.api import deps
from app.database import models
from app.database.session import SessionLocal
from app.main import app
from app.services.db_helper import (
    assert_read_only_sql,
    _split_statements,
)
from app.services.llm_client import redact_sensitive_text

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ---------------------------------------------------------------------------
# P1-1 SSRF guard — URL list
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


# ---------------------------------------------------------------------------
# Shared fixtures — tenant + user + authed TestClient
# ---------------------------------------------------------------------------

def _make_client_user(role):
    """Create a tenant + active user with the given role and return (client, user, tenant)."""
    db = SessionLocal()
    tenant = models.Tenant(
        name=f"Phase5 {role.value} {uuid.uuid4().hex[:8]}",
        subscription_tier="enterprise",
    )
    db.add(tenant)
    db.commit()
    db.refresh(tenant)

    user = models.User(
        email=f"phase5-{role.value}-{uuid.uuid4().hex[:10]}@test.local",
        role=role,
        is_active=True,
        email_verified=True,
        tenant_id=tenant.id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    client = TestClient(app)
    app.dependency_overrides[deps.get_current_active_user] = lambda: user
    return client, user


@pytest.fixture()
def admin_client():
    """SUPERADMIN — allowed to configure custom providers / custom URLs."""
    client, user = _make_client_user(models.RoleEnum.SUPERADMIN)
    try:
        yield client
    finally:
        app.dependency_overrides.clear()
        db = SessionLocal()
        db.query(models.LLMProviderConfig).filter(models.LLMProviderConfig.tenant_id == user.tenant_id).delete()
        db.query(models.User).filter(models.User.id == user.id).delete()
        db.query(models.Tenant).filter(models.Tenant.id == user.tenant_id).delete()
        db.commit()
        db.close()


@pytest.fixture()
def engineer_client():
    """DATA_ENGINEER — custom providers and URL overrides must be blocked (403)."""
    client, user = _make_client_user(models.RoleEnum.DATA_ENGINEER)
    try:
        yield client
    finally:
        app.dependency_overrides.clear()
        db = SessionLocal()
        db.query(models.LLMProviderConfig).filter(models.LLMProviderConfig.tenant_id == user.tenant_id).delete()
        db.query(models.User).filter(models.User.id == user.id).delete()
        db.query(models.Tenant).filter(models.Tenant.id == user.tenant_id).delete()
        db.commit()
        db.close()


# ---------------------------------------------------------------------------
# P1-1 SSRF guard on AI LLM provider configuration
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("bad_url", SSRF_BAD_URLS)
def test_put_custom_provider_rejects_ssrf_urls(admin_client, bad_url):
    resp = admin_client.put(
        "/api/v1/ai/llm-providers/custom",
        json={"custom_url": bad_url},
    )
    assert resp.status_code == 400
    assert resp.json()["detail"]


def test_put_known_provider_rejects_ssrf_custom_url(admin_client):
    """cURL override on a built-in provider is still a network target → blocked."""
    resp = admin_client.put(
        "/api/v1/ai/llm-providers/openai",
        json={"custom_url": "http://169.254.169.254/latest/meta-data/"},
    )
    assert resp.status_code == 400


def test_test_endpoint_rejects_ssrf_url(admin_client):
    resp = admin_client.post(
        "/api/v1/ai/llm-providers/openai/test",
        json={"custom_url": "http://169.254.169.254/latest/meta-data/"},
    )
    assert resp.status_code == 400


def test_llm_provider_put_is_tenant_admin_gated_for_custom_url(engineer_client):
    resp = engineer_client.put(
        "/api/v1/ai/llm-providers/openai",
        json={"custom_url": "https://api.openai.com/v1"},
    )
    assert resp.status_code == 403


def test_llm_provider_put_is_tenant_admin_gated_for_custom_provider(engineer_client):
    resp = engineer_client.put(
        "/api/v1/ai/llm-providers/custom",
        json={"model": "eval-probe", "enabled": False},
    )
    assert resp.status_code == 403


def test_llm_provider_test_is_tenant_admin_gated_for_custom_provider(engineer_client):
    resp = engineer_client.post(
        "/api/v1/ai/llm-providers/custom/test",
        json={},
    )
    assert resp.status_code == 403


def test_admin_can_save_public_https_custom_url(admin_client):
    resp = admin_client.put(
        "/api/v1/ai/llm-providers/custom",
        json={"custom_url": "https://8.8.8.8/v1", "model": "gpt-4o-mini"},
    )
    assert resp.status_code == 200
    assert resp.json()["custom_url"] == "https://8.8.8.8/v1"


# ---------------------------------------------------------------------------
# P1-1b SSRF guard — redirects and the crewai runtime choke points
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "provider_kwargs",
    [
        {"provider_key": "gemini", "prompt": "hi", "api_key": "sk-test", "model_name": "gemini-2.5-flash"},
        {"provider_key": "anthropic", "prompt": "hi", "api_key": "sk-test", "model_name": "claude-opus-4-8"},
        {"provider_key": "openai", "prompt": "hi", "api_key": "sk-test", "model_name": "gpt-4o"},
        {"provider_key": "ollama", "prompt": "hi", "custom_url": "https://8.8.8.8/v1"},
    ],
)
def test_call_llm_posts_never_follow_redirects(monkeypatch, provider_kwargs):
    """All provider POSTs must pass allow_redirects=False so a public custom_url
    cannot be 302/307-redirected to an internal host (the redirect target would
    never be re-validated)."""
    import app.services.llm_client as llm_client

    captured = {}

    class _FakeResponse:
        ok = True
        status_code = 200

        def json(self):
            pk = provider_kwargs["provider_key"]
            if pk == "gemini":
                return {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}
            if pk == "anthropic":
                return {"content": [{"text": "ok"}]}
            return {"choices": [{"message": {"content": "ok"}}]}

    def _fake_post(url, headers=None, json=None, timeout=None, allow_redirects=None, **kwargs):
        captured["allow_redirects"] = allow_redirects
        return _FakeResponse()

    monkeypatch.setattr(llm_client.requests, "post", _fake_post)
    result = llm_client.call_llm(**provider_kwargs)
    assert "ok" in result
    assert captured["allow_redirects"] is False


def test_get_llm_rejects_internal_custom_url(monkeypatch):
    """crewai runtime choke point: a custom_url that validated at save time but
    was rebound to an internal host must fail closed before reaching the client."""
    import app.agents.agents as agents

    monkeypatch.setattr(agents, "HAS_CREWAI", True)

    class _FakeLLM:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    monkeypatch.setattr(agents, "LLM", _FakeLLM)

    with pytest.raises(ValueError, match="not a public address"):
        agents.get_llm(provider="custom", api_key="sk-test", custom_url="https://169.254.169.254/latest/meta-data/")


def test_get_llm_hands_validated_public_url_to_llm(monkeypatch):
    import app.agents.agents as agents

    monkeypatch.setattr(agents, "HAS_CREWAI", True)

    class _FakeLLM:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    monkeypatch.setattr(agents, "LLM", _FakeLLM)

    llm = agents.get_llm(
        provider="custom", api_key="sk-test", model_name="gpt-4o-mini",
        custom_url="https://8.8.8.8/v1",
    )
    assert llm.kwargs["api_base"] == "https://8.8.8.8/v1"
    assert llm.kwargs["base_url"] == "https://8.8.8.8/v1"


def test_build_custom_crewai_agent_rejects_internal_custom_api_url(monkeypatch):
    import app.agents.agents as agents

    monkeypatch.setattr(agents, "HAS_CREWAI", True)

    class _FakeLLM:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    class _FakeAgent:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    monkeypatch.setattr(agents, "LLM", _FakeLLM)
    monkeypatch.setattr(agents, "Agent", _FakeAgent)

    class _StubCustomAgent:
        llm_provider = "custom"
        model_name = "gpt-4o-mini"
        api_key = None
        custom_api_url = "https://169.254.169.254/latest/meta-data/"
        role = "role"
        goal = "goal"
        backstory = "backstory"

    with pytest.raises(ValueError, match="not a public address"):
        agents.build_custom_crewai_agent(_StubCustomAgent(), provider="custom")


def test_build_custom_crewai_agent_hands_validated_public_url_to_llm(monkeypatch):
    import app.agents.agents as agents

    monkeypatch.setattr(agents, "HAS_CREWAI", True)

    class _FakeLLM:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    class _FakeAgent:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    monkeypatch.setattr(agents, "LLM", _FakeLLM)
    monkeypatch.setattr(agents, "Agent", _FakeAgent)

    class _StubCustomAgent:
        llm_provider = "custom"
        model_name = "gpt-4o-mini"
        api_key = None
        custom_api_url = "https://8.8.8.8/v1"
        role = "role"
        goal = "goal"
        backstory = "backstory"

    built = agents.build_custom_crewai_agent(_StubCustomAgent(), provider="custom")
    assert built.kwargs["llm"].kwargs["api_base"] == "https://8.8.8.8/v1"
    assert built.kwargs["llm"].kwargs["base_url"] == "https://8.8.8.8/v1"


# ---------------------------------------------------------------------------
# P1-2 Credential redaction on error/log surfaces
# ---------------------------------------------------------------------------

def test_redact_sensitive_text_strips_query_credentials():
    assert redact_sensitive_text("https://host/v1?key=abc123&x=1") == (
        "https://host/v1?key=[REDACTED]&x=1"
    )
    assert redact_sensitive_text("https://host/v1?x=1&api_key=sk-abc&y=2") == (
        "https://host/v1?x=1&api_key=[REDACTED]&y=2"
    )
    assert redact_sensitive_text("path?token=abc&access_token=def") == (
        "path?token=[REDACTED]&access_token=[REDACTED]"
    )
    assert redact_sensitive_text("?signature=xyz&sig=qrs") in (
        "?signature=[REDACTED]&sig=qrs",
        "?signature=[REDACTED]&sig=[REDACTED]",
    )


def test_redact_sensitive_text_case_insensitive():
    assert redact_sensitive_text("?API_KEY=SUPERSECRET") == "?API_KEY=[REDACTED]"


def test_redact_sensitive_text_passthrough():
    assert redact_sensitive_text(None) == ""
    assert redact_sensitive_text("no secrets here") == "no secrets here"
    assert redact_sensitive_text("") == ""


# ---------------------------------------------------------------------------
# P1-4 Query Federation read-only SQL gate
# ---------------------------------------------------------------------------

BAD_SQL_STATEMENTS = [
    "DELETE FROM users",
    "INSERT INTO users VALUES (1)",
    "UPDATE users SET name = 'x'",
    "DROP TABLE users",
    "CREATE TABLE t (id int)",
    "TRUNCATE TABLE users",
    "COPY users TO '/tmp/x'",
    "SELECT 1; DELETE FROM users",
    "WITH cte AS (SELECT 1) SELECT * FROM cte; DROP TABLE users",
    "SELECT 1; -- comment\n; GRANT ALL ON users TO public",
    "/* leading comment */ ALTER TABLE users ADD COLUMN x int",
]

GOOD_SQL_STATEMENTS = [
    "SELECT 1",
    "SELECT * FROM users WHERE name = '; DROP TABLE users'",
    "WITH cte AS (SELECT 1) SELECT * FROM cte",
    "EXPLAIN SELECT * FROM users",
    "select 1",
    "SELECT 'semi;colon' AS literal",
]


@pytest.mark.parametrize("sql", BAD_SQL_STATEMENTS)
def test_assert_read_only_sql_rejects_mutations(sql):
    with pytest.raises(ValueError):
        assert_read_only_sql(sql)


@pytest.mark.parametrize("sql", GOOD_SQL_STATEMENTS)
def test_assert_read_only_sql_accepts_reads(sql):
    assert assert_read_only_sql(sql) is None


def test_assert_read_only_sql_rejects_empty():
    with pytest.raises(ValueError):
        assert_read_only_sql("")
    with pytest.raises(ValueError):
        assert_read_only_sql("   -- only a comment\n")


def test_split_statements_ignores_semicolons_in_quotes():
    parts = _split_statements("SELECT 'a;b' AS x; SELECT 2")
    assert len(parts) == 2
    assert "'a;b'" in parts[0]


def test_query_federation_execute_rejects_delete(admin_client):
    resp = admin_client.post(
        "/api/v1/query-federation/execute",
        json={"query_sql": "DELETE FROM users"},
    )
    assert resp.status_code == 400
    assert "read-only" in resp.json()["detail"].lower()


def test_query_federation_execute_rejects_multi_statement_mutation(admin_client):
    resp = admin_client.post(
        "/api/v1/query-federation/execute",
        json={"query_sql": "SELECT 1; DROP TABLE users"},
    )
    assert resp.status_code == 400


def test_query_federation_execute_accepts_read_only_select(admin_client):
    resp = admin_client.post(
        "/api/v1/query-federation/execute",
        json={"query_sql": "SELECT 1 AS x"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "SUCCESS"
    assert data["data"][0]["x"] == 1
    assert "truncated" in data


# ---------------------------------------------------------------------------
# P1-6 Tenant-scoped DataConnection lookups (IDOR)
# ---------------------------------------------------------------------------

def test_validate_data_rejects_cross_tenant_connection(admin_client):
    """A connection owned by another tenant must not be reachable (404, no data leak)."""
    db = SessionLocal()
    other_tenant = models.Tenant(
        name=f"Phase5 Victim {uuid.uuid4().hex[:8]}",
        subscription_tier="enterprise",
    )
    db.add(other_tenant)
    db.commit()
    db.refresh(other_tenant)

    conn = models.DataConnection(
        name=f"Victim Conn {uuid.uuid4().hex[:6]}",
        db_type="postgres",
        connection_details={"host": "db.internal"},
        tenant_id=other_tenant.id,
    )
    db.add(conn)
    db.commit()
    db.refresh(conn)
    try:
        resp = admin_client.post(
            "/api/v1/ai/validate-data",
            json={
                "source_connection_id": conn.id,
                "source_table": "orders",
                "target_connection_id": conn.id,
                "target_table": "orders",
                "key_columns": ["id"],
                "compare_columns": ["amount"],
                "provider": "ollama",
            },
        )
        assert resp.status_code == 404
    finally:
        db.query(models.DataConnection).filter(models.DataConnection.id == conn.id).delete()
        db.query(models.Tenant).filter(models.Tenant.id == other_tenant.id).delete()
        db.commit()
        db.close()


# ---------------------------------------------------------------------------
# P1-3 Production guard: refuse to boot with insecure LICENSE_SECRET / SECRET_KEY
# ---------------------------------------------------------------------------

_IMPORT_CONFIG = "import sys; sys.path.insert(0, %r); import app.core.config" % BACKEND_DIR


def _run_config_import(secret_key=None, license_secret=None):
    env = dict(os.environ)
    env["ENVIRONMENT"] = "production"
    env["SECRET_KEY"] = secret_key if secret_key is not None else "s" * 64
    env["LICENSE_SECRET"] = license_secret if license_secret is not None else secrets.token_urlsafe(48)
    env["SEED_DEV_DATA"] = "false"
    return subprocess.run(
        [sys.executable, "-c", _IMPORT_CONFIG],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )


def _documented_insecure_keys():
    """Parse SECRET_KEY / JWT_SECRET_KEY / LICENSE_SECRET values from both
    shipped .env.example files so every documented placeholder is covered."""
    root = os.path.dirname(BACKEND_DIR)  # repository root (backend/ is one level down)
    secret_keys = set()
    license_secrets = set()
    for rel in (".env.example", os.path.join("deployment", ".env.example")):
        with open(os.path.join(root, rel), encoding="utf-8") as fh:
            for raw in fh:
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, _, value = line.partition("=")
                key = key.strip()
                value = value.strip()
                if key in ("SECRET_KEY", "JWT_SECRET_KEY") and value:
                    secret_keys.add(value)
                elif key == "LICENSE_SECRET" and value:
                    license_secrets.add(value)
    return secret_keys, license_secrets


def test_env_example_documents_known_insecure_placeholders():
    """Guard against the parser silently missing placeholders."""
    secret_keys, license_secrets = _documented_insecure_keys()
    assert {
        "change-this-to-a-secure-random-secret-key-in-production",
        "generate-a-strong-jwt-secret-key-for-auth",
    } <= secret_keys
    assert {
        "change-this-to-a-secure-random-license-secret",
        "change-me-to-a-strong-random-secret",
    } <= license_secrets


@pytest.mark.parametrize("value", _documented_insecure_keys()[0])
def test_production_config_exits_when_secret_key_is_documented_placeholder(value):
    proc = _run_config_import(secret_key=value)
    assert proc.returncode == 1
    assert "SECRET_KEY" in proc.stdout + proc.stderr


@pytest.mark.parametrize("value", _documented_insecure_keys()[1])
def test_production_config_exits_when_license_secret_is_documented_placeholder(value):
    proc = _run_config_import(license_secret=value)
    assert proc.returncode == 1
    assert "LICENSE_SECRET" in proc.stdout + proc.stderr


def test_production_config_exits_when_license_secret_is_blank():
    proc = _run_config_import(license_secret="")
    assert proc.returncode == 1
    assert "LICENSE_SECRET" in proc.stdout + proc.stderr


def test_production_config_starts_with_strong_license_secret():
    proc = _run_config_import()
    assert proc.returncode == 0, proc.stdout + proc.stderr


def test_production_config_starts_with_strong_secret_key():
    proc = _run_config_import(secret_key=secrets.token_urlsafe(64))
    assert proc.returncode == 0, proc.stdout + proc.stderr