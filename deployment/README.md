# Dequa ETL AI Platform — Client Deployment Guide

This folder contains configuration files to run the Dequa ETL Platform on a VM or single-host machine using pre-built container images published to GitHub Container Registry (`ghcr.io/dequa-etl/dequa-etl-tool/*`).

---

## 💻 Hardware Requirements

Ensure the target hosting environment matches or exceeds these specifications:
*   **CPU Cores:** 2 Cores minimum (4 Cores recommended).
*   **Memory (RAM):** 2 GB minimum (4 GB recommended).
*   **Disk Storage:** 20 GB SSD.
*   **Docker Engine:** Docker v20.10+ and Docker Compose v2.0+ installed.

---

## 🚀 Installation & Launch Steps

Follow these 4 steps to deploy the application on your server:

### Step 1: Authenticate with GitHub Container Registry (GHCR)
Images are published to `ghcr.io/dequa-etl/dequa-etl-tool/*` (Docker Hub is deprecated for this repository). If pulling private images, authenticate with a GitHub personal access token (`read:packages` scope):

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u <github-username> --password-stdin
```

---

### Step 2: Configure Environment Variables
1. Copy the example configuration template to create a new active `.env` file:
   ```bash
   cp .env.example .env
   ```
2. Open the `.env` file in an editor (e.g., `nano .env`) and update the following settings:
   *   Generate strong, random strings for `SECRET_KEY`, `JWT_SECRET_KEY`, and `LICENSE_SECRET`:
       ```bash
       python -c "import secrets; print(secrets.token_urlsafe(48))"
       ```
   *   Generate a secure password for your PostgreSQL database (`POSTGRES_PASSWORD` and update the matching password inside the `DATABASE_URL` string).
   *   Enter your Gemini API key in `GEMINI_API_KEY` to enable AI Assistant capabilities.
   *   Verify that `FRONTEND_URL` and `BACKEND_URL` point to your VM host IP or domain.

---

### Step 3: Start the Containers
Boot the entire service stack (Database, Cache, and Unified App Server) in background mode:

```bash
docker compose up -d
```

---

### Step 4: Verify the Services
Verify that the services are started and healthy:

```bash
docker compose ps
```

You can now access the application:
*   **Web UI portal:** `http://<your-server-ip>:3000`
*   **API Health endpoint:** `http://<your-server-ip>:3000/health`
*   **Interactive API Docs:** `http://<your-server-ip>:3000/api/docs`

---

## 🚪 Initial Admin Login

1.  Open the Web UI in your browser: `http://<your-server-ip>:3000`.
2.  `SEED_DEV_DATA` defaults to `false` in production — complete the **first-boot setup wizard** to create your organization and initial Super Admin account.
3.  *(Local development only)* If `SEED_DEV_DATA=true` is explicitly set in `.env`, demo accounts are seeded with password `Admin123!` (change immediately if used outside local dev).
