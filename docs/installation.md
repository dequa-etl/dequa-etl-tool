# Installation Guide

This guide covers deployment instructions for **Dequa ETL** across Docker Compose, Kubernetes (Helm), and local development environments.

---

## 📋 System Requirements

| Component | Minimum | Recommended |
|---|---|---|
| **CPU** | 2 Cores | 4+ Cores |
| **RAM** | 4 GB | 8–16 GB |
| **Disk** | 10 GB SSD | 50+ GB SSD |
| **OS** | Linux (Ubuntu 22.04+), macOS 13+, Windows 11 (WSL2) | Ubuntu 24.04 LTS / Debian 12 |
| **Runtimes** | Docker 24+, Compose v2 | Docker Engine with containerd |

---

## 🐳 Method 1: Docker Compose (Recommended for Production & POCs)

Docker Compose provides a single-command deployment with PostgreSQL, Redis, FastAPI backend, and pre-compiled React frontend static assets.

### 1. Clone the Repository
```bash
git clone https://github.com/dequa-etl/dequa-etl-tool.git
cd dequa-etl-tool
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Generate strong cryptographic keys for production:
```bash
# Generate 64-char random tokens:
python -c "import secrets; print(secrets.token_urlsafe(48))"
```
Update `.env`:
```ini
ENVIRONMENT=production
SECRET_KEY=<your-generated-secret>
JWT_SECRET_KEY=<your-generated-secret>
LICENSE_SECRET=<your-generated-secret>
POSTGRES_PASSWORD=<strong-db-password>
DATABASE_URL=postgresql+psycopg2://postgres_user:<strong-db-password>@postgres:5432/etl_saas_db
FRONTEND_URL=https://app.yourdomain.com
```

### 3. Build & Run
```bash
docker compose up -d --build
```

### 4. Verify Services
```bash
# Check container status:
docker compose ps

# Test API health:
curl -sf http://localhost:3000/health
# {"status":"ok","message":"ETL AI Agent SaaS API is up and running!"}
```

---

## ☸️ Method 2: Kubernetes Deployment (Helm)

Dequa provides a production-grade Helm chart under `k8s/helm/dequa`.

### 1. Configure Secret Values
Create the Kubernetes secrets referenced by `k8s/helm/dequa/values.yaml` (`dequa-postgres-secret` and `dequa-redis-secret`), and provide application environment values via `backend.env` in a secure `secrets.yaml` (never commit real secrets):
```yaml
backend:
  env:
    ENVIRONMENT: "production"
    SEED_DEV_DATA: "false"
    SECRET_KEY: "your-production-secret-key"
    JWT_SECRET_KEY: "your-production-jwt-key"
    LICENSE_SECRET: "your-production-license-secret"
    DATABASE_URL: "postgresql://dequa_user:secret@dequa-postgres:5432/dequa"
```

### 2. Install Chart
```bash
helm upgrade --install dequa ./k8s/helm/dequa \
  --namespace dequa \
  --create-namespace \
  -f ./k8s/helm/dequa/values.yaml \
  -f secrets.yaml
```

---

## 💻 Method 3: Local Bare-Metal Development

### 1. Backend Setup (FastAPI & Python 3.12)
```bash
cd backend
python -m venv venv

# Activate venv:
# Linux/macOS:
source venv/bin/activate
# Windows PowerShell:
.\venv\Scripts\Activate.ps1

pip install --upgrade pip
pip install -r requirements.txt

# Run migrations (always pass DATABASE_URL explicitly; env.py defaults to SQLite if unset):
DATABASE_URL=postgresql+psycopg2://postgres_user:<password>@localhost:5433/etl_saas_db python -m alembic upgrade head

# Start API server:
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend Setup (React 18, Node 22+, & Vite)
```bash
cd ../frontend
npm ci
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.
