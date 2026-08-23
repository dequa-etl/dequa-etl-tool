# Dequa ETL AI Platform — Client Deployment Guide

This folder contains all configuration files required to run the Dequa ETL AI Platform on a VM or single-host machine. The platform operates as a secure, pre-compiled container service, meaning **no source code is exposed**.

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

### Step 1: Authenticate with the Container Registry
Before pulling the image, you must authenticate your server with the Docker registry (if your image is configured as private). Run the following command and enter the access credentials provided by the Dequa team:

```bash
docker login -u mohanrajvelu
```
*(When prompted, enter the password/access token and hit enter).*

---

### Step 2: Configure Environment Variables
1. Copy the example configuration template to create a new active `.env` file:
   ```bash
   cp .env.example .env
   ```
2. Open the `.env` file in an editor (e.g., `nano .env`) and update the following settings:
   *   Generate a secure, random string for `SECRET_KEY` and `JWT_SECRET_KEY`:
       ```bash
       python -c "import secrets; print(secrets.token_urlsafe(64))"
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
*   **Interactive API Docs:** `http://<your-server-ip>:3000/docs`

---

## 🚪 Initial Admin Login

1.  Open the Web UI in your browser: `http://<your-server-ip>:3000`.
2.  Log in using the default Super Admin credentials:
    *   **Username:** `super@dequa.com`
    *   **Password:** `super_password`
3.  **Action Item:** Navigate to profile settings and change the default admin password immediately.
