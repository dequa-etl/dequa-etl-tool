# Contributing to Dequa ETL

Thank you for your interest in contributing to **Dequa ETL**! We welcome contributions from data engineers, software developers, and the broader open-source data community.

---

## 🛠️ Development Setup

### Prerequisites
- **Python 3.11+**
- **Node.js 18+** & **npm 9+**
- **Docker & Docker Compose**
- **Git**

### 1. Clone the Repository
```bash
git clone https://github.com/MohanRajV97/Dequa-ETL-Tool.git
cd Dequa-ETL-Tool
```

### 2. Run with Docker Compose (Fastest)
```bash
docker compose up -d --build
```
- **Web App (Frontend)**: [http://localhost:3000](http://localhost:3000)
- **API (FastAPI)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Marketing Site**: [http://localhost/](http://localhost/)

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
npm install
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
   pytest backend/tests/

   # Frontend tests
   cd frontend && npm test
   ```
5. **Commit your changes** with clear commit messages following conventional commits:
   ```bash
   git commit -m "feat(connectors): add DuckDB lakehouse connector"
   ```
6. **Push to your fork** and open a **Pull Request**.

---

## 📋 Code Style & Standards

- **Python**: PEP 8 standards, formatted with `black` and `ruff`. Type hints encouraged.
- **JavaScript/React**: ES6+ modules, clean hooks, Tailwind/Vanilla CSS components.
- **Documentation**: Update `README.md` or docs for any new CLI commands, API endpoints, or database connectors.

---

## 💬 Community & Questions

- **Issues**: Report bugs or suggest features on [GitHub Issues](https://github.com/MohanRajV97/Dequa-ETL-Tool/issues).
- **Discussions**: Share ideas on [GitHub Discussions](https://github.com/MohanRajV97/Dequa-ETL-Tool/discussions).
