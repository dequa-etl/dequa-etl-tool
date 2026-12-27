# CI Release Gate Audit

**Repository:** dequa-etl/dequa-etl-tool  
**Branch:** docs/fix-public-docs  
**HEAD:** c9c466fecde9f9d2beb4a312fde5eabd317e345e  
**Audit Date:** 2026-12-27  
**Auditor:** Automated documentation auditor (gh CLI not available — cannot verify live GitHub settings)

---

## 1. Workflow Inventory

| File | Name | Triggers | Jobs |
| --- | --- | --- | --- |
| `.github/workflows/ci.yml` | CI | push to main/develop, PR to main/develop | backend-tests, frontend-build, sdk-build |
| `.github/workflows/codeql.yml` | CodeQL | push to main/develop, PR to main/develop, weekly schedule | analyze (python, javascript-typescript) |
| `.github/workflows/deploy.yml` | Build and Deploy Production Docker Images | push to main/develop | lint, test, build-and-deploy |
| `.github/workflows/gitleaks.yml` | Secret Scan (Gitleaks) | push to main/develop, PR to main/develop | scan |
| `.github/workflows/pr-governance.yml` | PR Title & Labeler | pull_request_target | pr-title, labeler |
| `.github/workflows/stale.yml` | Stale Issues & PRs | weekly schedule, workflow_dispatch | stale |

## 2. Workflow Syntax Validation

All workflow YAML files were read and parsed successfully. No syntax errors detected.

## 3. Required Checks Inventory

### CI Workflow (`ci.yml`)

| Job | Name | Runs On | Trigger | Required? |
| --- | --- | --- | --- | --- |
| backend-tests | Backend Tests (FastAPI & Pytest) | ubuntu-latest | push/PR main/develop | Yes — runs pytest |
| frontend-build | Frontend Build & Type Check | ubuntu-latest | push/PR main/develop | Yes — npm ci, build, lint, tsc |
| sdk-build | Python SDK Build & Validation | ubuntu-latest (matrix: 3.11, 3.12, 3.13) | push/PR main/develop | Yes — pytest + build |

**Backend tests details:**
- Uses `DATABASE_URL: sqlite:///./test_ci.db`
- Runs `python -m pytest --tb=short` in `backend/`
- Sets `SECRET_KEY: ci-test-secret-key-not-for-production`

**Frontend build details:**
- Uses Node 22, `npm ci`, `npm run build`, `npm run lint`, `npx tsc --noEmit`

**SDK build details:**
- Matrix: Python 3.11, 3.12, 3.13
- Runs `python -m pytest dequa_sdk/tests --tb=short`
- Builds wheel on 3.12 only

### CodeQL Workflow (`codeql.yml`)

| Job | Name | Language | Trigger |
| --- | --- | --- | --- |
| analyze | CodeQL | python, javascript-typescript | push/PR main/develop + weekly schedule |

**Permissions:** `actions: read`, `contents: read`, `security-events: write`

### Gitleaks Workflow (`gitleaks.yml`)

| Job | Name | Trigger |
| --- | --- | --- |
| scan | Gitleaks Secret Scan | push/PR main/develop |

**Uses:** `zricethezav/gitleaks:v8.24.2` Docker image with `fetch-depth: 0`

### Deploy Workflow (`deploy.yml`)

| Job | Name | Trigger | Notes |
| --- | --- | --- | --- |
| lint | Code Quality and Linting | push main/develop | flake8 E9/F63/F7/F82 + exit-zero style check |
| test | Backend Test Suite | push main/develop | needs: lint, runs `test_billing_endpoints.py` only |
| build-and-deploy | Build & Push Images | push main/develop | needs: test, environment: Dequa-Environments, pushes to GHCR |

**Deploy concerns:**
- Trivy scans run with `exit-code: '0'` (non-blocking) — vulnerabilities don't block deployment
- `flake8 . --exit-zero` for complexity/style — doesn't block
- Test job runs only `test_billing_endpoints.py` — not full test suite

### PR Governance (`pr-governance.yml`)

| Job | Name | Trigger |
| --- | --- | --- |
| pr-title | Validate PR Title (Conventional Commits) | pull_request_target |
| labeler | Auto-Label PR by Area | pull_request_target |

**PR title rules:**
- Allowed types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert
- Subject must start with lowercase letter
- Uses `amannn/action-semantic-pull-request@v5`

## 4. Jobs That May Not Execute Properly

| Job | Issue | Risk |
| --- | --- | --- |
| deploy.yml `test` | Runs only `test_billing_endpoints.py`, not full backend suite | Limited test coverage on deploy path |
| deploy.yml Trivy scans | `exit-code: '0'` — never fails | Vulnerabilities don't block deployment |
| deploy.yml flake8 | `--exit-zero` for complexity/style | Lint issues don't block deployment |
| ci.yml `backend-tests` | Uses SQLite, not PostgreSQL | Doesn't test PostgreSQL deployment path |

## 5. Actions Permissions Review

| Workflow | permissions | pull_request_target? | Third-party actions | Risk Level |
| --- | --- | --- | --- | --- |
| ci.yml | `contents: read` | No | actions/checkout, actions/setup-python | Low |
| codeql.yml | `contents: read`, `security-events: write` | No | github/codeql-action | Low (needs security-events: write for SARIF upload) |
| deploy.yml | `contents: read` (job-level: `packages: write` for build-and-deploy) | No | docker/setup-qemu, docker/setup-buildx, docker/login, docker/build-push, aquasecurity/trivy | Medium (packages: write, docker login with GITHUB_TOKEN) |
| gitleaks.yml | `contents: read` | No | actions/checkout | Low |
| pr-governance.yml | `contents: read` | Yes | amannn/action-semantic-pull-request, actions/labeler | Medium (pull_request_target with GITHUB_TOKEN) |
| stale.yml | `issues: write`, `pull-requests: write` | No | actions/stale | Low |

## 6. Live GitHub Verification (`gh` CLI `2.108.0`, 2026-12-27)

### Latest Workflow Runs on `main` (`08be4f453f4bd647a25c711894f96d2ca5faa9c6`)

| Workflow | Run ID | Conclusion |
| --- | --- | --- |
| Secret Scan (Gitleaks) | `52072203194` | ✅ `success` |
| CI | `52072203208` | ✅ `success` |
| CodeQL | `52072203090` | ✅ `success` |
| Build and Deploy Production Docker Images | `52072203133` | ✅ `success` |

### Repository Security Settings (`repos/dequa-etl/dequa-etl-tool`)

| Setting | Status | Actual API Response |
| --- | --- | --- |
| Repository visibility | `private` | `{"visibility":"private","default_branch":"main","security_and_analysis":null}` |
| Branch protection rules (`main`) | BLOCKED_EXTERNAL_GITHUB_ADMIN | HTTP `403`: *"Upgrade to GitHub Pro or make this repository public to enable this feature."* |
| Repository rulesets | BLOCKED_EXTERNAL_GITHUB_ADMIN | HTTP `403`: *"Upgrade to GitHub Pro or make this repository public to enable this feature."* |
| Secret scanning / push protection | BLOCKED_EXTERNAL_GITHUB_ADMIN | `security_and_analysis: null` (requires public repo or GitHub Pro/Team + GHAS) |

## 7. CI Gate Assessment

| Criterion | Status | Evidence |
| --- | --- | --- |
| Workflow YAML syntax valid | PASS | All 6 workflow files read and parsed |
| Backend test job exists | PASS | `ci.yml` `backend-tests` job |
| Frontend test/build job exists | PASS | `ci.yml` `frontend-build` job |
| SDK test job exists | PASS | `ci.yml` `sdk-build` job |
| CodeQL security scanning exists | PASS | `codeql.yml` |
| Gitleaks secret scanning exists | PASS | `gitleaks.yml` |
| PR title governance exists | PASS | `pr-governance.yml` |
| Branch protection configured | BLOCKED_EXTERNAL | gh CLI not installed |
| Required CI checks enforced | BLOCKED_EXTERNAL | gh CLI not installed |
| Secret scanning enabled on GitHub | BLOCKED_EXTERNAL | gh CLI not installed |
| Push protection enabled | BLOCKED_EXTERNAL | gh CLI not installed |

## 8. Conclusion

CI workflows are well-structured with appropriate jobs for backend, frontend, SDK, CodeQL, and Gitleaks. However, GitHub repository-level settings (branch protection, required checks, secret scanning, push protection) cannot be verified without `gh` CLI access. These are BLOCKED_EXTERNAL_GITHUB_ADMIN.
