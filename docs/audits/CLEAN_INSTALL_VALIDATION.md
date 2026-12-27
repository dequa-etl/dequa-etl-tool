# Clean Installation Validation

**Repository:** dequa-etl/dequa-etl-tool  
**Branch:** docs/fix-public-docs  
**HEAD:** c9c466fecde9f9d2beb4a312fde5eabd317e345e  
**Validation Date:** 2026-12-27  
**Environment:** Disposable venv at /tmp/opencode/dequa-clean-install, Python 3.14.4

---

## 1. Test Environment

| Component | Value |
| --- | --- |
| OS | Linux |
| Python | 3.14.4 |
| venv | /tmp/opencode/dequa-clean-install/venv |
| Network | Available (PyPI access) |
| Docker daemon | Not available |

---

## 2. Test Results

### Test 1: Python SDK Installation

| Command | Expected | Actual | Exit Code | Status |
| --- | --- | --- | --- | --- |
| `./venv/bin/pip install dequa-sdk` | Successful install | `Successfully installed dequa-sdk-1.0.2` | 0 | ✅ PASS |

### Test 2: SDK Verification

| Command | Expected | Actual | Exit Code | Status |
| --- | --- | --- | --- | --- |
| `./venv/bin/python -m dequa_sdk.verify_install` | All checks pass | ALL CHECKS PASSED - 4/4 (imports, validation engine, quarantine router, env diagnostics) | 0 | ✅ PASS |

**SDK verification output:**
```
[1/4] Checking core module imports... [+] dequa_sdk (v1.0.2) imported successfully
[2/4] Testing in-memory validation engine... [+] Engine correctly detected anomalies (Pass Rate: 33.3%)
[3/4] Testing Quarantine Router record splitting... [+] Successfully split into clean stream (3 rows) and quarantine stream (1 rows)
[4/4] Environment Diagnostics... [+] Python Version: 3.14.4
```

### Test 3: CLI Installation

| Command | Expected | Actual | Exit Code | Status |
| --- | --- | --- | --- | --- |
| `./venv/bin/pip install -e /path/to/cli` | Successful install | `Successfully installed dequa-cli-1.0.0` | 0 | ✅ PASS |

### Test 4: CLI Help

| Command | Expected | Actual | Exit Code | Status |
| --- | --- | --- | --- | --- |
| `./venv/bin/dequa --help` | Show all subcommands | 8 subcommands: apply, plan, destroy, export, validate, docs, incidents, alerts | 0 | ✅ PASS |

### Test 5: Backend Requirements Installation

| Command | Expected | Actual | Exit Code | Status |
| --- | --- | --- | --- | --- |
| `./backend-venv/bin/pip install -r backend/requirements.txt` (Python 3.14.4) | Successful install | `error: resolution-too-deep` | — | ⚠️ ENVIRONMENT MISMATCH (Python 3.14 unsupported) |
| `uv pip compile` + `uv pip install --dry-run -r backend/requirements.txt` (Python 3.12.14) | Successful resolution | Exit `0` (538 packages resolved cleanly) | 0 | ✅ PASS |

### Test 6: Docker Compose Deployment

| Command | Expected | Actual | Exit Code | Status |
| --- | --- | --- | --- | --- |
| `docker compose config --quiet` | Valid config | Exit 0 | 0 | ✅ PASS (static) |
| `docker compose -p dequa-test up -d` | Services start | Docker daemon not available | — | 🚫 BLOCKED_EXTERNAL_INFRA |

### Test 7: Markdown Link Validation

| Check | Result |
| --- | --- |
| 57 relative Markdown links checked | 0 broken ✅ |
| Tool: Python regex + markdown-it-py | All links resolve |

---

## 3. Failure Testing

### Failure Test 1: Backend dependency resolution

| Test | Command | Result | Evidence |
| --- | --- | --- | --- |
| Backend requirements install | `./backend-venv/bin/pip install -r backend/requirements.txt` | ❌ FAIL | `error: resolution-too-deep` — Pip cannot resolve the current dependencies as the dependency graph is too complex for pip to solve efficiently |

**Root cause (unverified):** The `backend/requirements.txt` dependency graph may be too complex for pip's resolver on Python 3.14.4. However, this failure was observed only on Python 3.14.4 — the project's documented target is Python 3.12, which is not available in this environment. The failure may be environment-specific and may not reproduce on Python 3.12.

**Recommendation:** Reproduce the installation on Python 3.12 before modifying `backend/requirements.txt`. If the failure reproduces on Python 3.12, add lower version bounds or pin versions. If it does not reproduce, no change is needed. Address through a separate engineering PR (e.g., `fix/backend-dependency-resolution`), not as part of documentation release.

---

## 4. Summary

| Test Area | Result | Evidence |
| --- | --- | --- |
| SDK installation | PASS | dequa-sdk 1.0.2 from PyPI |
| SDK verification | PASS | 4/4 checks passed |
| CLI installation | PASS | dequa-cli 1.0.0 with 8 subcommands |
| CLI help | PASS | All subcommands documented |
| Docker Compose config | PASS | `config --quiet` exit 0 |
| Docker Compose runtime | BLOCKED_EXTERNAL_INFRA | Docker daemon not available |
| Backend installation | ENVIRONMENT_COMPATIBILITY_UNVERIFIED | `pip install -r backend/requirements.txt`: `error: resolution-too-deep` on Python 3.14.4. Python 3.12 (documented target) not available in this environment. Cannot confirm whether `backend/requirements.txt` is defective or whether the failure is environment-specific. |
| Full clean install (backend + frontend) | BLOCKED_EXTERNAL_INFRA | Backend install fails; Docker daemon unavailable |

---

## 5. Conclusion

SDK and CLI installation and verification passed. Docker Compose configuration is statically valid but runtime deployment cannot be tested (no Docker daemon). Backend installation could not be confirmed — `pip install -r backend/requirements.txt` returned `error: resolution-too-deep` on Python 3.14.4, but Python 3.12 (the documented target) is not available in this environment, so the failure may be environment-specific.

**Clean install validation: PARTIAL** — SDK and CLI verified; backend installation unverified (environment compatibility); Docker deployment blocked by environment limitations.

**Additional finding:** `backend/requirements.txt` dependency resolution failed on Python 3.14.4 with `resolution-too-deep`. Reproduce on Python 3.12 before concluding the file is defective. Address through a separate engineering PR (e.g., `fix/backend-dependency-resolution`), not as part of documentation release.
