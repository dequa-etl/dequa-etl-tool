# Aegis ETL: AI-Powered Test Automation & Data Reconciliation SaaS

Aegis ETL is a production-ready, enterprise-grade AI-powered ETL testing and data reconciliation platform designed to validate complex Bronze -> Silver -> Gold data pipelines across heterogeneous database systems (SQLite, PostgreSQL, Oracle, Snowflake, BigQuery, SFTP). It leverages Apache Spark/Pandas and multi-agent AI topologies to automate schema assertion checks, primary key integrity audits, value parity comparisons, and logs root-cause diagnostics.

---

## 🚀 Key Feature Showcase

### 1. 📊 Telemetry-Focused Reconciliation Dashboard
* **Volumetric Metrics & KPIs:** Tracks active pipelines, historical execution runs, successful pass rates, and active anomalies.
* **Dynamic SVG Line Chart:** Renders real-time data ingestion volumes and check counts scaled log-graphically over historical execution checkpoints.
* **Real-time Runs History Log:** Interactive sidebar registry showing live job execution statuses, connecting directly to diagnostic reports.

### 2. ⚙️ Validation Pipelines CRUD Registry (`PipelineWizard`)
* **Consolidated Rulesets:** Manage column mappings, database targets, assertions, and execution triggers in one screen.
* **3-Step Setup Wizard:** Fully dynamic stepper form pre-populated with active connection schemas.
* **Custom Confirmations:** Sleek, glassmorphic deletion overlays instead of standard alert dialogs.
* **Cascade DB Operations:** Backend `DELETE` routes programmatically clear SQLite job runs, results, and AI insights safely.

### 🔌 3. Database Endpoints & Liveness Testing (`DataConnections`)
* **Interactive Catalog Registry:** Manage hosts, ports, schemas, credentials, and parameters in a unified panel.
* **Brand-Specific UI Theme:** Generic globe icons are replaced with premium, glowing custom database-specific SVG brand logos (PostgreSQL elephant, SQLite leaf, Snowflake crystal, Oracle badge, Databricks delta, GCP BigQuery cloud, MS SQL stack) with dynamic CSS linear gradients.
* **Live Liveness Tester:** Trigger direct connection testing ("Test Connection") with detailed diagnostic logs streamed dynamically.
* **Full CRUD capability:** Administrative users can edit connection settings on-the-fly and save details without losing unedited configurations.

### 🤖 4. AI Test Generation Playground (3-Column Workspace)
* **3-Column Workspace:** Split into **Pipeline Setup** (left selector panel), **AI Chat Console** (middle conversation terminal), and **Agent Thinking Monitor** (right real-time logs terminal).
* **Live WebSocket Log-Streaming:** Connects directly to `/api/v1/ai/ws/generate-pyspark-test` to stream agent thinking lines dynamically.
* **Fail-safe Fallback Synthesizer:** If local Ollama engines are stopped, a backend fallback compiler synthesizes a fully valid Python script using your exact database credentials, tables, key columns, and column compare rules.

### 🔌 5. Dynamic Schema Discovery
* **Active Connection Tables Dropdowns:** Selecting a database connection dynamically queries backend schema APIs to load tables into select fields. Features a manual text field override backup.
* **Interactive Column Chips catalogues:** Loads table columns in real time, rendering them as clickable chips.
  * **Single-click:** Appends the column to the **Compared Columns / Mappings** input.
  * **Double-click:** Appends the column to the **Primary Join Key** input.
* **SQLite Reflection Support:** Extracted local SQLite files (`etl_saas.db`) metadata to support Dynamic Discovery out of the box in local dev environments.

### 🔐 6. Multi-Tenant Enterprise Security & Administration (RBAC)
* **User Management Dashboard:** Administrators can invite/provision new users, toggle accounts between Active/Inactive states, and completely update user email addresses, security roles, and passwords with secure conditional edit triggers.
* **Admins & Engineers:** Full create, read, update, execute, and delete privileges.
* **Viewers (`viewer@aegis.com`):** Locked to read-only views. Creation controls, Pencil/Trash edit icons, WebSocket execution triggers, and custom builders are deactivated, showing view-only badge banners.

### 🗑️ 7. Multi-Select & Bulk Deletion Engine
* **Unified Selection Controls:** Checkboxes and page-level select-all toggles are integrated across all registries (Data Connections, Validation Pipelines, Scheduled Reports, Alerts/Webhooks, Custom AI Agents, and User Management).
* **Confirm Overlays:** When bulk deleting, the platform displays centered glassmorphic modal overlays showing the exact count of items queued for deletion.
* **Admin Safety Filters:** Prevents administrators from selecting or deleting their own accounts in the User Management registry to prevent accidental system lockouts.
* **Concurrent Execution:** Deletion pipelines are processed concurrently using asynchronous backend promises (`Promise.all`), ensuring fast cleanups.

---

## 🏗 Architecture & Stack
* **Frontend**: React 18, TypeScript, Tailwind CSS, Lucide Icons, Vite
* **Backend**: FastAPI (Python 3.11+, high-performance async REST/WebSockets)
* **Database**: SQLAlchemy (ORM) with SQLite (Local Dev) or PostgreSQL (Production)
* **AI & Agent Core**: CrewAI (agentic workflow orchestration) + local Ollama (Mistral models)
* **Workflow Scheduler**: Apache Airflow (DAGs orchestrating daily validations)
* **Deployment & Containerization**: Docker, Docker Compose, Kubernetes, Helm

---

## 🚀 Getting Started & Onboarding Setup Guide

This guide covers setting up the monorepo for local development. Because the backend leverages multi-agent AI and SQLite/PostgreSQL reflection, it is optimized to run inside **Windows Subsystem for Linux (WSL)**, while the frontend runs seamlessly in your Windows or WSL environment.

### 1. Configure Environment Variables (`.env`)
Aegis ETL uses a unified `.env` file to manage database connections, ports, and API keys.

1. In the root of `etl_agent_saas/`, copy the example template to create your active configuration file:
   ```bash
   cp .env.example .env
   ```
2. Open your new `.env` file. Since you are running the backend inside WSL, you must configure the SQLite path to use the **absolute WSL mount path** so Linux can locate the file:
   ```env
   DATABASE_URL=sqlite:////mnt/d/AI-Agent/etl_agent_saas/backend/etl_saas.db
   ```

---

### 2. Run the FastAPI Backend Server (WSL / Ubuntu)
Ensure you have Python 3.11+ installed in your WSL environment.

1. Open your WSL terminal and navigate to the backend folder:
   ```bash
   cd /mnt/d/AI-Agent/etl_agent_saas/backend
   ```
2. Create and activate a python virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```
3. Install the required dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the development server using Uvicorn. Binding to `0.0.0.0` ensures the server running inside WSL is accessible from Windows:
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
5. **Interactive APIs & Docs**:
   * **Swagger UI**: [http://localhost:8000/docs](http://localhost:8000/docs)
   * **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)

---

### 3. Run the React Frontend Server (Vite / Node)
Make sure you have **Node.js (v18+)** installed.

1. Open a new terminal window and navigate to the frontend folder:
   ```powershell
   cd d:\AI-Agent\etl_agent_saas\frontend
   ```
2. Install the packages:
   ```powershell
   npm install
   ```
3. Boot up the Vite dev server:
   ```powershell
   npm run dev
   ```
4. Open your browser and navigate to **`http://localhost:5173`** to access the Aegis ETL dashboard.

   > **Note:** If you are also running Docker Compose, the containerized frontend is served at **`http://localhost:3000`**. The Vite dev server uses port **5173** on purpose so the two do not conflict.

---

### 🤖 4. Configure Your Live LLM Provider
Aegis ETL supports dynamic, multi-provider LLM orchestration. Open your **`.env`** file and toggle between providers:

* **Option A: Local Ollama (Default)**:
  Runs models privately in your own environment.
  ```env
  LLM_PROVIDER=ollama
  OLLAMA_MODEL_NAME=mistral
  OLLAMA_BASE_URL=http://localhost:11434
  ```
* **Option B: OpenAI SaaS**:
  ```env
  LLM_PROVIDER=openai
  OPENAI_API_KEY=sk-proj-YourActualOpenAIKey
  OPENAI_MODEL_NAME=gpt-4o
  ```
* **Option C: Google Gemini SaaS (Highly Recommended)**:
  Uses Google AI Studio's ultra-fast OpenAI-compatible endpoint.
  ```env
  LLM_PROVIDER=gemini
  GEMINI_API_KEY=AIzaSy...YourActualGeminiKey
  GEMINI_MODEL_NAME=gemini-1.5-flash
  ```

Once configured and the server is restarted, the **System Health Monitor** tab in the web UI will automatically detect the active AI engine, display it on the dashboard (e.g. `AI Inference (GEMINI)`), and query it for live script generation and failed run diagnoses!

---

### 📅 5. Enable Automated Scheduling (Apache Airflow)
If you enable **Automated Scheduling** on any Validation Pipeline in the UI, the backend will dynamically write, update, or delete Python DAG files directly inside `airflow/dags/`.

To orchestrate and monitor these periodic pipelines:
1. Open your terminal in the project root:
   ```bash
   cd /mnt/d/AI-Agent/etl_agent_saas
   ```
2. Spin up the complete containerized Airflow scheduler stack:
   ```bash
   docker compose up --build -d
   ```
3. Open your browser and navigate to the **Airflow console**:
   * **URL**: [http://localhost:8085](http://localhost:8085)
   * **Username**: `admin`
   * **Password**: `admin`

---

### 🧪 6. Database Seeding & Verification
If your UI has empty tables and you want to instantly light up the dashboard, telemetry graphs, and dynamic data lineage paths:
* Run the backend integration test script to automatically create test SQLite schemas and register validation runs:
  ```bash
  cd /mnt/d/AI-Agent/etl_agent_saas/backend
  python test_phase4.py
  ```
* **Or** simply visit the force-seed endpoint directly in your web browser:
  **`http://localhost:8000/force-seed`**

---

## 🐳 Docker Container Management Cheat Sheet

Here are the most useful Docker commands for maintaining, restarting, and troubleshooting the Aegis ETL stack in your local development environment. Make sure to run these from the project root directory (`/mnt/d/AI-Agent/etl_agent_saas`).

### 1. Rebuild & Restart Individual Services (Fast Updates ⚡)
If you make code changes in a single service and want to apply them without restarting your databases, Ollama, or Redis:
* **FastAPI Backend**:
  ```bash
  docker compose up -d --build fastapi-backend
  ```
* **React Frontend**:
  ```bash
  docker compose up -d --build react-frontend
  ```
* **Both Frontend & Backend**:
  ```bash
  docker compose up -d --build fastapi-backend react-frontend
  ```

### 2. Force Airflow to Instant-Scan DAGs (Scan Schedules 🔄)
If you scheduled a new pipeline in the UI but it hasn't appeared in Airflow yet, restart the Airflow services to trigger an instant filesystem sweep:
```bash
docker compose restart airflow-scheduler airflow-webserver
```

### 3. Clear Conflicting/Lingering Containers (Name Conflicts 🧹)
If Docker fails to start because container names are already in use, run this to force-kill and remove conflicting Aegis containers:
```bash
docker rm -f aegis-postgres aegis-ollama aegis-redis aegis-backend aegis-frontend aegis-airflow-webserver aegis-airflow-scheduler aegis-airflow-init
```

### 4. Database Reset (Clean Slates 🗑️)
If you need to completely erase the PostgreSQL databases (both backend and Airflow metadata) and start with fresh schemas/passwords from `.env`:
```bash
docker compose down -v
docker compose up -d
```

### 5. Check Service Logs (Debug Mode 🐛)
To follow live logs for debugging:
* **Frontend logs**: `docker compose logs -f react-frontend`
* **Backend logs**: `docker compose logs -f fastapi-backend`
* **Scheduler logs**: `docker compose logs -f airflow-scheduler`
* **All logs**: `docker compose logs -f`

### 6. Interactive Shell Access & Commands (Advanced 🛠️)
If you need to run commands directly inside the running database or application containers:
* **Access the PostgreSQL shell (psql)**:
  ```bash
  docker compose exec postgres psql -U postgres_user -d etl_saas_db
  ```
* **Access the Backend terminal**:
  ```bash
  docker compose exec fastapi-backend sh
  ```
* **Check Docker disk/builder cache usage**:
  ```bash
  docker system df
  # Clean up builder cache to free up disk space:
  docker builder prune -f
  ```

---

## 📂 Monorepo Project Structure
*   `backend/app/core/`: Application settings and security configurations.
*   `backend/app/database/`: SQLAlchemy models and session handling.
*   `backend/app/schemas/`: Pydantic data validation models (DTOs).
*   `backend/app/api/v1/`: REST API and WebSocket route endpoints.
*   `backend/app/agents/`: CrewAI Test Generation & Failure diagnostics specialist agents definition.
*   `backend/app/services/`: Dynamic database connection testing, schema extractors, and pandas value-comparison validator engine.
*   `frontend/src/components/`: Telemetric Dashboard, dynamic PipelineWizard, 3-column AI Chat Playground, DataConnections registries, and UserManagement dashboards.
*   `frontend/src/services/api.ts`: API service client routing all simulated/live backend payloads.
*   `airflow/dags/`: Daily orchestrations DAG template parsing jobs and calling AI failure reports.
