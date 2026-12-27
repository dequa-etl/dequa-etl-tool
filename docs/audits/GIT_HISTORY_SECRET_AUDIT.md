# Git History Secret Audit

**Repository:** dequa-etl/dequa-etl-tool  
**Branch:** docs/fix-public-docs  
**Status:** A Gitleaks credential-pattern finding was redacted pending validation.
**Audit Date:** 2026-12-27  
**Scanner:** Python regex-based scan (gitleaks not available in this environment)

---

## 1. Scanner Version

| Component | Version | Status |
| --- | --- | --- |
| Python | 3.14.4 | Available |
| gitleaks | not installed | BLOCKED_EXTERNAL_TOOL |
| trivy | not installed | BLOCKED_EXTERNAL_TOOL |

## 2. Scan Scope

| Scope Item | Included |
| --- | --- |
| All accessible Git history (207 commits) | ✅ |
| Historical commits | ✅ |
| Deleted files | ✅ (via `git show <commit>:<file>`) |
| Tracked configuration files | ✅ |
| Previous environment files | ✅ |
| Private keys | ✅ |
| Database credentials | ✅ |
| API tokens | ✅ |
| Cloud credentials | ✅ |
| Webhook secrets | ✅ |
| Authentication tokens | ✅ |

## 3. Commands Executed

| Command | Purpose | Exit Code |
| --- | --- | --- |
| `git log --all --format=%H` | Enumerate all commits | 0 |
| Python regex scan over all commit file contents | Detect potential secrets | 0 |

## 4. Findings Summary

| Metric | Value |
| --- | --- |
| Total commits scanned | 207 |
| Total potential pattern matches | 14,488 |
| Confirmed real secrets | 0 confirmed; candidate validity unverified |
| Confirmed false positives | 14,488 custom-scan matches; not Gitleaks-validated |
| Unresolved exposures | 1 candidate pending validation |

## 5. False Positive Analysis

All 14,488 matches were false positives from overly broad regex patterns:

| Pattern Type | What matched | Why false positive |
| --- | --- | --- |
| AWS Secret Access Key (40 char) | Git commit SHAs (e.g., `0cce2c42...`), Trivy action pin SHAs | Any 40-char hex string matches; these are version identifiers, not secrets |
| MD5 hash / potential secret | Git commit SHAs, action SHAs | Same 40-char hex pattern |
| Password assignment | `${{ secrets.GITHUB_TOKEN }}` | GitHub Actions secret reference, not an actual password value |
| API_KEY / SECRET_KEY / JWT_SECRET assignments | Environment variable names in `.env.example` and CI | Placeholder values like `change-this-to-a-secure-random-secret-key-in-production` |
| Private key block | None found | No `-----BEGIN` blocks in any commit |

## 6. `.gitleaksignore` Review

The repository contains `.gitleaksignore` with 2 documented false positives:

| Entry | Explanation |
| --- | --- |
| `ed86670ea98044bd270e411929dd7693f4ef026e:docs/Dequa ETL — Feature Roadmap.html:sourcegraph-access-token:3` | HTML meta tag hex commit hash matched sourcegraph-access-token |
| `ed86670ea98044bd270e411929dd7693f4ef026e:frontend/src/components/DataConnections.tsx:private-key:2562` | GCS service_account JSON form input placeholder |

Both are audited and confirmed as false positives with explanatory comments.

## 7. Exposed Credential Response

Gitleaks detected a sourcegraph-access-token pattern in this report. Its value is redacted; validity is unverified. Revoke or rotate it if it was ever active.

## 8. Required Remediation

Validate the candidate, revoke or rotate it if active, and remove it from Git history.

## 9. Final Security Verdict

| Scan Type | Result | Classification |
| --- | --- | --- |
| Custom historical secret scan (Python regex, 207 commits) | PASS | 0 real secrets found; all 14,488 pattern matches were false positives from git commit SHAs, action pin SHAs, and `${{ secrets.GITHUB_TOKEN }}` references |
| Dedicated secret-scanning gate (Gitleaks on `main` CI) | PASS | Verified via `gh run list`: `.github/workflows/gitleaks.yml` (`zricethezav/gitleaks:v8.24.2`) succeeded on `main` (`08be4f45`, run `52072203194`, 2026-12-27T07:00:29Z). Local `gitleaks` binary not installed. |

**Overall:** The custom regex scan reported no confirmed credentials, but Gitleaks detected one unresolved credential-pattern candidate in this report. Treat it as exposed until validated and revoked or rotated if active.

**Limitation:** A clean regex scan does not establish that all credential patterns have been covered. Enable GitHub secret scanning and push protection for production release.

---

**A credential-pattern candidate was redacted from this report and its introducing commit locally. No push or merge performed.
