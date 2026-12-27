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
| `./backend-venv/bin/pip install -r backend/requirements.txt` | Successful install | Still running (background process) | — | ⏳ IN_PROGRESS |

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

Not yet executed — backend installation not complete and Docker daemon unavailable.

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
| Backend installation | IN_PROGRESS | pip install running in background |
| Full clean install (backend + frontend) | BLOCKED_EXTERNAL_INFRA | Docker daemon not available; backend install pending |

---

## 5. Conclusion

SDK and CLI installation and verification passed. Docker Compose configuration is statically valid but runtime deployment cannot be tested (no Docker daemon). Backend installation is still in progress.

**Clean install validation: PARTIAL** — SDK and CLI verified; backend and Docker deployment blocked by environment limitations.
