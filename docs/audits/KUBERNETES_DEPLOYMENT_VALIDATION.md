# Kubernetes & Helm Deployment Validation

**Repository:** dequa-etl/dequa-etl-tool  
**Branch:** docs/fix-public-docs  
**HEAD:** c9c466fecde9f9d2beb4a312fde5eabd317e345e  
**Validation Date:** 2026-12-27  
**Environment:** kubectl and helm NOT available — static validation only

---

## 1. Manifest Inventory

### Raw Kubernetes Manifests (`k8s/`)

| File | Kind | Status |
| --- | --- | --- |
| `k8s/namespace.yaml` | Namespace | ✅ Present |
| `k8s/configmap.yaml` | ConfigMap (+ secrets note) | ✅ Present |
| `k8s/postgres.yaml` | PVC + Service + ConfigMap + Deployment | ✅ Present |
| `k8s/backend.yaml` | Service + Deployment + HPA | ✅ Present |
| `k8s/frontend.yaml` | Service + Deployment + Ingress | ✅ Present |
| `k8s/ollama.yaml` | PVC + Service + StatefulSet | ✅ Present |
| `k8s/airflow.yaml` | PVC + ConfigMap + Job + Deployments | ✅ Present |
| `k8s/marketing-deployment.yaml` | Deployment | ✅ Present |
| `k8s/secrets.example.yaml` | Secret template | ✅ Present (gitignored) |
| `k8s/kustomization.yaml` | Kustomization | ✅ Present |

### Helm Chart (`k8s/helm/dequa/`)

| File | Status |
| --- | --- |
| `Chart.yaml` | ✅ Present (v0.1.0, appVersion 1.0.0) |
| `values.yaml` | ✅ Present |
| `templates/_helpers.tpl` | ✅ Present |
| `templates/deployment-backend.yaml` | ✅ Present |
| `templates/deployment-frontend.yaml` | ✅ Present |

## 2. Static Validation

### Namespace

| Check | Result |
| --- | --- |
| `k8s/namespace.yaml` defines `dequa` namespace | PASS |
| Referenced by `kustomization.yaml` | PASS |
| Referenced by all workload manifests | PASS |

### ConfigMap (`k8s/configmap.yaml`)

| Check | Result |
| --- | --- |
| Defines `dequa-config` ConfigMap in `dequa` namespace | PASS |
| Contains DATABASE_USER, DATABASE_HOST, DATABASE_PORT, DATABASE_NAME | PASS |
| Contains PROJECT_NAME, API_V1_STR, OLLAMA_API_URL, LOG_LEVEL | PASS |
| Referenced by `k8s/backend.yaml` configMapKeyRef | PASS |
| Referenced by `k8s/postgres.yaml` configMapKeyRef | PASS |

### Secrets (`k8s/secrets.example.yaml`)

| Check | Result |
| --- | --- |
| Template `dequa-secrets` Secret in `dequa` namespace | PASS |
| Contains DATABASE_PASSWORD, JWT_SECRET, AIRFLOW_DB_CONN, AIRFLOW_FERNET_KEY, AIRFLOW_ADMIN_PASSWORD | PASS |
| Marked as gitignored (never commit real values) | PASS |
| Referenced by `k8s/backend.yaml` secretKeyRef | PASS |
| Referenced by `k8s/postgres.yaml` secretKeyRef | PASS |
| Base64 placeholder values only — no real secrets | PASS |

### PostgreSQL (`k8s/postgres.yaml`)

| Check | Result |
| --- | --- |
| PVC `postgres-pvc` with ReadWriteOnce, 20Gi | PASS |
| Service `postgres-service` on port 5432 | PASS |
| ConfigMap `postgres-init-scripts` for dual-DB init | PASS |
| Deployment `postgres-deployment`, 1 replica | PASS |
| Uses `postgres:15-alpine` image | PASS |
| livenessProbe and readinessProbe using `pg_isready` | PASS |
| Volume mounts PVC and init-scripts ConfigMap | PASS |
| secretKeyRef to `dequa-secrets` for DATABASE_PASSWORD | PASS |

### Backend (`k8s/backend.yaml`)

| Check | Result |
| --- | --- |
| Service `fastapi-backend` on port 8000 | PASS |
| Deployment `backend-deployment`, 2 replicas | PASS |
| Uses `dequa-etl-backend:latest` image | PASS |
| imagePullPolicy: IfNotPresent | PASS |
| livenessProbe/readinessProbe on `/health` port 8000 | PASS |
| Resources: requests 250m/512Mi, limits 1000m/1024Mi | PASS |
| initContainer `wait-for-postgres` using `pg_isready` | PASS |
| secretKeyRef to `dequa-secrets` for DB_PASS and JWT_SECRET_KEY | PASS |
| configMapKeyRef to `dequa-config` for DB config | PASS |
| HPA `backend-hpa`, min 2 / max 10 replicas | PASS |

### Frontend (`k8s/frontend.yaml`)

| Check | Result |
| --- | --- |
| Service `frontend-service` on port 80 | PASS |
| Deployment `frontend-deployment`, 2 replicas | PASS |
| Uses `dequa-etl-frontend:latest` image | PASS |
| Ingress `dequa-ingress` with NGINX class | PASS |
| Routes `/ws/` and `/api/` to `fastapi-backend` | PASS |
| Routes `/` to `frontend-service` | PASS |
| Security headers configured | PASS |
| WebSocket proxy timeouts configured | PASS |

### Ollama (`k8s/ollama.yaml`)

| Check | Result |
| --- | --- |
| PVC `ollama-pvc` with ReadWriteOnce, 50Gi | PASS |
| Service `ollama-service` on port 11434 | PASS |
| StatefulSet `ollama`, 1 replica | PASS |
| Uses `ollama/ollama:latest` image | PASS |
| livenessProbe/readinessProbe on port 11434 | PASS |
| GPU nodeSelector/tolerations commented out | PASS |

### Kustomization (`k8s/kustomization.yaml`)

| Check | Result |
| --- | --- |
| Sets namespace `dequa` | PASS |
| References namespace.yaml, configmap.yaml, postgres.yaml, ollama.yaml, backend.yaml, frontend.yaml, airflow.yaml | PASS |
| All referenced files exist | PASS |

### Helm Chart

| Check | Result |
| --- | --- |
| `Chart.yaml`: apiVersion v2, name dequa, version 0.1.0 | PASS |
| `values.yaml`: backend, frontend, redis, postgresql, ingress sections | PASS |
| `templates/_helpers.tpl`: `dequa.name`, `dequa.fullname`, `dequa.chart` | PASS |
| `templates/deployment-backend.yaml`: Deployment + Service using Helm templates | PASS |
| `templates/deployment-frontend.yaml`: Deployment + Service using Helm templates | PASS |

## 3. Issues — Remediated (on fix/helm-environment-configuration @ 73dd5fc)

| # | Severity | File | Issue | Classification | Remediation |
|---|----------|------|-------|----------------|-------------|
| K-1 | Medium | `k8s/helm/dequa/templates/deployment-backend.yaml` | `DATABASE_URL` contains `$(DB_USER):$(DB_PASSWORD)` but vars were undefined | FIXED (pending helm template verification) | Added `DB_USER` (configMapKeyRef from `dequa-config`/`DATABASE_USER`) and `DB_PASSWORD` (secretKeyRef from `dequa-secrets`/`DATABASE_PASSWORD`) to backend container env, matching the pattern in `k8s/backend.yaml`. Now `$(DB_USER):$(DB_PASSWORD)` expands correctly per K8s env var rules. |
| K-2 | Medium | `k8s/helm/dequa/Chart.yaml`, `k8s/helm/dequa/values.yaml` | `Chart.yaml` had no `dependencies:` block; `redis:`/`postgresql:` sections in `values.yaml` anticipated Bitnami subcharts that were never added | FIXED (pending helm lint/template verification) | Added Bitnami PostgreSQL (`12.x.x`) and Redis (`17.x.x`) as subchart dependencies with `condition: postgresql.enabled` / `condition: redis.enabled`, matching the Bitnami-style values structure already present. |
| K-3 | Low | `k8s/kustomization.yaml` | References `ollama.yaml` and `airflow.yaml` optional components | INFO | Optional components increase resource requirements but do not prevent deployment. |
| K-4 | Low | `k8s/backend.yaml:51` | initContainer references `postgres-service.dequa.svc.cluster.local` | VERIFIED_CORRECT | Confirmed correct — kustomization deploys in `dequa` namespace and `postgres-service` exists in that namespace. |
| K-5 | Info | `k8s/helm/dequa/` | Only backend and frontend templates existed; no postgres, redis, ingress, or ollama templates | PARTIALLY_ADDRESSED | PostgreSQL and Redis subcharts added via dependencies. Helm chart still lacks native templates for these (relying on subcharts instead). |

## 4. Security Review

| Check | Result |
| --- | --- |
| No privileged containers | PASS |
| No `securityContext: runAsNonRoot` explicitly set | Info — containers may run as default user |
| Secrets stored in gitignored `secrets.yaml` only | PASS |
| `secrets.example.yaml` has placeholder values only | PASS |
| Resource limits set on all containers | PASS |
| No default credentials in manifests | PASS |
| Image pull policy: IfNotPresent | PASS |

## 5. Runtime Validation

| Check | Status | Reason |
| --- | --- | --- |
| `helm lint` | BLOCKED_EXTERNAL_INFRA | helm not installed |
| `helm template` | BLOCKED_EXTERNAL_INFRA | helm not installed |
| `kubectl kustomize` | BLOCKED_EXTERNAL_INFRA | kubectl not installed |
| Cluster deployment | BLOCKED_EXTERNAL_INFRA | No cluster access |
| Pod rollout verification | BLOCKED_EXTERNAL_INFRA | No cluster access |
| Service connectivity test | BLOCKED_EXTERNAL_INFRA | No cluster access |

## 6. Negative Tests

| Test | Status | Reason |
| --- | --- | --- |
| Missing secret | BLOCKED_EXTERNAL_INFRA | No cluster access |
| Invalid database connection | BLOCKED_EXTERNAL_INFRA | No cluster access |
| Pod restart behavior | BLOCKED_EXTERNAL_INFRA | No cluster access |
| Invalid image reference | BLOCKED_EXTERNAL_INFRA | No cluster access |

## 7. Cleanup

No resources were created. No cleanup required.

## 8. Conclusion

| Aspect | Status |
| --- | --- |
| Static manifest validation | PASS |
| Helm chart structure valid | PASS |
| Secret handling (no secrets in repo) | PASS |
| Resource references (configMap/secret) | PASS |
| Health probes configured | PASS |
| Runtime cluster deployment | BLOCKED_EXTERNAL_INFRA |

**Overall:** All static Kubernetes and Helm manifests are structurally valid. K-1 and K-2 have been remediated on branch `fix/helm-environment-configuration` (@ 73dd5fc) — pending `helm lint` and `helm template` verification (helm not installed locally). Runtime cluster deployment cannot be performed due to unavailable kubectl/helm and no cluster access (BLOCKED_EXTERNAL_INFRA).
