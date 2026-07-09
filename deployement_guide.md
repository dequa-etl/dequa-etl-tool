# Dequa ETL SaaS Platform — Deployment Guide

This guide provides step-by-step instructions to deploy your ETL SaaS platform privately using two different approaches:
- **Option A**: Render + Upstash (Zero configuration & quick testing)
- **Option B**: Oracle Cloud Always Free + Tailscale VPN + Docker Compose (Robust, private production-like setup)

---

## Option A: Render + Upstash (Quick & Easiest)

Render hosts your application code split (FastAPI backend & static React frontend) inside a Docker container, while Upstash manages a serverless Redis database.

### Step 1: Set Up Upstash Redis
1. Visit [Upstash Console](https://console.upstash.com/) and create a free account.
2. Click **Create Database**.
3. Set a name (e.g., `dequa-redis`) and select your preferred region.
4. Under the **Connect** section, copy the **Redis URL** (it looks like `rediss://default:password@endpoint.upstash.io:port`).

### Step 2: Create a PostgreSQL Database on Render
1. Sign in to [Render Dashboard](https://dashboard.render.com/).
2. Click **New** (top-right) and select **PostgreSQL**.
3. Enter the following details:
   - **Name**: `dequa-postgres`
   - **Database Name**: `dequa`
   - **User**: `dequa_user`
   - **Instance Type**: Select **Free**
4. Click **Create Database**.
5. Once active, copy the **Internal Database URL** (for internal Render traffic) or **External Database URL** (for local migrations).

### Step 3: Deploy the FastAPI + React App on Render
1. Push your code repository to a private GitHub/GitLab repository.
2. In the Render Dashboard, click **New** -> **Web Service**.
3. Connect your private repository.
4. Set the following parameters:
   - **Name**: `dequa-etl-platform`
   - **Environment**: **Docker**
   - **Instance Type**: **Free**
   - **Dockerfile Path**: `backend/Dockerfile` (in the settings, set this path since the Dockerfile is located inside the backend folder)
   - **Docker Build Context**: `.` (leave as root so all workspace files can be resolved during build)
5. Open the **Advanced** section and add the following **Environment Variables**:

| Variable | Value | Notes |
| :--- | :--- | :--- |
| `DATABASE_URL` | *Your Render Internal Postgres URL* | E.g., `postgresql://user:pass@host/db` |
| `REDIS_URL` | *Your Upstash Redis URL* | E.g., `rediss://default:pass@endpoint:port` |
| `SECRET_KEY` | *Generate a random secure key* | Used for signing tokens |
| `ENV` | `production` | Enables production mode optimizations |
| `PORT` | `8000` | Render maps requests here automatically |

6. Click **Deploy Web Service**. Render will build the Docker container (which compiles the Vite React frontend and boots the FastAPI server) and expose it at a secure `https://xxx.onrender.com` URL.

> [!NOTE]
> Render's free tier spins down after 15 minutes of inactivity. When you visit the site next, it might take ~1 minute to spin back up.

---

## Option B: Oracle Cloud Always Free + Tailscale (Secure Private Production)

This creates a high-performance, private Virtual Machine (VM) running 24/7. It does not open any ports to the public internet; you can only access the platform if you are logged into your private **Tailscale VPN**.

```mermaid
graph LR
    subgraph Local Machine
        Browser[Browser: http://100.x.x.x:3000] --> TS_Local[Tailscale VPN]
    end
    subgraph Secure Tunnel
        TS_Local == WireGuard Tunnel ==> TS_VPS[Tailscale on VPS]
    end
    subgraph Oracle Cloud Always Free VM
        TS_VPS --> Port3000[Port 3000: Web Interface]
        Port3000 --> FastAPI[FastAPI Container]
        FastAPI --> Postgres[Postgres Container]
        FastAPI --> Redis[Redis Container]
    end
    style Secure Tunnel fill:#f9f,stroke:#333,stroke-width:2px
```

### Step 1: Provision your Oracle Cloud Always Free VM
1. Sign up/Log in to the [Oracle Cloud Console](https://www.oracle.com/cloud/free/).
2. Under Quick Actions, click **Create a VM instance**.
3. Configure the VM parameters:
   - **Name**: `dequa-production-srv`
   - **Placement**: Choose default AD.
   - **Image and Shape**:
     - Click *Change Image* -> Select **Canonical Ubuntu (22.04 or 20.04)**.
     - Click *Change Shape* -> Select **Ampere (ARM)** -> Set **2 OCPUs** and **12 GB RAM** (Always Free tier supports up to 4 CPUs & 24 GB RAM!).
   - **Networking**: Leave defaults (creates a new VCN).
   - **SSH Keys**: Download both the private and public SSH keys (crucial for connection!).
4. Click **Create** and wait for the status to show *Running*. Copy the instance's **Public IP address**.

### Step 2: Configure Tailscale Private VPN
1. Create a free account at [Tailscale](https://tailscale.com/).
2. Connect to your VPS via SSH using the private key you downloaded:
   ```bash
   ssh -i /path/to/ssh-key.key ubuntu@<your-oracle-vps-public-ip>
   ```
3. Install Tailscale on the VPS by running:
   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   ```
4. Start Tailscale and authenticate the server:
   ```bash
   sudo tailscale up
   ```
5. Click the link shown in the terminal to authorize the VPS machine inside your Tailscale console.
6. Install Tailscale on your local computer/client, log in to the same account, and connect to the VPN network.
7. Note down the private **Tailscale IP address** of the VPS (it starts with `100.x.x.x`).

> [!IMPORTANT]
> Since you are using Tailscale, your VPS port `3000` and databases do NOT need to be opened in the Oracle VCN Security List. This keeps the server invisible to external port scanners and hackers.

### Step 3: Install Docker and Docker Compose on the VPS
On your SSH session inside the VPS, run the following to install Docker:
```bash
# Update repositories
sudo apt-get update && sudo apt-get upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo apt-get install docker-compose-plugin -y

# Add user to docker group
sudo usermod -aG docker $USER
```
*Note: Exit the SSH session and log back in to apply docker group permissions.*

### Step 4: Clone Code and Configure Environment
1. Copy or clone your repository to the VPS:
   ```bash
   git clone <your-private-repo-url> dequa-etl
   cd dequa-etl
   ```
2. Create your production environment file `.env`:
   ```bash
   cp .env.example .env
   ```
3. Open `.env` (`nano .env`) and configure the production secrets:
   ```env
   ENV=production
   SECRET_KEY=generate_a_very_secure_string_key
   POSTGRES_DB=dequa
   POSTGRES_USER=dequa_admin
   POSTGRES_PASSWORD=choose_a_strong_password
   # Update database URLs to point to your postgres docker container
   DATABASE_URL=postgresql://dequa_admin:choose_a_strong_password@dequa-postgres:5432/dequa
   REDIS_URL=redis://dequa-redis:6379/0
   ```

### Step 5: Start the Platform
Run Docker Compose in detached mode to build and spin up the services:
```bash
docker compose up -d --build
```

### Step 6: Access Your Platform Privately
1. Keep Tailscale active on your local machine.
2. Open your web browser and navigate to:
   `http://<your-vps-tailscale-ip>:3000` (e.g. `http://100.111.22.33:3000`).
3. You can log in using your admin credentials (e.g., `super@dequa.com`). No one outside your Tailscale account can access this URL!
