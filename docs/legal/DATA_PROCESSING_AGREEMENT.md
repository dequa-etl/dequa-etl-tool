# Aegis ETL — Data Processing Agreement (DPA)

**Last Updated: June 28, 2026**

This Data Processing Agreement ("DPA") applies to the processing of personal data by Aegis ETL on behalf of the Client when using our data quality platform.

---

## 1. Roles & Scope

* **Roles:** The Client acts as the **Data Controller**, and Aegis ETL acts as the **Data Processor** under GDPR and relevant privacy regulations.
* **Categories of Data:** Account profiles, email addresses, database schemas, execution telemetry, and pipeline logs.
* **Duration:** The processing continues for the duration of the active subscription agreement.

---

## 2. Technical & Organizational Measures

Aegis ETL maintains industry-standard security safeguards to protect Client personal records:
* **Encryption:** Connection passwords and keys are encrypted in-transit (TLS 1.3) and at-rest (AES-256).
* **Isolation:** Row-level multi-tenancy enforces logical isolation across tenant tables.
* **Credentials Sanitization:** Application logging filters redact keys, secrets, and connection profiles.
* **Vulnerability Scanning:** Containment scans run via automated build pipelines before deployment.

---

## 3. Subprocessors

Aegis ETL utilizes the following subprocessors to host and maintain the Service:

| Subprocessor | Purpose | Location |
|--------------|---------|----------|
| Amazon Web Services (AWS) | Core SaaS Hosting, Database | US-East / EU-Central |
| Stripe, Inc. | Payment Processing | United States |
| SendGrid (Twillio) | Transactional Email | United States |
| Vercel, Inc. | Static Frontend CDN | Global |

* **Notice:** We will notify clients of any proposed changes to our Subprocessor registry through the workspace Announcements tab at least 14 days in advance.
