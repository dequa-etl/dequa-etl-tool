# Interactive Demo Guide

Dequa ETL includes a pre-seeded, end-to-end interactive demonstration environment designed for evaluate-in-5-minutes POCs, live webinars, and architectural evaluations.

---

## 🚀 Launching the Demo

### Step 1: Start Container with Demo Seeding
Ensure `SEED_DEV_DATA=true` in your `.env` (default for local deployment):
```bash
docker compose up -d
```
The container entrypoint will automatically seed:
- 4 Role-Based Demo User Accounts (Super Admin, Tenant Admin, Data Engineer, Read-only Viewer)
- 4 Data Connections (PostgreSQL, Snowflake, S3 Lakehouse, Local Files)
- 8 Pre-configured Reconciliation Pipelines
- Sample Incidents and Anomaly Clusters
- 100,000 synthetic customer records with controlled mismatch scenarios

### Step 2: Access Credentials

| Role | Email | Password | Primary Hub | Permissions |
|---|---|---|---|---|
| **Super Admin** | `super@dequa.com` | `Admin123!` | Executive Trust Center | Full platform administration, license manager |
| **Tenant Admin** | `admin@dequa.com` | `Admin123!` | Management & RBAC | User management, audit logs, ABAC security |
| **Data Engineer** | `engineer@dequa.com` | `Admin123!` | Visual Canvas | Pipeline authoring, reconciliation execution, dbt sync |
| **Viewer** | `viewer@dequa.com` | `Admin123!` | Status & Observability | Read-only access to dashboards, trust scores, SLA metrics |

---

## 🎯 Guided Demo Scenarios to Try

### Scenario 1: Reconcile Customer Tables with Mismatches
1. Navigate to **Visual Canvas**.
2. Open the **Customer Sync Validation** pipeline.
3. Click **Run Reconciliation**.
4. Observe the **Tabular Data Diff** view:
   - Green rows indicate 100% matched keys.
   - Yellow cells highlight exact column-level discrepancies (e.g. `status: "ACTIVE"` vs `"active"` casing difference).
   - Red rows indicate missing keys in the target table.

### Scenario 2: Explore AI Root-Cause Analysis (RCA)
1. Navigate to **Anomaly RCA Suite** on the sidebar.
2. Select the failed **Orders Reconciliation** job.
3. Review the AI-generated cluster analysis:
   - Identifies that 84% of mismatches stem from an unstripped trailing space in `customer_id`.
   - Click **Apply Suggested Format Rule** (`TRIM(customer_id)`) to automatically remediate without modifying warehouse tables.

### Scenario 3: Verify Dynamic PII Masking
1. Navigate to **PII Governance Studio**.
2. Select `dim_customers`.
3. Notice that `email` and `ssn` columns are dynamically hashed with SHA-256 for users with the `analyst` or `viewer` role, while remaining visible for authorized `tenant_admin` auditors.

### Scenario 4: CI/CD Quality Gate Demonstration
Run the CLI quality gate test locally:
```bash
python -m dequa_sdk.verify_install
```
This runs synthetic assertion rules in memory and outputs the official terminal verification banner.
