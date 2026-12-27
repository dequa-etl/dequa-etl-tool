# Dequa ETL Platform — On-Premises Client Installation Guide

This document outlines the complete steps to install and deploy the Dequa ETL Platform at a client's on-premises site or private cloud. By merging the React frontend and FastAPI backend into a single, unified container service, clients do not need to pull or deploy separate images.

---

## 💻 Hardware & System Requirements

Before starting the installation, ensure the target hosting environment matches or exceeds these requirements:

| Component | Minimum Specs | Recommended Specs | Notes |
| :--- | :--- | :--- | :--- |
| **CPU Cores** | 2 Cores | 4 Cores | Reduced CPU load since AI processing is offloaded to Gemini API. |
| **Memory (RAM)**| 2 GB | 4 GB | Low RAM footprint with local Ollama engine disabled. |
| **Disk Storage** | 20 GB | 50 GB | Metadata storage, DuckDB cache, and logs. |
| **Operating System**| Linux (Ubuntu 22.04+ / RHEL 8+) | Linux (Ubuntu 22.04+) | Can run on Windows via Docker Desktop. |

---

## 🐳 Deployment Option 1: Single-Host VM (Docker Compose)
This option is best for standalone virtual machines or single dedicated servers.

### Step 1: Configure Environment Variables
1. Create a directory for the deployment config (e.g., `/opt/dequa-etl/`) and place the `.env` file there.
2. Edit `.env` to configure production parameters:
   * Set `ENVIRONMENT=production`
   * Set `SEED_DEV_DATA=false` (prevents default demo accounts from seeding)
   * Generate a secure string for `SECRET_KEY` and `JWT_SECRET_KEY`:
     ```bash
     python -c "import secrets; print(secrets.token_urlsafe(64))"
     ```
   * Set the public URLs:
     ```bash
     FRONTEND_URL=https://dequa.clientdomain.com
     BACKEND_URL=https://dequa-api.clientdomain.com
     ```
   * Configure database credentials for the PostgreSQL instance.

### Step 2: Configure Docker Compose
Place the `docker-compose.yml` file in the directory. Note that the frontend is served directly from the backend service, so there is no separate frontend container.
* **If deploying from source code (Developer build)**: Use the repository's default `docker-compose.yml` which builds the image locally from context.
* **If deploying to a client VM where code should be hidden**: Use the pre-built container image workflow. Instead of building from source, you will provide the client with the minimal `docker-compose.yml` shown in the **Securing Deployments** section below, which pulls your pre-built image from a registry or loads it from a `.tar` package.

### Step 3: Launch Containers
Run the start command from the directory:
```bash
# If deploying/building from source code:
docker compose up --build -d

# If deploying via pre-built image (code hidden):
docker compose up -d
```
The services will be exposed at:
* Web UI: `http://localhost:3000` (or `https://dequa.clientdomain.com`)
* API Documentation (Swagger UI): `http://localhost:3000/api/docs`

---

## 📦 Pre-Built Container Image Distribution

To deploy Dequa ETL without building from source on a client VM, distribute the pre-built unified image published to **GitHub Container Registry (GHCR)** (`ghcr.io/dequa-etl/dequa-etl-tool/backend-unified:latest`). *(Note: This repository is Apache-2.0 open source and the container image includes standard Python `.py` files under `/app/app` — it does not obfuscate or hide Python source code.)*

### Step 1: Build the Image on your Build Machine or CI
```bash
docker compose build fastapi-backend
```

### Step 2: Distribute the Image (Two Options)

#### Option A: Container Registry (GHCR — Recommended)
`.github/workflows/deploy.yml` publishes `ghcr.io/dequa-etl/dequa-etl-tool/backend-unified:latest` automatically. Or tag/push to your own private registry:
```bash
docker tag ghcr.io/dequa-etl/dequa-etl-tool/backend-unified:latest registry.yourdomain.com/dequa-etl-unified:v1.0.0
docker push registry.yourdomain.com/dequa-etl-unified:v1.0.0
```

#### Option B: Offline Tar Archive Export (For Air-Gapped / Isolated environments)
```bash
docker save -o dequa-etl-unified.tar ghcr.io/dequa-etl/dequa-etl-tool/backend-unified:latest
```

### Step 3: Set up Client Machines
Copy **ONLY** the following files onto the client VM:
1. `docker-compose.yml` (referencing the pre-built image — see below).
2. `.env` (containing local database, `SECRET_KEY`, `LICENSE_SECRET`, and API keys).
3. `dequa-etl-unified.tar` (if using offline Option B).

#### Minimal Client `docker-compose.yml`
```yaml
services:
  postgres:
    image: postgres:15-alpine
    container_name: dequa-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: dequa-redis
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  fastapi-backend:
    image: ghcr.io/dequa-etl/dequa-etl-tool/backend-unified:latest
    container_name: dequa-backend
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:8000"
    environment:
      ENVIRONMENT: production
      SEED_DEV_DATA: "false"
      DATABASE_URL: ${DATABASE_URL}
      RUNNING_IN_DOCKER: "true"
      SECRET_KEY: ${SECRET_KEY}
      LICENSE_SECRET: ${LICENSE_SECRET}
      ALLOWED_ORIGINS: ${ALLOWED_ORIGINS}
      FRONTEND_URL: ${FRONTEND_URL}
      REDIS_URL: redis://dequa-redis:6379/0
      LLM_PROVIDER: ${LLM_PROVIDER:-gemini}
      GEMINI_API_KEY: ${GEMINI_API_KEY:-}
      GEMINI_MODEL_NAME: ${GEMINI_MODEL_NAME:-gemini-2.5-flash}
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

volumes:
  postgres_data:
```

### Step 4: Run on Client Machine
```bash
# If using Option B (tar file), load the image first:
docker load -i dequa-etl-unified.tar

# Run the stack
docker compose up -d
```
Access the platform at `http://localhost:3000` (API Swagger UI at `http://localhost:3000/api/docs`).

---

## ☸️ Deployment Option 2: Kubernetes Cluster (K8s)

Because the service is unified, you only need to run a single deployment/service for the Dequa application layer (there is no separate frontend manifest).

### Step 1: Push Image to Registry
Push the unified image built in the secure environment to the Kubernetes cluster's accessible registry.

### Step 2: Apply Manifests
Deploy PostgreSQL, Redis, and the `dequa-backend` deployment.
Configure your Ingress Controller (e.g. NGINX Ingress) to route user traffic directly to the `fastapi-backend` service.

---

## 🚪 First-Boot Setup Wizard

With `SEED_DEV_DATA=false` (as configured in Step 1), the container starts with **no tenants, users, or demo data**. Instead:

1. Navigate to the frontend URL in a browser (`http://localhost:3000`).
2. Because no admin account exists yet, the app automatically detects this via `GET /api/v1/setup/status` and presents the **First-Boot Setup Wizard** instead of the login screen.
3. Complete the wizard's steps:
   * **Database health check** — confirms the backend can reach PostgreSQL.
   * **Organization & admin account** — create your company tenant and the first Super Admin account (you choose the email and password; there is no default credential to change afterward).
   * **License activation** — enter the License Key provided with your purchase (Team or Enterprise tier). See the [Software License Agreement](../legal/SOFTWARE_LICENSE_AGREEMENT.md) for the terms governing this key. If skipped, the tenant starts on a time-limited trial tier.
   * **Email/SMTP test** — verify outbound email works for alerts and invitations.
4. Once the wizard completes, you're redirected to login with the admin account you just created. From there, invite your team members.

> ⚠️ If `SEED_DEV_DATA` is left at its default (`true`) in a production environment, the backend prints a startup warning and creates demo accounts instead of showing the wizard — always confirm `SEED_DEV_DATA=false` is set for client installs (see Step 1).
