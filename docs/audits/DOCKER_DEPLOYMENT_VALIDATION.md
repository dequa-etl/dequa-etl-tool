# Docker Deployment Validation

**Repository:** dequa-etl/dequa-etl-tool  
**Branch:** docs/fix-public-docs  
**HEAD:** c9c466fecde9f9d2beb4a312fde5eabd317e345e  
**Validation Date:** 2026-12-27  
**Environment:** Linux, Docker CLI available but Docker daemon not running

---

## 1. Configuration Inspection

### Files Inspected

| File | Status |
| --- | --- |
| `docker-compose.yml` | ✅ Present, 306 lines |
| `backend/Dockerfile` | ✅ Present |
| `frontend/Dockerfile` | ✅ Present |
| `.env.example` | ✅ Present |
| `deployment/docker-compose.yml` | ✅ Present (4785 bytes) |
| `deployment/.env.example` | ✅ Present |

### Docker Compose Services (from `docker compose config --services`)

| Service | Image | Container Name | Ports |
| --- | --- | --- | --- |
| postgres | postgres:15-alpine | dequa-postgres | ${POSTGRES_PORT:-5433}:5432 |
| fastapi-backend | build from ./backend (Dockerfile, target: production) | dequa-backend | ${APP_PORT:-3000}:8000 |
| redis | redis:7-alpine | dequa-redis | ${REDIS_PORT:-16379}:6379 |

### CDC Stack (profile: cdc)

| Service | Image | Profiles |
| --- | --- | --- |
| kafka | confluentinc/cp-kafka:7.5.0 | cdc |
| zookeeper | confluentinc/cp-zookeeper:7.5.0 | cdc |
| schema-registry | confluentinc/cp-schema-registry:7.5.0 | cdc |
| kafka-connect | confluentinc/cp-kafka-connect:7.5.0 | cdc |

## 2. Static Validation

| Check | Command | Result | Exit Code |
| --- | --- | --- | --- |
| Compose config syntax | `docker compose config --quiet` | PASS | 0 |
| Service enumeration | `docker compose config --services` | PASS | 3 services |

## 3. Runtime Validation

| Check | Status | Reason |
| --- | --- | --- |
| Build images | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |
| Start services | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |
| Verify health endpoints | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |
| Verify backend connectivity | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |
| Verify database connectivity | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |
| Inspect container logs | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |
| Validate service restart | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |

**Docker daemon error:** `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine; check if the path is correct and if the daemon is running`

## 4. Cleanup

No resources were created (Docker daemon unavailable). No cleanup required.

## 5. Deployment Evidence Summary

| Aspect | Status | Evidence |
| --- | --- | --- |
| Compose file syntax valid | PASS | `docker compose config --quiet` exit 0 |
| All 3 core services defined | PASS | `postgres`, `redis`, `fastapi-backend` |
| CDC stack uses profiles | PASS | `profiles: ["cdc"]` on kafka stack |
| Environment variables documented | PASS | `.env.example` present |
| Health checks configured | PASS | `pg_isready`, `curl -sf http://localhost:8000/health`, `redis-cli ping` |
| Runtime deployment testable | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |

## 6. Conclusion

Static Docker Compose configuration is valid. Runtime deployment validation cannot be performed in this environment due to unavailable Docker daemon. This is BLOCKED_EXTERNAL_INFRA.
