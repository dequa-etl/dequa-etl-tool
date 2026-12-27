# AGENTS.md — Dequa ETL Repository Guide

Single source of truth for **all** AI coding agents (Claude Code, Gemini CLI, Cursor, GitHub Copilot, Codex, Antigravity) working in `dequa-etl/dequa-etl-tool`.

## 1. GitHub Process & Branch Hygiene

- **Never push directly to `main` or `develop`.** Always create a feature/fix/chore/docs branch and open a pull request.
- **Use `gh` CLI** (never drive GitHub through a browser) for PRs, checks, Actions logs, and merges. If `gh` is unavailable on `PATH`, stop and ask the user.
- **PR titles must follow Conventional Commits** (enforced by `.github/workflows/pr-governance.yml`):
  - Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
  - Subject **must start with a lowercase letter** (e.g. `fix(api): handle missing connection id`).
- **Squash merge only** (`gh pr merge <num> --squash`) — `main` enforces linear history. Never use `--admin` to bypass failing checks.
- **Verify all required checks pass** before merging: CI (Backend, Frontend, SDK matrix `3.11–3.13`), CodeQL (`python`, `javascript-typescript`), Gitleaks, and PR Title & Labeler.

## 2. Security & Repository Hygiene

- **Never commit secrets, tokens, keys, or `.env` files.** Only `.env.example` and `*.example.json` belong in git.
- **Never track local IDE or agent configs:** Keep `.claude/`, `.cursor/`, `.vscode/`, `.agents/`, `.kilo/`, and `.opencode/` gitignored.
- **Never commit build or scratch artifacts:** Do not track `dist/`, `build/`, `*.egg-info/`, `*.db`, `*.sqlite`, `test_files/*`, screenshots, or one-off audit/capture scripts.
- **Gitleaks false positives:** Only add audited, redacted fingerprints to `.gitleaksignore` with a comment explaining why. Never disable `--exit-code 1`.
- **Docker Hub is deprecated here:** `.github/workflows/deploy.yml` publishes to **GHCR (`ghcr.io/dequa-etl/dequa-etl-tool/*`)** using least-privilege `permissions: contents: read, packages: write`.

## 3. Runtime & Dependency Alignment

- **Python:** Keep **`3.12`** aligned across `backend/Dockerfile`, `.github/workflows/ci.yml`, and `.github/workflows/deploy.yml` (in `deploy.yml`, upgrade `./venv/bin/pip`, not outer Python). Keep `dequa_sdk` `requires-python = ">=3.9"` and test across `3.11–3.13`.
- **Node:** Keep **`node:22-alpine`** aligned across `backend/Dockerfile` (`frontend-builder`), `frontend/Dockerfile` (`builder`), and `.github/workflows/ci.yml`.
- **Frontend lockfile:** Use `npm ci` (never mask drift with `|| npm install`). Run `npm run lint` (`0` errors), `npx tsc --noEmit`, and `npm run build` before pushing frontend changes.
- **Licensing:** All packages (`backend/`, `dequa_sdk/`, `cli/`) are **Apache-2.0**.

## 4. Database & Alembic Safety

- **Always pass `DATABASE_URL` explicitly** when running Alembic — `backend/alembic/env.py` defaults to `sqlite:///./etl_saas.db` if unset. The PostgreSQL app database is `etl_saas_db` (not `postgres`).
- **Never call `Base.metadata.create_all()` inside migrations.** Write explicit, deterministic `op.create_table()` / `op.add_column()` DDL (check `sa.Text` before `sa.String`, unwrap `TypeDecorator.impl`).
- **Never edit historical revisions `0001`–`0022`.** Add a new forward migration.
- **Keep `alembic_version.version_num` as `VARCHAR(128)`** on PostgreSQL (`0019_add_reconciliation_strategies` exceeds Alembic's default 32-char limit).
- **Never run `alembic stamp head` blindly on a populated database.** Take a `pg_dump -Fc` backup, restore to a disposable copy, check `python -m alembic current`, and verify the upgrade path first.
- On local Windows hosts where port `5433` is occupied, set `$env:POSTGRES_PORT='5434'`.

## 5. Publishing `dequa-sdk` to PyPI

- Bump **both** `dequa_sdk/pyproject.toml` (`version`) and `dequa_sdk/__init__.py` (`__version__`) before building.
- Clean `dist/`, `build/`, `*.egg-info/`, run `python -m pytest tests`, `python -m build`, `python -m twine check dist/*`, and `python -m twine upload dist/* -u __token__`.
- Never pass `-p <token>` on the command line or paste tokens into chat. Remove local `dist/`, `build/`, and `*.egg-info/` before committing.

## 6. Windows Shell Notes

- Use `python -m alembic`, `python -m twine`, and `python -m pytest` instead of bare executables.
- In PowerShell 5.1, use `;` instead of `&&` / `||`.
