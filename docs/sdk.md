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
from dequa_sdk import Client

client = Client(
    control_plane_url="http://localhost:3000/api/v1",
    api_key="YOUR_API_KEY_OR_JWT",
)

# 1. List active connections
connections = client.connections.list()
for conn in connections:
    print(f"Connection: {conn['name']} ({conn['db_type']})")

# 2. Trigger a pipeline reconciliation
job = client.pipelines.run(pipeline_id=1)
print(f"Started reconciliation job #{job.get('job_id')}")

# 3. Fetch data quality score
health = client.trust.get_dqs()
print(f"Overall Platform DQS: {health}")
```

---

## 🧪 Inline DataFrame Validation

Validate Pandas / PyArrow DataFrames directly in memory before writing to warehouse:

```python
import pandas as pd
from dequa_sdk import validate, QuarantineRouter

df = pd.read_parquet("orders.parquet")

report = validate(
    df=df,
    rules=[
        "not_null(order_id)",
        "min_value(amount, 0.01)",
        "regex(currency, '^(USD|EUR|GBP)$')",
    ],
    dataset_name="orders_gold",
    on_failure="warn",  # "warn" or "raise"
)

if not report.is_success:
    clean_df, quarantined_df = QuarantineRouter.route(df, report)
    print(f"Validation failed: {len(quarantined_df)} rows quarantined.")
    quarantined_df.to_parquet("quarantine/orders_failed.parquet")
```

---

## 📓 Jupyter Notebook Magics (`%dequa_profile`, `%%dequa_test`)

Inspect and validate datasets interactively in notebooks:

```python
%load_ext dequa_sdk.magics

# Profile a DataFrame inline
%dequa_profile df

# Assert quality rules on a DataFrame
%%dequa_test df
not_null(order_id)
min_value(amount, 0.01)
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
          python-version: '3.12'
      - name: Install Dequa SDK
        run: pip install dequa-sdk
      - name: Verify SDK Installation
        run: python -m dequa_sdk.verify_install
```
