# ⚡ Dequa Python SDK

The official Python client and data validation SDK for **Dequa ETL**.

[![PyPI](https://img.shields.io/pypi/v/dequa-sdk.svg)](https://pypi.org/project/dequa-sdk/)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)

---

## 📦 Installation

```bash
pip install dequa-sdk
```

With optional integrations:
```bash
# Airflow integration
pip install dequa-sdk[airflow]

# dbt Core integration
pip install dequa-sdk[dbt]
```

### ✅ Verify Installation

Run the built-in self-test smoke verification:
```bash
python -m dequa_sdk.verify_install
```

---

## 🚀 Quick Usage

### 1. Inline DataFrame Quality Validation

```python
import pandas as pd
from dequa_sdk import validate, QuarantineRouter

df = pd.read_csv("gold_orders.csv")

report = validate(
    df=df,
    rules=[
        "not_null(order_id)",
        "min_value(amount, 0.01)",
        "unique(order_id)",
    ],
    dataset_name="gold_orders",
    on_failure="warn",  # "warn" or "raise"
)

print(f"Pass rate: {report.pass_rate}% (success={report.is_success})")
if not report.is_success:
    clean_df, quarantined_df = QuarantineRouter.route(df, report)
    print(f"Quarantined rows: {len(quarantined_df)}")
```

---

### 2. Airflow DAG Gating Operator

```python
from airflow import DAG
from dequa_sdk.integrations.airflow import DequaCheckOperator
from datetime import datetime

with DAG("daily_orders_pipeline", start_date=datetime(2026, 1, 1)) as dag:
    assert_orders = DequaCheckOperator(
        task_id="assert_orders_reconciliation",
        pipeline_id=1,
        dequa_url="http://dequa-backend:8000",
        fail_on_mismatch=True
    )
```

---

### 3. dbt Manifest Parser

```python
from dequa_sdk.integrations.dbt import DbtManifestParser

parser = DbtManifestParser(manifest_path="target/manifest.json")
models = parser.extract_models()

for model in models:
    config = parser.generate_pipeline_config(
        model_name=model["model_name"],
        source_conn_id=1,
        target_conn_id=2
    )
```
