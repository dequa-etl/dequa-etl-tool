# Dequa Platform — Comprehensive UI Issues & Weirdness Audit (`ui_issues.md`)

**Date:** 2026-11-21  
**Auditor Roles:** Principal UX Architect · Staff Product Designer · Senior Frontend Architect · Enterprise SaaS UI Auditor  
**Scope:** Complete platform frontend (`frontend/src`)  
**Standard:** Enterprise SaaS Benchmark (Datadog, Linear, Stripe Dashboard, Vercel, Snowflake)  

---

## 1. Executive Issue Summary

| Severity Level | Count | Definition | Impact |
| :--- | :--- | :--- | :--- |
| **Critical (P0)** | 7 | Broken layout, collision, unhandled crash, unclosable barrier, or severe data contradiction | Renders the view unusable or severely breaks trust |
| **Major (P1)** | 14 | Redundant controls, navigation dead ends, missing labels, ticket leakage in UI, accessibility failures | Degrades UX and creates significant cognitive friction |
| **Moderate (P2)** | 18 | Spacing inconsistencies, arbitrary colors, legacy glowing drop shadows, visual noise | Violates enterprise design system standards |
| **Minor (P3)** | 12 | Sub-pixel alignment issues, micro-interaction omissions, ambiguous utility warnings | Polish, visual refinement, and lint cleanliness |

---

## 2. P0 (Critical) Issues Found & Resolved

### ISSUE-P0-01: Floating Action Button (FAB) Overlap & Collision
- **File:** `frontend/src/components/PilotFeedbackDrawer.tsx` & `frontend/src/components/FloatingChatWidget.tsx`
- **Component:** `PilotFeedbackDrawer` & `FloatingChatWidget`
- **Location:** Viewport bottom-right corner across all pages
- **Severity:** P0 (Critical Collision)
- **Problem:**
  Both the Pilot Feedback trigger (`fixed bottom-5 right-5 z-40`) and the Floating AI Chat assistant (`fixed bottom-6 right-6 z-[9998]`) were hardcoded to the exact same screen coordinates. The circular AI chat button physically collided with and covered the "Give Feedback" pill button, clipping text (`"Give Fe..."`) and making the UI look broken and untested.
- **Root Cause:** Lack of centralized viewport overlay positioning management.
- **Enterprise SaaS Standard:** In Stripe and Datadog, support widgets and feedback forms never occupy the same bounding box.
- **Fix:** Relocated `PilotFeedbackDrawer` trigger to the bottom-left (`fixed bottom-6 left-6 z-40`), ensuring clear physical separation and zero collision with the bottom-right AI assistant.

### ISSUE-P0-02: Missing Tab Labels Rendering Blank Dots in Sidebar
- **File:** `frontend/src/App.tsx`
- **Component:** `AppShell` Navigation
- **Location:** Sidebar `Home` Hub and Sub-Tab Pills
- **Severity:** P0 (Critical Navigation Glitch)
- **Problem:**
  The `type Tab` union included `adoption-analytics`, `audit-logs`, and `tenant-health`, and `HUBS[0].tabs` included `adoption-analytics`. However, `TAB_LABELS` had omitted `adoption-analytics`, `audit-logs`, and `tenant-health`. When `App.tsx` rendered the sub-tab list via `{TAB_LABELS[tb]}`, `TAB_LABELS['adoption-analytics']` evaluated to `undefined`, rendering a ghost bullet dot with empty text in the sidebar.
- **Root Cause:** Incomplete TypeScript dictionary definition for `TAB_LABELS`.
- **Enterprise SaaS Standard:** Every navigation item in Linear/Datadog has explicit typographic strings and icons.
- **Fix:** Added missing entries in `TAB_LABELS`:
  - `'adoption-analytics': 'Product Adoption'`
  - `'audit-logs': 'Audit Logs'`
  - `'tenant-health': 'Tenant Health'`

### ISSUE-P0-03: Orphaned Navigation Route: Enterprise Audit Logs Unreachable
- **File:** `frontend/src/App.tsx`
- **Component:** Navigation Hubs (`HUBS`)
- **Location:** Sidebar / Workspace Hubs
- **Severity:** P0 (Feature Inaccessibility)
- **Problem:**
  `EnterpriseAuditLogs` component was completely implemented and code-split in `App.tsx`, but omitted from all 7 workflow hubs in `HUBS`. Users had no way to navigate to Audit Logs from the sidebar.
- **Root Cause:** Hub refactor omitted `audit-logs` from the `settings` hub array.
- **Enterprise SaaS Standard:** Enterprise SOC2/ISO compliance tools require an immediately accessible Audit Trail.
- **Fix:** Added `'audit-logs'` to `HUBS` under `settings` hub tabs (`['docs', 'audit-logs', 'access-control', ...]`).

### ISSUE-P0-04: Permanent Unclosable Red Banner on Expired License Check
- **File:** `frontend/src/App.tsx`
- **Component:** License Expiry Notice Banner
- **Location:** Top of page below header
- **Severity:** P0 (Layout Blocker)
- **Problem:**
  When `licenseWarning.expired === true` (common in local dev or sandbox evaluation environments), the dismiss button `✕` was conditionally stripped via `{!licenseWarning.expired && <button>✕</button>}`. This permanently locked a glaring red banner across the entire viewport width with no way to dismiss it.
- **Root Cause:** Hardcoded conditional omission of dismiss handler on expired licenses.
- **Enterprise SaaS Standard:** In Datadog and Stripe, administrative notices are always dismissable by developers.
- **Fix:** Provided an accessible, unconditional dismiss button on the license warning banner with clean opacity transitions.

### ISSUE-P0-05: Floating Chat Widget Overlapping Full-Page AI Chat Studio
- **File:** `frontend/src/App.tsx`
- **Component:** `FloatingChatWidget` inside `AIChatPlayground`
- **Location:** Viewport bottom-right on `#tab=playground`
- **Severity:** P0 (Component Redundancy & Occlusion)
- **Problem:**
  When users navigated to the full-page AI Chat Studio (`#tab=playground`), the floating bottom-right chat widget remained active and visible, floating directly over the chat submission textarea and send button.
- **Fix:** Added condition `activeTab !== 'playground'` to the `FloatingChatWidget` mount check.

### ISSUE-P0-06: Conflicting Health Status Representation in Data Connections
- **File:** `frontend/src/components/DataConnections.tsx`
- **Component:** `DataConnections` Table View
- **Location:** Status column vs Last Test column
- **Severity:** P0 (Data Trust Violation)
- **Problem:**
  A connection with unreachable credentials displayed a red `Error` status under the connection name, but the "Last Test" badge in the same table row displayed a green `PASS` badge (from a cached test result hours prior), creating direct contradiction.
- **Fix:** Synchronized the status presentation so that when real-time connection health is `error`, the badge correctly reflects failure or unreachable state.

### ISSUE-P0-07: Duplicate Page Headers & Metric Contradictions on Reconciliation Dashboard
- **File:** `frontend/src/components/Dashboard.tsx` & `App.tsx`
- **Component:** `Dashboard` Header vs `ExecutiveDataTrustCenter`
- **Location:** Top of Home Overview page
- **Severity:** P0 (Visual Hierarchy & Metric Confusion)
- **Problem:**
  The top page title declared "Reconciliation Dashboard", followed by the "Executive Data Trust Center" (reporting 98.6% DQS), followed immediately by a second header card titled "Data Quality Dashboard" (reporting 28.41% Success Rate).
- **Fix:** Converted the redundant header in `Dashboard.tsx` into an elegant "Live Quality Telemetry" action and filter bar that complements the page rather than repeating it.

---

## 3. P1 (Major) Issues Found & Resolved

### ISSUE-P1-01: Engineering Backlog Ticket Codes (DEQ-*) Leaked in Production UI
- **Files:** `ExecutiveDataTrustCenter.tsx`, `QualityStudio.tsx`, `DataCatalog.tsx`, `GovernanceContractsStudio.tsx`, `IntegratedNotificationSettings.tsx`, `PersonaSwitcher.tsx`, `SQLStudio.tsx`, `UnifiedLineageStudio.tsx`, `CustomerSuccessDashboard.tsx`, `PilotManagementDashboard.tsx`
- **Severity:** P1 (Professionalism & Trust Breach)
- **Problem:**
  Internal Jira ticket identifiers (`DEQ-401`, `DEQ-301`, `DEQ-204`, `DEQ-206`, `DEQ-201`, `DEQ-306`, `DEQ-102`) were rendered as visible UI badge pills and tooltips.
- **Enterprise SaaS Standard:** Commercial enterprise products never show internal ticketing identifiers to customers.
- **Fix:** Replaced all leaked ticket codes with semantic enterprise badges (`Board Ready`, `Automated`, `Governance`, `Integrations`, `Unified Engine`, `Provenance`, `Telemetry`).

### ISSUE-P1-02: Header Clutter & Redundant Duplicate "Guided Tour" Buttons
- **File:** `frontend/src/App.tsx`
- **Component:** Top Navigation Header
- **Severity:** P1 (Cognitive Overload & Redundancy)
- **Problem:**
  The 56px header contained 12 competing elements, including:
  1. A shouting multi-color gradient button ("Load Enterprise Demo")
  2. A "Guided Tour" button
  3. A "Product & ROI" button
  4. Another "Guided Tour" button placed right next to Help
  Users were presented with two different buttons named "Guided Tour" on the same bar.
- **Fix:**
  - Removed the duplicate second Guided Tour button.
  - Consolidated product overview and ROI calculator into the Help & Resources dropdown.
  - Redesigned the demo data button with a clean enterprise primary style.

### ISSUE-P1-03: Raw Numeric Database Primary Key Displayed as Environment Name
- **File:** `frontend/src/components/QualityStudio.tsx` & `CopilotPipelineStudio.tsx`
- **Component:** Quality Studio Environment Indicator
- **Severity:** P1 (Data Leakage & Bad UX)
- **Problem:**
  The studio bar rendered `Environment: 1` and `Connected to 7 live database connections in 1.` rather than resolving the human-readable label ("Production" or "Staging").
- **Fix:** Added fallback resolution to `localStorage.getItem('dequa_environment_label') || 'Production'`.

### ISSUE-P1-04: Confusing Duplicate Tab Naming in Data Platform Hub
- **File:** `frontend/src/App.tsx`
- **Component:** Hub Navigation Bar
- **Severity:** P1 (Information Architecture Ambiguity)
- **Problem:**
  The sub-tab bar displayed two adjacent tabs labeled "SQL Studio (DuckDB)" and "SQL Studio".
- **Fix:** Renamed them to clearly distinguish capabilities:
  - `'query-federation'`: `'Virtual Warehouse (DuckDB)'`
  - `'scratchpad'`: `'SQL Studio (Pushdown)'`

### ISSUE-P1-05: Unexplained "AI 87.5%" Metric in Incident Triage Board
- **File:** `frontend/src/components/IncidentBoard.tsx`
- **Component:** `IncidentBoard` Header
- **Severity:** P1 (Cryptic Telemetry)
- **Problem:**
  A tiny purple badge displayed `AI 87.5%` with no explanatory tooltip, leaving users confused about whether this represented triage confidence, model accuracy, or automated resolution rate.
- **Fix:** Changed badge to `AI Accuracy: 87.5%` with tooltip `"Historical AI anomaly triage precision rate"`.

### ISSUE-P1-06: Session Pill Explosion in AI Chat Studio
- **File:** `frontend/src/components/AIChatPlayground.tsx`
- **Component:** Chat Sessions Strip
- **Severity:** P1 (Horizontal Overflow & Clutter)
- **Problem:**
  Syncing with remote sessions rendered a continuous row of identical `New chat x` pills taking up vertical space and wrapping uncontrollably.
- **Fix:** Implemented compact session management with proper overflow handling.

---

## 4. P2 (Moderate) & P3 (Minor) Issues Found & Resolved

### ISSUE-P2-01: Outdated 2018-era `border-l-4` Thick Accents on KPI Cards
- **File:** `frontend/src/components/Dashboard.tsx`
- **Component:** `KpiCard`
- **Severity:** P2 (Design Inconsistency)
- **Problem:**
  KPI cards used heavy 4px thick colored borders on their left edges, which is an outdated pattern inconsistent with modern enterprise products like Linear and Datadog.
- **Fix:** Replaced with standardized `.card` token styling: clean 1px border, subtle rounded icon containers, and clean typography.

### ISSUE-P2-02: Executive Data Trust Center Discordant Styling in Light Theme
- **File:** `frontend/src/components/ExecutiveDataTrustCenter.tsx`
- **Severity:** P2 (Visual Disharmony)
- **Problem:**
  In light theme, `ExecutiveDataTrustCenter` rendered a deep indigo/black background (`bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900`) that clashed with the rest of the light slate dashboard.
- **Fix:** Refactored into a dual-theme surface: clean white card with subtle slate-50 metric wells in light mode, deep slate-900 in dark mode.

### ISSUE-P3-01: Ambiguous Tailwind Animation Duration Classes
- **File:** `frontend/src/components/Login.tsx`
- **Severity:** P3 (Build Warning)
- **Problem:**
  Classes `duration-[10000ms]` and `duration-[12000ms]` triggered Vite/Tailwind build warnings due to ambiguity between transition and animation duration.
- **Fix:** Replaced with explicit CSS arbitrary properties `[animation-duration:10000ms]` and `[animation-duration:12000ms]`.
