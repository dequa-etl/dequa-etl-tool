# Dequa Platform — Complete Layout & Surface Inventory (`layout_inventory.md`)

*Audited by: Principal UX Architect, Enterprise SaaS Designer, Design System Lead, Senior Frontend Architect, Accessibility Expert, Quality Assurance Lead*  
*Standard Benchmarks: Datadog, Linear, Stripe Dashboard, Snowflake, MongoDB Atlas, Grafana Cloud*

---

## 1. Hubs, Navigation & Core Tabs (52 Screen Targets + Standalone Routes)

| Hub ID | Hub Name | Tab ID | Tab Display Label | Primary Surface Category | Layout Type |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `home` | **Home** | `dashboard` | Overview | Dashboard / KPI Grid | Responsive 4-col KPI, Line Charts, Activity Table |
| `home` | **Home** | `adoption-analytics`| Product Adoption | Analytics Dashboard | Dual-pane charts, telemetry tables, funnel metrics |
| `home` | **Home** | `reports` | Scheduled Reports | Settings / Report Grid | Data table, cron trigger modal, email preview |
| `quality` | **Quality Studio** | `copilot-studio` | Pipeline Copilot | Full-Screen IDE | Split code editor, DAG visualization, live chat |
| `quality` | **Quality Studio** | `pipelines` | Validation Pipelines | Catalog / Workflow | Pipeline card grid, status filters, wizard modal |
| `quality` | **Quality Studio** | `self-healing` | Autonomous Self-Healing | Remediation Workbench | Code diff viewer, SQL patch preview, dry-run modal |
| `quality` | **Quality Studio** | `visual-canvas` | Interactive DAG Canvas | Interactive Visual Canvas| Full-viewport graph editor, node drawer, mini-map |
| `quality` | **Quality Studio** | `data-diff` | Tabular Data Diff | Data Comparison Grid | Side-by-side cell comparison, mutation summary |
| `quality` | **Quality Studio** | `cicd-gate` | CI/CD Quality Gate | DevOps / Pipeline Gate | 4-col KPI grid, gate run log table, PR simulator |
| `quality` | **Quality Studio** | `history` | Validation History | Historical Log Table | Filterable execution log table, status badges |
| `quality` | **Quality Studio** | `gitops` | Git Versioning | DevOps Settings | Git sync state, commit diff cards, webhook logs |
| `observability` | **Observability** | `incidents` | Incident Board | Triage Kanban / List | Severity swimlanes, incident detail drawer |
| `observability` | **Observability** | `metrics` | Observability Intel | Time-Series Metrics | High-density charts, DQS trend, SLA gauges |
| `observability` | **Observability** | `tenant-health` | Tenant Health | Multi-Tenant Scorecard | 4-col KPI grid, service status matrix, uptime graph |
| `observability` | **Observability** | `anomaly-rca` | Multi-Dim Anomaly RCA | Diagnostics Studio | Correlation heatmaps, dimensional scatter, RCA tree |
| `observability` | **Observability** | `data-sla` | Data SLA Scorecard | SLA Governance | 4-col KPI grid, agreement table, target modal |
| `observability` | **Observability** | `finops` | FinOps Cost Manager | Cost Analytics | Compute credit burndown, query cost breakdown |
| `observability` | **Observability** | `trends` | Trend Validation | Statistical Monitoring | Rolling average charts, anomaly spike threshold cards |
| `observability` | **Observability** | `health` | System Health | Infrastructure Monitor | Node health cards, CPU/Memory telemetry gauges |
| `observability` | **Observability** | `bi-validation` | BI & Viz Validation | Dashboard Reconciliation | Metric diff cards, PowerBI/Tableau baselines |
| `intelligence` | **Data Intelligence** | `catalog` | Global Data Catalog | Data Glossary / Search | Faceted search, schema browser, data preview table |
| `intelligence` | **Data Intelligence** | `data-mesh` | Data Mesh Governance | Domain Architecture | Domain ownership cards, contract status pills |
| `intelligence` | **Data Intelligence** | `pii-governance` | PII Governance Studio | Security & Compliance | PII scan summary, column masking rule table |
| `intelligence` | **Data Intelligence** | `lineage` | Table Lineage | Provenance DAG Canvas | Interactive lineage DAG, upstream/downstream filters |
| `intelligence` | **Data Intelligence** | `column-lineage` | Column Lineage | Impact / Blast Radius | Column dependency graph, blast radius scorecards |
| `intelligence` | **Data Intelligence** | `schema-registry` | Schema Registry | Technical Schema Catalog| Version history table, Avro/JSON diff viewer |
| `intelligence` | **Data Intelligence** | `data-contracts` | Data Contracts | Legal & Tech Agreements | Contract YAML editor, SLA threshold badges |
| `platform` | **Data Platform** | `connections` | Data Connections | Infrastructure Connector| Connection card grid, test connection modal |
| `platform` | **Data Platform** | `query-federation` | Virtual Warehouse | SQL Query Workbench | Multi-tab SQL editor, DuckDB engine, query results |
| `platform` | **Data Platform** | `scratchpad` | SQL Studio Pushdown | Direct Query Console | Direct DB query runner, schema tree, export table |
| `platform` | **Data Platform** | `cdc` | Change Data Capture | Streaming Connector | Debezium connector list, throughput charts |
| `platform` | **Data Platform** | `streaming` | Streaming & DLQ | Real-time Queue Manager | Kafka lag meters, DLQ poison pill re-drive table |
| `platform` | **Data Platform** | `orchestration` | Workflow Orchestration| Pipeline Scheduler | Airflow-style DAG scheduler, cron trigger cards |
| `platform` | **Data Platform** | `lakehouse` | Lakehouse Inspector | Storage Metadata | Iceberg/Delta snapshot history, compaction stats |
| `platform` | **Data Platform** | `reverse-etl` | Reverse ETL | Data Activation | Sync schedules, destination cards, sync logs |
| `ai` | **AI Engineering** | `agents` | Custom Agents Studio | Agent Orchestration | Agent persona cards, tool configuration drawer |
| `ai` | **AI Engineering** | `model-eval` | Model Validation | LLM Benchmarking | Benchmark comparison matrix, hallucination radar |
| `ai` | **AI Engineering** | `vector-rag` | Vector & RAG Inspector | Semantic Embedding Audit| Embedding drift scatter plot, chunk viewer |
| `ai` | **AI Engineering** | `synthetic-data` | Synthetic Data Studio | Data Synthesis & Chaos | Distribution curves, mock generator config form |
| `ai` | **AI Engineering** | `testing` | AI Data Testing | Profiling & Auto-Rules | Table profiler metrics, rule suggestion drawer |
| `ai` | **AI Engineering** | `playground` | Prompt Lab & Testbed | Prompt Engineering IDE | Multi-model chat console, context variables drawer |
| `ai` | **AI Engineering** | `marketplace` | Validation Marketplace | Pack Catalog | Rule pack cards, one-click install modal |
| `settings` | **Settings** | `docs` | Documentation | Knowledge Portal | Markdown reader, API reference, interactive search |
| `settings` | **Settings** | `audit-logs` | Enterprise Audit Logs | Compliance Log Table | Filterable tamper-evident log table, log modal |
| `settings` | **Settings** | `access-control` | Enterprise ABAC | Security Management | Role-attribute matrix, column masking rule editor |
| `settings` | **Settings** | `management` | User Management | Team Administration | User list table, invite modal, role assignment |
| `settings` | **Settings** | `alerts` | Alerts & Notifications | Channel Configuration | Webhook list, Slack/Teams connector cards |
| `settings` | **Settings** | `llm-config` | AI Provider Settings | Provider Keys & Models | API key forms, model quota cards, latency stats |
| `settings` | **Settings** | `ticket-integrations`| Ticketing Integrations | Jira / ServiceNow Sync | Jira project selector, two-way sync configuration |
| `settings` | **Settings** | `developer` | Developer Portal | API & SDK Keys | JWT token generator, SDK code snippet tabs |
| `settings` | **Settings** | `license` | License Management | License & Entitlements | License key form, tier limits, seat consumption |
| `settings` | **Settings** | `billing` | SaaS Billing | Stripe Subscription Hub | Plan tier comparison, invoice history table |
| *standalone* | *Public* | `/` | Commercial Landing Page | Marketing / Landing Page | Feature hero, architecture diagrams, interactive ROI calculator |
| *standalone* | *Public* | `/status` | Public Status Page | Status Dashboard | Uptime percentages, incident history, component status |
| *standalone* | *Public* | `/docs` | Standalone Docs Portal | Documentation Viewer | Full-screen interactive docs and API specification |
| *standalone* | *Public* | `/share/chat/:id` | Shared AI Chat Session | Read-Only Session Viewer | Rendered conversation log, code snippets, prompt context |

---

## 2. Modals, Drawers & Overlay Surfaces

| Surface Name | Trigger Mechanism | Visual Style & Elevation | Dismiss Actions | Primary Content |
| :--- | :--- | :--- | :--- | :--- |
| **OmniPresentAIDrawer** | Header button `[ ✨ AI Copilot ⌘J ]` or hotkey `⌘J` / `Ctrl+J` | Right slide-over, `w-[420px] max-w-full`, backdrop blur | `Esc`, click outside, `X` button | Context-aware AI suggestions, prompt box, live action execution |
| **PilotFeedbackDrawer** | Floating widget bottom-right or trigger | Right slide-over, `w-96`, backdrop blur | `Esc`, click outside, close button | Rating stars, feature feedback form, telemetry logs |
| **AIDiagnosticsDrawer** | Validation error row CTA | Right slide-over, `w-[540px]`, dark border | `Esc`, close button | Root Cause Analysis breakdown, SQL repair script |
| **StandardModal** | Standardized UI component (`components/ui`) | Center modal, `max-w-2xl`, rounded-2xl, backdrop-blur-sm | `Esc`, backdrop click, `X` button, Cancel button | Form inputs, confirmation prompts, JSON inspectors |
| **StandardDrawer** | Standardized UI component (`components/ui`) | Right slide-over, `w-[480px]`, rounded-l-2xl, backdrop blur | `Esc`, backdrop click, `X` button | Detailed row inspection, metadata editors, audit viewers |
| **ManageEnvironmentsModal**| Header environment selector dropdown | Center modal, rounded-2xl, dark border | `Esc`, backdrop click, Close button | Production, Staging, Local environment switcher & config |
| **OnboardingWizard** | First login / Help menu trigger | Multi-step interactive modal | Finish button, skip button | Guided 4-step setup for data sources and initial rules |
| **LoginModal** | Unauthenticated state / Demo exit | Center modal with dual OAuth / JWT form | Form submit, cancel button | Username/password, remember me, enterprise SSO |
| **ChangelogModal** | Top header Help menu -> What's New | Center modal, `max-w-2xl`, glassmorphic | `Esc`, backdrop click, close button | Release version history, change bullet points |
| **ConfirmModal** | Destructive actions (signout, delete) | Center dialog, `max-w-md`, alert styles | Cancel button, confirm action | Title, prompt message, danger/warning action buttons |
| **GlobalSearch** | Omnibar trigger or `Ctrl+K` / `⌘K` | Floating command palette, `max-w-xl` | `Esc`, backdrop click, item click | Search tabs, actions, pipelines, tables |
| **TabularDataDiffModal** | Deep link / diff inspection row | Large modal or full-screen overlay | Close button, `Esc` | Cell-by-cell delta inspection |
| **GuidedDemoTour** | Header Guided Tour CTA | Spotlight overlay with step tooltips | Next, Previous, Skip tour | Guided visual highlighting of primary UI hubs |

---

## 3. Dashboards Inventory

| Dashboard Name | Location | Primary Visual Elements | Breakpoint Adaptations |
| :--- | :--- | :--- | :--- |
| **Executive Data Trust Center** | Top of `dashboard` tab | 4 KPI Cards (DQS, Assertions Passed, Drift Alerts, SLAs), Pass Rate Gauge, Lineage Status | 1 col on mobile, 2 col on tablet, 4 col on desktop/ultrawide |
| **Reconciliation Dashboard** | `dashboard` tab | Recent Pipeline Runs Table, Execution Trends, Active Connection Health | Horizontally scrollable tables, responsive metric cards |
| **Observability Intelligence** | `metrics` tab | Global DQS Gauge, MTTR Time-Series, Failure Burst Heatmap, SLA Thresholds | Multi-grid responsive layout, collapsible panels |
| **Product Adoption & CS** | `adoption-analytics` tab | Daily Active Users, Feature Retention Funnels, Telemetry Session Graph | Dual-pane charts, telemetry tables |
| **Tenant Health Scorecard** | `tenant-health` tab | CPU/Memory utilization, DB Connection pool, Redis memory, Service status | 4-col KPI cards, tabular system grid |
| **FinOps Cost Optimizer** | `finops` tab | Credit burndown chart, Query cost distribution, AI recommendations | Burndown area charts, tabular cost breakdown |
| **Data SLA Scorecard** | `data-sla` tab | SLA compliance percentage, Freshness lag gauges, Downtime minutes | Metric summary grid, agreement table |

---

## 4. Tables Inventory

| Table Target | Tab Location | Columns | Responsive Handling |
| :--- | :--- | :--- | :--- |
| **Validation History** | `history` | ID, Pipeline, Source, Target, Status, Mismatches, Duration, Timestamp, Actions | `.table-wrapper` with `overflow-x-auto`, sticky status badge, right-aligned actions |
| **Pipelines Catalog** | `pipelines` | Name, Schedule, Sources, Target, Rules Count, Last Run, Health, Actions | Responsive card/table hybrid with badge indicators |
| **Data Connections** | `connections` | Name, Type, Host/Path, Status, Latency, Tested At, Actions | Responsive grid with connection cards and tabular detail view |
| **Incident Triage Board** | `incidents` | Severity, Title, Pipeline, Root Cause, Status, Assignee, Created, Actions | Kanban column cards or compact table with priority color accents |
| **Data Catalog** | `catalog` | Table Name, Schema, Database, Row Count, Quality Score, PII Tags, Actions | Searchable table with faceted filtering and column sorting |
| **Schema Registry** | `schema-registry` | Subject, Version, Format (Avro/JSON), Compatibility, Updated At, Actions | Version comparison table with inline schema preview |
| **Data Contracts** | `data-contracts` | Contract Name, Domain, Producer, Consumer, Status, SLA Target, Actions | Status-badged table with YAML drawer view |
| **Streaming & DLQ** | `streaming` | Topic, Partition, Error Message, Payload Sample, Retries, Timestamp, Actions | Re-drive action buttons, expandable JSON payload rows |
| **CDC Connectors** | `cdc` | Connector Name, Database, Plugin, State, Records Replicated, Lag, Actions | Throughput indicators, start/pause controls |
| **Lakehouse Tables** | `lakehouse` | Table, Format (Iceberg/Delta), Snapshot ID, Manifest Count, Size, Actions | Snapshot log table with time-travel query launcher |
| **User Management** | `management` | Full Name, Email, Role, Status, 2FA Enabled, Last Active, Actions | Role dropdown, invite button, edit actions |
| **Enterprise Audit Logs** | `audit-logs` | Timestamp, Actor, Action, Resource, IP Address, Outcome | Monospace audit logs with tamper-evident hash indicators |
| **Scheduled Reports** | `reports` | Report Name, Cadence, Recipients, Format, Last Sent, Next Run, Actions | Cron scheduler pills, test send triggers |
| **ABAC Security Policies**| `access-control` | Policy Name, Subject Role, Resource Pattern, Row Filter, Column Mask, Status | Matrix table with toggle switches |
| **Ticketing Integrations**| `ticket-integrations`| Service (Jira/ServiceNow), Project Key, Sync Status, Open Tickets, Actions | Configuration table with test ping triggers |
| **Billing Invoices** | `billing` | Invoice ID, Date, Amount, Status, PDF Download | Stripe-compliant invoice history table |

---

## 5. Charts & Visualizations Inventory

| Chart Type | Location | Technology | Theming & Dark Mode Behavior |
| :--- | :--- | :--- | :--- |
| **DQS Trend Line Chart** | `dashboard`, `metrics` | SVG / Canvas | Smooth curves, semi-transparent gradient fill, high-contrast axis `#64748b`, dark mode gridlines `rgba(255,255,255,0.06)` |
| **Pass/Fail Bar Chart** | `history`, `cicd-gate` | CSS Bar / SVG | Emerald `#22c55e` (Pass), Rose `#ef4444` (Fail), Amber `#f59e0b` (Warn) |
| **Anomaly Correlation Heatmap**| `anomaly-rca` | CSS Grid / SVG | Multi-dimensional matrix with gradient color intensity |
| **Embedding Drift Scatter Plot**| `vector-rag` | SVG Canvas | Dimensional reduction dots with hover tooltips and cluster centroid circles |
| **Model Benchmark Radar** | `model-eval` | Polar SVG | Multi-axis radar comparing Accuracy, Latency, Token Cost, Hallucination resistance |
| **FinOps Burndown Area Chart** | `finops` | SVG Area | Gradient fill showing credit consumption vs budget forecast |
| **BI vs Warehouse Baseline Diff**| `bi-validation` | Dual Line Chart | Side-by-side series comparisons highlighting variance spikes |
| **Kafka Topic Lag Gauge** | `streaming` | Radial Progress Gauge | Green-to-red radial fill indicating consumer lag thresholds |
| **Data Lineage DAG** | `lineage`, `column-lineage`| Interactive SVG DAG | Drag-and-drop nodes, curved bezier connectors, zoom/pan controls, dark/light node surfaces |

---

## 6. KPI & Metrics Cards Inventory

| Component / Card Name | Location | Primary Metrics Displayed | Layout Sizing |
| :--- | :--- | :--- | :--- |
| **StandardMetricsCard** | Reusable (`components/ui`) | Title, Value, Delta (+/- %), Subtitle, Icon, Trend Indicator | `StandardMetricsCard` flex container, `rounded-xl`, `border` |
| **StandardKPIGrid** | Reusable (`components/ui`) | 4-card or 3-card responsive grid | `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4` |
| **Executive Trust Scorecards**| `dashboard` | Data Quality Score (99.4%), Tests Passed (42/45), Active Drift (2), SLA Uptime (99.98%) | Responsive 4-card grid with sparkline trends |
| **Observability SRE Cards** | `metrics` | Mean Time to Detect (MTTD), Mean Time to Resolve (MTTR), Data Downtime, Silent Drift Rate | High-density enterprise metric tiles |
| **Tenant Health Scorecards**| `tenant-health` | API Latency (14ms), DB Connections (18/100), Memory (412MB), Queue Lag (0) | System vitals cards with status dot indicators |
| **Data SLA Cards** | `data-sla` | Freshness SLA (99.2%), Schema Stability (100%), Downtime (4m), Penalties ($0) | SLA governance metric cards |
| **FinOps Spend Cards** | `finops` | MTD Spend ($1,240), Forecast ($2,100), Compute Credits, Cost Anomaly Count | Cost tracking metric tiles |

---

## 7. Responsive Layout Breakpoints

| Viewport Profile | Width × Height | Sidebar State | Layout Adaptation Requirements |
| :--- | :--- | :--- | :--- |
| **Mobile** | 390 × 844 | Hidden (Drawer overlay) | Single-column KPI cards (`grid-cols-1`), horizontally scrollable tables, full-width drawers and modals |
| **Small Laptop** | 1366 × 768 | Expanded or Collapsed | 2-to-4 column KPI cards, compact table headers, no vertical clipping of modal footers |
| **Standard Laptop** | 1440 × 900 | Expanded / Collapsed | Standard 4-column KPI cards, full navigation bar, spacious dashboard viewports |
| **Desktop (FHD)** | 1920 × 1080 | Expanded / Collapsed | Optimum layout, 4-column KPI cards, wide lineage DAGs, zero horizontal scroll |
| **Ultrawide** | 3440 × 1440 | Expanded / Collapsed | Centered content constraint (`max-w-7xl` or fluid container), no stretched empty areas |
| **4K Monitor** | 3840 × 2160 | Expanded / Collapsed | Crisp typography, proportional spacing, clean card grids without dead space |

---

## 8. Theme State Spectrum

- **Light Mode (`data-theme="light"`):** Clean slate-50/100 surfaces, slate-900 high-contrast typography, crisp border-slate-200 dividers, emerald/rose/amber/indigo tinted badges.
- **Dark Mode (`data-theme="dark"` / `class="dark"`):** Deep slate-900/950 surfaces, slate-100 high-contrast typography, border-slate-800 dividers, glowing glassmorphic card borders, dark-adapted syntax and chart themes.
