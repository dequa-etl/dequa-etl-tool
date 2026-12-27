# Contributing to Dequa ETL

Thank you for your interest in contributing to **Dequa ETL**! We welcome contributions from data engineers, software developers, and the broader open-source data community.

---

## 🛠️ Development Setup

### Prerequisites
- **Python 3.12** (backend & CI; `dequa_sdk` supports `3.11–3.13` / `>=3.9`)
- **Node.js 22+** & **npm 10+**
- **Docker & Docker Compose**
- **Git**

### 1. Clone the Repository
```bash
git clone https://github.com/dequa-etl/dequa-etl-tool.git
cd dequa-etl-tool
```

### 2. Run with Docker Compose (Fastest)
```bash
cp .env.example .env
docker compose up -d --build
```
- **Web App & API**: [http://localhost:3000](http://localhost:3000) ([API Docs](http://localhost:3000/api/docs))

### 3. Local Development (Backend + Frontend)

#### Backend Setup
```bash
cd backend
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

#### Frontend Setup
```bash
cd frontend
npm ci
npm run dev
```

---

## 🌿 Contribution Workflow

1. **Fork the repository** on GitHub.
2. **Create a topic branch**:
   ```bash
   git checkout -b feature/awesome-new-connector
   ```
3. **Write tests** for any new features or bug fixes.
4. **Run linters and tests**:
   ```bash
   # Backend tests
   cd backend && python -m pytest --tb=short

   # Frontend checks (lint, type-check, build)
   cd frontend && npm run lint && npx tsc --noEmit && npm run build
   ```
5. **Commit and title PRs** using Conventional Commits (lowercase subject, enforced by `.github/workflows/pr-governance.yml`):
   ```bash
   git commit -m "feat(connectors): add DuckDB lakehouse connector"
   ```
6. **Push to your fork** and open a **Pull Request** (merged via squash merge).

---

## 📋 Code Style & Standards

- **Python**: PEP 8 standards, linted with `flake8` (matching `.github/workflows/deploy.yml`). Type hints encouraged.
- **TypeScript/React**: ES6+ modules, clean hooks, Tailwind CSS components; passes `npm run lint`, `npx tsc --noEmit`, and `npm run build`.
- **Documentation**: Update `README.md` or docs for any new CLI commands, API endpoints, or database connectors.

---

## 💬 Community & Questions

- **Issues**: Report bugs or suggest features on [GitHub Issues](https://github.com/dequa-etl/dequa-etl-tool/issues).
- **Discussions**: Share ideas on [GitHub Discussions](https://github.com/dequa-etl/dequa-etl-tool/discussions).
