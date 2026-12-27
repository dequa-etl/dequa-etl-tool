# Dequa ETL — Security Policy Reference (SOC 2-Aligned Template)

> **Important Disclaimer:** Dequa ETL is **not SOC 2 certified** and this repository contains no independent SOC 2 attestation or audit report. This document is a **security policy reference template** for organizations deploying or operating Dequa ETL.
>
> **Known Code-Level Gaps vs. Template Language:**
> - `TenantAwareBase` (`backend/app/database/models.py`) adds a `tenant_id` column; tenant isolation requires explicit `.filter(tenant_id=...)` queries (there is no automatic ORM query blocker or PostgreSQL RLS policy).
> - Production cloud storage encryption (RDS/ElastiCache) and MFA policies are **operator responsibilities** — not provisioned by this repository.
> - In `.github/workflows/deploy.yml`, `flake8` complexity/style runs with `--exit-zero`, the `test` job runs `test_billing_endpoints.py` only, and Trivy scans run **after** pushing images with `exit-code: '0'` (non-blocking).
> - Alembic migrations are **not** executed automatically at application startup (`backend/app/main.py` calls `Base.metadata.create_all(bind=engine)`); run `python -m alembic upgrade head` explicitly before deploying.

---

## 1. Access Control Policy (SOC 2 CC6.1 - CC6.3)

### 1.1 Principles of Least Privilege
- Access to production databases, backend servers, and Kubernetes orchestration clusters is restricted to authorized operations engineers only.
- By default, all employees have zero-access permissions. Privileges are granted dynamically based on operational requirements and business roles.

### 1.2 Multi-Factor Authentication (MFA)
- MFA is mandatory for all access points, including:
  - AWS Management Console and CLI access.
  - GitHub repositories and CI/CD pipelines.
  - Identity Providers and client database control portals.

### 1.3 Tenant Separation & Data Gating
- Client databases are segregated using strict multi-tenant schema isolation logic.
- Cross-tenant queries are blocked at the ORM layer. SQL query inputs are validation-gated to prevent injection attempts.

---

## 2. Encryption & Data Protection Policy (SOC 2 CC6.6 - CC6.7)

### 2.1 Encryption in Transit
- All communications between client browsers, public load balancers, and FastAPI backend servers are encrypted using TLS 1.2 or TLS 1.3.
- HSTS response headers (`Strict-Transport-Security`) are enforced globally on all responses.

### 2.2 Encryption at Rest
- Sensitive database connection credentials (passwords, tokens, keys) are encrypted using AES-256-GCM before storage.
- Databases and caching nodes (RDS PostgreSQL, ElastiCache Redis replication groups) run with storage encryption enabled.

---

## 3. Incident Management & Response Policy (SOC 2 CC7.3 - CC7.4)

### 3.1 Severity Definitions
- **Severity 1 (Critical)**: Active service outage, database connection failures, or data breach suspicion.
- **Severity 2 (High)**: Degraded performance affecting pipeline validation execution speeds.
- **Severity 3 (Medium/Low)**: UI anomalies or minor feature errors.

### 3.2 Escalation & Incident Triage
- Severity 1 alerts trigger the automated on-call rotation. The assigned engineer must respond within the SLA threshold (1 hour for enterprise).
- Incidents are logged in the Support Ticket queue, and root-cause analysis (RCA) is performed by our AI diagnostics engine.

---

## 4. Change Management Policy (SOC 2 CC8.1)

### 4.1 Peer Review & Automated Verification
- No code is merged directly into the `main` or `develop` production branches without peer code review.
- The CI/CD pipeline enforces:
  - Syntax check linting (`flake8`).
  - Core database/billing unit test pass requirements.
  - Vulnerability scans on target Docker containers using Trivy.

### 4.2 Database Schema Migrations
- Database structure modifications are managed using Alembic migration scripts.
- Schema migration scripts are tested in the staging environment before being executed at startup in the production environment.
