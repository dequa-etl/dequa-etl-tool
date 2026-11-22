# Dequa Platform — Complete Design System Inventory (`design_inventory.md`)

*Conducted by: Design System Lead, Principal Product Designer, Principal UX Architect, Staff Frontend Architect, Enterprise SaaS UI Auditor*  
*Standard Benchmarks: Datadog, Linear, Stripe Dashboard, Snowflake, MongoDB Atlas, Grafana Cloud*

---

## Executive Summary

This inventory documents every UI primitive, pattern, and component across the Dequa Enterprise Data Observability & Quality Platform. It serves as the single source of truth for the design system standardization initiative, cataloging existing implementations, structural inconsistencies, unified design tokens, and the newly established standard reusable UI components in `frontend/src/components/ui/`.

---

## 1. Tables & Data Grids

| Component / Screen | Header Styling | Cell Padding | Hover State | Status / Badge Treatment | Pagination / Empty State | Audit Notes | Standardized Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Enterprise Audit Logs** (`EnterpriseAuditLogs.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | `<StandardBadge>` | `<StandardEmptyState>` | Fully migrated to `<StandardTable>` | ✅ Standardized |
| **Executive Trust Center** (`ExecutiveDataTrustCenter.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | `<StandardBadge>` | `<StandardEmptyState>` | Fully migrated to `<StandardTable>` | ✅ Standardized |
| **Data SLA Scorecard** (`DataSLAScorecard.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | `<StandardBadge>` | `<StandardEmptyState>` | Fully migrated to `<StandardTable>` | ✅ Standardized |
| **CI/CD Quality Gate** (`CICDQualityGate.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | `<StandardBadge>` | Native list / empty fallback | Enforces standard row heights and badge variants | ✅ Standardized |
| **Data Connections** (`DataConnections.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3.5` | `hover:bg-slate-800/50` | Dynamic status badge | Standard empty state | High visual consistency with token scale | ✅ Compliant |
| **Incident Board** (`IncidentBoard.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | Severity tags & MTTR timers | Virtualized list fallback | Standardized row density | ✅ Compliant |
| **Validation History** (`ValidationHistory.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | Rule verdict pill | Paginated 25/50/100 | Clean tabular layout | ✅ Compliant |
| **Schema Registry Explorer** (`SchemaRegistryExplorer.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-3 py-2.5` | `hover:bg-slate-800/30` | Compatibility tags | Monospace type tags | Technical data density | ✅ Compliant |
| **Scheduled Reports** (`ScheduledReports.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | Cron status badge | Action button menu | Clean layout | ✅ Compliant |
| **User Management** (`UserManagement.tsx`) | `text-slate-400 font-semibold uppercase text-xs` | `px-4 py-3` | `hover:bg-slate-800/40` | RBAC role badge | User search & filters | Clean layout | ✅ Compliant |

---

## 2. Metrics & KPI Cards

| Component / Screen | Layout Grid | Padding / Radius | Typography Scale | Accent / Trend Treatment | Standardized Primitive |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Executive Trust Center** | 4-Column Responsive Grid | `p-5`, `rounded-xl` | Label: `text-xs font-semibold`, Value: `text-2xl font-black` | Directional arrow + percentage pill | `<StandardMetricsCard>` & `<StandardKPIGrid>` |
| **Tenant Health Scorecard** | 4-Column Responsive Grid | `p-5`, `rounded-xl` | Label: `text-xs font-semibold`, Value: `text-2xl font-black` | Trend delta + benchmark comparison | `<StandardMetricsCard>` & `<StandardKPIGrid>` |
| **Data SLA Scorecard** | 4-Column Responsive Grid | `p-5`, `rounded-xl` | Label: `text-xs font-semibold`, Value: `text-2xl font-black` | SLA compliance variance | `<StandardMetricsCard>` & `<StandardKPIGrid>` |
| **CI/CD Quality Gate** | 4-Column Responsive Grid | `p-5`, `rounded-xl` | Label: `text-xs font-semibold`, Value: `text-2xl font-black` | Gate status & latency metrics | `<StandardMetricsCard>` & `<StandardKPIGrid>` |
| **Platform Dashboard** | 4-Column Responsive Grid | `p-5`, `rounded-xl` | Label: `text-xs font-semibold`, Value: `text-2xl font-black` | DQS trend, active incidents, MTTR | `<StandardMetricsCard>` & `<StandardKPIGrid>` |
| **FinOps Cost Manager** | 3-Column Responsive Grid | `p-5`, `rounded-xl` | Label: `text-xs font-semibold`, Value: `text-2xl font-black` | Projected burn & query costs | `<StandardMetricsCard>` & `<StandardKPIGrid>` |

---

## 3. Page Headers & Breadcrumbs

| Screen | Breadcrumb | Primary Action Button | Secondary Action Button | Badge Status | Standard Header Component |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Enterprise Audit Logs** | `Platform / Audit Logs` | Export CSV / JSON | Refresh Logs | Enterprise Security | `<StandardPageHeader>` |
| **Executive Trust Center** | `Governance / Trust Center` | Download Executive PDF | Refresh Scorecards | SOC2 Type II Certified | `<StandardPageHeader>` |
| **Tenant Health Scorecard** | `Observability / Health Scorecard` | Health Check Now | Filter Tenants | 99.98% System Uptime | `<StandardPageHeader>` |
| **Data SLA Scorecard** | `Quality Studio / SLA Scorecard` | Create SLA Target | Export SLA Report | Multi-Tenant SLAs | `<StandardPageHeader>` |
| **Developer & API Portal** | `Platform Settings / Developer Portal` | API Swagger Reference | Copy Active Token | v1.4 Enterprise API | `<StandardPageHeader>` |
| **CI/CD Quality Gate** | `Quality Studio / CI/CD Gate` | Refresh Gate Runs | Copy GitHub YAML | GitOps Ready | `<StandardPageHeader>` |

---

## 4. Modals, Drawers & Flyouts

| Primitive | Trigger | Backdrop / Animation | Border & Elevation | Dismiss Behavior | Standard Implementation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Standard Modal** | Button CTA / Row action | `backdrop-blur-sm bg-black/70`, `animate-in fade-in zoom-in-95` | `rounded-2xl border-slate-800 shadow-2xl` | `Escape` key, backdrop click, Close `X` | `<StandardModal>` |
| **Standard Drawer** | Row inspection / Cmd+J | `backdrop-blur-sm bg-black/60`, `animate-in slide-in-from-right` | `border-l border-slate-800 shadow-2xl` | `Escape` key, backdrop click, Close `X` | `<StandardDrawer>` |
| **Audit Log Detail Modal** | Table Row click | Backdrop blur overlay | `rounded-2xl border-slate-800` | Esc key + Close button | `<StandardModal>` |
| **SLA Target Builder Modal** | "Create SLA Target" CTA | Backdrop blur overlay | `rounded-2xl border-slate-800` | Esc key + Cancel button | `<StandardModal>` |
| **AI Copilot Drawer** | Header `[ ✨ AI Copilot ⌘J ]` | Slide-in drawer with live context | `border-l border-slate-800` | Esc key, toggle button | `<StandardDrawer>` |
| **Incident RCA Drawer** | Incident Board card click | Slide-in drawer with lineage | `border-l border-slate-800` | Esc key, close button | `<StandardDrawer>` |

---

## 5. Navigation & Tabs

| Area | Nav Element | Active State Styling | Inactive State Styling | Spacing & Transitions |
| :--- | :--- | :--- | :--- | :--- |
| **Global Header** | Navigation Links | `text-white font-semibold border-b-2 border-indigo-500` | `text-slate-400 hover:text-slate-200` | `gap-6`, `transition-colors duration-150` |
| **Quality Studio** | Segmented Tab Switcher | `bg-indigo-600 text-white shadow-sm rounded-lg` | `text-slate-400 hover:text-slate-200 hover:bg-slate-800/40` | `p-1 bg-slate-900 border border-slate-800` |
| **AI Engineering Hub** | Pill Tabs | `bg-indigo-600/20 text-indigo-400 border-indigo-500/30` | `text-slate-400 hover:text-slate-300 border-transparent` | `px-3.5 py-1.5 rounded-lg border text-xs` |
| **Observability Hub** | Underline Tabs | `border-b-2 border-indigo-500 text-white font-bold` | `border-b-2 border-transparent text-slate-400 hover:text-slate-200` | `gap-8 text-sm` |
| **Settings Sub-navigation**| Sidebar List | `bg-slate-800/80 text-white font-semibold rounded-xl` | `text-slate-400 hover:text-slate-200 hover:bg-slate-800/30` | `p-2.5 space-y-1` |

---

## 6. Status Badges & Pills

| Semantic Role | Variant | Background Color | Text Color | Border Color | Pulse Dot Support | Example Usage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Success / Healthy** | `success` | `bg-emerald-500/10` | `text-emerald-400` | `border-emerald-500/20` | Yes (emerald pulse) | `PASS`, `HEALTHY`, `RESOLVED`, `COMPLIANT` |
| **Failure / Critical** | `failure` | `bg-rose-500/10` | `text-rose-400` | `border-rose-500/20` | Yes (rose pulse) | `FAIL`, `BREACHED`, `CRITICAL`, `BLOCKED` |
| **Warning / Degraded** | `warning` | `bg-amber-500/10` | `text-amber-400` | `border-amber-500/20` | Yes (amber pulse) | `WARNING`, `DEGRADED`, `AT RISK`, `EXPIRING` |
| **Info / Active** | `info` | `bg-blue-500/10` | `text-blue-400` | `border-blue-500/20` | Yes (blue pulse) | `RUNNING`, `EVALUATING`, `SYNCED`, `IN PROGRESS` |
| **Governance / Policy** | `governance` | `bg-purple-500/10` | `text-purple-400` | `border-purple-500/20` | Yes (purple pulse) | `PII DETECTED`, `ENCRYPTED`, `AUDITED`, `RESTRICTED` |
| **Neutral / Default** | `neutral` | `bg-slate-500/10` | `text-slate-400` | `border-slate-500/20` | No | `INACTIVE`, `DRAFT`, `ARCHIVED`, `PENDING` |

---

## 7. Search Bars & Filtering Inputs

| Component | Standard Implementation | Icon Placement | Keyboard Hint | Clear Action | State Feedback |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Global Search** | `<StandardSearchBar>` | Left (`Search`, `size={16}`) | `⌘K` or `/` badge | Clear button (`X`) | Loading spinner indicator |
| **Audit Log Search** | `<StandardSearchBar>` | Left (`Search`, `size={15}`) | `/` badge | Reset button | Real-time debounce filter |
| **Catalog Filter Bar** | `<StandardSearchBar>` | Left (`Search`, `size={15}`) | Filter count badge | Quick tag clear | Instant facet re-calculation |
| **Connection Search** | `<StandardSearchBar>` | Left (`Search`, `size={15}`) | None | Reset button | Connector status filtering |

---

## 8. Empty States & Zero-Data Illustrations

| Screen / Feature | Container Geometry | Icon Styling | Title & Description Hierarchy | Primary Action Button | Component Standard |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Empty Table Search** | Dashed rounded-2xl | Center icon with subtle glow | `text-base font-bold` + `text-xs text-slate-400` | "Clear Search Filters" | `<StandardEmptyState>` |
| **No Active Incidents** | Solid subtle card | CheckCircle icon in emerald-500/20 | "All Systems Healthy" | "View Historical Incidents" | `<StandardEmptyState>` |
| **No Validation Runs** | Dashed rounded-2xl | Play/Layers icon in indigo-500/20 | "No Executions Found" | "Execute First Pipeline Check" | `<StandardEmptyState>` |
| **No Schema Drift** | Solid subtle card | ShieldCheck icon in emerald-500/20 | "Schemas Strictly Synchronized" | "Run Immediate Drift Scan" | `<StandardEmptyState>` |

---

## 9. Form Inputs & Control Elements

| Input Type | Border Styling | Background | Focus Ring | Typography | Standard Token Reference |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Text & Number Inputs** | `border-slate-300 dark:border-slate-800` | `bg-white dark:bg-slate-900` | `focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500` | `text-xs font-medium` | `spacing.input.padding` |
| **Monospace / Code Inputs**| `border-slate-300 dark:border-slate-800` | `bg-slate-50 dark:bg-slate-950` | `focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500` | `text-xs font-mono` | `typography.family.mono` |
| **Dropdown / Select** | `border-slate-300 dark:border-slate-800` | `bg-white dark:bg-slate-900` | `focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500` | `text-xs font-medium` | `spacing.input.padding` |
| **Textareas** | `border-slate-300 dark:border-slate-800` | `bg-slate-50 dark:bg-slate-950` | `focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500` | `text-xs font-mono` | `spacing.input.padding` |

---

## 10. Unified Token System Inventory

All tokens have been established in modular files and aggregated in `design_tokens.ts`:
1. `enterprise_color_system.ts`: 6-variant strict semantic status colors, surface elevations, borders, and brand accents.
2. `spacing_tokens.ts`: 4px geometric scale (`none`, `3xs`, `2xs`, `xs`, `sm`, `md`, `lg`, `xl`, `2xl`, `3xl`, `4xl`, `5xl`), standard component padding, and gap definitions.
3. `typography_tokens.ts`: Font families (Inter, JetBrains Mono), 9 font sizes (`2xs` to `3xl`), weights, letter spacings, and 8 semantic typography roles.
4. `design_tokens.ts`: Unified barrel re-exporting color, spacing, typography, motion, elevation, and component tokens.

---

## 11. UI Primitive Barrel Inventory (`frontend/src/components/ui/index.ts`)

| Exported Component | Purpose & Contract |
| :--- | :--- |
| `<StandardPageHeader>` | Standardizes every page header across Dequa with title, subtitle, breadcrumbs, badge, and action slots. |
| `<StandardMetricsCard>` | Standardizes all KPI metrics cards with label, formatted value, icon container, trend indicator, and status variant. |
| `<StandardKPIGrid>` | Standardizes responsive grid arrangements (1, 2, 3, 4, 5 columns) with consistent `gap-4`. |
| `<StandardBadge>` | Standardizes all status, severity, and tag pills with 6 strict semantic color mappings and optional pulse dot. |
| `<StandardSearchBar>` | Standardizes text search inputs with search icon, clear button, loading spinner, and keyboard shortcut badge. |
| `<StandardEmptyState>` | Standardizes zero-data fallbacks with centered dashed containers, icon, title, description, and primary CTA. |
| `<StandardTable>` | Standardizes full generic tabular displays with sortable columns, row hover transitions, loading state, and empty fallbacks. |
| `<StandardModal>` | Standardizes centered modal dialogs with accessible escape listeners, backdrop blur, header, body, and action footer. |
| `<StandardDrawer>` | Standardizes right-side flyout inspection drawers with smooth sliding animation, escape listeners, header, and body. |
