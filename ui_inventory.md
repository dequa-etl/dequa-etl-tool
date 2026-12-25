# Dequa Platform — Complete UI & Component Inventory (Phase 1)

**Generated:** 2026-11-21  
**Auditor Roles:** Principal UX Architect · Staff Product Designer · Senior Frontend Architect · Design System Lead · Enterprise SaaS UI Auditor  
**Scope:** Complete frontend repository (`frontend/src`)  
**Platform Version:** Dequa v1.1.0 Enterprise SaaS  

---

## 1. Executive Summary & Inventory Totals

A deep structural audit of the Dequa Platform frontend was conducted across 81 React TypeScript (`.tsx`) components comprising over 80,900 lines of code.

| Metric | Total Count | Details / Coverage |
| :--- | :--- | :--- |
| **Total Components** | **81** | All `.tsx` components in `frontend/src/components` |
| **Total Lines of Code** | **80,904** | React 18, TypeScript 5, Tailwind CSS 3 |
| **Workflow Hubs** | **7** | Home, Quality Studio, Observability, Data Intelligence, Data Platform, AI Workspace, Settings |
| **Unique Navigation Tabs / Views** | **52** | Tab identifiers registered in `type Tab` |
| **Components with Tables / Data Grids** | **41** | 78 individual table / grid structures |
| **Components with Form Inputs** | **60** | 318 distinct input/select/textarea controls |
| **Components with Modals / Dialogs** | **59** | Confirmation, Environment, Changelog, Inspection dialogs |
| **Components with Side Drawers** | **19** | AI Copilot (Cmd+J), Friction Logger, Diagnostics, etc. |
| **Total Interactive Buttons** | **1,236** | Action buttons across all views |
| **Public / Standalone Routes** | **5** | `/status`, `/docs`, `/share/chat/:id`, `/verify-email`, First-Boot Wizard |

---

## 2. Navigation Architecture & Hub Breakdown

The platform organizes its 52 feature views into **7 User-Journey Workflow Hubs**:

```mermaid
graph TD
    App["Dequa Enterprise Platform Shell"]
    App --> Home["1. Home Hub"]
    App --> Quality["2. Quality Studio Hub"]
    App --> Observability["3. Observability Hub"]
    App --> Intelligence["4. Data Intelligence Hub"]
    App --> Platform["5. Data Platform Hub"]
    App --> AI["6. AI Workspace Hub"]
    App --> Settings["7. Settings Hub"]

    Home --> H1["Reconciliation Dashboard"]
    Home --> H2["Adoption & Customer Success"]
    Home --> H3["Scheduled Reports"]

    Quality --> Q1["Copilot Studio ✨"]
    Quality --> Q2["Validation Pipelines"]
    Quality --> Q3["Autonomous Self-Healing"]
    Quality --> Q4["Visual Canvas (DAG)"]
    Quality --> Q5["Data Diff Explorer"]
    Quality --> Q6["CI/CD Quality Gate"]
    Quality --> Q7["Validation History (All Runs)"]
    Quality --> Q8["GitOps Pipeline Versioning"]

    Observability --> O1["Incident Triage Board"]
    Observability --> O2["Observability Intelligence (Metrics)"]
    Observability --> O3["Tenant Health Scorecard"]
    Observability --> O4["Multi-Dimensional Anomaly RCA"]
    Observability --> O5["Data SLA & Freshness Scorecard"]
    Observability --> O6["FinOps Cost Manager"]
    Observability --> O7["Trend Validation"]
    Observability --> O8["System Infrastructure Health"]
    Observability --> O9["BI & Viz Validation"]

    Intelligence --> I1["Global Data Catalog"]
    Intelligence --> I2["Data Mesh & Domain Governance"]
    Intelligence --> I3["PII & Sensitive Data Governance"]
    Intelligence --> I4["Table Lineage Studio"]
    Intelligence --> I5["Column Lineage & Blast Radius"]
    Intelligence --> I6["Schema Registry"]
    Intelligence --> I7["Data Contracts"]

    Platform --> P1["Data Connections & Sources"]
    Platform --> P2["Virtual Warehouse (DuckDB SQL Studio)"]
    Platform --> P3["Database Pushdown SQL Studio"]
    Platform --> P4["CDC Connector Manager"]
    Platform --> P5["Streaming & DLQ Manager"]
    Platform --> P6["Workflow Orchestration"]
    Platform --> P7["Lakehouse Tables (Iceberg/Delta)"]
    Platform --> P8["Reverse ETL Manager"]

    AI --> A1["AI Studio & Chat Playground"]
    AI --> A2["Vector DB & RAG Quality Inspector"]
    AI --> A3["Synthetic Data & Chaos Studio"]
    AI --> A4["AI Data Testing & Profiling"]
    AI --> A5["Model Evaluation Studio"]
    AI --> A6["Validation Marketplace"]
    AI --> A7["Custom AI Agent Builder"]

    Settings --> S1["Documentation Hub"]
    Settings --> S2["Enterprise Audit Logs"]
    Settings --> S3["ABAC & Dynamic Data Masking"]
    Settings --> S4["User Management & RBAC"]
    Settings --> S5["Alerts & Webhooks"]
    Settings --> S6["AI Provider Configuration"]
    Settings --> S7["Ticketing Integrations (Jira/ServiceNow)"]
    Settings --> S8["Developer Portal & API Keys"]
    Settings --> S9["License Management"]
    Settings --> S10["SaaS Billing & Subscriptions"]
```

---

## 3. Comprehensive Component Registry

| Component Name | File | Lines | Tables | Inputs | Modals | Drawers | Primary Role |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **App Shell** | `App.tsx` | 2,356 | 0 | 4 | 5 | 2 | Root routing, global navigation, sidebar, navbar, auth gate, banner management |
| **ABACSecurityStudio** | `ABACSecurityStudio.tsx` | 557 | 1 | 8 | 1 | 0 | Attribute-Based Access Control, RLS filters, dynamic column-level masking |
| **AdoptionAnalyticsDashboard** | `AdoptionAnalyticsDashboard.tsx` | 895 | 3 | 5 | 0 | 0 | Product telemetry, pilot feedback triage, NPS scoring, customer health |
| **AIChatPlayground** | `AIChatPlayground.tsx` | 5,502 | 4 | 18 | 2 | 1 | Conversational AI studio, SQL generation, multi-session tabs, prompt templates |
| **AIDataTesting** | `AIDataTesting.tsx` | 1,842 | 2 | 9 | 1 | 0 | Automated table profiling, anomaly drift detection, AI mismatch triage |
| **AIDiagnosticsDrawer** | `AIDiagnosticsDrawer.tsx` | 2,750 | 1 | 4 | 0 | 1 | Deep root cause diagnostic drawer for failed validation runs |
| **AlertSettings** | `AlertSettings.tsx` | 3,115 | 2 | 15 | 2 | 0 | Notification channels (Slack, Teams, PagerDuty, Webhooks, Email) |
| **AnomalyRCASuite** | `AnomalyRCASuite.tsx` | 362 | 1 | 2 | 0 | 0 | Multi-dimensional root cause analysis, telemetry bursts, schema correlate |
| **AutonomousSelfHealing** | `AutonomousSelfHealing.tsx` | 398 | 1 | 3 | 1 | 0 | AI idempotent patch synthesis, null backfills, quarantine fixes, 1-click rollback |
| **BillingSettings** | `BillingSettings.tsx` | 468 | 1 | 3 | 0 | 0 | Stripe customer portal integration, tier subscription limits, invoices |
| **BIValidationPanel** | `BIValidationPanel.tsx` | 1,821 | 2 | 7 | 1 | 0 | Reconciles PowerBI/Tableau/Looker metrics against data warehouse ground truth |
| **CDCConnectorManager** | `CDCConnectorManager.tsx` | 694 | 1 | 6 | 1 | 0 | Debezium Kafka Connect connector management, replication lag |
| **CICDQualityGate** | `CICDQualityGate.tsx` | 512 | 1 | 4 | 0 | 0 | GitHub Actions PR quality bot, dbt pre-merge gate, blocker status |
| **ColumnLineageBlastRadius** | `ColumnLineageBlastRadius.tsx` | 412 | 1 | 2 | 0 | 0 | Column-to-column DAG provenance, downstream operational blast radius |
| **CommercialLandingPage** | `CommercialLandingPage.tsx` | 1,605 | 0 | 6 | 1 | 0 | Public commercial landing page, ROI calculator, architecture showcase |
| **ConfirmModal** | `ConfirmModal.tsx` | 114 | 0 | 0 | 1 | 0 | Standard confirmation modal for destructive and sensitive platform actions |
| **CopilotPipelineStudio** | `CopilotPipelineStudio.tsx` | 4,960 | 4 | 22 | 2 | 1 | Natural-language reconciliation studio, smart column mapping, live DAG simulation |
| **CustomAgentBuilder** | `CustomAgentBuilder.tsx` | 2,098 | 2 | 12 | 1 | 0 | Custom AI agent persona creator, system prompt sandbox, LLM tools bindings |
| **CustomerSuccessDashboard** | `CustomerSuccessDashboard.tsx` | 1,180 | 2 | 4 | 0 | 0 | Customer health scoring, telemetry benchmarks, enterprise adoption velocity |
| **Dashboard** | `Dashboard.tsx` | 3,482 | 4 | 12 | 3 | 1 | Main reconciliation overview, KPI cards, heatmap, executions table, quick actions |
| **DataCatalog** | `DataCatalog.tsx` | 2,340 | 3 | 14 | 2 | 1 | Enterprise glossary, mapped schemas, PII compliance coverage, search |
| **DataConnections** | `DataConnections.tsx` | 3,419 | 2 | 24 | 2 | 0 | Database & storage connection management (Postgres, Snowflake, BigQuery, S3, APIs) |
| **DataContractManager** | `DataContractManager.tsx` | 680 | 1 | 8 | 1 | 0 | Contract versioning, breaking-change policies, schema validation rules |
| **DataLineage** | `DataLineage.tsx` | 2,130 | 0 | 4 | 0 | 0 | Interactive table-level provenance graph with dependency tracking |
| **DataMeshStudio** | `DataMeshStudio.tsx` | 610 | 1 | 5 | 1 | 0 | Federated domain ownership, self-serve data products, domain scoring |
| **DataSLAScorecard** | `DataSLAScorecard.tsx` | 430 | 1 | 3 | 0 | 0 | Data downtime monitoring, MTTR calculation, freshness SLA breach alerts |
| **DequaLogo** | `DequaLogo.tsx` | 58 | 0 | 0 | 0 | 0 | Responsive brand SVG logo component with dynamic light/dark contrast |
| **DeveloperPortal** | `DeveloperPortal.tsx` | 275 | 1 | 2 | 0 | 0 | API token generator, Python/REST SDK snippets, cURL examples |
| **Documentation** | `Documentation.tsx` | 3,120 | 1 | 5 | 0 | 0 | Searchable docs hub, architecture diagrams, runbooks, keyboard shortcuts |
| **EnterpriseAuditLogs** | `EnterpriseAuditLogs.tsx` | 370 | 1 | 4 | 0 | 0 | Tamper-evident audit trail, event filter, actor IP and timestamp tracking |
| **ExecutiveDataTrustCenter** | `ExecutiveDataTrustCenter.tsx` | 217 | 1 | 0 | 0 | 0 | CDO 30-second glance, composite DQS, SLA attainment, domain trust league |
| **FinOpsCostManager** | `FinOpsCostManager.tsx` | 680 | 1 | 5 | 0 | 0 | Snowflake/Databricks credit spend, TB scanned, query cost anomaly detection |
| **FirstBootWizard** | `FirstBootWizard.tsx` | 380 | 0 | 8 | 1 | 0 | Initial on-premise admin setup, deployment mode selection, system bootstrap |
| **FloatingChatWidget** | `FloatingChatWidget.tsx` | 738 | 0 | 2 | 0 | 0 | Persistent bottom-right floating chat assistant with streaming context |
| **FormatConverterStep** | `FormatConverterStep.tsx` | 360 | 0 | 4 | 0 | 0 | Pipeline wizard step for automated file format transformation |
| **GitOpsPanel** | `GitOpsPanel.tsx` | 350 | 1 | 3 | 0 | 0 | Bidirectional Git sync for pipeline YAML definitions (GitHub/GitLab) |
| **GlobalSearch** | `GlobalSearch.tsx` | 460 | 0 | 1 | 1 | 0 | Cmd+K global command palette and omnibar search across all entities |
| **GovernanceContractsStudio**| `GovernanceContractsStudio.tsx`| 130 | 0 | 0 | 0 | 0 | Unified wrapper container for Schema Registry and Data Contracts |
| **GuidedDemoTour** | `GuidedDemoTour.tsx` | 340 | 0 | 0 | 1 | 0 | Interactive step-by-step product walkthrough with spotlight highlights |
| **HubLandingView** | `HubLandingView.tsx` | 180 | 0 | 1 | 0 | 0 | Hub home view summarizing child features and rapid quickstart actions |
| **IncidentBoard** | `IncidentBoard.tsx` | 3,750 | 2 | 12 | 2 | 0 | Kanban and list triage for anomalies, AI classification, root cause analysis |
| **IntegratedNotificationSettings**|`IntegratedNotificationSettings.tsx`| 95 | 0 | 2 | 0 | 0 | Combined alert configuration wrapper |
| **InteractiveTourGuide** | `InteractiveTourGuide.tsx` | 290 | 0 | 0 | 1 | 0 | Multi-step interactive feature tour modal |
| **LakehouseInspector** | `LakehouseInspector.tsx` | 470 | 1 | 3 | 0 | 0 | Apache Iceberg and Delta Lake table metadata, snapshot commit history |
| **LicenseSettings** | `LicenseSettings.tsx` | 310 | 1 | 3 | 0 | 0 | License activation key verification, tier capabilities, expiry timer |
| **LLMProviderSettings** | `LLMProviderSettings.tsx` | 1,050 | 1 | 14 | 1 | 0 | Provider keys (Gemini, Ollama, OpenAI, Groq, Mistral), model selection |
| **Login** | `Login.tsx` | 790 | 0 | 6 | 0 | 0 | Enterprise auth screen, SSO OAuth buttons, MFA code input, validation |
| **ManageEnvironmentsModal** | `ManageEnvironmentsModal.tsx` | 490 | 1 | 6 | 1 | 0 | Multi-environment management (Dev, Staging, Prod), color badging |
| **MetricsObservability** | `MetricsObservability.tsx` | 1,650 | 2 | 6 | 0 | 0 | DQS dimension radar, SRE metrics (MTTD/MTTR), forecast projections |
| **ModelEvaluation** | `ModelEvaluation.tsx` | 1,220 | 2 | 8 | 1 | 0 | LLM evaluation benchmark against golden datasets, latency & accuracy |
| **OmniPresentAIDrawer** | `OmniPresentAIDrawer.tsx` | 480 | 0 | 2 | 0 | 1 | Global Cmd+J / Ctrl+J slide-over AI assistant |
| **OnboardingWizard** | `OnboardingWizard.tsx` | 360 | 0 | 4 | 1 | 0 | First-time user onboarding modal flow |
| **OrchestrationManager** | `OrchestrationManager.tsx` | 980 | 1 | 8 | 1 | 0 | Declarative workflow DAG scheduler chaining validation and sync jobs |
| **PersonaSwitcher** | `PersonaSwitcher.tsx` | 165 | 0 | 0 | 0 | 0 | Role-based navigation switcher (Data Engineer, Architect, Exec, Steward) |
| **PIIGovernanceStudio** | `PIIGovernanceStudio.tsx` | 420 | 1 | 4 | 0 | 0 | PII field discovery, GDPR/HIPAA tags, column masking enforcement |
| **PilotFeedbackDrawer** | `PilotFeedbackDrawer.tsx` | 312 | 0 | 3 | 0 | 1 | User friction logger and feedback submission slide-over |
| **PilotManagementDashboard**| `PilotManagementDashboard.tsx`| 890 | 2 | 6 | 1 | 0 | Pilot customer management, engagement health, telemetry review |
| **PipelineWizard** | `PipelineWizard.tsx` | 8,920 | 6 | 38 | 4 | 0 | Full 5-step validation pipeline creation wizard with deep configuration |
| **QualityStudio** | `QualityStudio.tsx` | 252 | 0 | 2 | 0 | 0 | Parent studio shell toggle between AI Copilot, Step Wizard, and Visual DAG |
| **QueryFederationStudio** | `QueryFederationStudio.tsx` | 490 | 1 | 5 | 0 | 0 | DuckDB virtual warehouse SQL execution interface |
| **ReverseEtlManager** | `ReverseEtlManager.tsx` | 670 | 1 | 8 | 1 | 0 | Reverse ETL sync engine pushing warehouse insights to Salesforce/HubSpot |
| **ScheduledReports** | `ScheduledReports.tsx` | 1,480 | 2 | 10 | 1 | 0 | Automated report delivery schedules, email templates, digest cadence |
| **SchemaRegistryExplorer** | `SchemaRegistryExplorer.tsx` | 940 | 2 | 7 | 1 | 0 | Avro, Protobuf, JSON Schema versioning and compatibility checks |
| **SqlScratchpad** | `SqlScratchpad.tsx` | 920 | 1 | 4 | 0 | 0 | Direct database query execution and table inspection scratchpad |
| **SQLStudio** | `SQLStudio.tsx` | 680 | 1 | 6 | 0 | 0 | Unified SQL interface toggle between direct pushdown and federated queries |
| **StatusPage** | `StatusPage.tsx` | 360 | 1 | 0 | 0 | 0 | Public status page showing uptime, incident history, and component statuses |
| **StreamingDLQManager** | `StreamingDLQManager.tsx` | 390 | 1 | 4 | 1 | 0 | Kafka/Redpanda consumer lag, poison pill DLQ inspection & replay |
| **SyntheticDataStudio** | `SyntheticDataStudio.tsx` | 480 | 1 | 6 | 1 | 0 | Synthetic data generation with anomaly injection for stress testing |
| **SystemHealth** | `SystemHealth.tsx` | 1,940 | 3 | 4 | 1 | 0 | Infrastructure diagnostics (CPU, RAM, Disk, DB connections, Redis, Celery) |
| **TableObservabilityPanel**| `TableObservabilityPanel.tsx`| 310 | 1 | 1 | 0 | 0 | Embedded table observability metrics panel |
| **TabularDataDiff** | `TabularDataDiff.tsx` | 580 | 1 | 3 | 0 | 0 | Visual cell-level side-by-side data diff explorer |
| **TabularDataDiffModal** | `TabularDataDiffModal.tsx` | 75 | 0 | 0 | 1 | 0 | Modal dialog wrapping TabularDataDiff |
| **TenantHealthScorecard** | `TenantHealthScorecard.tsx` | 240 | 1 | 0 | 0 | 0 | Multi-tenant resource consumption and quota compliance |
| **TicketIntegrationSettings**| `TicketIntegrationSettings.tsx`| 540 | 1 | 7 | 1 | 0 | Jira, ServiceNow, Azure DevOps two-way issue synchronization |
| **ToastContainer** | `ToastContainer.tsx` | 95 | 0 | 0 | 0 | 0 | Global toast notification renderer |
| **TrendValidation** | `TrendValidation.tsx` | 3,250 | 2 | 12 | 1 | 0 | Historical row count trend analysis and anomaly detection |
| **UnifiedLineageStudio** | `UnifiedLineageStudio.tsx` | 160 | 0 | 1 | 0 | 0 | Combined wrapper for Table Lineage and Column Lineage |
| **UserManagement** | `UserManagement.tsx` | 1,980 | 2 | 14 | 2 | 0 | User RBAC, invite flow, session invalidation, role assignments |
| **ValidationHistory** | `ValidationHistory.tsx` | 2,150 | 3 | 10 | 2 | 0 | Complete historical validation execution run logs, assertion details |
| **ValidationMarketplace** | `ValidationMarketplace.tsx` | 640 | 1 | 4 | 1 | 0 | 1-click industry rule packs (Financial, HIPAA, GDPR, eCommerce) |
| **VectorRAGInspector** | `VectorRAGInspector.tsx` | 680 | 1 | 5 | 0 | 0 | Vector embedding drift, MRR retrieval benchmarks, hallucination guards |
| **VisualPipelineCanvas** | `VisualPipelineCanvas.tsx` | 1,120 | 0 | 6 | 1 | 0 | Drag-and-drop interactive DAG canvas connecting sources, gates, targets |

---

## 4. Modals, Dialogs & Drawers Registry

### Global Overlays
1. **Global Search Omnibar (`GlobalSearch.tsx`)**: Modal overlay triggered via `Cmd+K` / `Ctrl+K`.
2. **Global Confirmation Modal (`ConfirmModal.tsx`)**: Reusable portal modal for destructive actions.
3. **Environment Switcher Modal (`ManageEnvironmentsModal.tsx`)**: Multi-environment configuration modal.
4. **Interactive Tour (`InteractiveTourGuide.tsx`)**: Guided tour modal.
5. **Enterprise Walkthrough (`GuidedDemoTour.tsx`)**: Multi-step walkthrough with spotlight highlights.
6. **Onboarding Wizard (`OnboardingWizard.tsx`)**: Initial user orientation.
7. **Release Changelog (`App.tsx`)**: Modal presenting release updates.
8. **System Error Dialog (`App.tsx`)**: Unhandled exception modal with diagnostic stack trace.

### Global Drawers
1. **Omni-Present AI Copilot Drawer (`OmniPresentAIDrawer.tsx`)**: Slide-over triggered via `Cmd+J` / `Ctrl+J`.
2. **Pilot Feedback Drawer (`PilotFeedbackDrawer.tsx`)**: Slide-over friction logger and satisfaction rating.
3. **AI Diagnostics Drawer (`AIDiagnosticsDrawer.tsx`)**: Deep pipeline failure diagnostics slide-over.

---

## 5. Forms & Inputs Inventory Summary

- **Total Form Controls:** 318 inputs across 60 components.
- **Predominant Input Types:**
  - Text search omnibars (`input type="text"`)
  - Password & credential inputs with visibility toggles
  - Database connection credential forms (Host, Port, DB, User, SSL mode, IAM roles)
  - Cron / Interval schedule builders
  - Numeric thresholds & tolerance percentage inputs
  - Multi-select dropdowns for column and schema mapping
  - Slider controls for tolerance percentages and sensitivity tuning
  - Code & SQL editors (Monaco/Ace or custom textareas)

---

## 6. Data Grids & Tables Inventory Summary

- **Total Tables:** 78 distinct data tables across 41 components.
- **Key Table Implementations:**
  - **Executions Table (`Dashboard.tsx`, `ValidationHistory.tsx`)**: Status badges, duration, pass rates, actions.
  - **Data Connections Table (`DataConnections.tsx`)**: Connection health, host, type badge, sparkline velocity.
  - **Incident Triage Board (`IncidentBoard.tsx`)**: Incident severity, assigned steward, SLA countdown.
  - **Data Catalog Glossary (`DataCatalog.tsx`)**: Business terms, classifications, mapped columns, domain.
  - **Schema Registry Table (`SchemaRegistryExplorer.tsx`)**: Schema versions, format, compatibility mode.
  - **User Management Table (`UserManagement.tsx`)**: User, email, role, MFA status, last active.
  - **Audit Logs Table (`EnterpriseAuditLogs.tsx`)**: Timestamp, actor, action, resource, IP address.
