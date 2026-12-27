# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.1.0] - 2026-11-22

### Added
- **Unified Enterprise Design System:** Consolidated all 196 metrics cards to the flagship `StandardMetricsCard` featuring responsive Catmull-Rom SVG sparkline waves, high-contrast glow badges, and domain-specific Lucide icons.
- **Model Context Protocol (MCP) Server v2:** Exposes native v2 tools (`dequa.list_connections`, `dequa.detect_schema_drift`, `dequa.prepare_strategy`, `dequa.simulate_strategy`, `dequa.approve_strategy`, `dequa.execute_strategy`, and domain namespaces) for Claude Desktop, Cursor, VS Code, and custom agent integration.
- **Full Data Contracts Studio:** Multi-layer contracts governance with GitOps versioning and automated CI/CD PR blocking gates.
- **Autonomous Self-Healing:** Heuristic and LLM-assisted SQL formatting rule generation for automated pipeline error remediation.
- **Python SDK Enhancements:** Added Jupyter Notebook magics (`%dequa_profile`, `%%dequa_test`) and programmatic reconciliation client (`dequa_sdk.client.Client`).

### Changed
- Standardized all tabular interfaces with configurable pagination (5, 10, 25, 50 rows per page), record range bounds clamping, and light/dark theme parity.
- Upgraded FastAPI backend to use DuckDB analytical execution for in-memory reconciliation (see [docs/SCALE_BENCHMARK_REPORT.md](docs/SCALE_BENCHMARK_REPORT.md) for synthetic benchmark scope).
- Replaced plaintext passwords in IaC configurations with dynamic environment variable expansion.

### Fixed
- Fixed runtime `rulePageSize is not defined` reference error in `AIDataTesting.tsx`.
- Fixed missing Lucide icon props on 46 dark-mode metric cards.
- Fixed SSRF vulnerability in custom LLM endpoint evaluations by enforcing strict RFC 1918 private CIDR blocking.

### Removed
- Pruned 104 dead and scratch files (~10,800 lines of code) including obsolete prototype services, deprecated views (`HubLandingView.tsx`, `TableObservabilityPanel.tsx`), and duplicate token files.

---

## [1.0.0] - 2026-10-10

### Added
- Initial open-source release of Dequa ETL AI Agent platform under Apache 2.0.
- Core FastAPI REST API with PostgreSQL and Redis backends.
- React 18 frontend with Tailwind CSS and interactive pipeline reconciliation canvas.
- Multi-database connectors: PostgreSQL, Snowflake, Databricks, MSSQL, Oracle, BigQuery, and S3/Azure/GCS object stores.
- Enterprise ABAC (Attribute-Based Access Control) with column-level cryptographic hashing and row-level masking.
- Executive Data Trust Center for board-ready data quality and SLA attainment scorecards.
- Docker Compose production stack with automated database migrations and health check probes.
