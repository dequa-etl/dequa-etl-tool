# =============================================================================
# Dequa ETL SaaS — Unified Dockerfile (Multi-Stage Production Build)
# Stage 0: Node Builder to compile frontend assets
# Stage 1: Python Builder to compile Python wheels
# Stage 2: Unified Production Runtime (FastAPI + React Static Assets)
# =============================================================================

# ── Stage 0: Frontend Builder ──────────────────────────────────────────────────
FROM node:20-alpine AS frontend-builder
WORKDIR /app
COPY ./frontend/package*.json ./
RUN npm ci
COPY ./frontend/ ./
RUN npm run build

# ── Stage 1: Python Builder ──────────────────────────────────────────────────
FROM python:3.11-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /build

# Install build-only system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Pre-compile all wheels into /wheels for the production stage
COPY ./backend/requirements.txt .
RUN pip install --upgrade pip && \
    pip wheel --no-cache-dir --prefer-binary --wheel-dir=/wheels -r requirements.txt

# ── Stage 2: Production Runtime ───────────────────────────────────────────────
FROM python:3.11-slim AS production

LABEL maintainer="Dequa ETL Team" \
      version="1.0.0" \
      description="Dequa ETL SaaS Unified FastAPI & React Service"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    LOG_LEVEL=info \
    HOME=/app \
    XDG_CONFIG_HOME=/app/.config \
    XDG_CACHE_HOME=/app/.cache

WORKDIR /app

# Install runtime system deps (libpq for PostgreSQL, curl for healthcheck,
# git for the GitOps pipeline-versioning feature, librdkafka for Kafka,
# gosu to drop privileges in the entrypoint)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    curl \
    git \
    librdkafka1 \
    gosu \
    && rm -rf /var/lib/apt/lists/*

# Install pre-compiled wheels from builder (no internet needed)
COPY ./backend/requirements.txt .
COPY --from=builder /wheels /wheels
RUN pip install --upgrade pip && \
    pip install --no-cache-dir --no-index --find-links=/wheels -r requirements.txt && \
    rm -rf /wheels requirements.txt

# Copy backend application source code
COPY ./backend/app /app/app

# Copy backend scripts (for demo seeder and maintenance)
COPY ./backend/scripts /app/scripts

# Copy Alembic migrations and config
COPY ./backend/alembic /app/alembic
COPY ./backend/alembic.ini /app/alembic.ini

# Copy production frontend assets from the node builder stage
COPY --from=frontend-builder /app/dist /app/frontend/dist

# Create test_files folder and non-root user for security.
# The runtime user is applied by docker-entrypoint.sh so it can fix the
# ownership of the bind-mounted /app/test_files volume before dropping privileges.
RUN mkdir -p /app/test_files && \
    addgroup --system dequa && \
    adduser --system --ingroup dequa --no-create-home dequa && \
    chown -R dequa:dequa /app && \
    chmod 777 /app/test_files

# Entrypoint fixes bind-mount permissions, then runs as the dequa user
COPY ./backend/docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod 0770 /app/docker-entrypoint.sh
ENTRYPOINT ["/app/docker-entrypoint.sh"]

EXPOSE 8000

# Health check built into the image
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD curl -sf http://localhost:8000/health || exit 1

# Production: gunicorn with uvicorn workers (respect WEB_CONCURRENCY, fallback to 1 to fit in 512MB RAM)
CMD gunicorn app.main:app \
     --worker-class uvicorn.workers.UvicornWorker \
     --workers ${WEB_CONCURRENCY:-1} \
     --bind 0.0.0.0:8000 \
     --timeout 120 \
     --keep-alive 5 \
     --access-logfile - \
     --error-logfile -
