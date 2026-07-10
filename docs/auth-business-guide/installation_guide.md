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
* API Documentation & Health: `http://localhost:3000/docs`

---

## 🔒 Securing Deployments: Hiding Source Code from Clients

To deploy the Dequa ETL Platform to a client environment **without exposing your source code (Python backend, React source, or Dockerfiles)**, follow this compiled image distribution model:

### Step 1: Build the Image on your Secure Build Machine
Perform the Docker build on your own secure internal server or CI pipeline where the source code repository is cloned:
```bash
# Build the unified container image locally from repository root
docker compose build fastapi-backend
```
This compiles the React frontend assets and bundles them along with the compiled FastAPI Python application into a single image named `etl_agent_saas-fastapi-backend:latest` (or your tagged repository name).

### Step 2: Distribute the Image (Two Options)

#### Option A: Private Container Registry (Recommended)
Tag and push the compiled image to a private container registry (e.g. Docker Hub, Google Artifact Registry, AWS ECR, or private Harbor) that your client machine can access:
```bash
docker tag etl_agent_saas-fastapi-backend:latest registry.yourdomain.com/dequa-etl-unified:v1.0.0
docker push registry.yourdomain.com/dequa-etl-unified:v1.0.0
```

#### Option B: Offline Tar Archive Export (For Air-Gapped / Isolated client environments)
If the client machine has no internet or registry access, export the compiled image into a tar archive file:
```bash
# Save image to tarball
docker save -o dequa-etl-unified.tar etl_agent_saas-fastapi-backend:latest
```

### Step 3: Set up Client Machines with Zero Source Code
Copy **ONLY** the following files onto the client VM:
1. `docker-compose.yml` (Modified to reference the compiled image directly — see below).
2. `.env` (Containing their local database and API configuration keys).
3. `dequa-etl-unified.tar` (If using the offline Option B).

#### Minimal Client `docker-compose.yml`
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    container_name: dequa-postgres
    restart: unless-stopped
    ports:
      - "5433:5432"
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    container_name: dequa-redis
    restart: unless-stopped
    ports:
      - "6379:6379"

  fastapi-backend:
    # Pull pre-built image from registry
    image: registry.yourdomain.com/dequa-etl-unified:v1.0.0
    # OR if using local tarball, run `docker load -i dequa-etl-unified.tar`
    # and set image to `etl_agent_saas-fastapi-backend:latest`
    container_name: dequa-backend
    restart: unless-stopped
    ports:
      - "3000:8000"
      - "8000:8000"
    environment:
      DATABASE_URL: ${DATABASE_URL}
      RUNNING_IN_DOCKER: "true"
      PROJECT_NAME: ${PROJECT_NAME}
      API_V1_STR: ${API_V1_STR}
      SECRET_KEY: ${SECRET_KEY}
      JWT_SECRET_KEY: ${JWT_SECRET_KEY}
      REDIS_URL: redis://dequa-redis:6379/0
      # LLM Provider settings
      LLM_PROVIDER: gemini
      GEMINI_API_KEY: ${GEMINI_API_KEY}
      GEMINI_MODEL_NAME: gemini-1.5-flash
    depends_on:
      - postgres
      - redis

volumes:
  postgres_data:
```

### Step 4: Run on Client Machine
On the client machine, navigate to the folder with the above files and run:
```bash
# If using Option B (tar file), load the image first:
docker load -i dequa-etl-unified.tar

# Run the stack
docker compose up -d
```
The client can access the platform at `http://localhost:3000`. They have **zero access** to your python code, React source code, build scripts, or git history.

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
