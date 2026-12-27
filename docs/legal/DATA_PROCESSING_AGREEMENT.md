# Dequa ETL — Data Processing Agreement (Draft Template)

> **Status Notice:** This document is a **draft template** and is **not** a complete GDPR Article 28 Data Processing Agreement. It requires legal counsel review, legal entity details, Standard Contractual Clauses (SCCs), instructions-only processing, personnel confidentiality, breach notification SLA, audit rights, and return/deletion clauses before commercial use.
>
> **Code Accuracy Notes:** `docker-compose.yml` serves plain HTTP (terminate TLS at your own reverse proxy); `EncryptedJSON` (`backend/app/database/models.py`) encrypts the `"password"` dict key using `SECRET_KEY`-derived AES-256-GCM (not every arbitrary key); log filters (`backend/app/core/logging_config.py`) redact matched secret patterns rather than full connection URIs; email uses generic SMTP (`smtplib.SMTP`); Stripe billing in this codebase is mocked; and the React frontend is served from FastAPI (not Vercel).

**Draft Date: June 28, 2026 (Placeholder)**

This Data Processing Agreement ("DPA") applies to the processing of personal data by Dequa ETL on behalf of the Client when using our data quality platform.

---

## 1. Roles & Scope

* **Roles:** The Client acts as the **Data Controller**, and Dequa ETL acts as the **Data Processor** under GDPR and relevant privacy regulations.
* **Categories of Data:** Account profiles, email addresses, database schemas, execution telemetry, and pipeline logs.
* **Duration:** The processing continues for the duration of the active subscription agreement.

---

## 2. Technical & Organizational Measures

Dequa ETL maintains industry-standard security safeguards to protect Client personal records:
* **Encryption:** Connection passwords and keys are encrypted in-transit (TLS 1.3) and at-rest (AES-256).
* **Isolation:** Row-level multi-tenancy enforces logical isolation across tenant tables.
* **Credentials Sanitization:** Application logging filters redact keys, secrets, and connection profiles.
* **Vulnerability Scanning:** Containment scans run via automated build pipelines before deployment.

---

## 3. Subprocessors

Dequa ETL utilizes the following subprocessors to host and maintain the Service:

| Subprocessor | Purpose | Location |
|--------------|---------|----------|
| Amazon Web Services (AWS) | Core SaaS Hosting, Database | US-East / EU-Central |
| Stripe, Inc. | Payment Processing | United States |
| SendGrid (Twilio) | Transactional Email | United States |
| Vercel, Inc. | Static Frontend CDN | Global |

* **Notice:** We will notify clients of any proposed changes to our Subprocessor registry through the workspace Announcements tab at least 14 days in advance.
