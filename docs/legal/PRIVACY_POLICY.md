# Dequa ETL — Privacy Policy (Draft Template)

> **Status Notice:** This document is a **draft template** requiring legal counsel review, real legal entity/Grievance Officer details, and a verified effective date before commercial use. Note: `EncryptedJSON` (`backend/app/database/models.py`) encrypts the `"password"` field inside `connection_details` using AES-256-GCM keyed from `SECRET_KEY`; third-party LLM data-retention/no-training guarantees depend entirely on the customer's own API key agreement with that provider.

**Draft Date: June 28, 2026 (Placeholder)**

Dequa ETL ("we", "us", "our") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our data quality, reconciliation, and observability software platform (the "Service").

---

## 1. Information We Collect

To deliver our validation features, we collect the following categories of information:
* **Account Information:** Email addresses, password hashes, usernames, organization/company names, and billing profiles.
* **Connection Metadata:** Database connection profiles, table schemas, and custom validation query configurations. *Note: We encrypt all connection credentials (such as passwords and keys) using AES-256 before saving them to disk.*
* **Execution Telemetry:** Row counts, match percentages, run duration logs, failed assertion lists, and system resource health indicators.
* **Cookies & Sessions:** Session identifiers, local dark/light mode configurations, and onboarding tour progress markers.

---

## 2. How We Use Your Information

We process collected information to:
* Manage and secure user sessions and workspaces.
* Meter usage metrics (API tokens, database runs, active connections) for subscription enforcement.
* Alert designated user groups (via email, Slack, or webhooks) upon pipeline failures.
* Improve our in-memory comparative reconciliation engine.

---

## 3. Data Processing & Storage (GDPR & CCPA Compliance)

* **Multi-Tenant Segregation:** All client configurations and database tables are logically separated via row-level security scopes (`tenant_id`).
* **Database Connection Credentials:** Database passwords and keys are parsed through cryptographic decorators (`EncryptedJSON`) using unique server keys. Dequa ETL never stores database credentials in plain text.
* **Minimal Transfer Policy:** When running comparisons on heterogeneous databases, Dequa ETL performs local push-down queries to extract row aggregates or checksum fingerprints. We do not download or cache entire databases to our central SaaS infrastructure.
* **Your Rights:** Under GDPR (EU) and CCPA (California), you have the right to access, rectify, or request deletion of your account records. Contact us at `privacy@dequa-etl.io` to execute these rights.

---

## 4. AI Features & Third-Party LLM Policy

Dequa ETL features inline Documentation Copilots, Smart Assertions generators, and AI Root-Cause Analysis tools.
* **User Control:** Users configure which LLM provider handles automated analysis (Ollama, OpenAI, or Google Gemini).
* **PII Redaction:** We advise users not to include personally identifiable information (PII) or customer records inside custom SQL comments sent to LLM prompt wrappers.
* **No Model Training:** When using Google Gemini or OpenAI enterprise connections, data sent via API is processed only to generate verification outputs and is not used to train underlying models.

---

## 5. Cookie Policy

Dequa ETL uses local storage and cookies to provide basic platform functionality:
* **Session Cookies:** Maintain authentication status during your active browser session.
* **Preferences Cookies:** Store custom styling settings (light or dark theme) and save sidebar layout preferences.
* **Banners:** Our Cookie Consent Banner records cookie preferences and respects local privacy options.

---

## 6. International Compliance (DPDP Act)

In compliance with the **Digital Personal Data Protection Act (DPDP Act, India)**:
* Dequa ETL processes personal data solely based on explicit, revocable consent.
* All Indian resident personal records are processed under standard data principal protection bounds.
* Requests for consent withdrawal can be submitted via the Support Ticketing channel.
