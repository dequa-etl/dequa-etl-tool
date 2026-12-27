# Final Release Baseline

**Repository:** dequa-etl/dequa-etl-tool  
**Branch:** docs/fix-public-docs  
**HEAD:** c9c466fecde9f9d2beb4a312fde5eabd317e345e  
**Remote:** origin https://github.com/dequa-etl/dequa-etl-tool.git  
**Baseline Date:** 2026-12-27  
**Baseline Status:** Verified against repository

---

## 1. Repository Baseline (Independently Verified)

| Item | Value | Verified |
| --- | --- | --- |
| Repository root | /mnt/c/Users/velmo/Application/Dequa-ETL-Tool | ✅ |
| Branch | docs/fix-public-docs | ✅ |
| HEAD | c9c466fecde9f9d2beb4a312fde5eabd317e345e | ✅ |
| Remote | origin https://github.com/dequa-etl/dequa-etl-tool.git | ✅ |
| Working tree clean | Yes | ✅ |
| Non-pushed commits | Yes (local only) | ✅ |

## 2. Remediation Commits (All Present)

| Commit | Subject | Verified |
| --- | --- | --- |
| f8e1d17 | docs(safety): fix legal/license conflicts, remove internal reports, and clarify auth/security claims | ✅ |
| e22af75 | docs(guides): fix README, SDK, quickstart, MCP, contributing, and changelog docs | ✅ |
| 0cce2c4 | docs(ops): align installation, demo, runbooks, deployment, and k8s guides | ✅ |
| aa8e77a | docs(audit): add evidence-backed documentation remediation disposition register | ✅ |
| c9c466f | docs(audit): resolve M-5 — validate Docker cheat sheet service names against docker-compose.yml | ✅ |

## 3. Documentation Remediation Register (Independently Verified)

| Metric | Value | Verified |
| --- | --- | --- |
| Total findings | 38 | ✅ |
| FIXED_VERIFIED | 37 | ✅ |
| FIXED_UNVERIFIED | 1 | ✅ |
| OPEN | 0 | ✅ |
| FALSE_POSITIVE | 0 | ✅ |
| NOT_APPLICABLE | 0 | ✅ |
| Unverified finding ID | M-12 | ✅ |

## 4. Available Tools (Independently Verified)

| Tool | Version | Available |
| --- | --- | --- |
| git | 2.53.0 | ✅ |
| docker | 29.10.2 | ✅ |
| python3 | 3.14.4 | ✅ |
| node | v24.21.0 | ✅ |
| npm | 11.19.0 | ✅ |
| gh | not installed | ❌ |
| kubectl | not installed | ❌ |
| helm | not installed | ❌ |
| gitleaks | not installed | ❌ |
| trivy | not installed | ❌ |

## 5. Infrastructure Limitations (BLOCKED_EXTERNAL)

| Activity | Limitation | Classification |
| --- | --- | --- |
| GitHub repository settings inspection | `gh` CLI not installed; no API access | BLOCKED_EXTERNAL_GITHUB_ADMIN |
| GitHub secret scanning / push protection | `gh` CLI not installed | BLOCKED_EXTERNAL_GITHUB_ADMIN |
| GitHub branch protection | `gh` CLI not installed | BLOCKED_EXTERNAL_GITHUB_ADMIN |
| GitHub Actions permissions | `gh` CLI not installed | BLOCKED_EXTERNAL_GITHUB_ADMIN |
| Kubernetes cluster deployment | `kubectl`/`helm` not installed | BLOCKED_EXTERNAL_INFRA |
| Helm chart rendering | `helm` not installed | BLOCKED_EXTERNAL_INFRA |
| Gitleaks secret scan | not installed | BLOCKED_EXTERNAL_TOOL (alternative: Python regex) |

## 6. Current Release Gate

**Verdict:** HOLD

**Reason:** M-12 (India DPDP Grievance Officer) remains FIXED_UNVERIFIED; legal counsel review pending; GitHub security configuration pending; clean-install and K8s deployment validation pending.

---

**No application code modified. No push or merge performed.**
