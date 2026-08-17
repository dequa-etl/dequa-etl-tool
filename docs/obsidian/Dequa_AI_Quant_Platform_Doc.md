---
title: "Dequa ETL & AI Quant Platform — Complete Architecture & Reference Guide"
aliases: ["Dequa ETL", "Dequa Architecture", "AI Quant Tool", "Dequa Documentation", "Data Observability Platform"]
tags:
  - tool/dequa
  - architecture/backend
  - architecture/frontend
  - data-engineering/etl
  - ai/quant-analytics
  - observability/data-quality
  - documentation/vault-ready
author: "MohanRaj V & Dequa Engineering"
status: "Production Ready"
version: "2.4.0"
date_created: 2026-08-17
date_modified: 2026-08-17
rating: 5
platform: "Windows / Linux / Docker / K8s"
stack: "FastAPI | React 18 | TypeScript | Claude 3.5 Sonnet / OpenAI / Gemini / Ollama | PostgreSQL | APScheduler | PySpark"
---

# 🌐 Dequa — AI-Powered Data Pipeline Testing & AI Quant Observability Platform

> [!ABSTRACT] Executive Overview
> **Dequa** is an enterprise-grade, AI-driven Data Quality & Observability Platform designed for heterogeneous data ecosystems. It automates schema validation, high-throughput hash reconciliation, predictive data drift analysis, and autonomous incident remediation across multi-cloud databases (Snowflake, BigQuery, Databricks, PostgreSQL, Oracle, SQLite, Synapse, dbt).

---

## 📑 Table of Contents
- [[#1. High-Level Architecture Blueprint|1. High-Level Architecture Blueprint]]
- [[#2. Obsidian Knowledge Graph & Adaptability|2. Obsidian Knowledge Graph & Adaptability]]
- [[#3. AI Quant & Statistical Observability Engine|3. AI Quant & Statistical Observability Engine]]
- [[#4. Core Workflow Hubs & Modules|4. Core Workflow Hubs & Modules]]
- [[#5. Backend Services & Pipeline Engine|5. Backend Services & Pipeline Engine]]
- [[#6. Frontend Architecture & Design System|6. Frontend Architecture & Design System]]
- [[#7. Multi-Engine AI Agent Swarm|7. Multi-Engine AI Agent Swarm]]
- [[#8. Dataview & Obsidian Integration Snippets|8. Dataview & Obsidian Integration Snippets]]

---

## 1. High-Level Architecture Blueprint

```mermaid
graph TB
    subgraph ClientLayer ["🖥️ Presentation Layer (React 18 + TS + Vite)"]
        UI["Glassmorphic Dashboard"]
        WIZ["Pipeline Wizard & Normalizer"]
        MON["Incident Triage & Observability"]
        AI_PLAY["AI Playground & Multi-Agent Swarm"]
        CAT["Data Catalog & Lineage Graph"]
    end

    subgraph APIGateway ["⚡ API & Core Orchestration (FastAPI + Python 3.11)"]
        AUTH["Auth & JWT / RBAC"]
        ROUTERS["REST API & WebSocket Handlers"]
        SCHED["APScheduler (Dynamic In-Memory & DB)"]
        EVENT_BUS["Event & Alert Dispatcher"]
    end

    subgraph AIQuantEngine ["🧠 AI Quant & Statistical Intelligence Layer"]
        LLM_ADAPTER["LLM Multi-Adapter (Claude / GPT-4o / Gemini / Ollama)"]
        CREW["CrewAI Multi-Agent Swarm (Profiler, Auditor, Patch Gen)"]
        RAG["ChromaDB / Vector RAG Service"]
        ANOMALY["ML Anomaly Detector (Isolation Forest + Z-Score)"]
        DQS["6D Data Quality Scorer (DQS Engine)"]
    end

    subgraph DataExecutionLayer ["⚙️ Data Execution & Reconciliation Engine"]
        HASH_RECON["Chunked MD5/SHA256 Hash Recon"]
        PYSPARK["Dynamic PySpark Assertion Generator"]
        SCHEMA_OBS["Schema Drift & Contract Inspector"]
        STREAM["Kafka / Event Streaming Monitor"]
    end

    subgraph DataEcosystem ["🗄️ Heterogeneous Data Sources"]
        DB1[("Snowflake / BigQuery")]
        DB2[("Databricks / Lakehouse")]
        DB3[("PostgreSQL / Oracle / MySQL")]
        DB4[("Flat Files (S3 / Parquet / CSV / JSON)")]
        DB5[("dbt Core / Synapse")]
    end

    UI <--> ROUTERS
    WIZ <--> ROUTERS
    MON <--> ROUTERS
    AI_PLAY <--> ROUTERS
    CAT <--> ROUTERS

    ROUTERS <--> AUTH
    ROUTERS <--> SCHED
    ROUTERS <--> EVENT_BUS

    ROUTERS <--> AIQuantEngine
    ROUTERS <--> DataExecutionLayer

    DataExecutionLayer <--> DataEcosystem
    AIQuantEngine <--> DataExecutionLayer
```

---

## 2. Obsidian Knowledge Graph & Adaptability

> [!TIP] How to Use This Note in Obsidian
> This document is structured natively for Obsidian:
> - **Internal Links**: Click `[[#Heading]]` or `[[Related Note]]` to jump between conceptual modules.
> - **Dataview Ready**: Contains machine-readable fields like `engine::`, `status::`, `protocol::` for Dataview tables.
> - **Graph View Nodes**: Automatically maps to related engineering hubs when linked with notes like `[[Data Observability]]`, `[[FastAPI Services]]`, `[[PySpark Testing]]`.

### Hub Relationship Matrix
- **Data Ingestion & Ingress**: `[[Data Connections]]` ➔ `[[Data Catalog]]` ➔ `[[Pipeline Wizard]]`
- **Execution & Validation**: `[[Validation Engine]]` ➔ `[[Hash Recon]]` ➔ `[[PySpark Assertion]]`
- **Quantitative & Statistical AI**: `[[AI Quant Engine]]` ➔ `[[ML Anomaly Service]]` ➔ `[[Data Profiler]]`
- **Triage & Governance**: `[[Incident Triage Board]]` ➔ `[[Observability Intelligence]]` ➔ `[[Alert Router]]`

---

## 3. AI Quant & Statistical Observability Engine

The **AI Quant Engine** transforms raw reconciliation telemetry into quantitative statistical signals and predictive risk scores.

### 3.1 Six-Dimensional Data Quality Score (DQS)
Dequa computes a fleet-wide and per-pipeline composite metric from $0$ to $100\%$:

$$DQS = \sum_{i=1}^{6} w_i \cdot S_i$$

Where:
1. **Completeness ($w_1 = 0.20$)**: Evaluates null density, missing keys, and column sparsity.
2. **Uniqueness ($w_2 = 0.20$)**: Evaluates primary key collision rate and duplicate hash records.
3. **Consistency ($w_3 = 0.15$)**: Cross-system reconciliation (Source vs. Target schema & values).
4. **Validity ($w_4 = 0.15$)**: Conformance to regex, domain enums, format standards, and PII masking.
5. **Timeliness ($w_5 = 0.15$)**: SLA freshness, ingestion lag, and partition arrival cadence.
6. **Accuracy ($w_6 = 0.15$)**: Statistical bounds ($z$-scores, interquartile ranges, numeric drift).

```mermaid
pie title DQS 6-Dimensional Weight Distribution
    "Completeness (20%)" : 20
    "Uniqueness (20%)" : 20
    "Consistency (15%)" : 15
    "Validity (15%)" : 15
    "Timeliness (15%)" : 15
    "Accuracy (15%)" : 15
```

---

### 3.2 Machine Learning Anomaly Detection
- **Isolation Forest**: Multi-dimensional outlier detection on table metrics (row growth velocity, execution latency, memory footprint).
- **Adaptive Z-Score Rolling Window**: Computes dynamic bounds over 7-day and 30-day lookback intervals:
  $$\mu = \frac{1}{N}\sum_{t=1}^N x_t, \quad \sigma = \sqrt{\frac{1}{N}\sum_{t=1}^N (x_t - \mu)^2}$$
  $$\text{Anomaly Triggered when } |Z_t| > \theta_{\text{threshold}} \quad \text{where } Z_t = \frac{x_t - \mu}{\sigma}$$
- **Freshness Forecast Engine**: Uses linear autoregressive moving averages to forecast stale partition arrival before downstream BI dashboards break.

---

## 4. Core Workflow Hubs & Modules

### 4.1 Hub Breakdown & Capabilities

| Hub | Key Capabilities | Primary Tech Stack |
| :--- | :--- | :--- |
| **Pipelines** | Multi-step dynamic pipeline builder, schema discovery, normalization, cron schedules. | React Wizard, APScheduler, SQLAlchemy |
| **Connections** | 10+ multi-cloud connectors, SSL config, live test log streaming, PII auto-masking. | asyncpg, snowflake-connector, psycopg2 |
| **Monitor** | Kanban Incident Board (`@hello-pangea/dnd`), Jira sync, real-time telemetry, SRE MTTD/MTTR. | WebSocket, Chart.js, Redis pub/sub |
| **Data Explorer** | Interactive lineage DAG, global searchable catalog, column-level glossary tags. | ReactFlow / SVG Graph, DuckDB |
| **AI Assistant** | Natural language test generator, schema drift advisor, auto-triage multi-agent swarm. | Claude 3.5 Sonnet, CrewAI, ChromaDB |
| **Settings** | Alert deduplication matrix, Slack/PagerDuty webhooks, AI executive PDF reports. | Jinja2, ReportLab, WeasyPrint |

---

## 5. Backend Services & Pipeline Engine

### 5.1 Service Catalog
- `validation_engine.py` (250KB+): Core reconciliation executor, assertion evaluator, and Spark/SQL translator.
- `hash_recon.py`: High-performance chunked cryptographic hashing for billion-row source-target reconciliation.
- `anomaly_detection.py` & `ml_anomaly_service.py`: Statistical windowing, Isolation Forests, and row volume drift.
- `observability_intelligence.py`: Calculates SRE fleet health, Mean Time to Detect (MTTD), and flaky rule detectors.
- `rag_service.py`: Vector embeddings for contextual SQL error diagnosis and past incident post-mortems.
- `scheduler_service.py`: Dynamic runtime APScheduler controller with hot-reloading cron jobs without server reboot.

```mermaid
sequenceDiagram
    autonumber
    participant UI as React Frontend
    participant Fast as FastAPI Backend
    participant Sched as APScheduler
    participant Val as Validation Engine
    participant AI as AI Quant Guard
    participant DB as Target Database

    UI->>Fast: POST /api/v1/pipelines/run/{id}
    Fast->>Sched: Trigger Immediate Job
    Sched->>Val: Execute Pipeline Task
    Val->>DB: Pull Source/Target Telemetry & Hashes
    DB-->>Val: Result Recordset
    Val->>AI: Send Metrics to ML Anomaly Engine
    AI-->>Val: Anomaly Scores & DQS Calculation
    Val->>Fast: Write Run Result & Diagnostics
    Fast-->>UI: WebSocket Live Status Update
```

---

## 6. Frontend Architecture & Design System

- **Framework**: React 18 with TypeScript and Vite.
- **Styling Paradigm**: Bespoke Glassmorphism with modern CSS tokens, dynamic gradient cards, and dark theme by default.
- **State & Real-Time Sync**:
  - React Query for server cache invalidation.
  - Native WebSockets (`/ws/runs`, `/ws/logs`) for sub-second execution telemetry streaming.
  - Virtualized rendering via `react-window` for datasets exceeding 100,000 records.

---

## 7. Multi-Engine AI Agent Swarm

Dequa employs a specialized multi-agent hierarchy orchestrated via **CrewAI** and **LangChain**:

1. **Schema Inspector Agent**: Introspects source/target DDLs and flags column removals, type truncations, and dialect mismatches.
2. **Reconciliation Auditor Agent**: Analyzes hash partition mismatches, identifies orphan primary keys, and isolates mutated columns.
3. **Patch Generator Agent**: Generates production-ready PySpark, SQL, or dbt code patches to remediate data discrepancies.
4. **Executive Summarizer Agent**: Compiles plain-English business impact reports for C-suite and data engineering stakeholders.

---

## 8. Dataview & Obsidian Integration Snippets

> [!EXAMPLE] Dataview Query for Active Pipelines
> If you track pipeline audits in your Obsidian vault, add this block:
> ````dataview
> TABLE title, status, platform, rating
> FROM #tool/dequa
> SORT rating DESC
> ````

> [!NOTE] Quick Link Tags
> - Related Core Architecture: `[[Dequa Architecture]]`
> - AI Engine Specification: `[[AI Quant Engine]]`
> - Security & Compliance: `[[PII & Data Governance]]`

---
*Created by Antigravity IDE for MohanRaj V — Dequa ETL Ecosystem.*
