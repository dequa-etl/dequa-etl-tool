# Dequa Scripts

## generate_license.py — License Key Generator

Generates license keys to send to paying customers.

**Usage:**
```
export DEQUA_LICENSE_SECRET=your-production-secret-here
python scripts/generate_license.py
```

**Important:** Use the same `DEQUA_LICENSE_SECRET` value that's set in your backend `.env` file. Without it, keys you generate won't validate.

**Pricing tiers to use:**
| Tier | Price | Users | Duration |
|------|-------|-------|----------|
| team | $2K-$5K/year | 10 | 365 days |
| enterprise | $10K-$25K/year | unlimited | 365 days |

## Deployment Scripts (deploy.sh & deploy.ps1)

These scripts automate the process of committing/pushing changes to GitHub and building/pushing production Docker images to Docker Hub.
- Use [deploy.sh](file:///d:/AI-Agent/etl_agent_saas/scripts/deploy.sh) on Unix, macOS, or WSL.
- Use [deploy.ps1](file:///d:/AI-Agent/etl_agent_saas/scripts/deploy.ps1) on Windows (PowerShell).

### Prerequisites
1. Git CLI installed and configured.
2. Docker CLI installed, running, and logged in (`docker login`).

### Usage & Options
Both scripts accept the same options:

*   **Docker Repository**: `--repo <name>` (sh) or `-DockerRepo <name>` (ps1) — Defaults to `mohanrajvelu/dequa-etl`.
*   **Version Tag**: `--tag <tag>` (sh) or `-Tag <tag>` (ps1) — Defaults to the short git commit SHA.
*   **Commit Message**: `--message "<msg>"` / `-m "<msg>"` (sh) or `-CommitMessage "<msg>"` (ps1) — Used for auto-commit if the workspace is dirty.
*   **Dry Run**: `--dry-run` (sh) or `-DryRun` (ps1) — Simulates the deployment steps without executing modifications or pushes.
*   **Force**: `--force` (sh) or `-Force` (ps1) — Allows pushing docker images even if the git status is dirty without creating an automatic commit.
*   **Disable Git Sync**: `--no-git` (sh) or `-NoGit` (ps1) — Skips all Git operations.
*   **Disable Docker Builds**: `--no-docker` (sh) or `-NoDocker` (ps1) — Skips all Docker operations.

### Examples

**On Linux/macOS/WSL:**
```bash
# Run a dry-run check first
./scripts/deploy.sh --dry-run

# Run a full deploy using custom repo and auto-commit message
./scripts/deploy.sh --repo "mohanrajvelu/dequa-etl" -m "deploy: fix validation engine"

sed -i 's/\r//' /mnt/d/AI-Agent/etl_agent_saas/scripts/deploy.sh && chmod +x /mnt/d/AI-Agent/etl_agent_saas/scripts/deploy.sh && ./scripts/deploy.sh --repo "mohanrajvelu/dequa-etl" -m "deploy: fix validation engine"

# Deploy docker images without syncing Git
./scripts/deploy.sh --no-git
```

**On Windows (PowerShell):**
```powershell
# Run a dry-run check first
.\scripts\deploy.ps1 -DryRun

# Run a full deploy using custom repo and auto-commit message
.\scripts\deploy.ps1 -DockerRepo "myusername/dequa-etl" -CommitMessage "deploy: fix validation engine"

# Deploy docker images without syncing Git
.\scripts\deploy.ps1 -NoGit
```

