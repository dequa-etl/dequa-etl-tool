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

### 1. Vectorized In-Memory DataFrame Reconciliation

```python
import pandas as pd
from dequa_sdk import validate

source_df = pd.read_csv("bronze_orders.csv")
target_df = pd.read_csv("gold_orders.csv")

# Run zero-config reconciliation
report = validate(
    source=source_df,
    target=target_df,
    key_columns=["order_id"],
    compare_columns=["amount", "status"]
)

print(report.summary())
if report.has_discrepancies():
    print("Mismatched records found:", report.value_mismatches)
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
