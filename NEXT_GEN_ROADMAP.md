# Dequa ETL — Next-Gen Roadmap & Implementation Tracker (Phases 14–18)

> **Legend:** ✅ Complete · 🔄 In Progress · ⬜ Pending · 🔒 Security / Approval Required
>
> Last updated: 2026-07-23 (Phases 14-18 Initial Planning)

---

## 📊 Roadmap Overview

This roadmap defines the next major evolutionary milestone for **Dequa** to transition from a single-tenant data observability tool into a zero-trust, enterprise-grade Data Observability & Quality Engineering Platform.

| Phase | Milestone / Domain | Total Tasks | Complete | Pending | Status |
|---|---|---|---|---|---|
| **Phase 14** | Zero-Trust Hybrid Cloud & CLI CI/CD Gatekeeper | 5 | 5 | 0 | ✅ Complete |
| **Phase 15** | Native Python SDK & Inline Quality Engineering | 4 | 4 | 0 | ✅ Complete |
| **Phase 16** | Autonomous RCA Agent & Self-Healing Backfills | 4 | 4 | 0 | ✅ Complete |
| **Phase 17** | Streaming & Modern Lakehouse Observability | 4 | 4 | 0 | ✅ Complete |
| **Phase 18** | FinOps Cost Analytics & ML Anomaly Engine | 3 | 3 | 0 | ✅ Complete |
| **Phase 19** | BI Reconciliation, 25+ Connectors & AI Query Gen | 5 | 5 | 0 | ✅ Complete |
| **Total** | **Phases 14–19** | **25** | **25** | **0** | **100% Completed** |

---

## 🛡️ Phase 14: Zero-Trust Hybrid Cloud & CLI CI/CD Gatekeeper

> **Goal:** Enable enterprise security compliance by establishing a metadata-only Hybrid Agent runner for customer VPCs and a CLI gatekeeper for pre-commit / PR pipeline blocking.

### 📋 Feature & Task Breakdown

| # | Feature / Task | Target Scope | Status | Details |
|---|---|---|---|---|
| P14-1 | **`dequa-cli` Data Contract Check** | `dequa-cli.py`, `backend/app/api/v1/endpoints/contracts.py` | ✅ Complete | Add `dequa-cli check-contract --file data_contract.yaml` to validate PR schema changes against active databases and fail CI/CD build on breaking changes. |
| P14-2 | **OpenAPI Data Contract Engine** | `backend/app/services/contract_service.py` | ✅ Complete | Parse and validate YAML/JSON Data Contracts adhering to OpenDataContract standard; compare target DB schemas against contract specifications. |
| P14-3 | **Control Plane Agent Handshake Protocol** | `backend/app/api/v1/endpoints/agent_ws.py` | ✅ Complete | Secure WebSocket/gRPC control protocol allowing remote Dequa agents in customer VPCs to poll for jobs and submit encrypted metrics. |
| P14-4 | **Lightweight Agent Runner Container** | `deployment/dequa-agent/Dockerfile` | ✅ Complete | Package a standalone lightweight PySpark/SQL execution agent container (`dequa-agent`) with zero-trust local execution credentials. |
| P14-5 | **Metadata-Only Safeguard Filter** | `backend/app/core/privacy_filter.py` | ✅ Complete | Enforce hard runtime verification ensuring raw table rows never exit customer VPC boundaries; strip PII and emit only aggregated statistical metrics. |

---

## 🐍 Phase 15: Native Python SDK & Inline Quality Engineering

> **Goal:** Empower data engineers to embed Dequa validation directly into PySpark, Pandas, Polars, Databricks notebooks, and Airflow tasks via a python package.

### 📋 Feature & Task Breakdown

| # | Feature / Task | Target Scope | Status | Details |
|---|---|---|---|---|
| P15-1 | **`dequa-sdk` Python Package Core** | `dequa_sdk/` (PyPI package structure) | ✅ Complete | Lightweight client library initializing `dequa.Client(api_key, control_plane_url)` with support for local offline and remote synced modes. |
| P15-2 | **DataFrame Validation Decorators** | `dequa_sdk/validators.py` | ✅ Complete | Fluent API (`dq.validate(df, rules=[...])`) supporting PySpark, Pandas, DuckDB, and Polars DataFrames with detailed pass/fail report objects. |
| P15-3 | **Dynamic Row Quarantine Router** | `dequa_sdk/quarantine.py` | ✅ Complete | Auto-route corrupted records violating assertions into a `_quarantine` table or S3/GCS bucket while letting clean records proceed downstream. |
| P15-4 | **Jupyter & Databricks `%dequa` Magics** | `dequa_sdk/magics.py` | ✅ Complete | Custom IPyMain magic extensions (`%dequa_profile`, `%%dequa_test`) for visual inline profiling and data testing inside notebooks. |

---

## 🤖 Phase 16: Autonomous RCA Agent & Self-Healing Backfills

> **Goal:** Evolve Dequa's AI capabilities into a multi-step autonomous investigation and self-healing engine.

### 📋 Feature & Task Breakdown

| # | Feature / Task | Target Scope | Status | Details |
|---|---|---|---|---|
| P16-1 | **Multi-Hop Lineage RCA Agent** | `backend/app/services/ai_rca_service.py` | ✅ Complete | Autonomous agent that traverses downstream & upstream lineages, samples failing node metrics, and isolates root cause upstream failures. |
| P16-2 | **Git & dbt Commit Correlator** | `backend/app/services/gitops_correlator.py` | ✅ Complete | Correlate exact pipeline failure timestamps with recent Git commits, dbt PR merges, and DDL schema drift events. |
| P16-3 | **Automated SQL Patch Generator** | `backend/app/agents/patch_generator.py` | ✅ Complete | AI agent synthesizes SQL remediation scripts to fix corrupted/mismatched records isolated in quarantine. |
| P16-4 | **1-Click Self-Healing Workflow** | `frontend/src/components/IncidentBoard.tsx` | ✅ Complete | Interactive panel on Incident Triage Board displaying AI patch proposals with a 1-click "Approve & Execute Backfill" action. |

---

## 🌊 Phase 17: Streaming & Modern Lakehouse Observability

> **Goal:** Bring real-time quality monitoring to event streams and open table lakehouses (Iceberg/Delta).

### 📋 Feature & Task Breakdown

| # | Feature / Task | Target Scope | Status | Details |
|---|---|---|---|---|
| P17-1 | **Kafka / Redpanda Stream Quality Monitor** | `backend/app/services/streaming_monitor.py` | ✅ Complete | Consume event stream topics (JSON/Avro/Protobuf) in micro-batches to compute sliding window null rates, volume spikes, and schema drift. |
| P17-2 | **Apache Iceberg / Delta Lake Inspector** | `backend/app/services/lakehouse_inspector.py` | ✅ Complete | Introspect Iceberg & Delta metadata snapshots, detect orphaned data files, measure compaction efficiency, and track table timeline history. |
| P17-3 | **Vector & LLM Output Quality Guard** | `backend/app/services/ai_quality_guard.py` | ✅ Complete | Validate vector DB embeddings (Pinecone/Qdrant/pgvector) for distance drift, hallucination metrics, and schema validity on LLM JSON outputs. |
| P17-4 | **Bi-Directional dbt Core / Cloud Sync** | `backend/app/services/dbt_sync_service.py` | ✅ Complete | Automatically parse dbt `manifest.json` / `schema.yml`, sync dbt test results into Dequa dashboard, and trigger dbt runs. |

---

## 💰 Phase 18: FinOps Cost Analytics & ML Anomaly Engine

> **Goal:** Optimize cloud warehouse spend and replace fixed static threshold alerts with adaptive ML anomaly detection.

### 📋 Feature & Task Breakdown

| # | Feature / Task | Target Scope | Status | Details |
|---|---|---|---|---|
| P18-1 | **Snowflake / BigQuery Spend Analytics** | `backend/app/services/finops_service.py` | ✅ Complete | Pull query history performance logs to quantify expensive data quality queries, unpartitioned scans, and warehouse compute costs. |
| P18-2 | **Adaptive ML Anomaly Detection Engine** | `backend/app/services/ml_anomaly_service.py` | ✅ Complete | Dynamic time-series bounds (Prophet / Isolation Forest) for volume and latency metrics accounting for seasonality and day-of-week trends. |
| P18-3 | **Spacy/Transformer PII Discovery & Policy Sync** | `backend/app/services/pii_discovery_service.py` | ✅ Complete | Deep NER scanner auto-detecting PII categories and synchronizing masking policies with Snowflake Row Access Policies and Postgres views. |

---

## 📊 Phase 19: BI Visualization Reconciliation, 25+ Connectors & AI Query Gen

> **Goal:** Expand connector coverage to 25 data sources, enable live Power BI / REST API reconciliation against Data Warehouse baselines, and automate SQL baseline query generation with AI.

### 📋 Feature & Task Breakdown

| # | Feature / Task | Target Scope | Status | Details |
|---|---|---|---|---|
| P19-1 | **25+ Enterprise Connectors Expansion** | `frontend/src/components/DataConnections.tsx`, `backend/app/services/schema_extractor.py` | ✅ Complete | Expanded database, cloud, SaaS, and streaming connectors (Redshift, ClickHouse, CockroachDB, MongoDB, Kafka, Salesforce, Stripe, HubSpot, GA4, Jira, GSheets, GraphQL). |
| P19-2 | **AI Auto-Query Generator for BI Validation** | `backend/app/api/v1/endpoints/bi_validation.py` | ✅ Complete | Auto-inspect live BI API payloads (`/auto-generate-query`), detect primary dimension keys (e.g., `id`, `date`), and synthesize SQL baseline queries. |
| P19-3 | **Dynamic Editable Dimension Grouping** | `frontend/src/components/BIValidationPanel.tsx` | ✅ Complete | Made Dimension Grouping Column input fully editable and reactively bound to `dimensionColInput` state for custom joining keys. |
| P19-4 | **Live BI & Visualization Reconciliation Engine** | `backend/app/services/bi_validation_service.py` | ✅ Complete | Reconciles Power BI / REST API metrics directly against Data Warehouse SQL baselines with exact row matching, 0.00% variance calculation, and PASS/WARN status badges. |
| P19-5 | **Modern Integrations Showcase & Branding** | `frontend/public/landing.html`, `frontend/src/components/Documentation.tsx` | ✅ Complete | Showcases Airflow, S3, Databricks, GCP, Jupyter, Azure, Postgres, and Snowflake integrations on landing page and in-app documentation. |

---

## 🛠️ Step-by-Step Execution Plan

Each phase above will be implemented iteratively:
1. **API / Database Specs:** Define models, endpoints, and schemas.
2. **Core Logic & Services:** Implement backend engine services and test suites.
3. **Frontend Integration:** Create glassmorphic React components and connect WebSocket/REST APIs.
4. **Validation & Verification:** Run end-to-end integration tests and document progress.
