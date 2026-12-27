# Dequa ETL — Command Line Interface (CLI)

The Dequa CLI is an open-source command line tool that enables data teams, QA engineers, and DevOps pipelines to manage data validation contracts declaratively as Infrastructure as Code (IaC).

Sync target database connections, format checks, alerts, and pipelines directly with your Dequa ETL instance.

---

## 📦 Installation

To install the Dequa CLI locally, clone this package and install using pip:

```bash
cd cli
pip install --editable .
```

This registers the `dequa` command globally in your terminal.

---

## ⚙️ Configuration

The CLI authenticates using either an **API Key** or a **Bearer Token** generated in the Dequa Console. Export the following environment variables:

```bash
export DEQUA_API_URL="https://your-dequa-instance.com/api/v1"
export DEQUA_API_KEY="your-admin-api-key"
# OR
export DEQUA_TOKEN="your-jwt-access-token"
```

---

## 🚀 Usage Guide

### 1. Show Dry-Run Plan
Inspect what connections or pipelines will be added, modified, or removed:
```bash
dequa plan main.yaml
```

### 2. Apply Declarative State
Synchronise the current resources defined in the manifest with the backend server:
```bash
dequa apply main.yaml
```

### 3. Generate Static Validation Docs
Compile a data contract YAML definition into a self-contained HTML specification:
```bash
dequa docs contract.yaml --output spec.html
```

*Additional commands available in `dequa --help`: `dequa validate`, `dequa export`, and `dequa alerts`.*

### 4. Fetch Active Incidents
Query open support tickets and database validation failures for a tenant:
```bash
dequa incidents --tenant-id 1
```

### 5. Destroy Resources
Clean up and tear down all pipelines and connection configurations declared in your manifest:
```bash
dequa destroy main.yaml
```

---

## 📄 License
This tool is open-sourced under the terms of the Apache-2.0 License. See [LICENSE](../LICENSE).
