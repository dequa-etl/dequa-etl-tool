# Dequa ETL SaaS — Kubernetes Deployment Guide

This directory contains all Kubernetes manifests to run the complete Dequa ETL SaaS stack in a production K8s cluster.

## Architecture

```
dequa (namespace)
├── postgres-deployment → PostgreSQL 15 (Deployment, PVC 20Gi)
├── ollama              → Ollama AI inference (StatefulSet, PVC 50Gi)
├── backend-deployment  → FastAPI + Gunicorn (Deployment, replicas: 2, HPA: 2–10)
├── frontend-deployment → Nginx SPA (Deployment, replicas: 2)
├── airflow-init        → One-shot Job (DB migrate + admin user)
├── airflow-webserver   → Airflow Webserver (Deployment)
└── airflow-scheduler   → Airflow Scheduler (Deployment)
```

## Prerequisites

- **kubectl** ≥ 1.27
- **kustomize** ≥ 5.0 (bundled with kubectl ≥ 1.14 via `kubectl apply -k`)
- **NGINX Ingress Controller** installed in the cluster
- **StorageClass supporting `ReadWriteMany` (RWX)** if deploying shared Airflow DAG/log PVCs
- **Docker** to build images

## Step 1 — Build Docker Images

```bash
# Build backend image
docker build -t dequa-etl-backend:latest ./backend

# Build frontend image
docker build -t dequa-etl-frontend:latest ./frontend

# Build airflow image
docker build -t dequa-etl-airflow:latest ./airflow
```

> **For remote clusters**: Tag and push images to your container registry:
> ```bash
> docker tag dequa-etl-backend:latest your-registry/dequa-etl-backend:latest
> docker push your-registry/dequa-etl-backend:latest
> # Update image references in backend.yaml, frontend.yaml, airflow.yaml
> ```

## Step 2 — Configure Secrets

Copy `k8s/secrets.example.yaml` to `k8s/secrets.yaml` (gitignored), fill in your **base64-encoded** production values, and apply it before running Kustomize:

```bash
cp k8s/secrets.example.yaml k8s/secrets.yaml

# Encode your own values:
echo -n "your_db_password"   | base64
echo -n "your_jwt_secret"    | base64

# Generate a Fernet key for Airflow:
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())" | base64

# Edit k8s/secrets.yaml with your encoded values, then apply:
kubectl apply -f k8s/secrets.yaml
```

## Step 3 — Deploy the Stack

```bash
# Apply everything with Kustomize (creates namespace first automatically)
kubectl apply -k k8s/

# Watch pods come up
kubectl get pods -n dequa --watch
```

Expected startup order:
1. `postgres-deployment` (PVC bound → healthcheck passes)
2. `airflow-init` Job (runs `airflow db migrate`)
3. `backend-deployment` (initContainer waits for Postgres)
4. `frontend-deployment`
5. `airflow-webserver` + `airflow-scheduler`
6. `ollama` StatefulSet

## Step 4 — Verify

```bash
# Check all pods are Running/Completed
kubectl get pods -n dequa

# Test the backend health endpoint
kubectl port-forward -n dequa svc/fastapi-backend 8000:8000
curl http://localhost:8000/health

# Access the frontend via Ingress
kubectl get ingress -n dequa
```

## Teardown

```bash
# Remove all resources (preserves PVCs by default)
kubectl delete -k k8s/

# Remove PVCs (WARNING: deletes all data!)
kubectl delete pvc -n dequa --all
```

## Resource Summary

| Service | CPU Request | CPU Limit | Memory Request | Memory Limit |
|---|---|---|---|---|
| postgres | 250m | 1000m | 512Mi | 1Gi |
| ollama | 1000m | 4000m | 2Gi | 8Gi |
| backend (×2) | 250m | 1000m | 512Mi | 1Gi |
| frontend (×2) | 100m | 500m | 128Mi | 256Mi |
| airflow-webserver | 250m | 1000m | 512Mi | 1Gi |
| airflow-scheduler | 250m | 1000m | 512Mi | 1Gi |

**Total minimum cluster capacity needed**: ~3.5 CPU cores, ~8Gi RAM
