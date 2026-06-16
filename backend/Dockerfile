# =============================================================================
# Aegis ETL SaaS — Backend Dockerfile (Multi-Stage Production Build)
# Stage 1 (builder): Compiles Python wheels
# Stage 2 (production): Lean runtime with gunicorn + uvicorn workers
# =============================================================================

# ── Stage 1: Builder ──────────────────────────────────────────────────────────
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
COPY requirements.txt .
RUN pip install --upgrade pip && \
    pip wheel --no-cache-dir --wheel-dir=/wheels -r requirements.txt && \
    pip wheel --no-cache-dir --wheel-dir=/wheels psycopg2-binary gunicorn

# ── Stage 2: Production Runtime ───────────────────────────────────────────────
FROM python:3.11-slim AS production

LABEL maintainer="Aegis ETL Team" \
      version="1.0.0" \
      description="Aegis ETL SaaS FastAPI Backend"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    LOG_LEVEL=info

WORKDIR /app

# Install only runtime system deps (libpq for PostgreSQL + curl for healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install pre-compiled wheels from builder (no internet needed)
COPY --from=builder /wheels /wheels
RUN pip install --upgrade pip && \
    pip install --no-cache-dir --no-index --find-links=/wheels /wheels/* && \
    rm -rf /wheels

# Copy application source code
COPY ./app /app/app

# Copy Alembic migrations and config
COPY ./alembic /app/alembic
COPY ./alembic.ini /app/alembic.ini

# Create non-root user for security
RUN addgroup --system aegis && \
    adduser --system --ingroup aegis --no-create-home aegis && \
    chown -R aegis:aegis /app

USER aegis

EXPOSE 8000

# Health check built into the image
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD curl -sf http://localhost:8000/health || exit 1

# Production: gunicorn with uvicorn workers (4 workers for concurrency)
CMD ["gunicorn", "app.main:app", \
     "--worker-class", "uvicorn.workers.UvicornWorker", \
     "--workers", "4", \
     "--bind", "0.0.0.0:8000", \
     "--timeout", "120", \
     "--keep-alive", "5", \
     "--access-logfile", "-", \
     "--error-logfile", "-"]
