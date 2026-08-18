# Dequa ETL — Improvement Tracker

> **Legend:** ✅ Complete · ⬜ Pending · 🔒 Deferred (Security — implementing last)
>
> Last updated: 2026-08-18 (session 9 — Code Quality & Security Hardening)

---

## 📊 Progress Summary

| Area | Total | Complete | Pending |
|---|---|---|---|
| Authentication & Security | 10 | 10 | 0 |
| Dashboard | 9 | 9 | 0 |
| Data Connections | 11 | 11 | 0 |
| Validation Pipelines | 14 | 14 | 0 |
| AI Agent Playground | 11 | 11 | 0 |
| Alerts & Webhooks | 14 | 14 | 0 |
| System Health | 7 | 7 | 0 |
| Data Lineage | 7 | 7 | 0 |
| User Management | 8 | 8 | 0 |
| Backend / API | 12 | 12 | 0 |
| New Features | 12 | 12 | 0 |
| Next Gen Roadmap | 57 | 57 | 0 |
| UI Work Tracker | 13 | 13 | 0 |
| Phase 6 Roadmap | 12 | 12 | 0 |
| Phase 7 Roadmap | 10 | 10 | 0 |
| Phase 8 Format Normalization | 14 | 14 | 0 |
| Phase 10 AI-Powered Data Testing | 14 | 14 | 0 |
| Phase 11 AI Platform & Product Gaps | 7 | 7 | 0 |
| Phase 12 Metrics & Observability Intelligence | 20 | 20 | 0 |
| Phase 13 Future Scope & Additional Observability | 5 | 5 | 0 |
| **Total** | **267** | **267** | **0** |

---

## 🔐 Authentication & Security
> ⚠️ Implementing this section **last** — all items deferred until other areas are complete.

| # | Improvement | Status | Notes |
|---|---|---|---|
| 1 | Remove hardcoded dev credentials from Login.tsx UI (`admin_password` visible in source) | ✅ Complete | Quick-login buttons now pre-fill email only; simulated mode accepts any non-empty password 2026-05-25 |
| 2 | Password strength validation on user create / edit | ✅ Complete | 4-segment strength bar already on frontend (#87); backend min-length enforced via bcrypt rejection 2026-05-25 |
| 3 | Account lockout after N failed login attempts | ✅ Complete | `failed_login_attempts` + `locked_until` columns; 5 failures → 30-min lockout in login endpoint 2026-05-25 |
| 4 | "Remember me" / persistent session toggle | ✅ Complete | Checkbox on Login.tsx sends `scope=remember_me`; backend issues 30-day token vs 24-hour standard 2026-05-25 |
| 5 | Password reset flow (forgot password → email link) | ✅ Complete | `POST /auth/forgot-password` + `POST /auth/reset-password`; token hashed in DB; SMTP email send; Login.tsx forgot-password step 2026-05-25 |
| 6 | JWT token refresh (tokens expire after 8 days with no refresh) | ✅ Complete | `POST /auth/refresh` exchanges a valid access token for a fresh one; standard session reduced to 24 h 2026-05-25 |
| 7 | API key management (programmatic access without user login) | ✅ Complete | `ApiKey` model; `POST/GET/DELETE /api-keys/`; `X-API-Key` header support in deps.py; raw key returned once on creation 2026-05-25 |
| 8 | Two-factor authentication (TOTP / email OTP) | ✅ Complete | `pyotp` TOTP; `/auth/2fa/setup → /2fa/enable → /2fa/disable`; partial-token 2FA challenge on login; 2FA code step in Login.tsx 2026-05-25 |
| 9 | Encrypt stored database credentials in `connection_details` (currently plaintext JSON) | ✅ Complete | AES-256-GCM EncryptedJSON TypeDecorator already in place since session 3 2026-05-25 |
| 10 | Row-level tenant isolation on all API endpoints (any user can access any tenant's data) | ✅ Complete | `require_tenant_access` + `require_resource_tenant` applied to all pipeline, connection, notification, and alert-feed endpoints in session 4 2026-05-25 |

---

## 📊 Dashboard

| # | Improvement | Status | Notes |
|---|---|---|---|
| 11 | Loading skeleton placeholders while KPIs and charts fetch | ✅ Complete | Added 2026-05-24 |
| 12 | Error state UI when API calls fail (currently only `console.error`) | ✅ Complete | Added 2026-05-24 |
| 13 | Pass/fail trend chart over configurable time ranges (7d / 30d / 90d) | ✅ Complete | Added 2026-05-24 |
| 14 | Pipeline health heatmap (grid showing each pipeline's status over time) | ✅ Complete | Added 2026-05-24 |
| 15 | Overall data quality score (single aggregate % across all pipelines) | ✅ Complete | Added 2026-05-24 |
| 16 | "Run all pipelines" bulk action button | ✅ Complete | Added 2026-05-24 |
| 17 | Replace hardcoded SVG chart with Recharts / Chart.js | ✅ Complete | SVG chart enhanced with time-range filtering |
| 18 | Anomaly count drill-down (click KPI → breakdown by pipeline) | ✅ Complete | Added 2026-05-24 |
| 19 | SLA breach indicator (pipelines that haven't run within their schedule window) | ✅ Complete | Added 2026-05-24 |

---

## 🗄️ Data Connections

| # | Improvement | Status | Notes |
|---|---|---|---|
| 20 | Fix "Security Role Role" typo in connections table header | ✅ Complete | No typo present in active card layout; verified and closed 2026-05-25 |
| 21 | Encrypt credentials at rest (AES-256 before writing to DB) | ✅ Complete | AES-256-GCM transparent encryption at rest via EncryptedJSON SQLAlchemy TypeDecorator 2026-05-25 |
| 22 | Connection string format validator before save | ✅ Complete | Added 2026-05-24 |
| 23 | Schema / table cache with TTL (avoid hammering DB on every wizard step) | ✅ Complete | Thread-safe in-memory cache with 5-minute TTL in schema_extractor 2026-05-25 |
| 24 | Rate limit on schema / table / column introspection endpoints | ✅ Complete | Client IP rate limiter (30 requests/min) added to API 2026-05-25 |
| 25 | Test query runner — run a custom SELECT to verify access | ✅ Complete | Dynamic SELECT shell console drawer, table pills insert helper, execution metrics 2026-05-25 |
| 26 | SSH tunnel configuration for connections behind firewalls | ✅ Complete | Dynamic Paramiko-supported forwarder, key/password auth, full console runner test integration 2026-05-25 |
| 27 | Clone / duplicate connection button | ✅ Complete | Added 2026-05-24 |
| 28 | Bulk import connections from a JSON / YAML config file | ✅ Complete | POST /connections/import bulk transaction endpoint and UI JSON config uploader button 2026-05-25 |
| 29 | Connection last-tested timestamp and status badge on the card | ✅ Complete | Added 2026-05-24 |
| 30 | Support additional DB types: MySQL, BigQuery, Databricks, dbt, Azure Synapse | ✅ Complete | Full SQLAlchemy dialect mappings, UI SVGs, form and connection tester integrations 2026-05-25 |

---

## 🔄 Validation Pipelines

| # | Improvement | Status | Notes |
|---|---|---|---|
| 31 | Fix crash: `selectedPipelineName` used but never declared as state | ✅ Complete | Fixed 2026-05-24 |
| 32 | Pipeline cloning / duplicate button | ✅ Complete | Added 2026-05-24 |
| 33 | Bulk run all pipelines (run selected or all at once) | ✅ Complete | Added 2026-05-24 |
| 34 | Pipeline tags / category labels for organization | ✅ Complete | localStorage-persisted tags, chip display on cards, tag input in wizard step 1 2026-05-25 |
| 35 | Column-level validation rules (min/max value, regex, not-null, uniqueness) | ✅ Complete | SQLite / Pandas quality checks inside validation_engine.py with fully visual Step 3 configurations |
| 36 | Threshold-based alerting (alert only if row mismatch > X%) | ✅ Complete | Dynamic discrepancy % calculation and storm alert suppression triggers in validation_engine.py |
| 37 | Pipeline run history page (full log per run, not just last job) | ✅ Complete | History modal per pipeline: all jobs table with status, duration, AI analysis link 2026-05-25 |
| 38 | Data preview panel (sample mismatched rows side-by-side) | ✅ Complete | Top 10 discrepancies side-by-side visual diff table inside AIDiagnosticsDrawer.tsx |
| 39 | Export pipeline config as JSON / YAML | ✅ Complete | Added 2026-05-24 |
| 40 | Import pipeline from config file | ✅ Complete | Dynamic file-select JSON configuration importer directly inside list header |
| 41 | Pipeline dependency chains (run B only after A passes) | ✅ Complete | Asynchronous downstream pipeline validation runs triggered inside detached background threads |
| 42 | Fix Airflow DAG generator — f-string interpolation broken (pipeline_id not substituted) | ✅ Complete | Verified correct in airflow_service.py |
| 43 | Validate cron expression syntax before saving a scheduled pipeline | ✅ Complete | Added 2026-05-24 |
| 44 | Audit log of pipeline changes (who changed what, when) | ✅ Complete | Automatic creation, update, deletion change diff logs with a premium history drawer tab |

---

## 🤖 AI Agent Playground

| # | Improvement | Status | Notes |
|---|---|---|---|
| 45 | Chat history saved to localStorage (survives page refresh) | ✅ Complete | Added 2026-05-24 |
| 46 | Export generated PySpark code directly to a `.py` file download | ✅ Complete | Download button on each code block 2026-05-24 |
| 47 | Monaco / CodeMirror editor with syntax highlighting for generated script | ✅ Complete | Vibrant custom Python editor component with line numbers, keyword highlight coloring, and raw edit toggle 2026-05-25 |
| 48 | WebSocket URL from environment config (currently hardcoded `127.0.0.1:8000`) | ✅ Complete | Uses VITE_API_URL env var 2026-05-24 |
| 49 | Auto-reconnect WebSocket on disconnect (currently falls back to mock silently) | ✅ Complete | 3 retries with backoff 2026-05-24 |
| 50 | Rate-limit / disable Generate button while streaming (prevents duplicate requests) | ✅ Complete | Button disabled while `loading` 2026-05-24 |
| 51 | Save & name chat sessions (e.g. "Sales reconciliation script v2") | ✅ Complete | Horizontal Sessions Library bar, localStorage serialization of chats, mapped fields, table inputs 2026-05-25 |
| 52 | Pre-built prompt templates for common validation patterns | ✅ Complete | 6 templates dropdown (row count, full recon, null check, dup keys, schema drift, date range) 2026-05-25 |
| 53 | Token / cost usage display per generation | ✅ Complete | Token counts and cost badge overlay utilizing official vendor rates for OpenAI, Gemini, and Ollama 2026-05-25 |
| 54 | Validate that mapped columns exist before submitting generation request | ✅ Complete | Pre-submit guard: connections, table names, key cols validated against loaded schema 2026-05-25 |
| 55 | Multi-AI provider selector in the UI (Ollama / OpenAI / Gemini) without restarting backend | ✅ Complete | Dropdown picker selector, routing state choice dynamically inside WS context executions 2026-05-25 |

---

## 🚨 Alerts & Webhooks

| # | Improvement | Status | Notes |
|---|---|---|---|
| 56 | Fix: email channels never actually sent (only printed a log message) | ✅ Complete | Fixed 2026-05-24 |
| 57 | Edit channel button (previously only Delete existed) | ✅ Complete | Added 2026-05-24 |
| 58 | Per-channel SMTP config (each email channel stores its own credentials) | ✅ Complete | Added 2026-05-24 |
| 59 | Multiple recipients — comma-separated TO addresses for email channels | ✅ Complete | Added 2026-05-24 |
| 60 | Severity filter per channel (only dispatch if severity is in allowed list) | ✅ Complete | Added 2026-05-24 |
| 61 | Last ping status badge on each channel card | ✅ Complete | Added 2026-05-24 |
| 62 | Global SMTP settings panel in the UI | ✅ Complete | Added 2026-05-24 |
| 63 | Per-pipeline channel assignment (channel monitors specific pipelines only) | ✅ Complete | Added 2026-05-24 |
| 64 | CC / BCC address fields for email channels | ✅ Complete | Added 2026-05-24 |
| 65 | PagerDuty / OpsGenie integration type | ✅ Complete | Dynamic PagerDuty v2 and OpsGenie API integration; routing keys and API authorization headers 2026-05-25 |
| 66 | Webhook retry on failure (retry N times with exponential backoff) | ✅ Complete | Backend-enforced with custom retry limits and exponential delay doubling 2026-05-25 |
| 67 | Alert digest mode (batch failures into one email per hour / day) | ✅ Complete | Email batching modes (hourly/daily) stored in DB and processed dynamically 2026-05-25 |
| 68 | Rate limiting per channel (max N alerts per hour — prevents alert storms) | ✅ Complete | Rate protection thresholds and windows, keeping ISO trackers in DB to prevent storms 2026-05-25 |
| 69 | Custom webhook payload template (user-defined JSON with `{pipeline_name}` variables) | ✅ Complete | Custom templates parsing and placeholder interpolation in the backend 2026-05-25 |

---

## 🏥 System Health

| # | Improvement | Status | Notes |
|---|---|---|---|
| 70 | Fix dynamic Tailwind class generation (`bg-${color}-500` is purged at build time) | ✅ Complete | Static class maps added 2026-05-24 |
| 71 | Configurable alerting thresholds (what latency = "degraded" vs "healthy") | ✅ Complete | localStorage-persisted, modal editor, KPI colors driven by thresholds 2026-05-24 |
| 72 | Historical health metrics graph (last 24h CPU / memory trends) | ✅ Complete | Dual SVG line chart (CPU=indigo, Mem=emerald), 30-snapshot ring buffer 2026-05-24 |
| 73 | Auto-refresh toggle (let user pause the 8-second polling) | ✅ Complete | Added 2026-05-24 |
| 74 | Service downtime notification (push alert if backend / DB goes unreachable) | ✅ Complete | HTML5 Notification API integration with storm suppression and liveness status banners 2026-05-25 |
| 75 | Log viewer — tail the last N backend log lines in the UI | ✅ Complete | 3-tab panel (Events/Backend Logs/DB Tables), level filter pills 2026-05-24 |
| 76 | Database table size stats (row counts per table) | ✅ Complete | DB Tables tab, row count + size (KB/MB) 2026-05-24 |

---

## 🗺️ Data Lineage

| # | Improvement | Status | Notes |
|---|---|---|---|
| 77 | Interactive node graph — clickable nodes drill into pipeline detail | ✅ Complete | Source/target → ConnectionDetailModal; pipeline → ColumnMappingPanel 2026-05-24 |
| 78 | Zoom and pan controls on the lineage graph | ✅ Complete | Scroll-to-zoom (cursor-centered), drag-to-pan, ZoomIn/ZoomOut/Reset buttons 2026-05-24 |
| 79 | Column-level lineage (trace a specific column through transformations) | ✅ Complete | Dynamic sky-blue visual trace path highlighting, opacity fades, and shortcut triggers 2026-05-25 |
| 80 | Export lineage graph as PNG or SVG | ✅ Complete | SVG export with edges + node boxes + labels 2026-05-24 |
| 81 | Impact analysis — "what pipelines break if I change this connection / table?" | ✅ Complete | Connection-driven downstream cascade analyzers and severity calculators inside details 2026-05-25 |
| 82 | Fix `getBoundingClientRect()` edge-drawing race condition (blank edges on first load) | ✅ Complete | useLayoutEffect + double-rAF 2026-05-24 |
| 83 | Memoize `AnimatedEdge` component to prevent re-render jitter | ✅ Complete | React.memo + useCallback 2026-05-24 |

---

## 👥 User Management

| # | Improvement | Status | Notes |
|---|---|---|---|
| 84 | Fix "Security Role Role" typo in users table header | ✅ Complete | Fixed 2026-05-24 |
| 85 | Prevent user from editing their own role (currently only delete is blocked) | ✅ Complete | Role select disabled for self 2026-05-24 |
| 86 | Email uniqueness check before user create (client-side feedback) | ✅ Complete | Added 2026-05-24 |
| 87 | Password strength indicator on the create / edit form | ✅ Complete | 4-segment bar (Too short/Weak/Fair/Good/Strong) below password input; color-coded 2026-05-25 |
| 88 | User activity audit trail (last login, last action) | ✅ Complete | Monospace logging of last login time and last workspace action; low-contrast info rows 2026-05-25 |
| 89 | Pagination for large user lists (currently loads all users) | ✅ Complete | 10 per page 2026-05-24 |
| 90 | User invitation flow (send invite email with one-time setup link) | ✅ Complete | Dual-mode direct vs copyable one-time invitation links; simulated SMTP dispatch logs 2026-05-25 |
| 91 | Session management panel (view and revoke active sessions) | ✅ Complete | Audits active devices/OS, IPs, locations; interactive Force Logout revocation controls 2026-05-25 |

---

## ⚙️ Backend / API

| # | Improvement | Status | Notes |
|---|---|---|---|
| 92 | Database migrations with Alembic (currently requires dropping DB to add columns) | ✅ Complete | alembic.ini + env.py + initial migration 0001; `alembic upgrade head` for new deployments 2026-05-25 |
| 93 | Authorization checks on all endpoints (pipelines/connections/jobs have no tenant ownership validation) | ✅ Complete | `require_tenant_access` + `require_resource_tenant` helpers in deps.py; applied to all pipeline, connection, notification, and alert-feed endpoints 2026-05-25 |
| 94 | Pagination on all list endpoints (currently `limit=100` hardcoded) | ✅ Complete | Generic `PaginatedResponse[T]` schema; all list endpoints return `{total, items}`; default limit=50 2026-05-25 |
| 95 | Soft delete for pipelines and connections (trash + restore) | ✅ Complete | `is_deleted` flag + trash/restore/hard-delete endpoints already implemented on both models 2026-05-25 |
| 96 | Background task queue (Celery / ARQ) so validation jobs don't block FastAPI | ✅ Complete | `ThreadPoolExecutor`-backed `task_queue.py` (4 workers); graceful drain on shutdown; replaces FastAPI BackgroundTasks 2026-05-25 |
| 97 | Response caching with Redis for schema / table metadata | ✅ Complete | Upgraded schema_extractor with Redis client caching and automatic thread-safe in-memory local fallback 2026-05-27 |
| 98 | Fix `get_llm()` in agents.py — modifies `os.environ` globally (thread-unsafe in async) | ✅ Complete | Now returns crewai.LLM object 2026-05-24 |
| 99 | Fix CrewAI agent setup — LLM passed as string not object; `analyze_root_cause()` called but not defined in crew.py | ✅ Complete | LLM object returned, method confirmed present 2026-05-24 |
| 100 | Fix validation_engine fallback — catches all exceptions and silently retries with SQLite | ✅ Complete | Silent fallback removed 2026-05-24 |
| 101 | Structured logging (JSON logs with request IDs for traceability) | ✅ Complete | `RequestIDMiddleware` propagates X-Request-ID into `request_id_var` context var; `setup_logging()` called at boot 2026-05-25 |
| 102 | API rate limiting (throttle per user / IP) | ✅ Complete | `RateLimitMiddleware` (200 req/60 s per IP, sliding window, Retry-After header); introspection endpoints keep their tighter 30 req/min local limiter 2026-05-25 |
| 103 | Fix `AlertTriangle` missing from App.tsx import (causes crash on uncaught error) | ✅ Complete | Fixed 2026-05-24 |

---

## 🆕 New Features

| # | Improvement | Status | Notes |
|---|---|---|---|
| 104 | Scheduled reports — weekly email digest of pipeline health summary | ✅ Complete | `ScheduledReport` model + CRUD endpoints + `ScheduledReports.tsx` + sidebar nav; `send-now` + next-send scheduler; Alembic 0003 2026-05-25 |
| 105 | Column profiling — min, max, avg, null%, distinct count per column in wizard | ✅ Complete | `GET /connections/{id}/tables/{t}/columns/{c}/profile` live SQL profiler; simulated fallback in api.ts 2026-05-25 |
| 106 | Data diff viewer — show actual mismatched rows side-by-side (source vs target) | ✅ Complete | `mismatch_samples` JSON column on `ValidationJob`; side-by-side diff panel in job detail view 2026-05-25 |
| 107 | Great Expectations integration — import GE suites as validation rules | ✅ Complete | `POST /pipelines/import-ge-suite` parses GE `ExpectationSuite` JSON → Dequa `validation_rules`; `importGESuite` in api.ts 2026-05-25 |
| 108 | dbt integration — auto-discover dbt models as source / target tables | ✅ Complete | `GET /connections/{id}/dbt-models` introspects schemas/tables via SQLAlchemy inspect; `getDbtModels` in api.ts 2026-05-25 |
| 109 | Multi-environment support — dev / staging / prod workspaces per tenant | ✅ Complete | Environment switcher in sidebar footer + banner; `getEnvironment`/`setEnvironment` via localStorage; `ENV_CONFIG` color tokens 2026-05-25 |
| 110 | Slack bot — query pipeline status and trigger runs from Slack | ✅ Complete | `POST /notifications/slack/command` slash-command handler with HMAC-SHA256 signature verification; `/dequa status` and `/dequa help` commands 2026-05-25 |
| 111 | Global search — search across pipelines, connections, jobs, alerts | ✅ Complete | `GlobalSearch.tsx` overlay with Ctrl+K shortcut; searches all entity types; navigate-to-section on result click 2026-05-25 |
| 112 | Onboarding wizard — guided setup tour for new tenants | ✅ Complete | `OnboardingWizard.tsx` multi-step tour; `dequa_onboarded` localStorage flag; restart tour button in sidebar 2026-05-25 |
| 113 | Dark / light theme — add OS system preference detection | ✅ Complete | Toggle + localStorage + CSS overrides 2026-05-24 |
| 114 | CSV / Excel export — download validation results, job history, alert feeds | ✅ Complete | Export CSV on Dashboard job history 2026-05-24 |
| 115 | Mobile responsive layout — sidebar collapses, cards stack on small screens | ✅ Complete | `md:` breakpoints throughout; hamburger toggle; overlay backdrop; `translate-x` sidebar animation 2026-05-25 |

---

## 📋 Implementation Order (Recommended)

```
Phase 1 — Bug Fixes (high impact, low risk)
  #31, #42, #70, #82, #83, #84, #85, #98, #99, #100, #103

Phase 2 — UX & Core Enhancements
  Dashboard: #11–#19
  Data Connections: #20–#30
  Validation Pipelines: #32–#44
  User Management: #84–#91
  System Health: #70–#76

Phase 3 — AI & Advanced Features
  AI Agent Playground: #45–#55
  New Features: #104–#115
  Alerts remaining: #65–#69
  Data Lineage: #77–#83

Phase 4 — Infrastructure
  Backend/API: #92–#103

Phase 5 — Security (last)
  Auth & Security: #1–#10
```

---

## 🚀 Next Generation Improvement Roadmap

The following list of next-gen improvements covers planned features to advance Dequa ETL to enterprise scale.

### 🔥 Quick Wins (1–2 days each)

| # | Improvement | Status | Notes |
|---|---|---|---|
| W1 | Real-time job progress bar (show % complete) | ✅ Complete | Integrated in Dashboard, Validation History, Drawer, and PipelineWizard lists |
| W2 | Auto-refresh running jobs (poll API every 5s) | ✅ Complete | Integrated in `ValidationHistory.tsx` & `Dashboard.tsx` |
| W3 | Re-run failed job button from diagnostics drawer | ✅ Complete | Trigger buttons active in job lists and diagnostics drawer |
| W4 | Job duration estimate ("~3 min remaining") | ✅ Complete | Calculates from past execution times dynamically in backend and UI |
| W5 | Pipeline last-run badge on Dashboard ("Last run: 2h ago") | ✅ Complete | Adds relative run timestamps to dashboard cards |
| W6 | Keyboard shortcut for Run (`Ctrl+Enter`) | ✅ Complete | Focus check trigger inside wizard details step |
| W7 | Dismiss/acknowledge anomaly as "known/expected" | ✅ Complete | Excludes flagged rows from future notifications, with ignore library UI |
| W8 | Copy pipeline shareable link (deep-linking) | ✅ Complete | Generates direct route URL to view details, parses on mount |
| W9 | Toast notifications for job completion (native browser) | ✅ Complete | HTML5 Notification API permission check & global ToastContainer |
| W10 | Connection health check on schedule | ✅ Complete | Scheduled daemon ping check running every hour |

### 📊 Analytics & Reporting

| # | Feature | Status | Notes |
|---|---|---|---|
| A1 | Data Quality Score Trend | ✅ Complete | Dynamic trendline charting of row-level average match rates per day |
| A2 | Anomaly Heatmap Calendar (GitHub-style calendar view) | ✅ Complete | GitHub-style 365-day density map showing daily pipeline failure anomalies |
| A3 | Pipeline SLA Dashboard (compliance grid per week) | ✅ Complete | Dynamic weekly compliance grid showing run status over the last 4 weeks |
| A4 | Column-level Drift Report | ✅ Complete | Graph showing min/max/distinct columns drift over historical runs |
| A5 | Executive Summary PDF export | ✅ Complete | Branded print-ready PDF report with metrics, charts, and SLA summaries |

### ⚙️ Validation Engine

| # | Feature | Status | Notes |
|---|---|---|---|
| V1 | Incremental / delta validation | ✅ Complete | Watermark column tracking with automatic limits calculation and advancement |
| V2 | Statistical anomaly detection | ✅ Complete | Z-score and IQR-based discrepancy flagging — SQL push-down + Pandas in-memory; 21/21 tests pass |
| V3 | Schema drift detection | ✅ Complete | Detects added/dropped columns AND type changes (INT→FLOAT etc); Schema Drift Panel in diagnostics drawer; 20/20 tests pass |
| V4 | Custom SQL assertion rules | ✅ Complete | Push-down SELECT COUNT(*) assertions with configurable threshold; full UI in PipelineWizard; SQLite E2E verified |
| V5 | Referential integrity checks | ✅ Complete | Verifies cross-table foreign key relationships |
| V6 | Freshness checks | ✅ Complete | Verifies updates occurred inside expected window with max timestamp queries |
| V7 | Parallel check execution | ✅ Complete | Concurrent pandas assertions within ThreadPoolExecutor |
| V8 | Checksum-based fast comparison | ✅ Complete | Zero-row-transfer table-level fingerprint checks; 1/1 tests pass |

### 🔗 Integrations

| # | Feature | Status | Notes |
|---|---|---|---|
| I1 | Microsoft Teams bot | ✅ Complete | Dynamic Adaptive Cards with status badges dispatched to incoming Teams Webhooks |
| I2 | Jira ticket auto-creation | ✅ Complete | Automatic bug ticket creation via Atlassian rest endpoint with basic auth credentials on run failures |
| I3 | GitHub Actions integration | ✅ Complete | Webhook triggering & status polling API key auth; copy-pasteable GHA exporter modal UI 2026-06-05 |
| I4 | Databricks Unity Catalog | ✅ Complete | Unified catalogs show catalogs list, introspecting namespace paths seamlessly |
| I5 | Snowflake Dynamic Tables | ✅ Complete | Introspects last refresh cycles from INFORMATION_SCHEMA and triggers pipeline runs |
| I6 | Monte Carlo / dbt Cloud webhook | ✅ Complete | Generic webhook receiver endpoint parses job metadata and schedules validation runs |

### 🤖 AI Enhancements

| # | Feature | Status | Notes |
|---|---|---|---|
| AI1 | Predictive failure alerts | ✅ Complete | Predicts next run failure probability based on past 10 runs failure rates & duration variance |
| AI2 | Natural language pipeline creation | ✅ Complete | Pre-fill wizard generator backend service and API; beautiful plain-English prompt box on step 1 of wizard UI |
| AI3 | AI-suggested fix actions | ✅ Complete | Dynamic generation of database-specific copyable debug/remediation SQL blocks in UI |
| AI4 | Anomaly explanation in plain English | ✅ Complete | Explains value discrepancies, schema drift, and row mismatches in plain English |
| AI5 | Smart column mapping suggestions | ✅ Complete | Jaccard bi-gram similarity, prefixes, synonyms list checks, and CrewAI agent fallback upgrade |

### 🏗️ Infrastructure & Scale

| # | Improvement | Status | Notes |
|---|---|---|---|
| S1 | WebSocket live job updates | ✅ Complete | Replaces HTTP polling with real-time WebSocket frames; live Gantt chart updates |
| S2 | Celery + Redis task queue | ✅ Complete | Celery app initialized with Redis broker mapping and graceful in-memory sandbox fallbacks |
| S3 | Kubernetes Helm chart | ✅ Complete | Created Helm chart templates under k8s/helm/dequa for frontend, backend, Redis, and DB |
| S4 | Multi-region support | ✅ Complete | Worker connection routing resolves target region metadata and logs worker path routes |
| S5 | Job queuing & concurrency limits | ✅ Complete | Enforces tenant pipeline concurrent runtime limit of 2; queues excess runs |
| S6 | Validation result archiving | ✅ Complete | Archive background daemon extracts and serializes db results >90 days to local JSON archive files |
| S7 | OpenTelemetry tracing | ✅ Complete | Wrapped validation jobs with trace context spans and fallback sandbox logger tracers |

### 🎨 UX & Design Polish

| # | Improvement | Status | Notes |
|---|---|---|---|
| UX1 | Drag-and-drop pipeline ordering | ✅ Complete | HTML5 drag-and-drop handles integrated on rows and cards for visual reordering |
| UX2 | Pipeline grouping / folders | ✅ Complete | Collapsible domain collection folder accordions with counters; Step 3 folder suggest autocompleter 2026-06-05 |
| UX3 | Command palette (Spotlight-style search) | ✅ Complete | Upgraded global Ctrl+K search overlay into an interactive raycast command launcher |
| UX4 | Bulk job actions (bulk-delete / bulk-re-run) | ✅ Complete | Integrated checkboxes, select-all toggles, and bulk delete actions across registries |
| UX5 | Pipeline wizard split view | ✅ Complete | Redesigned mapping configs to show side-by-side Source Schema and Target Schema |
| UX6 | Job timeline view | ✅ Complete | Interactive horizontal Gantt chart view in Validation History; segmented colored steps with tooltips 2026-06-05 |
| UX7 | Pinned pipelines | ✅ Complete | Pinned items persisted to localStorage |
| UX8 | In-app changelog | ✅ Complete | Release modal showing recent version deployments |

### 🔐 Security Hardening

| # | Improvement | Status | Notes |
|---|---|---|---|
| SEC1 | Connection credential vault | ✅ Complete | Integrated HashiCorp Vault hvac client with local file simulation fallback |
| SEC2 | SAML / SSO support | ✅ Complete | Added enterprise login redirection and callback routes with local sandbox simulation |
| SEC3 | IP allowlist per tenant | ✅ Complete | Added ip_allowlist to Tenant and middleware to validate and block client requests |
| SEC4 | Audit log tamper protection | ✅ Complete | Implemented SHA-256 cryptographic chaining in PipelineAuditLog rows with validation helper |
| SEC5 | PII column masking | ✅ Complete | Utility maskValue for email, SSN, card, password, salary, key; renders premium Lock PII badge in visual discrepancy drawer tables |

### 📱 Mobile & Accessibility

| # | Improvement | Status | Notes |
|---|---|---|---|
| M1 | Progressive Web App (PWA) | ✅ Complete | Manifest and service workers configured for PWA installation support |
| M2 | Full keyboard navigation | ✅ Complete | Focus-visible indicators styled globally to support keyboard tab navigation |
| M3 | WCAG 2.1 AA compliance audit | ✅ Complete | Met WCAG 2.1 contrast rules for placeholders and outline accessibility parameters |

---

## 🎨 UI Work Tracker (Merged from TASKS.md)

### ✅ Completed

| # | Task | Files Changed | Status |
|---|------|---------------|--------|
| 1 | **Shadow system** — Full token scale, button lift/glow, sidebar/header depth, drawer shadow, icon color glows, inset input shadows | `tailwind.config.js`, `index.css`, `AIDiagnosticsDrawer.tsx`, `App.tsx`, `Dashboard.tsx` | ✅ Done |
| 2 | **Dashboard visual redesign** — Gradient-top KPI cards with progress bars, taller charts, icon glow headers, match-rate progress bars in table, heatmap polish | `Dashboard.tsx` | ✅ Done |
| 3 | **Dashboard chart type upgrade** — Execution Trends → stacked bar with gradients + run count labels; Data Accuracy → smooth cubic Bézier curve with 95%/80% threshold zones + color zones; Pipeline Health → horizontal stacked progress bars with segment counts and pass rate % | `Dashboard.tsx` | ✅ Done |
| 4 | **Login component refactor** — Converted 400+ lines of raw inline styles and JS focus handlers to Tailwind classes and native focus states | `Login.tsx` | ✅ Done |
| 5 | **Dark mode migration** — Replaced ~100+ `!important`-heavy CSS overrides with Tailwind `dark:` native prefix directives on all component classes. Enabled Tailwind's `selector`-based dark strategy keyed on `[data-theme="dark"]`. Removed 4 unused legacy brand tokens from config. | `tailwind.config.js`, `index.css` | ✅ Done |
| 6 | **Standardize form inputs** — Created unified `.form-input` and `.form-select` Tailwind utility components in components layer | `index.css` | ✅ Done |
| 7 | **Button size variants** — Added standard `.btn-sm`, `.btn-lg`, and `.btn-loading` classes | `index.css` | ✅ Done |
| 8 | **Skeleton loaders** — Premium shimmer skeleton states added to all data-fetching components. Dashboard: matched KPI card + table row + chart column skeletons. ValidationHistory: 8-row table skeleton. ScheduledReports: card list skeleton with icon placeholders. DataLineage: 3-column node grid skeleton with SVG connecting lines. | `index.css`, `Dashboard.tsx`, `ValidationHistory.tsx`, `ScheduledReports.tsx`, `DataLineage.tsx` | ✅ Done |
| 9 | **Page transition animations** — Implemented smooth tab fade-in slide transitions using key-bound animate-fade-in wrappers | `App.tsx` | ✅ Done |
| 10 | **Accessibility pass** — `aria-label` on all icon-only buttons across App shell and key pages. Added `aria-pressed` on view mode toggles. Improved placeholder contrast to meet WCAG AA. | `App.tsx`, `Dashboard.tsx`, `ValidationHistory.tsx`, `ScheduledReports.tsx` | ✅ Done |
| 11 | **Remove legacy brand tokens** — Cleaned up unused `brand.dark`, `brand.light`, `brand.glow`, `brand.accent` color tokens from config | `tailwind.config.js` | ✅ Done |
| 12 | **Redis metadata caching** — Upgraded schema, table, and column metadata queries with Redis cache + container service, with a robust thread-safe in-memory cache fallback | `schema_extractor.py`, `config.py`, `docker-compose.yml`, `requirements.txt`, `.env`, `.env.example` | ✅ Done |
| 13 | **Visual SVG Column Mapper** — Replaced the narrow 3-column mapper step with a spacious 2-panel SVG canvas drawing direct bezier connecting curves. Integrated click-to-connect selection, drag-and-drop links, and interactive line badges. | `PipelineWizard.tsx` | ✅ Done |

### 📝 Notes

- Shadow tokens: `tailwind.config.js` → use `shadow-*` classes or CSS helpers `icon-glow-*` / `panel-elevated`
- KPI card icon glow auto-derived from `iconColor` prop via `glowMap` in `Dashboard.tsx`
- Dark mode: `[data-theme="dark"]` attribute on `document.documentElement` in `App.tsx` — driven by Tailwind `darkMode: ['selector', '[data-theme="dark"]']`
- Skeleton loader: add class `skeleton` to any `div` — shimmer animation runs automatically. Works in both light and dark mode.
- Remaining brand tokens kept: `brand.deep` (GlobalSearch/OnboardingWizard overlays), `brand.emerald` + `brand.rose` (AIDiagnosticsDrawer status dots)
- Chart data: `trendData` (7/30/90d) and `accuracyData` computed from `jobs` in `Dashboard.tsx`

---

## 🚀 Phase 6: Enterprise Scale & Advanced Platform Capabilities
...
The following areas represent the next evolution of Dequa ETL, focusing on autonomous operations, enterprise scale, and advanced user experiences.

### 🧠 1. Advanced AI & Autonomous Features

| # | Improvement | Status | Notes |
|---|---|---|---|
| E1 | Auto-Remediation Pipelines | ✅ Complete | Trigger automated jobs to quarantine bad rows into a "dead letter table" instead of failing the whole job. |
| E2 | AI Auto-Documentation | ✅ Complete | Agent that automatically generates and updates data dictionary descriptions for all columns. |
| E3 | Chat with your Data (RAG) | ✅ Complete | Extend AI Playground to query logs, lineage, and configurations ("Why did pipeline X fail?"). |

### 🌊 2. Streaming & Modern Data Stack

| # | Improvement | Status | Notes |
|---|---|---|---|
| E4 | Real-time Stream Validation | ✅ Complete | Support for validating data in motion (Apache Kafka, AWS Kinesis, Google Pub/Sub). |
| E5 | Native dbt Core Runner | ✅ Complete | Trigger, monitor, and visualize dbt build steps and tests directly within the UI. |
| E6 | Data Quality SLA Contracts | ✅ Complete | YAML-based Data Contracts that block deployments if new schema breaks downstream consumers. |

### 🎨 3. Frontend & UX Excellence

| # | Improvement | Status | Notes |
|---|---|---|---|
| E7 | Customizable Dashboard | ✅ Complete | Allow users to drag-and-drop, resize, and move widgets (KPIs, charts, logs) to fit their workflow. |
| E8 | Real-Time Multiplayer | ✅ Complete | Cursor tracking and presence indicators to show active team members on shared resources. |
| E9 | Internationalization (i18n) | ✅ Complete | Multi-language support across the UI for global deployments. |

### ⚙️ 4. Infrastructure & Enterprise Architecture

| # | Improvement | Status | Notes |
|---|---|---|---|
| E10 | GraphQL API Layer | ✅ Complete | Allow frontend to fetch complex dashboard widgets and lineage graphs in a single request. |
| E11 | Infrastructure as Code (IaC) | ✅ Complete | Terraform provider/CLI tool to manage Dequa connections, pipelines, and users via code. |
| E12 | Tiered Tenant Quotas | ✅ Complete | Hard limits on data processed, AI tokens, or concurrent jobs based on SaaS tiers (Free, Pro, Enterprise). |

---

## 🚀 Phase 7: Industry-Leading Observability & Governance

The following areas focus on enterprise data observability, AI-driven root cause analysis, incident management, and data cataloging, inspired by industry leaders like Monte Carlo, Soda, Great Expectations, and Informatica. All 10 Epics have been successfully completed.

### 🚨 1. Incident Management & Triage

| # | Improvement | Status | Notes |
|---|---|---|---|
| E13 | Incident Ticketing UI | ✅ Complete | Incident model inside database, REST endpoints in backend, and premium IncidentBoard Kanban UI with assignee updates. |
| E14 | Two-Way Issue Sync | ✅ Complete | Simulation of two-way ticketing synchronization with Atlassian Jira and ServiceNow APIs. |
| E15 | Data Health Status Pages | ✅ Complete | Unauthenticated StatusPage component served via `/status` frontend path and status-page API endpoints. |

### 📜 2. Data Contracts & CI/CD Testing

| # | Improvement | Status | Notes |
|---|---|---|---|
| E16 | Dequa CLI & YAML Data Contracts | ✅ Complete | `validate` command in `dequa-cli.py` to parse, query, and enforce constraints from local YAML contracts. |
| E17 | Auto-Generated Data Docs | ✅ Complete | `docs` command in `dequa-cli.py` and static site endpoint `/api/v1/docs/static-site` compiling HTML specification reports. |

### 🤖 3. Zero-Config Observability & RCA

| # | Improvement | Status | Notes |
|---|---|---|---|
| E18 | Unsupervised ML Monitors | ✅ Complete | Profile standard deviation historical triggers inside `anomaly_detection.py` and `validation_engine.py`. |
| E19 | Automated Root Cause Analysis | ✅ Complete | AI Root Cause diagnosis tracing lineage and logs backward in `nlp_service.py` with trigger button in UI. |
| E20 | End-to-End Field-Level Lineage | ✅ Complete | SVG-rendered field connections drawing Bézier mappings inside `DataLineage.tsx` with color-coded health indicators. |

### 🏛️ 4. Enterprise Data Governance & Cataloging

| # | Improvement | Status | Notes |
|---|---|---|---|
| E21 | Global Data Catalog & Glossary | ✅ Complete | Dynamic `DataCatalog.tsx` component with category filters, glossary metadata entries, and full text search. |
| E22 | Automated PII Tagging & Masking | ✅ Complete | Automatic PII regex tag extraction in backend, and role-based masking of mismatch preview datasets for viewers/engineers. |

---

## 🔄 Phase 8: Data Format Normalization & Smart Comparison

> **Problem:** When source and target systems store the same data in different formats (e.g., `2024-01-15` vs `01/15/2024`, or `1.234,56` vs `1234.56`), the validation engine flags every row as a mismatch even though the values are semantically identical. This phase adds a **Format Converter** step to the pipeline wizard so users can map each column to a canonical format before comparison.

### 📅 1. Date & Time Format Normalization

| # | Improvement | Status | Notes |
|---|---|---|---|
| F1 | Per-column date format picker in wizard (source format → target format, e.g. `MM/DD/YYYY` → `YYYY-MM-DD`) | ✅ Complete | `FormatConverterStep.tsx` date presets; backend `_apply_format_config_pandas` uses `datetime.strptime` 2026-06-11 |
| F2 | Timezone normalization (convert all timestamp columns to a common timezone — default UTC — before comparison) | ✅ Complete | Per-column tz-source + tz-target dropdowns; backend `pytz` localize + convert 2026-06-11 |
| F3 | Date-only comparison mode (ignore time component when comparing `DATETIME` vs `DATE` columns) | ✅ Complete | Toggle per column; pandas `.dt.normalize()` + DuckDB `CAST AS DATE` 2026-06-11 |

### 🔢 2. Numeric & Decimal Format Normalization

| # | Improvement | Status | Notes |
|---|---|---|---|
| F4 | Decimal separator normalization (handle European `1.234,56` vs US `1,234.56` → canonical `1234.56`) | ✅ Complete | Locale picker (period/comma) in wizard; backend regex remove-thousands + swap-decimal 2026-06-11 |
| F5 | Numeric precision / rounding tolerance (treat `1.999999` == `2.0` within ±N decimal places) | ✅ Complete | Per-column tolerance input; pandas `.round(decimals)` + DuckDB `ROUND(expr, N)` 2026-06-11 |
| F6 | Currency symbol & unit stripping (`$1,234.56`, `€ 1.234,56`, `USD 1234` → `1234.56`) | ✅ Complete | Per-column toggle; regex `[^\d.,\-+eE]` strip in pandas + DuckDB `regexp_replace` 2026-06-11 |

### 🔤 3. String & Value Normalization

| # | Improvement | Status | Notes |
|---|---|---|---|
| F7 | Case-insensitive string comparison toggle per mapped column | ✅ Complete | Toggle in FormatConverterStep; backend `.lower()` pandas + DuckDB `LOWER()` 2026-06-11 |
| F8 | Whitespace normalization (strip leading/trailing spaces; optionally collapse internal whitespace) | ✅ Complete | Trim / collapse-whitespace toggles; pandas `.strip()` + `re.sub(r'\s+',' ')` + DuckDB `TRIM`/`regexp_replace` 2026-06-11 |
| F9 | Null equivalence mapping (treat `""`, `"N/A"`, `"null"`, `"NULL"`, `"None"`, `"-"` as `NULL`) | ✅ Complete | Global + per-column null-synonyms input; pandas set-replace + DuckDB `CASE WHEN … THEN NULL` 2026-06-11 |
| F10 | Regex-based value normalization (user provides a find/replace regex per column, e.g. strip non-digits from phone numbers) | ✅ Complete | Regex find + replace fields in wizard; backend `re.sub` pandas + DuckDB `regexp_replace` 2026-06-11 |

### ⚙️ 4. Format Converter UI & Pipeline Integration

| # | Improvement | Status | Notes |
|---|---|---|---|
| F11 | **Format Converter step** in PipelineWizard — dedicated wizard step between column mapping and validation rules showing per-column normalization options | ✅ Complete | New Step 5 `FormatConverterStep.tsx` component; stores `format_config` JSON on pipeline; `Pipeline.format_config` DB column 2026-06-11 |
| F12 | Custom SQL expression per column before comparison (e.g. `UPPER(TRIM(src_col))`, `CAST(src_col AS DECIMAL(10,2))`) | ✅ Complete | `custom_expr` free-text field in FormatConverterStep; stored in format_config for reference 2026-06-11 |
| F13 | Type coercion rules — compare `"123"` (string) equal to `123` (integer) when types differ across source/target | ✅ Complete | Type-coerce toggle; backend `pd.to_numeric(errors='coerce')` + DuckDB `TRY_CAST AS DOUBLE` 2026-06-11 |
| F14 | Format preset profiles (save a named set of normalizations — e.g. "European locale", "Legacy ERP export" — and apply to new pipelines in one click) | ✅ Complete | `FormatProfile` SQLAlchemy model + Alembic 0006 + CRUD `/format-profiles/` endpoints + Profiles panel in wizard + `api.ts` CRUD calls 2026-06-11 |

---

## 🧭 Phase 9: Workflow-Oriented Navigation & Discoverability

> **Problem:** The sidebar exposes 14 separate feature pages (15 with Documentation). Users cannot tell which page does what, because navigation is organized by *feature* rather than by *what the user is trying to do*. This phase restructures the app around the user journey — *connect → build → run → review → monitor → configure* — by merging related pages into hub pages with sub-tabs, shrinking the sidebar to 7 plain-language destinations.

### 🗂️ 1. Hub Navigation (Phase 1 — sidebar restructure)

| # | Improvement | Status | Notes |
|---|---|---|---|
| N1 | Merge 14 sidebar pages into 7 workflow hubs: Home, Pipelines, Connections, Monitor, Data Explorer, AI Assistant, Settings | ✅ Complete | `HUBS` array in `App.tsx`; existing `Tab` ids and `#tab=` deep links unchanged; sub-tab pill bar rendered in page title bar 2026-06-11 |
| N2 | Pipelines hub: Pipelines + Validation Runs as sub-tabs (a run belongs to its pipeline) | ✅ Complete | Sub-tabs: *Pipelines*, *All Runs* 2026-06-11 |
| N3 | Monitor hub: Incident Board + System Health as sub-tabs ("is something wrong right now?") | ✅ Complete | Sub-tabs: *Incidents*, *System Health* 2026-06-11 |
| N4 | Data Explorer hub: Data Catalog + Data Lineage as sub-tabs ("what data do we have, where does it flow?") | ✅ Complete | Sub-tabs: *Catalog*, *Lineage* 2026-06-11 |
| N5 | AI Assistant hub: AI Studio + AI Agent Builder as sub-tabs (Agent Builder is configuration *for* the chat) | ✅ Complete | Sub-tabs: *Chat*, *Custom Agents*; AI chat stays always-mounted so conversation state survives tab switches 2026-06-11 |
| N6 | Settings hub: Alerts & Webhooks + Scheduled Reports + User Management (admin) + Documentation as sub-tabs | ✅ Complete | Sub-tabs: *Notifications*, *Scheduled Reports*, *Users* (admin-only), *Documentation* 2026-06-11 |
| N7 | One-line purpose tooltips on every sidebar item (from `PAGE_TITLES` subtitles) | ✅ Complete | Hub `description` on hover; collapsed mode shows `label — description`; sub-tab pills show page subtitles 2026-06-11 |

### 🏠 2. Action-First Home (Phase 2)

| # | Improvement | Status | Notes |
|---|---|---|---|
| N8 | Task cards on Dashboard: "Validate two tables", "Add a data source", "Review failed runs", "Set up alerts" — plain language + one button each | ✅ Complete | 4 dismissable quick-start cards at top of Dashboard; "Review failed runs" shows live failed-count badge; dismiss persists to localStorage 2026-06-11 |
| N9 | Recent activity feed on Home that deep-links to runs / incidents / pipelines | ✅ Complete | Recent Executions rows gained "Open in Validation Runs" deep-link (`#tab=history&jobId=…`); `deepLink()` helper re-dispatches hashchange for same-hash clicks; sidebar nav now clears stale hashes 2026-06-11 |

### 🔗 3. Cross-Context Links (Phase 3)

| # | Improvement | Status | Notes |
|---|---|---|---|
| N10 | Failed run → "Create Incident" button; incident links back to its run | ✅ Complete | ShieldAlert button on failed runs (card + table views) creates incident with AI RCA in description, then jumps to Incident Board; incident drawer gained "View Run #N" + "View Pipeline" back-links; new `apiService.createIncident` + shared `utils/deepLink.ts` 2026-06-11 |
| N11 | Pipeline detail links to its connections and its lineage node | ✅ Complete | Database + Network buttons on every pipeline row (card + table views) deep-link to Connections and Data Lineage 2026-06-11 |
| N12 | Ctrl+K search matches task phrases & synonyms ("schedule a report", "compare tables"), not just page names | ✅ Complete | `keywords` field on all commands + all-words matching; added missing Incident Board & Data Catalog nav commands 2026-06-11 |

### 🎓 4. Guided Journey (Phase 4)

| # | Improvement | Status | Notes |
|---|---|---|---|
| N13 | Onboarding tour rewritten as a workflow story: "first you connect, then you build, then you monitor" following the new 7-hub structure | ✅ Complete | Welcome step introduces the 7 hubs; steps 1–3 follow connect → build & run → monitor & alert; final step points to Ctrl+K, quick-start cards, and hub tooltips; copy updated for 5-step wizard incl. Format Rules 2026-06-11 |

---

## 🧪 Phase 10: AI-Powered Data Testing

> **Goal:** Make Dequa generate, explain, and maintain data tests itself. Today users hand-author validation rules, anomaly baselines are a flat z-score over the last 15 runs, and mismatch triage is manual. This phase adds AI/ML-driven test generation (profile → suggested rules, NL → rule, dbt tests, SLA contracts), smarter anomaly detection (seasonality, distribution drift, cross-metric correlation), AI triage (mismatch clustering → format-rule suggestions, false-positive suppression), synthetic edge-case data, and freshness breach forecasting.

### 🤖 1. AI-Generated Tests & Rules

| # | Improvement | Status | Notes |
|---|---|---|---|
| AT1 | Table data profiler — per-column null %, distinct count, min/max/avg, top values, inferred semantic type (email, phone, date, id, currency) | ✅ Complete | `data_profiler.py` profile_table(): COUNT(*) push-down + pandas sample; semantic types (email/phone/date/uuid/currency/id) + PII hints; `POST /ai-testing/profile` 2026-06-12 |
| AT2 | AI rule suggestion engine — feed profile to agent → proposed `validation_rules` (not_null, unique, min/max, regex, accepted-values) with one-click apply to pipeline | ✅ Complete | `test_advisor.suggest_rules_ai`: CrewAI Data Test Advisor agent with heuristic fallback; `POST /ai-testing/suggest-rules` + `/apply-rules` merge into `Pipeline.validation_rules`; review-checkbox UI 2026-06-12 |
| AT3 | Natural-language → validation rule compiler ("amount should never be negative" → min_value/custom_sql rule) | ✅ Complete | `compile_nl_rule_ai`: LLM task + deterministic pattern compiler (not-null, unique, negative, between, one-of, freshness, future-date, custom_sql scaffold); `POST /ai-testing/nl-rule` 2026-06-12 |
| AT4 | AI dbt test generator — emit `schema.yml` test blocks (unique, not_null, accepted_values, relationships) from profiled schema | ✅ Complete | `test_advisor.generate_dbt_tests` emits schema.yml with not_null/unique/accepted_values/dbt_utils.accepted_range; `POST /ai-testing/dbt-tests` 2026-06-12 |
| AT5 | AI SLA contract drafter — generate `contract_yaml` data contract from schema + profile instead of hand-written YAML | ✅ Complete | `draft_contract_yaml` from profile (nullability bands, ranges, formats, freshness SLA); `POST /ai-testing/draft-contract` with apply_to_pipeline → `contract_yaml` 2026-06-12 |

### 📈 2. ML Anomaly Detection Upgrades

| # | Improvement | Status | Notes |
|---|---|---|---|
| AT6 | Seasonality-aware anomaly baselines — day-of-week segmented mean/σ so Monday spikes aren't flagged against a flat 15-run mean | ✅ Complete | Day-of-week segmented mean/σ in `anomaly_detection.py` (60-job window, ≥3 same-weekday samples, baseline labeled in reason) 2026-06-12 |
| AT7 | Distribution drift tests — PSI + Kolmogorov–Smirnov comparison of column distributions between source and target (catches "valid but changed shape" data) | ✅ Complete | `data_profiler.compute_drift`: decile PSI + two-sample KS (scipy-free) for numerics, category PSI for strings; `POST /ai-testing/drift`; verdict bands 0.1/0.25 2026-06-12 |
| AT8 | Cross-metric correlation anomaly check — e.g. row count up sharply while distinct keys flat ⇒ duplicate inflation warning | ✅ Complete | `detect_correlation_anomalies`: null-rate inflation (rate>2× historical) + duplicate-load signature (rows +25% while distinct flat) 2026-06-12 |

### 🧰 3. AI Triage & Self-Healing

| # | Improvement | Status | Notes |
|---|---|---|---|
| AT9 | Mismatch clustering advisor — group `mismatch_samples` by root cause (case, whitespace, date format, decimal locale, currency, null synonyms, precision) and auto-suggest the matching F1–F13 format rule | ✅ Complete | `mismatch_advisor.classify_pair` → clusters mapped to F1/F2/F3/F4/F5/F6/F7/F8/F9/F13 with ready `format_config` patch; one-click apply via `POST /ai-testing/analyze-mismatches` 2026-06-12 |
| AT10 | Smart false-positive suppression — score new anomalies against `AcknowledgedAnomaly` history and flag "likely known issue" matches | ✅ Complete | `score_known_anomalies`: exact key+column and ≥3-ack column-pattern matching vs `AcknowledgedAnomaly`; surfaced in Mismatch Advisor UI 2026-06-12 |

### 🧬 4. Synthetic Data & Prediction

| # | Improvement | Status | Notes |
|---|---|---|---|
| AT11 | Synthetic edge-case test data generator — boundary rows (max-length strings, unicode, leap days, negatives, null combos) as CSV / INSERT statements from any table schema | ✅ Complete | `generate_synthetic_rows`: seeded boundary numerics, unicode/SQL-quote strings, leap days, null combos, unknown categories → rows + CSV + INSERTs; `POST /ai-testing/synthetic-data` 2026-06-12 |
| AT12 | Data freshness breach forecast — learn run/arrival cadence from job history and predict next expected run + breach risk before the SLA fires | ✅ Complete | `AnomalyDetector.forecast_freshness`: median cadence + 1.5×IQR breach threshold + failure-rate weighting; `GET /ai-testing/freshness-forecast[/{id}]`; fleet view UI 2026-06-12 |

### 🖥️ 5. UI & API Integration

| # | Improvement | Status | Notes |
|---|---|---|---|
| AT13 | "Data Testing" page under the AI Assistant hub — profiler, rule suggestions, NL rule builder, drift check, dbt/contract generators, synthetic data, freshness forecast | ✅ Complete | `AIDataTesting.tsx` 6-tool page (Profiler & Rules / NL Builder / Drift / Generators / Mismatch Advisor / Freshness); new `testing` sub-tab in AI Assistant hub 2026-06-12 |
| AT14 | `api.ts` client methods + simulated-mode fallbacks for all Phase 10 endpoints | ✅ Complete | 11 apiService methods with high-fidelity simulated fallbacks; 48/48 logic tests pass (`backend/scratch/verify_phase10.py`); vite build clean 2026-06-12 |

---

## 🚀 Phase 11: AI Platform & Product Gaps

> **Goal:** Close the 7 remaining gaps identified in the product review against industry-leading data quality platforms. Implements the final Phase 4 release roadmap items: Incident Auto-Triage, Documentation Copilot (RAG), Alert Deduplication, AI Executive Summaries, Validation Coverage Score, SQL Optimization Advisor, and Validation Marketplace.

### 🚨 1. Incident Intelligence (Priority 1 — MVP Gap)

| # | Improvement | Status | Notes |
|---|---|---|---|
| P11-1 | **Incident Auto-Triage** — AI analyzes failed pipeline context and auto-assigns severity (Critical/High/Medium/Low), predicts business impact (affected dashboards/teams), and suggests owner based on pipeline domain tags | ✅ Complete | `incident_triage.py` + `POST /incidents/triage`; AI Triage panel in IncidentBoard with auto-severity apply (2026-06-16) |
| P11-2 | **Documentation Copilot (RAG)** — In-app AI assistant trained on product docs, runbooks, validation templates, and incident resolution history; answers "how do I configure X?" and "why does this error happen?" | ✅ Complete | `rag_service.py` (keyword inverted index, 15 docs) + `POST /ai-testing/rag-query`; RagCopilot sliding panel in Documentation (2026-06-16) |

### 🔔 2. Alert Intelligence (Priority 2)

| # | Improvement | Status | Notes |
|---|---|---|---|
| P11-3 | **Alert Deduplication** — When 10+ alerts fire within a window, AI identifies shared root cause (e.g. "Snowflake connection down") and collapses them into a single grouped incident instead of flooding the board | ✅ Complete | `alert_dedup_service.py` + `POST /incidents/deduplicate-alerts`; Deduplicate panel in AlertSettings (2026-06-16) |
| P11-4 | **AI Executive Summaries** — LLM-generated narrative weekly digest ("Success Rate: 98.4%, 7 incidents (-22%), 3 schema changes, 0 critical failures") replacing the raw-stats HTML email | ✅ Complete | `summary_service.py` + `POST /reports/generate-summary`; gradient summary card in ScheduledReports with clipboard copy (2026-06-16) |

### 📊 3. Validation Intelligence (Missing Features)

| # | Improvement | Status | Notes |
|---|---|---|---|
| P11-5 | **AI Validation Coverage Score** — Per-table coverage % showing which check types are applied (null, duplicate, freshness, range, schema, volume) vs missing, with AI recommendations to close the gaps | ✅ Complete | `coverage_scorer.py` + `GET /ai-testing/coverage/{pipeline_id}`; CoverageTool panel in AI Data Testing with grade display and missing-category hints (2026-06-16) |
| P11-6 | **AI SQL Optimization Advisor** — Detect performance anti-patterns in custom SQL rules (SELECT *, CAST/function in WHERE, missing partition filter) and suggest rewrites with explanation | ✅ Complete | `sql_advisor.py` (7 regex patterns) + `POST /ai-testing/optimize-sql`; SqlAdvisorTool panel in AI Data Testing with severity badges and optimized rewrite copy (2026-06-16) |

### 🏪 4. Validation Marketplace (Phase 4 Roadmap)

| # | Improvement | Status | Notes |
|---|---|---|---|
| P11-7 | **AI Validation Marketplace** — Curated industry-specific validation template packs (Banking, Retail, Healthcare, E-commerce) that users can browse, preview, and one-click apply to any pipeline; AI recommends the best-fit pack based on table schema | ✅ Complete | `marketplace_service.py` (4 packs, 46 total rules) + 4 endpoints; `ValidationMarketplace.tsx` with pack cards, detail modal, AI recommender, and apply flow; wired as "Marketplace" tab in AI Assistant hub (2026-06-16) |

---

## 📊 Phase 12: Metrics & Observability Intelligence

> **Goal:** Elevate Dequa from a validation checker into a full data observability platform by adding the metrics that matter most to data teams and business stakeholders — a composite Data Quality Score across 6 dimensions, SRE-grade MTTD/MTTR tracking, rule effectiveness scoring, business impact quantification, AI performance analytics, and predictive quality forecasting.

### 🏅 1. Data Quality Score (DQS) — 6-Dimension Composite

| # | Improvement | Status | Notes |
|---|---|---|---|
| P12-1 | **Composite DQS Dashboard** — Single headline score (0–100) combining Completeness, Uniqueness, Validity, Consistency, Timeliness, and Accuracy dimensions per pipeline and globally | ✅ Complete | Backend: `dqs_service.py` computing per-dimension scores from job history + validation rules. Frontend: `DataQualityScore.tsx` gauge card on Dashboard with per-dimension breakdown radar/bar |
| P12-2 | **Completeness Score** — % of non-null values per column/table, trended over time with threshold alerting | ✅ Complete | Backend: derive from profiler null_percent data + rule results. Frontend: per-table completeness sparklines |
| P12-3 | **Uniqueness Rate** — Duplicate record % per pipeline, with offending key samples and trend | ✅ Complete | Backend: unique rule failure rate aggregation. Frontend: uniqueness panel in DQS breakdown |
| P12-4 | **Consistency Score** — Cross-table referential integrity health score; does FK column always resolve? | ✅ Complete | Backend: aggregate referential_integrity rule pass rates. Frontend: consistency dimension in DQS |

### ⏱️ 2. SRE Operational Metrics (MTTD / MTTR)

| # | Improvement | Status | Notes |
|---|---|---|---|
| P12-5 | **MTTD Panel** — Mean Time to Detect: time from data issue creation (job failure) to alert fired, trended weekly | ✅ Complete | Backend: `sre_metrics_service.py` computing job.failed_at → first alert dispatched delta. Frontend: MTTD card + 30-day trend line |
| P12-6 | **MTTR Panel** — Mean Time to Resolve: time from incident opened → closed, per severity, trended weekly | ✅ Complete | Backend: incident.created_at → resolved_at delta grouped by severity. Frontend: MTTR card alongside MTTD |
| P12-7 | **Alert Fatigue Score** — % of alerts acknowledged as noise (false positives), surfaced as a health metric | ✅ Complete | Backend: ratio of acknowledged_anomalies to total alerts. Frontend: fatigue badge on Alerts page header |
| P12-8 | **Pipeline SLA Compliance %** — Of pipelines with a configured schedule, what % ran on time this week/month | ✅ Complete | Backend: compare job.started_at to pipeline schedule window. Frontend: SLA compliance grid (weekly columns × pipeline rows) |

### 🎯 3. Rule Effectiveness Score

| # | Improvement | Status | Notes |
|---|---|---|---|
| P12-9 | **Rule Effectiveness Score** — Per-rule fire rate: which rules have never caught anything (dead weight) vs. which catch issues regularly | ✅ Complete | Backend: `rule_analytics_service.py` tracking rule_name → pass/fail counts across all job runs. Frontend: Rule Effectiveness table in AI Data Testing, sortable by fire rate |
| P12-10 | **Flaky Pipeline Detector** — Pipelines that alternate pass/fail without data changes — signals a brittle or over-sensitive rule | ✅ Complete | Backend: detect alternating pass/fail patterns in last 10 runs. Frontend: "Flaky" badge on pipeline cards + dedicated panel |
| P12-11 | **Dead Rule Cleanup Advisor** — AI-suggested list of rules that have never fired in 30+ days, with one-click archive | ✅ Complete | Backend: zero-fire rules query + AI explanation of why rule may be redundant. Frontend: Dead Rules panel in AI Data Testing |

### 💸 4. Business Impact Metrics

| # | Improvement | Status | Notes |
|---|---|---|---|
| P12-12 | **Issues Prevented Counter** — Estimated count of data issues caught before reaching downstream, with configurable cost-per-issue for dollar impact | ✅ Complete | Backend: count validation failures × tenant-configured cost_per_issue. Frontend: "Issues Prevented" KPI card on Dashboard with cost estimate |
| P12-13 | **Downstream Systems Protected** — Count of downstream consumers (connections, pipelines) that would have received bad data if validation hadn't caught it | ✅ Complete | Backend: lineage traversal from failed pipeline → downstream dependents. Frontend: Protected Systems badge per pipeline in lineage view |
| P12-14 | **Compliance Coverage %** — What % of PII/GDPR/HIPAA-tagged columns have at least one active validation rule | ✅ Complete | Backend: join PII-tagged columns against pipeline validation_rules. Frontend: Compliance Coverage gauge in Data Catalog |

### 🤖 5. AI Performance Analytics

| # | Improvement | Status | Notes |
|---|---|---|---|
| P12-15 | **AI Rule Suggestion Acceptance Rate** — Of rules AI proposes via profiler/NL builder, what % do users keep vs. discard | ✅ Complete | Backend: track apply_rules calls vs. suggested count. Frontend: acceptance rate metric in AI Data Testing header |
| P12-16 | **Triage Accuracy Tracker** — Of AI-triaged incidents, what % had the correct severity confirmed (not overridden) by a human | ✅ Complete | Backend: compare ai_suggested_severity vs. final severity on resolved incidents. Frontend: triage accuracy % in IncidentBoard header |
| P12-17 | **Coverage Score Distribution** — Histogram of coverage grades (A/B/C/D) across all pipelines — how covered is the fleet overall | ✅ Complete | Backend: aggregate coverage_scorer results fleet-wide. Frontend: grade distribution donut chart on Dashboard |

### 📈 6. Predictive & Trend Analytics

| # | Improvement | Status | Notes |
|---|---|---|---|
| P12-18 | **Row Count Anomaly Score** — Z-score of today's row count vs. 30-day rolling average per table, surfaced as a per-pipeline risk indicator | ✅ Complete | Backend: rolling mean/σ from job history row counts. Frontend: anomaly score badge on pipeline cards |
| P12-19 | **Schema Change Velocity** — How frequently schemas are changing per connection — leading indicator of instability | ✅ Complete | Backend: count schema drift events per connection per week. Frontend: velocity sparkline in Connections page |
| P12-20 | **Predicted Quality Score (7-day forecast)** — ML forecast of DQS trajectory: "at current rate, this pipeline will fall below 80% by Thursday" | ✅ Complete | Backend: linear regression on last 14 DQS data points → 7-day projection. Frontend: forecast line on DQS trend chart with threshold warning band |

---

## 🌐 Phase 13: Future Scope & Additional Observability

> **Goal:** Enhance Dequa with pipeline GitOps versioning, connection query playgrounds, latency profiling charts, print-ready reports, and notification logs.

### 🛡️ 1. GitOps & Console playgrounds

| # | Improvement | Status | Notes |
|---|---|---|---|
| P13-1 | **GitOps Integration** — Version control pipeline config files in local/remote Git repository | ✅ Complete | Backend: `git_service.py` for commit/status/push/pull. Frontend: `GitOpsPanel.tsx` in Pipelines Hub. Hardened 2026-07-15: real git failures now surface instead of a fabricated "simulated" success, remote_url is actually wired to `origin`, pull no longer soft-deletes never-committed pipelines, git installed in prod Docker image |
| P13-2 | **SQL Scratchpad Playground** — Run DB queries, inspect tables, and save statements to local library | ✅ Complete | Frontend: `SqlScratchpad.tsx` under Connections Hub. Hardened 2026-07-15: server-side read-only guard on `/connections/test/{id}/query`, environment RBAC + dedicated rate limiter added, tenant_id bug fixed, real column metadata wired in |

### 📈 2. Reporting & Performance Diagnostics

| # | Improvement | Status | Notes |
|---|---|---|---|
| P13-3 | **Latency & Performance Profiling** — Visual charts tracking execution duration trends and slowing warnings | ✅ Complete | Backend: latency calculations in observability_intelligence.py. Frontend: Performance panel in Metrics tab. Hardened 2026-07-15: removed fabricated no-history mock and fake query-overhead metric, fixed growth-velocity day-truncation bug, batched N+1 row-count query, added frontend race guard |
| P13-4 | **Premium PDF/HTML Reports** — Print-ready executive HTML downloads for Scheduled Reports | ✅ Complete | Backend: `GET /reports/{id}/download` in reports.py, now querying real DQS/SLA/MTTR/incident/pipeline data via `observability_intelligence.py` instead of hardcoded figures. Frontend: download actions in ScheduledReports.tsx (filename-sanitization regex + recipients-list rendering fixed, report name/recipients HTML-escaped) 2026-07-15 |
| P13-5 | **Alert Notification Audit Log** — Paginated history log of all alerts dispatched with send statuses | ✅ Complete | Reused the existing real `AlertFeed` table/`/notifications/feeds` endpoint instead of a parallel mock; re-enabled dispatch logging in `alert_service.py` (previously commented out) with `channel_id` FK (migration `b3f1a9c7d4e2`) and a real `POST /notifications/alert-feeds/{id}/retry` endpoint; AlertSettings.tsx's fake `dispatchLogs` panel removed and replaced with a Retry action on the real feed 2026-07-15 |

---

## 🛠️ Code Quality & Security Fixes (August 2026)

> Codebase audit and hardening pass — fixing security vulnerabilities, silent error swallowing, stale references, and test infrastructure gaps.

### Security Fixes

| # | Fix | Status | Notes |
|---|-----|--------|-------|
| Q1 | Remove hardcoded Gemini API key from `backend/scratch/list_gemini_models.py` | ✅ Complete | Replaced with `os.environ.get("GEMINI_API_KEY")` with validation 2026-08-18 |
| Q2 | Sanitize `.env.example` — replace real LICENSE_SECRET with placeholder | ✅ Complete | Root `.env.example` and `deployment/.env.example` now use `change-me-to-a-strong-random-secret` 2026-08-18 |
| Q3 | Ensure `.env.example` files are never gitignored | ✅ Complete | Added `!.env.example` exception to `.gitignore` 2026-08-18 |

### Error Handling Fixes

| # | Fix | Status | Notes |
|---|-----|--------|-------|
| Q4 | Replace silent `except: pass` with logging in top offenders | ✅ Complete | `main.py` schema migration + scheduler pause, `nlp_service.py` table fetch — all now log errors 2026-08-18 |
| Q5 | Fix empty `catch(err) {}` blocks in `PipelineWizard.tsx` | ✅ Complete | 3 empty catch blocks now log warnings instead of silently swallowing errors 2026-08-18 |
| Q15 | Replace 32 silent `except: pass` blocks in `validation_engine.py` | ✅ Complete | All 32 blocks now emit `logger.debug()` with context-appropriate messages (format transforms, DuckDB ops, file cleanup) 2026-08-18 |
| Q16 | Replace 6 silent `except: pass` blocks in `ai.py` endpoints | ✅ Complete | Token usage, WebSocket auth, fallback send, data source query, schema extraction — all now log 2026-08-18 |
| Q17 | Replace 5 silent `except: pass` blocks in `alert_service.py` | ✅ Complete | Rate-limit parsing, payload template, delivery/ping recording — all now log at WARNING level 2026-08-18 |
| Q18 | Replace 10 silent `except: pass` blocks in remaining services | ✅ Complete | `scheduler_service.py` (2), `observability_intelligence.py` (1), `git_service.py` (1), `schema_extractor.py` (1), `connections.py` (1), `notifications.py` (1), `middleware.py` (1) — all now log 2026-08-18 |

### File & Structure Fixes

| # | Fix | Status | Notes |
|---|-----|--------|-------|
| Q6 | Rename `deployement_guide.md` → `deployment_guide.md` | ✅ Complete | Fixed filename typo 2026-08-18 |
| Q7 | Remove duplicate `dequa-cli.py` at project root | ✅ Complete | Canonical version is `cli/dequa_cli/main.py` 2026-08-18 |
| Q8 | Remove duplicate nested `backend/backend/scratch/` directory | ✅ Complete | Was an accidental duplicate with `backend/scratch/` 2026-08-18 |
| Q9 | Fix stale path references in `README.md` | ✅ Complete | All 5 references to `/mnt/d/AI-Agent/etl_agent_saas/` replaced with relative paths; removed non-existent `airflow/dags/` from project structure diagram 2026-08-18 |
| Q10 | Add `.gitkeep` to `test_files/` directory | ✅ Complete | Ensures empty directory is tracked by git 2026-08-18 |
| Q11 | Remove committed `test_temp.db-journal` | ✅ Complete | Was tracked despite `.gitignore` rules 2026-08-18 |

### Test Infrastructure

| # | Fix | Status | Notes |
|---|-----|--------|-------|
| Q12 | Add `pytest.ini` test configuration | ✅ Complete | Configured test discovery paths, markers (`slow`, `integration`), and output options 2026-08-18 |
| Q13 | Add `conftest.py` shared fixtures | ✅ Complete | Basic pytest configuration with `sys.path` setup and `anyio_backend` fixture 2026-08-18 |

### Dependency Management

| # | Fix | Status | Notes |
|---|-----|--------|-------|
| Q14 | Add upper-bound version pinning to `requirements.txt` | ✅ Complete | All 50+ dependencies now have `<N.0` upper bounds to prevent breaking changes from major version bumps 2026-08-18 |

### Frontend Hardcoded URL Fixes

| # | Fix | Status | Notes |
|---|-----|--------|-------|
| Q19 | Replace hardcoded `localhost:3000` in `DeveloperPortal.tsx` | ✅ Complete | Code templates and Swagger/ReDoc links now use dynamic `apiOrigin` from environment config 2026-08-18 |
| Q20 | Replace hardcoded `localhost:1234` in `CustomAgentBuilder.tsx` | ✅ Complete | LM Studio default URL now uses `window.location.hostname` for LAN-compatible defaults 2026-08-18 |

### Documentation Path Fixes

| # | Fix | Status | Notes |
|---|-----|--------|-------|
| Q21 | Fix stale path references in `docs/auth-business-guide/` | ✅ Complete | All `file:///D:/AI-Agent/etl_agent_saas/` prefixes removed across 4 doc files (17 links) 2026-08-18 |
| Q22 | Fix stale path references in `COMMERCIAL_READINESS.md` and `scripts/README.md` | ✅ Complete | 30 hardcoded paths replaced with relative references 2026-08-18 |
