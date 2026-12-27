# Design: Upgrade Backend & CI Runtime from Python 3.11 to Python 3.12

**Date:** 2026-12-26  
**Status:** Approved & Implemented

## Intent
Move Dequa off Python 3.11 ahead of its end-of-life (October 2027) so the project stays on a Python runtime with active security-update runway for open-source adopters.

## Approaches Considered
1. **Python 3.12 (Selected):** Security support through October 2028; full prebuilt wheel compatibility with current pinned dependencies (`pyarrow<19.0`, `dbt-core<2.0`, `snowflake-connector-python`, `confluent-kafka`, `duckdb`, `pymssql`, `bcrypt==4.3.0`). Minimal connector churn and fast Docker builds.
2. **Python 3.13:** Security support through October 2029, but requires relaxing/bumping older pins such as `pyarrow<19.0` and re-verifying native connector wheels.
3. **Python 3.14:** Longest runway (October 2030), but highest risk of missing prebuilt wheels across data-warehouse connectors and breaking CI right after deployment stabilization.

## Scope
- `backend/Dockerfile`: Upgrade `builder` and `production` base images from `python:3.11-slim` to `python:3.12-slim`.
- `.github/workflows/ci.yml`: Upgrade `backend-tests` to Python `3.12`; run `sdk-build` tests on a matrix of `3.11`, `3.12`, and `3.13` (building the wheel once on `3.12`).
- `.github/workflows/deploy.yml`: Upgrade `lint` and `test` jobs to Python `3.12` and upgrade `./venv/bin/pip`.
- `dequa_sdk/pyproject.toml`: Keep `requires-python = ">=3.9"` so Airflow/dbt users aren't locked out, and add the Python `3.13` classifier.

## Non-Goals
- No upgrades to pinned dependency major versions in `backend/requirements.txt`.
- No tightening of `dequa-sdk` `requires-python`.
