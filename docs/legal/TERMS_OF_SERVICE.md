# Dequa ETL — Terms of Service (Draft Template)

> **Open-Source Scope Notice:** Source code in this repository (`dequa-etl/dequa-etl-tool`) is licensed solely under the root [**Apache-2.0 License**](../../LICENSE). The draft terms below apply **only** to a separately operated commercial SaaS offering once launched. **This document is a draft template requiring legal counsel review, legal entity details, and real effective dates before commercial use.** (Note: Stripe billing in this codebase is currently mocked, self-hosted trials default to **30 days** with HTTP `402` write-gating on expiry, SaaS tier names in code are `free`/`starter`/`pro`/`enterprise`, self-hosted license tiers are `trial`/`team`/`enterprise`, and license keys are not machine-specific node-locked.)

**Draft Date: June 28, 2026 (Placeholder)**

Welcome to Dequa ETL. Please read these Terms of Service ("Terms") carefully. By accessing or using our data quality, reconciliation, and observability software platform (the "Service"), whether deployed as a cloud SaaS subscription or as an on-premise installation, you agree to be bound by these Terms and all terms incorporated by reference. If you do not agree to these terms, do not use our Service.

---

## 1. Description of Service

Dequa ETL ("we", "us", "our") provides an automated data quality testing, schema monitoring, and anomaly detection platform. The Service includes backend APIs, frontend client interfaces, machine learning model integration, database introspection connectors, and alerting integrations (collectively, "Service Features").

---

## 2. Eligibility & Account Registration

To access the Service, you must register for an account:
* You must provide accurate, current, and complete information during registration.
* You are responsible for maintaining the confidentiality of account credentials (passwords, API keys, TOTP 2FA configurations).
* You agree to notify us immediately at `security@dequa-etl.io` of any unauthorized use or security breach of your workspace.

---

## 3. Subscription Tiers & Billing

Dequa ETL offers Starter, Professional, and Enterprise subscription plans.
* **Fees:** You agree to pay the subscription fees specified on our pricing page or custom enterprise insertion orders. Fees are billed in advance on a recurring monthly or annual basis.
* **Auto-Renewal:** Subscriptions automatically renew at the end of each billing cycle unless cancelled through the self-serve Billing portal.
* **Trial Period:** We offer a 14-day free trial of our Professional tier. Upon trial expiry, account limits will automatically contract to the Starter tier limits unless upgraded.
* **Tier Enforcement:** If your database connections, user seats, or validation run counts exceed your tier limits, state-changing actions will be temporarily gated until payment methods are updated.
* **Refunds:** All fees are non-refundable unless specified otherwise under an active Service Level Agreement (SLA).

---

## 4. License Grants & Limitations

* **SaaS Subscription:** We grant you a non-exclusive, non-transferable, revocable license to access the cloud-hosted Service interface for internal business operations.
* **On-Premise Licensing:** For on-premise deployments, we grant you a restricted machine-specific node-locked license key to run Dequa ETL container images on your local hardware environment subject to active license seat allocations, as further detailed in the [Software License Agreement](SOFTWARE_LICENSE_AGREEMENT.md).
* **Restrictions:** You shall not:
  * Reverse engineer, decompile, or disassemble the binary modules of the Service.
  * Share client licenses or credentials across multiple corporate entities without prior written approval.
  * Use the Service to process data that violates local compliance regulations (such as illegal or copyrighted data streams).

---

## 5. Client Data Security & Multi-Tenancy

* **Ownership:** You retain all intellectual property rights in data processed, queried, or verified by our connections ("Client Data").
* **Access Control:** Dequa ETL backend databases leverage row-level multi-tenant policies (`TenantAwareBase` models) ensuring strict logic segregation.
* **Local Processing:** Where possible, database query evaluations are pushed down directly to your local database connections, minimizing the transfer of raw data rows to cloud servers.
* **AI Provider Terms:** In-line AI validation requests utilize third-party LLM providers (e.g. OpenAI, Google Gemini). Users configuration settings define which provider is active, and usage remains subject to the selected provider's enterprise privacy terms.

---

## 6. Disclaimer of Warranties

THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SERVICE WILL BE UNINTERRUPTED, SECURE, OR ERROR-FREE.

---

## 7. Limitation of Liability

IN NO EVENT SHALL DEQUA ETL, ITS DIRECTORS, OR EMPLOYEES BE LIABLE FOR ANY INDIRECT, SPECIAL, INCIDENTAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING LOSS OF PROFITS, DATA LOSS, OR SYSTEM HEALTH OUTAGES, ARISING FROM YOUR USE OF THE SERVICE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE. OUR AGGREGATE LIABILITY SHALL NOT EXCEED THE TOTAL FEES PAID BY YOU IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM.

---

## 8. Governing Law & Dispute Resolution

These Terms shall be governed by and construed in accordance with the laws of the State of Delaware, without regard to conflicts of law principles. Any dispute arising out of or relating to these Terms shall be resolved exclusively through binding arbitration in Wilmington, Delaware.
