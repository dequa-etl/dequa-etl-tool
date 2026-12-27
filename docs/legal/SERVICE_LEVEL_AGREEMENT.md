# Dequa ETL — Service Level Agreement (Commercial Draft Template)

> **Status Notice:** This document is a **draft commercial template** for a future hosted SaaS offering. No hosted SaaS control plane or active 99.9% SLA/service-credit guarantee is provided for open-source, self-hosted deployments of this repository. Legal entity details, effective date, and verified support operations are required before commercial use.

**Draft Date: June 28, 2026 (Placeholder)**

This Service Level Agreement ("SLA") governs the availability and support response times of the Dequa ETL cloud-hosted SaaS platform. This SLA is incorporated into and subject to the active Terms of Service.

---

## 1. Service Availability Commitment

We commit to maintaining a Monthly Uptime Percentage of at least **99.9%** during any monthly billing cycle. 

* **"Monthly Uptime Percentage"** is calculated by subtracting from 100% the percentage of minutes during the month in which the Service was in a state of "Unscheduled Outage."
* **"Unscheduled Outage"** means a state where our API gateways or UI consoles are completely inaccessible to incoming network traffic, verified by external uptime monitors.

---

## 2. Maintenance Windows

Planned maintenance is excluded from Uptime calculations.
* **Scheduled Maintenance:** We perform regular upgrades and security patching. We will provide at least 24 hours of advance notice for any maintenance expected to cause temporary service unavailability.
* **Standard Window:** Maintenance is typically scheduled during low-traffic windows (Saturdays 02:00 to 05:00 UTC).

---

## 3. Support Response SLA by Tier

Support requests are submitted through the inline Support Tickets panel. Response times are bounded by your active subscription plan:

| Subscription Tier | Initial Response Time | Resolution Target | Support Channels | Named CSM |
|-------------------|-----------------------|-------------------|------------------|-----------|
| **Starter** | 48 Hours | Best Effort | Email support | No |
| **Professional** | 8 Hours | 24 Hours | Email, Slack channel | No |
| **Enterprise** | 1 Hour (Critical) | 6 Hours | Dedicated Slack, Phone | Yes |

* *Critical Support (Enterprise Only)* refers to cases where production database connections fail or scheduled validation pipelines are blocked.

---

## 4. Service Credits

If we fail to meet our Uptime Commitment during a monthly billing cycle, you are eligible to claim a Service Credit applied against your next invoice:

| Monthly Uptime Percentage | Service Credit Percentage |
|---------------------------|---------------------------|
| **< 99.9% but >= 99.0%** | 10% of monthly fee |
| **< 99.0% but >= 95.0%** | 25% of monthly fee |
| **< 95.0%** | 50% of monthly fee |

* **Claims:** To request a credit, submit a support ticket indicating the dates and times of the unscheduled outage within fifteen (15) days of the end of the month.
* **Cap:** Total service credits awarded in any billing month shall not exceed 50% of the subscription fee due for that month.
