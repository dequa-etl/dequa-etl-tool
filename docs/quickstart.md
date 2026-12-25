# Quick Start Guide

Welcome to Dequa ETL! This guide walks you through your first automated reconciliation pipeline, schema drift check, and root-cause analysis in under 5 minutes.

---

## ⚡ 1. Log In to the Platform

1. Launch Dequa via Docker Compose (`docker compose up -d`).
2. Navigate to [http://localhost:3000](http://localhost:3000).
3. Log in with the pre-seeded admin account:
   - **Email:** `admin@dequa.com`
   - **Password:** `Admin123!`

---

## 🔍 2. Explore the Executive Trust Center

- On the left sidebar, click **Trust Center**.
- Review the four flagship KPI cards:
  - **Composite DQS:** Real-time data quality score across all monitored pipelines.
  - **SLA Attainment:** Percentage of data deliveries meeting contracted timeliness thresholds.
  - **Tier-1 Assets Monitored:** High-priority production datasets tracked under active governance.
  - **Active Breaches:** Open incidents with calculated MTTR metrics.

---

## 🛠️ 3. Create Your First Validation Pipeline

1. Click **Visual Canvas** or **New Pipeline** from the top bar.
2. Select **Source Connection**: Choose `Local Files` or `Production PostgreSQL`.
3. Select **Source Table**: `customers.csv` (or `public.customers`).
4. Select **Target Connection**: `Analytics Snowflake` (or `staging_customers`).
5. Choose **Reconciliation Strategy**:
   - **Full Tabular Diff:** Row-by-row cell comparison powered by DuckDB.
   - **Tiered Hash Recon:** Ultra-fast MD5/XXHash64 block comparison for tables > 1M rows.
   - **Aggregate Metric Parity:** Sum, Min, Max, Null-count checksums.
6. Click **Execute Validation**.

---

## 🤖 4. AI-Powered Root-Cause Analysis (RCA)

When mismatches or anomalies are detected:
1. Open the **Incident Board** or **Anomaly RCA Suite**.
2. Click **Analyze with AI Copilot**.
3. Dequa clusters mismatch samples by root cause (e.g. whitespace truncation, timezone shift, type casting error).
4. Click **Apply Suggested Format Rule** to auto-remediate the pipeline without writing manual SQL.

---

## 📊 5. Run Validation from Python SDK

```python
import pandas as pd
from dequa_sdk import validate

# Load your source and target dataframes
df_source = pd.read_csv("test_files/sales/customers.csv")
df_target = pd.read_csv("test_files/sales/customers.csv")

# Run inline assertion checks
result = validate(
    df=df_source,
    rules=[
        "id is not null",
        "email is not null",
        "status in ('ACTIVE', 'PENDING')"
    ],
    dataset_name="customer_master"
)

print(f"Pass Rate: {result.pass_rate}%")
```
