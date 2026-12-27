# Dequa ETL On-Premise Operational Runbook
## Version 1.0.0 · Production System Administration

This runbook provides step-by-step instructions for operating, backing up, licensing, and troubleshooting the Dequa ETL Platform in **on-premise or private VPS deployments**.

---

## 1. Service Management & Architecture

Dequa ETL uses a three-tier architecture:
- **Frontend**: Compile-time optimized React (Vite) application hosted behind Nginx or served directly from the FastAPI container static mount.
- **Backend**: FastAPI REST & WebSocket server running via Gunicorn/Uvicorn.
- **Cache/Queue**: Redis for caching, rate limiting, and optional Celery task distribution (`USE_CELERY=true`).
- **Relational DB**: SQLite (lightweight/local) or PostgreSQL (ha/clustered).

### Service Restart (Docker Compose)
To restart all services cleanly without data loss:
```bash
# Navigate to deployment directory
cd /opt/dequa-etl

# Graceful stop
docker compose down

# Start in background
docker compose up -d
```

### Manual Systemd Services Restart (Optional — Bare-Metal VM Only)
If you created custom systemd units for a bare-metal VM deployment:
```bash
# Restart Backend
sudo systemctl restart dequa-backend.service

# Restart Redis Cache
sudo systemctl restart redis-server.service

# Check Backend Status
sudo systemctl status dequa-backend.service
```

---

## 2. Database Backup & Restore

### Option A: SQLite (Default Local Database)
The SQLite database file is typically located at `backend/etl_saas.db` or configured via the `DATABASE_URL` environment variable.

#### Online SQLite Backup (Safest)
Do NOT copy the file directly while the server is active to prevent database corruption. Use the online backup API:
```bash
# Create an atomic, lock-free snapshot of the SQLite database
mkdir -p backend/backups
sqlite3 backend/etl_saas.db ".backup 'backend/backups/etl_saas_backup_$(date +%F).db'"
```

#### Restore SQLite
1. Stop the Dequa backend service.
2. Replace the active file with the backup:
```bash
# Stop backend
docker compose stop fastapi-backend

# Replace database file
cp backend/backups/etl_saas_backup_2026-06-28.db backend/etl_saas.db

# Start backend
docker compose start fastapi-backend
```

---

### Option B: PostgreSQL (Enterprise Clusters)
If Dequa is configured to run against PostgreSQL (default Compose database: `etl_saas_db`, user: `postgres_user`, host port: `5433`).

#### Backup PostgreSQL
```bash
# Dump schemas and tables safely
mkdir -p /opt/dequa-etl/backups
pg_dump -U postgres_user -h localhost -p 5433 -d etl_saas_db -F c -b -v -f "/opt/dequa-etl/backups/dequa_prod_$(date +%F).dump"
```

#### Restore PostgreSQL
```bash
# Stop applications to terminate active DB pools
docker compose stop fastapi-backend

# Re-create and restore db schema
pg_restore -U postgres_user -h localhost -p 5433 -d etl_saas_db -c -v "/opt/dequa-etl/backups/dequa_prod_2026-06-28.dump"

# Start applications
docker compose start fastapi-backend
```

---

## 3. Cryptographic License Administration

Dequa On-Premise restricts usage (e.g. maximum team members or active connections) using cryptographically signed license keys with the format `DEQUA-{B32_PAYLOAD}-{HMAC8}`.

### Generating an On-Premise License Key
Administrators can issue custom on-premise keys using `app.services.license_service.generate_license_key` (requires `LICENSE_SECRET` in the environment to match the target deployment):
```bash
cd backend
python -c "from datetime import datetime, timedelta, timezone; from app.services.license_service import generate_license_key; print(generate_license_key(datetime.now(timezone.utc) + timedelta(days=365), 'team', 15))"
```
Copy the generated key and supply it to the client.

### Direct Database Seeding (If UI Activation is Locked)
If a trial license has expired and locked the UI, administrators can activate a new key directly in SQLite (or run the equivalent `UPDATE` via `psql -U postgres_user -h localhost -p 5433 -d etl_saas_db` for PostgreSQL):
```bash
# Open database
sqlite3 backend/etl_saas.db

# Update the Tenant license details manually
UPDATE tenants 
SET license_key = 'DEQUA-NEW-KEY-GOES-HERE',
    license_tier = 'enterprise',
    license_expires_at = '2027-06-28 00:00:00.000000',
    license_max_users = 100
WHERE id = 1;

.exit
```
*Note: Restart the backend container after manual updates to flush the tenant settings cache.*

---

## 4. Common Troubleshooting Scenarios

### ❌ Issue 1: "Database is Locked" (SQLite Specific)
When SQLite encounters heavy concurrent writes, it may return a `database is locked` error.

**Mitigation Steps:**
1. Check for zombie python processes locking the file:
   ```bash
   fuser backend/etl_saas.db
   ```
2. Kill locking processes:
   ```bash
   fuser -k backend/etl_saas.db
   ```
3. Optimize the SQLite configuration inside `.env` to enforce WAL journaling mode:
   ```env
   # Enforce database WAL mode for better concurrency
   SQLITE_JOURNAL_MODE=wal
   ```

### ❌ Issue 2: AI Validation Fails / Ollama Unreachable (Optional Local LLM)
If you configured Ollama (`LLM_PROVIDER=ollama`) and the AI Playground hangs or returns `Ollama unreachable` errors.

**Mitigation Steps:**
1. Check if the local Ollama daemon is running:
   ```bash
   curl http://localhost:11434/
   ```
   If it returns `Ollama is running`, check if the required model is downloaded:
   ```bash
   ollama list
   ```
2. If the model is missing, download it manually:
   ```bash
   ollama pull mistral
   ```
3. Verify that `OLLAMA_BASE_URL` in `.env` is reachable from the backend container (if using docker-compose, use `http://host.docker.internal:11434` or configure bridge network mapping).

### ❌ Issue 3: Memory Limits / OOM Crashes on Massive Datasets
When running smart assertions on tables with >50 million rows, the backend or optional Celery task worker may crash due to Out-Of-Memory (OOM).

**Mitigation Steps:**
1. Enable streaming metrics validation or query row limits:
   Set the pipeline watermark or configure batch partitions:
   ```json
   {
     "batch_size_limit": 50000,
     "use_cursor_pagination": true
   }
   ```
2. Scale up swap allocation on the server VM:
   ```bash
   # Add temporary swap space
   sudo dd if=/dev/zero of=/swapfile bs=1G count=4
   sudo chmod 600 /swapfile
   sudo mkswap /swapfile
   sudo swapon /swapfile
   ```

---

## 5. Structured Log Inspections

Logs are output as structured JSON packets to stdout and intercepted by container runtimes.

Filter secrets or connection credentials:
- Passwords and connection keys are automatically redacted matching regex rules inside `StructuredJSONFormatter`.
- Log files are located inside Docker runtime mounts:
  ```bash
  # View live backend logs
  docker compose logs -f fastapi-backend
  ```
