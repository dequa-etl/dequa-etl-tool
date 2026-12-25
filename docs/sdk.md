# Python SDK Guide (`dequa-sdk`)

The **Dequa Python SDK** (`dequa-sdk`) allows data engineers and ML practitioners to programmatically run reconciliations, enforce data contracts, monitor drift, and interact with the Dequa platform directly within Python scripts, Airflow DAGs, dbt workflows, and Jupyter Notebooks.

---

## 📦 Installation

```bash
pip install dequa-sdk
```

Verify installation:
```bash
python -m dequa_sdk.verify_install
```

---

## 🚀 Quick API Client Usage

Connect to your self-hosted or SaaS Dequa instance:

```python
from dequa_sdk.client import DequaClient

client = DequaClient(
    base_url="http://localhost:8000",
    token="YOUR_API_TOKEN"  # Or username/password login
)

# 1. List active connections
connections = client.connections.list()
for conn in connections:
    print(f"Connection: {conn.name} ({conn.db_type})")

# 2. Trigger a pipeline reconciliation
job = client.pipelines.trigger_run(pipeline_id=1)
print(f"Started reconciliation job #{job['id']}")

# 3. Fetch data quality score
health = client.trust.get_scorecard()
print(f"Overall Platform DQS: {health['composite_dqs']}%")
```

---

## 🧪 Inline DataFrame Validation

Validate Pandas / PyArrow DataFrames directly in memory before writing to warehouse:

```python
import pandas as pd
from dequa_sdk import validate

df = pd.read_parquet("orders.parquet")

report = validate(
    df=df,
    rules=[
        "order_id is not null",
        "amount > 0",
        "currency in ('USD', 'EUR', 'GBP')",
        "created_at >= '2026-01-01'"
    ],
    dataset_name="orders_gold",
    on_failure="quarantine"  # options: 'warn', 'quarantine', 'block'
)

if not report.passed:
    print(f"Validation failed: {len(report.failed_records)} rows quarantined.")
    report.quarantined_df.to_parquet("quarantine/orders_failed.parquet")
```

---

## 📓 Jupyter Notebook Magic (`%dequa`)

Inspect and validate datasets interactively in notebooks:

```python
%load_ext dequa_sdk.magics

# Compare two dataframes inline with visual diff widget
%dequa diff df_source df_target --keys id --compare amount,status

# Assert quality rules with instant pass/fail table
%dequa assert df --rules "amount > 0" "id is not null"
```

---

## 🔄 CI/CD Pipeline Quality Gate Integration

Block GitHub Actions PRs when a proposed dbt model or schema change breaches data contracts:

```yaml
# .github/workflows/data-quality-gate.yml
name: Data Quality Gate
on: [pull_request]

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - name: Install Dequa SDK
        run: pip install dequa-sdk
      - name: Enforce Data Contract
        run: |
          python -m dequa_sdk.contracts enforce \
            --contract-file ./contracts/customers.yaml \
            --target-url ${{ secrets.SNOWFLAKE_URL }}
```
