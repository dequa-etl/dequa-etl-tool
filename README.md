<div align="center">

<img src="assets/readme/hero.gif" alt="Dequa ETL — AI-powered data pipeline testing &amp; observability" width="100%" />

# ⚡ Dequa ETL — AI-Powered Data Pipeline Testing & Observability

<p align="center">
  <strong>Automate schema reconciliation, detect data drift, validate BI dashboards, and diagnose root causes in seconds with AI.</strong>
</p>

<p align="center">
  <a href="https://github.com/dequa-etl/dequa-etl-tool/actions/workflows/ci.yml"><img src="https://github.com/dequa-etl/dequa-etl-tool/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://pypi.org/project/dequa-sdk/"><img src="https://img.shields.io/pypi/v/dequa-sdk.svg?color=blue" alt="PyPI"></a>
  <a href="https://opensource.org/licenses/Apache-2.0"><img src="https://img.shields.io/badge/License-Apache_2.0-blue.svg" alt="License: Apache 2.0"></a>
  <a href="https://www.docker.com/"><img src="https://img.shields.io/badge/Docker-Ready-2496ED.svg?logo=docker&logoColor=white" alt="Docker"></a>
  <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.12+-3776AB.svg?logo=python&logoColor=white" alt="Python 3.12+"></a>
  <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-Backend-009688.svg?logo=fastapi&logoColor=white" alt="FastAPI"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-18-61DAFB.svg?logo=react&logoColor=black" alt="React 18"></a>
  <a href="https://github.com/dequa-etl/dequa-etl-tool/stargazers"><img src="https://img.shields.io/github/stars/dequa-etl/dequa-etl-tool?style=social" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="#-quickstart-in-1-minute">Quickstart</a> •
  <a href="#option-b-python-sdk--1-command-self-test">Python SDK & Test</a> •
  <a href="#feature-pages">Feature Pages</a> •
  <a href="#-workflow-hubs">Workflow Hubs</a> •
  <a href="#-community-open-source-vs-enterprise">Community vs Enterprise</a> •
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

---

</div>

## 🚀 Quickstart in 1 Minute

### Option A: Launch Full Platform via Docker Compose

```bash
# 1. Clone the open-source repository
git clone https://github.com/dequa-etl/dequa-etl-tool.git
cd dequa-etl-tool

# 2. Configure environment variables (update secrets before production use)
cp .env.example .env

# 3. Launch all services
docker compose up -d
```

Open your browser:
- 🌐 **Web App (React Dashboard)**: [http://localhost:3000](http://localhost:3000)
- ⚙️ **FastAPI Interactive API Docs**: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

---

### Option B: Python SDK & 1-Command Self-Test

Install the official Python package and run the built-in test suite to verify everything works:

```bash
# 1. Install from PyPI
pip install dequa-sdk

# 2. Run the 1-command verification test
python -m dequa_sdk.verify_install
```

```python
# 3. Use in your ETL pipeline
import pandas as pd
from dequa_sdk import validate, not_null, min_value

df = pd.read_csv("bronze_orders.csv")

# Validate data quality assertions inline
report = validate(
    df=df,
    rules=[
        not_null("order_id"),
        min_value("amount", 0.01),
    ],
    dataset_name="bronze_orders",
    on_failure="quarantine",  # or "warn", "raise"
)

print(f"Pass rate: {report.pass_rate}% | Success: {report.is_success}")
```

---

## 🌟 What is Dequa ETL?

Dequa is an **open-source, AI-native data quality and pipeline observability platform**. It bridges the gap between manual rule-writing (like Great Expectations) and expensive black-box enterprise monitoring (like Monte Carlo). 

- **Autonomous Schema Recon**: Automatically introspects heterogeneous databases (Postgres, Snowflake, BigQuery, MySQL, SQLite, CSV) and detects discrepancies.
- **AI Root-Cause Diagnosis**: Uses local (Ollama) or cloud (Claude, OpenAI, Gemini) LLMs to pinpoint why pipelines broke and suggest 1-click self-healing SQL patches.
- **BI Dashboard Reconciliation**: Verifies that downstream KPIs in Power BI, Tableau, and Looker match data warehouse truths.
- **Zero-Trust & Air-Gapped**: Raw data never leaves your VPC — all computations execute within your own database engine.

```mermaid
flowchart TD
    subgraph DataSources["Heterogeneous Data Sources"]
        PG[("PostgreSQL")]
        MY[("MySQL")]
        SQLITE[("SQLite / DuckDB")]
        FILES[("Flat Files (CSV, Parquet)")]
        LAKE[("Data Lakes (Snowflake, BigQuery)")]
    end

    subgraph CoreEngine["Dequa Core Platform (Docker / Self-Hosted)"]
        UI["React 18 Workspace UI<br>Port 3000"]
        API["FastAPI Backend API<br>Port 8000"]
        SCHED["APScheduler<br>Automated Cron Runner"]
        RECON["Vectorized Recon Engine<br>DuckDB In-Memory Diff"]
        
        UI <-->|REST & WebSockets| API
        API <--> SCHED
        API <--> RECON
    end

    subgraph AIInference["AI Diagnostic Layer"]
        OLLAMA["Local Ollama<br>(Mistral / Llama 3)"]
        CLOUD_AI["Cloud AI<br>(Claude / OpenAI / Gemini)"]
    end

    subgraph Alerts["Observability & Notifications"]
        SLACK["Slack / Webhooks"]
        EMAIL["SMTP Email Alerts"]
        JIRA["Jira / ServiceNow Tickets"]
    end

    DataSources <-->|Schema Introspection & Sampling| RECON
    API <-->|Error Signatures & Anomaly Context| AIInference
    API --> Alerts
```

---

## 📊 Community (Open Source) vs. Enterprise

| Capability | 🌟 Community Edition (Open Source) | 💼 Enterprise Edition (Commercial) |
| :--- | :--- | :--- |
| **License** | **Apache 2.0 (Free Forever)** | Commercial Proprietary |
| **Core Validation Engine** | Complete Schema Recon & Statistical Checks | Complete Schema Recon & Statistical Checks |
| **Data Sources** | Postgres, MySQL, SQLite, CSV, Parquet, JSON | Snowflake, BigQuery, Databricks, Redshift, Kafka |
| **AI Triage** | Local LLMs (Ollama) & BYO API Key | Built-in Multi-LLM Studio & RAG Memory |
| **Deployment** | Self-Hosted Docker / Single VM | Hybrid VPC Agents & Multi-Cluster Kubernetes |
| **Security & Auth** | Single Admin / Built-in Auth | Multi-Tenant RBAC, SAML/Okta SSO, Audit Logs |
| **Incident Management** | Webhooks & Email Alerts | Two-Way Jira, ServiceNow & PagerDuty Sync |

---

## 🧭 Workflow Hubs

The sidebar organises all platform capabilities into eight intuitive workflow hubs:

| Hub | Pages & Tools |
|---|---|
| **Home** | Overview Dashboard · Real-time KPIs · Activity Feed |
| **Connections** | Data Connections · SQL Scratchpad Playground |
| **Pipelines** | Validation Pipelines · **Tabular Data Diff** · **CI/CD Quality Gate** · Validation Runs History · GitOps Pipeline Versioning |
| **Monitor** | Observability Intelligence · **FinOps Warehouse Cost Optimizer** · Incident Triage Board · Trend & Volume Validation · System Health · BI Dashboard Validation |
| **Data Explorer** | Global Data Catalog · **AI PII & Sensitive Data Governance** · Table Lineage · **Column Lineage & Blast Radius Simulator** |
| **Data Platform** | Declarative Orchestration DAGs · **Real-Time Stream Quality & DLQ** · **Lakehouse Inspector (Iceberg / Delta)** · Change Data Capture (CDC) · Schema Registry · Data Contracts · Reverse ETL Syncs |
| **AI Assistant** | AI Studio Chat · **AI Synthetic Test Data & Chaos Studio** · AI Data Profiler & Testing · Validation Rule Marketplace · Custom Agent Builder |
| **Settings** | Data Contracts Documentation · User Management & RBAC · Alerts & Webhooks · Scheduled Reports · AI Provider Settings · Ticketing Integrations (Jira/ServiceNow) · Developer Portal & API Keys · License & SaaS Billing |

---

## Feature Pages

### Dashboard
- Live KPI tiles: active pipelines, total runs, pass rate, active anomalies
- SVG sparkline chart for ingestion volume history
- Real-time runs history sidebar with status badges
- Notification bell with alert feed (polling + WebSocket)
- Changelog modal showing platform version history

---

### Pipeline Wizard
- Multi-step wizard: source/target connection, column mappings, primary key selection, assertion rules, schedule
- Dynamic schema discovery — selects a connection and instantly loads tables and column chips
  - Single-click appends a column to the comparison mapping
  - Double-click appends to the primary join key
- **Format Converter step** — per-column normalization rules: date format unification, numeric precision rounding, string casing/trimming, null handling
- Cron-based scheduling with human-readable description (e.g. "Daily at 09:00 UTC")
- APScheduler integration — schedules are written/updated/removed live without restarting the server
- Bulk multi-select and deletion with glassmorphic confirm overlay

---

### Validation History
- Complete log of every pipeline execution run
- Status filtering (pass / fail / running), date range, and pipeline search
- Gantt-style job timeline view
- Deep-link support via `#tab=history&id=<jobId>` URL hash
- AI Diagnostics drawer: per-run schema drift panel, column diff side-by-side, re-run trigger, shareable link

---

### GitOps Console
- Version control pipeline configurations in local or remote Git repositories
- Synchronize database configurations with JSON descriptors in Git
- In-app terminal log showing live git command outputs (`status`, `commit`, `push`, `pull`)
- Sync changes back and forth to keep multi-environment pipeline configs updated

---

### Data Connections
- Manage database connections: host, port, schema, credentials, SSL options
- Supported types: SQLite, PostgreSQL, Oracle, Snowflake, BigQuery, MySQL, Databricks, Azure Synapse, dbt Core, SFTP/CSV/JSON file sources
- Brand-specific SVG logos with per-type gradient colours
- Live connection tester with diagnostic log streaming
- File upload support for flat-file source connections (CSV, JSON, XLSX)
- Per-connection environment tagging (dev / staging / prod)
- Import connections from JSON descriptor
- PII column masking — sensitive columns are auto-detected and masked in previews

---

### SQL Scratchpad
- Interactive query console to run custom SQL queries against any connected database
- Real-time schema introspection — explore schemas, view tables, and search fields
- Saved Queries library — save frequently used SQL statements for reuse
- Direct query download and CSV export

---

### Incident Triage Board
- Kanban board with three columns: **Open → Investigating → Resolved**
- Drag-and-drop cards between columns (`@hello-pangea/dnd`)
- Per-incident severity badges (critical / warning / info) with colour coding
- **AI Auto-Triage panel** — one-click Claude analysis that predicts severity, business impact, suggested owner, and supporting evidence
- Jira / ServiceNow ticket sync via configurable integrations
- Assignee email assignment
- Incident detail slide-over drawer with full history
- Search and severity filter in the toolbar

---

### System Health
- Real-time backend service health checks (database, scheduler, AI inference, cache)
- Active AI engine detection (Ollama / OpenAI / Gemini) displayed dynamically
- Latency metrics and uptime indicators

---

### Trend & Volume Validation
- Row-count trend monitoring: alerts when a table's daily row count drops or spikes beyond a configured threshold
- Trend types: daily comparison, weekly rolling average, custom lookback windows
- Per-check configuration: max drop %, max increase %, email recipients
- Bar chart history panel showing row counts over time
- **Scheduling** — each check can be scheduled independently with cron (Hourly / Daily / Weekly / Custom expression)
  - APScheduler wires/unwires jobs live
  - Next run and last run timestamps displayed on cards
  - Enable/disable toggle per check
- **Run Now** — trigger an individual check immediately (background task)
- **Run All** — bulk-trigger all enabled checks
- **Run Selected** — multi-select checkboxes + bulk run action bar
- Connection name displayed on each check card
- Dual listbox table selector with virtual scrolling (`react-window`) and search filters

---

### Performance Metrics & Observability Intelligence
- **Composite Data Quality Score (DQS):** Comprehensive 6-dimension score (Completeness, Uniqueness, Consistency, Validity, Timeliness, Accuracy) aggregated fleet-wide or per-pipeline.
- **SRE Quality Metrics:** Automatically calculates Mean Time to Detect (MTTD), Mean Time to Resolve (MTTR), SLA compliance rate, and alert fatigue factors.
- **Rule Effectiveness Tracker:** Detects redundant rules (dead weight) versus high-firing assertions.
- **Flaky Pipeline Detector:** Flags brittle configurations that toggle statuses without data updates.
- **Predictive Quality Score:** 7-day forecast of DQS trajectory and row-count anomaly scores.

---

### Data Catalog
- Global searchable index of all tables across all connected data sources
- Column-level metadata: type, nullable, PII flag, description, tags
- Business glossary terms linked to columns
- Table statistics: row count, size, last updated
- Lineage preview link per table

---

### Data Lineage
- Interactive directed-graph visualisation of data flow between tables and pipelines
- Node types: source, transformation, destination, dbt model
- Click a node to see upstream/downstream dependencies
- SVG export
- Deep-link to a specific table's lineage via URL hash

---

### AI Chat Playground
- 3-column workspace: Pipeline Setup (left) · AI Chat Console (centre) · Agent Thinking Monitor (right)
- WebSocket log streaming from `/api/v1/ai/ws/generate-pyspark-test`
- Multi-provider LLM support: Ollama (Mistral), OpenAI (GPT-4o), Google Gemini
- Fallback script synthesiser when local models are unavailable
- Conversation history with markdown rendering

---

### AI Data Testing
Six specialist panels accessible via tab strip:

| Panel | What it does |
|---|---|
| **Column Profiler** | Statistical profile of any column: nulls, cardinality, min/max, histogram |
| **NL Rule Builder** | Describe a validation rule in plain English; AI generates the assertion code |
| **Schema Drift Advisor** | Compares two schema snapshots and flags breaking vs. non-breaking changes |
| **dbt Test Generator** | Generates `schema.yml` dbt test blocks for selected tables |
| **Mismatch Advisor** | Analyses reconciliation mismatches and suggests root-cause fixes |
| **Freshness Forecast** | Predicts when a table is likely to go stale based on historical load patterns |

---

### Custom Agent Builder
- Create named AI agent personas with custom system prompts, tool permissions, and temperature settings
- Test agents inline with a chat interface
- Role-based visibility — viewers cannot create agents
- Agents are tenant-scoped and listed in the sidebar for reuse

---

### Validation Marketplace
- Browse industry-specific validation rule packs (Finance, Healthcare, E-commerce, Logistics, etc.)
- One-click install — adds the pack's rules to your active pipeline
- Filter by category, standard (GDPR, HIPAA, SOX), and rating
- Preview rules before installing
- Community-contributed packs with version history

---

### Alert Settings
- Configure alert channels: Email, Slack webhook, PagerDuty, Microsoft Teams
- Per-severity routing rules (critical → PagerDuty; warning → Slack)
- **Alert deduplication** — identical alerts within a configurable window are grouped, not spammed
- Test-fire any channel with a synthetic alert
- Cooldown period and suppression windows

---

### Scheduled Reports
- Schedule weekly / monthly email digests of pipeline health summaries
- **AI Executive Summary** — Claude generates a business-readable paragraph from the last period's metrics
- Recipient lists per report
- Report preview pane
- Last-sent timestamp and next-scheduled display

---

### User Management
- Full RBAC with four roles: `superadmin`, `tenant_admin`, `data_engineer`, `viewer`
- Invite, activate/deactivate, and reset passwords
- Session management — view and revoke active sessions
- Audit log of role changes
- Admin self-deletion guard (prevents accidental lockout)
- Bulk select and deactivate

---

## Additional Platform Features

### Multi-Environment Support
Switch between **dev**, **staging**, and **production** environments from the top bar. Connections, pipelines, and schedules are scoped per environment. A **Manage Environments** modal lets you add custom environment labels.

### Dark / Light Theme
Full dark mode with `dark:` Tailwind variants throughout. Respects OS `prefers-color-scheme` on first load and persists the user's preference.

### Glassmorphism Design System
Consistent `bg-white/80 backdrop-blur-xl border border-slate-200/60 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]` card style across all pages. Blue as the single primary accent colour.

### Global Command Palette (`Ctrl+K`)
Fuzzy-search across pipelines, connections, jobs, and alerts. Keyboard-navigable. Opens the matching page/drawer directly.

### Deep Linking
All pages support `#tab=<id>&id=<resourceId>` URL hash routing. Share a direct link to a specific pipeline, job run, or incident.

### Onboarding Wizard
First-launch interactive tour that walks new users through creating their first connection, pipeline, and schedule.

### Multiplayer Cursor Presence
Real-time cursor overlays showing which team members are viewing the same page, powered by WebSocket presence channels.

### Internationalisation
Language toggle in the top bar. Translation keys in `frontend/src/i18n.ts`.

### In-App Documentation Copilot
The **Docs** tab provides a RAG-powered chat interface over this documentation. Ask questions like "How do I schedule a trend check?" and get answers grounded in the platform's actual content.

### Public Status Page
Unauthenticated `/status` route showing live system health for external monitoring integrations.

### Code Quality & Security Hardening (Aug 2026)
- Removed hardcoded API keys from source code
- Sanitized all `.env.example` files with placeholder secrets
- Added proper error logging to silent `except: pass` blocks
- Fixed stale path references and duplicate files
- Added `pytest.ini` + `conftest.py` for test configuration
- Pinned all dependency versions with upper bounds

---

## 🆕 New Enterprise-Grade Features (Aug 2026)

### Change Data Capture (CDC) — Real-Time Data Replication
- **Debezium Integration**: Native support for PostgreSQL, MySQL, SQL Server, Oracle, MongoDB CDC via Kafka Connect
- **Log-Based CDC**: Captures INSERT/UPDATE/DELETE from database transaction logs with sub-second latency
- **Schema Evolution**: Automatic schema change propagation with Avro/JSON Schema/Protobuf support
- **Exactly-Once Processing**: Offset tracking with Kafka for guaranteed delivery
- **Managed via Kafka Connect REST API**: Create, pause, resume, monitor connectors programmatically

### Schema Registry — Multi-Format Schema Management
- **Multi-Format Support**: Avro, JSON Schema, and Protobuf schemas with validation
- **Compatibility Checking**: BACKWARD, FORWARD, FULL, and TRANSITIVE compatibility levels
- **Schema Versioning**: Automatic version management with deduplication via schema hashing
- **Schema Inference**: Generate schemas from sample data (records, CSV, JSON)
- **REST API**: Confluent-compatible schema registry endpoints

### Data Contracts — Declarative Data Governance
- **Versioned Contracts**: Full contract lifecycle (draft → active → deprecated → archived)
- **Schema Registry Integration**: Contracts linked to registered schemas for validation
- **Breaking Change Detection**: Policy-driven enforcement (BLOCK, WARN, ALLOW)
- **SLA Definitions**: Freshness SLAs, quality rules (not_null, unique, range), ownership
- **Database Validation**: Validate contracts against live database schemas
- **YAML Export/Import**: Portable contract definitions for CI/CD pipelines

### Reverse ETL — Data Activation
- **Destination Connectors**: Salesforce, HubSpot, Braze, Segment, Custom APIs, Databases, S3, Snowflake, BigQuery, Redshift
- **Sync Modes**: INSERT, UPSERT, UPDATE, DELETE with configurable primary keys
- **Incremental Sync**: Cursor-based incremental processing with watermark tracking
- **Field Mapping**: Flexible source-to-destination field transformation
- **Batching & Rate Limiting**: Configurable batch sizes and requests-per-second limits
- **Execution Logs**: Detailed per-run logging with error tracking

### Workflow Orchestration — Declarative, Event-Driven Pipelines
- **DAG-Based Execution**: YAML-defined workflows with dependency resolution and parallel execution
- **Node Types**: Validation, CDC Sync, Reverse ETL, dbt Run, SQL Script, Python Script, HTTP Request, Condition, Wait
- **Event Triggers**: CDC changes, webhook events, schedule-based triggers
- **Retry & Timeout Policies**: Configurable exponential backoff, max retries, node-level timeouts
- **Visual DAG**: Topological execution order with level-based parallelism
- **Run History**: Full execution state tracking with DAG visualization

---

---

## 🔌 Model Context Protocol (MCP v2) Enterprise Integration

Dequa ETL includes a native **Model Context Protocol (MCP v2)** server that enables autonomous AI agents (in **Antigravity**, **Cursor**, **Claude Desktop**, **VS Code**, **LangGraph**, **CrewAI**, **AutoGen**, and **OpenAI Agents SDK**) to discover database connections, generate 3-tier confidence column mappings (supporting 250+ columns), compute deterministic SHA-256 schema hashes, run dry-run simulations, enforce human approval gates, and execute high-speed vectorized DuckDB reconciliations.

### 🛠 Available Enterprise MCP Tools

All tools are exposed via standard dot-notation (`dequa.*`):

| Tool Name | Role Required | Purpose | Description |
| :--- | :--- | :--- | :--- |
| `dequa.list_connections` | Viewer+ | Discovery | Lists active database connections, warehouses, and file sources scoped strictly to tenant. |
| `dequa.prepare_strategy` | Analyst+ | Strategy & Auto-Mapping | Introspects schemas (250+ cols), calculates SHA-256 schema hash, classifies 3-tier confidence, and persists strategy with status `PENDING_SIMULATION`. |
| `dequa.simulate_strategy` | Analyst+ | Pre-flight Dry-Run | Runs simulation on sampled records, forecasting runtime, memory MB, mismatch rate, and join key health score (`100/100`). Updates status to `SIMULATED`. |
| `dequa.approve_strategy` | Approver+ | Governance Gate | Formally records human sign-off or rejection. **Mandatory gate: Blocks approval if simulation was not run (`SIMULATION_REQUIRED`).** Updates status to `APPROVED` or `REJECTED`. |
| `dequa.execute_strategy` | Admin+ | Vectorized Execution | **Mandatory gates**: Enforces Admin role, Human Approval status, and re-validates SHA-256 schema hash against live database (aborts with `SCHEMA_CHANGED_REAPPROVAL_REQUIRED` if schema drifted). Executes vectorized DuckDB diff. |
| `dequa.get_strategy_history` | Viewer+ | Immutable Audit Trail | Retrieves full chronological lifecycle event timeline (`CREATED`, `SIMULATED`, `APPROVED`, `EXECUTED`, `ROLLED_BACK`) from PostgreSQL `strategy_events`. |
| `dequa.detect_schema_drift` | Viewer+ | Observability | Compares live table DDL against registered baselines to detect added, dropped, or mutated columns. |
| `dequa.incident_rca` | Viewer+ | AI Diagnostics | Analyzes failure symptoms, pipeline execution logs, and returns root-cause analysis and remediation SQL. |
| `dequa.apply_healing_patch` | Admin+ | Self-Healing | Applies vetted idempotent remediation SQL patch with rollback backup. |
| `dequa.get_telemetry` | Viewer+ | Metrics & SRE | Returns real-time execution counters, memory residency, and OpenTelemetry / Prometheus stats. |

### 🔄 The 4-Stage Strategy & Approval Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING_SIMULATION : dequa.prepare_strategy()
    PENDING_SIMULATION --> SIMULATED : dequa.simulate_strategy()
    PENDING_SIMULATION --> [*] : (Approval Blocked: SIMULATION_REQUIRED)
    SIMULATED --> APPROVED : dequa.approve_strategy(approved=True)
    SIMULATED --> REJECTED : dequa.approve_strategy(approved=False)
    APPROVED --> EXECUTED : dequa.execute_strategy()
    APPROVED --> [*] : (Execution Blocked if Schema Drifted: SCHEMA_CHANGED_REAPPROVAL_REQUIRED)
    EXECUTED --> [*]
```

### 🧪 How to Test MCP Manually

1. **Interactive Console Runner (5 Seconds)**:
   ```bash
   python backend/scripts/manual_test_mcp.py
   # In WSL: python.exe backend/scripts/manual_test_mcp.py
   ```
2. **Official Web Browser MCP Inspector UI**:
   ```bash
   cd backend
   npx @modelcontextprotocol/inspector python -m app.mcp.cli
   ```
3. **Antigravity / Cursor IDE Integration**:
   Configure `.cursor/mcp.json` or `~/.gemini/config/mcp_config.json`:
   ```json
   {
     "mcpServers": {
       "dequa-etl": {
         "command": "python",
         "args": ["-m", "app.mcp.cli"],
         "cwd": "/path/to/Dequa-ETL-Tool/backend",
         "env": {
           "DATABASE_URL": "postgresql+psycopg2://postgres_user:postgres_pass@localhost:5433/etl_saas_db"
         }
       }
     }
   }
   ```

4. **Python REPL (Step-by-Step Manual Calls)**:
   ```python
   from app.mcp.server import dequa_list_connections, dequa_prepare_strategy
   print(dequa_list_connections(tenant_id=10))
   ```

---

## Architecture & Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Tailwind CSS, Vite, Lucide Icons, `@hello-pangea/dnd`, `react-window` |
| **Backend** | FastAPI (Python 3.12; `dequa_sdk` supports 3.11–3.13), SQLAlchemy ORM, Alembic migrations |
| **Database** | SQLite (local dev) · PostgreSQL (production) |
| **Scheduling** | APScheduler with cron triggers (pipeline runs + observability checks) |
| **AI / Agents** | CrewAI (optional) · Ollama (Mistral) · OpenAI (GPT-4o) · Google Gemini |
| **Observability** | OpenTelemetry tracing · custom observability service |
| **Security** | JWT auth · AES-256-GCM encryption (`backend/app/core/security.py`) · PII masking |
| **Real-time** | WebSockets for log streaming and multiplayer presence |
| **DAG Orchestration** | Apache Airflow (optional — Kubernetes / external deployment, not in `docker-compose.yml`) |
| **Containerisation** | Docker, Docker Compose, Kubernetes + Helm charts |

---

## Getting Started

### 1. Environment Variables

```bash
cp .env.example .env
```

Edit `.env` for your environment. SQLite path for WSL:
```env
DATABASE_URL=sqlite:////home/user/dequa-etl/backend/etl_saas.db
```

---

### 2. Run the FastAPI Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- Swagger UI: `http://localhost:8000/api/docs`
- ReDoc: `http://localhost:8000/api/redoc`

Run Alembic migrations before first launch (always pass `DATABASE_URL` explicitly; `backend/alembic/env.py` defaults to SQLite if unset):
```bash
DATABASE_URL=postgresql+psycopg2://postgres_user:<password>@localhost:5433/etl_saas_db python -m alembic upgrade head
```

---

### 3. Run the React Frontend

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. Docker Compose serves the containerised frontend at `http://localhost:3000`.

---

### 4. Configure the LLM Provider

Open `.env` and choose one provider:

**Option A — Local Ollama (default, private):**
```env
LLM_PROVIDER=ollama
OLLAMA_MODEL_NAME=mistral
OLLAMA_BASE_URL=http://localhost:11434
```

**Option B — OpenAI:**
```env
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-proj-...
OPENAI_MODEL_NAME=gpt-4o
```

**Option C — Google Gemini (recommended):**
```env
LLM_PROVIDER=gemini
GEMINI_API_KEY=AIzaSy...
GEMINI_MODEL_NAME=gemini-1.5-flash
```

The active engine is displayed on the System Health page once detected.

---

### 5. Optional: Apache Airflow (DAG scheduling)

Airflow manifests are provided under `k8s/airflow.yaml` for Kubernetes clusters (Airflow is not included in the default `docker-compose.yml`). See [k8s/README.md](k8s/README.md) for deployment steps.

---

### 6. Seed Test Data

```bash
# Via script
python backend/scripts/seed_demo_environment.py

# Or via API (when demo setup is enabled)
curl -X POST http://localhost:8000/api/v1/setup/seed-demo
```

---

## Default Credentials

*(When `SEED_DEV_DATA=true` is enabled in `.env` for local development)*

| Role | Email | Password |
|---|---|---|
| Super Admin | `super@dequa.com` | `Admin123!` |
| Tenant Admin | `admin@dequa.com` | `Admin123!` |
| Data Engineer | `engineer@dequa.com` | `Admin123!` |
| Viewer (read-only) | `viewer@dequa.com` | `Admin123!` |

---

## Docker Cheat Sheet

```bash
# Rebuild a single service
docker compose up -d --build && docker compose up -d
docker compose up -d --build fastapi-backend
docker compose up -d --build react-frontend

# Restart Airflow DAG scanner
docker compose restart airflow-scheduler airflow-webserver

# Remove conflicting containers
docker rm -f dequa-postgres dequa-ollama dequa-redis dequa-backend dequa-frontend

# Full reset (drops all volumes / data)
docker compose down -v && docker compose up -d

# Follow logs
docker compose logs -f fastapi-backend
docker compose logs -f react-frontend
docker compose logs -f          # all services

# Shell access
docker compose exec fastapi-backend sh
docker compose exec postgres psql -U postgres_user -d etl_saas_db

# Disk usage / prune builder cache
docker system df
docker builder prune -f
```

---

## Project Structure

```
dequa-etl-tool/
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/      # REST + WebSocket route handlers
│   │   │   ├── connections.py
│   │   │   ├── pipelines.py
│   │   │   ├── jobs.py
│   │   │   ├── observability.py   # Trend & Volume Validation API
│   │   │   ├── incidents.py
│   │   │   ├── ai.py
│   │   │   ├── cdc.py             # Change Data Capture endpoints
│   │   │   ├── schema_registry.py # Schema Registry endpoints
│   │   │   ├── data_contracts.py  # Data Contracts endpoints
│   │   │   ├── reverse_etl.py     # Reverse ETL endpoints
│   │   │   ├── orchestration.py   # Workflow Orchestration endpoints
│   │   │   └── ...
│   │   ├── services/              # Business logic & AI services
│   │   │   ├── scheduler_service.py       # APScheduler (pipelines + trend checks)
│   │   │   ├── observability.py           # Row-count trend engine
│   │   │   ├── incident_triage.py         # AI auto-triage (P11-1)
│   │   │   ├── rag_service.py             # Documentation RAG (P11-2)
│   │   │   ├── alert_dedup_service.py     # Alert deduplication (P11-3)
│   │   │   ├── summary_service.py         # AI executive summaries (P11-4)
│   │   │   ├── coverage_scorer.py         # Validation coverage score (P11-5)
│   │   │   ├── finops_service.py          # FinOps & Cloud Warehouse Cost Optimizer
│   │   │   ├── data_diff_service.py       # Tabular Visual Diff & Mutation Engine
│   │   │   ├── synthetic_data_service.py  # AI Synthetic Data & Chaos Generator
│   │   │   ├── pii_discovery_service.py   # AI PII & Sensitive Data Governance
│   │   │   ├── lakehouse_inspector.py     # Apache Iceberg & Delta Lake Inspector
│   │   │   ├── cicd_gate_service.py       # CI/CD Pre-Merge Quality Gate & PR Bot
│   │   │   ├── column_lineage_service.py  # Column Lineage & Blast Radius Simulator
│   │   │   ├── streaming_monitor.py       # Real-Time Stream Quality & DLQ Manager
│   │   │   ├── cdc_service.py             # Change Data Capture (Debezium/Kafka Connect)
│   │   │   ├── schema_registry_service.py # Schema Registry (Avro/JSON/Protobuf)
│   │   │   ├── data_contract_service.py   # Versioned Data Contracts
│   │   │   ├── reverse_etl_service.py     # Reverse ETL (Data Activation)
│   │   │   └── orchestration_service.py   # Declarative Workflow Orchestration
├── frontend/
│   └── src/
│       ├── services/api.ts        # API client (live + simulated modes)
│       ├── utils/
│       │   ├── toast.ts           # Toast notification utility
│       │   └── deepLink.ts        # URL hash deep-link helpers
│       ├── i18n.ts                # Internationalisation strings
│       └── App.tsx                # Hub navigation + lazy routing
├── docker-compose.yml
├── .env.example
└── README.md
```
