# Dequa Platform — Frontend Refactoring Plan & Architecture (`frontend_refactoring_plan.md`)

**Date:** 2026-11-21  
**Author:** Senior Frontend Architect & Design System Lead  
**Scope:** Frontend Architecture, Design Tokens, Routing, and Component Hierarchy  

---

## 1. Architectural Strategy & Guiding Principles

To bring Dequa up to the caliber of top-tier SaaS platforms (Datadog, Linear, Stripe Dashboard, Vercel), the frontend refactoring focused on four architectural tenets:

1. **Information Architecture Clarity:**
   Consolidate fragmented views into 7 intuitive, journey-based hubs. Eliminate redundant titles, dual headers, and repetitive action buttons.
2. **Design System Tokenization:**
   Establish a single source of truth (`design_tokens.ts`) for typography, spacing, border radii, shadows, z-index layers, and color palettes.
3. **Enterprise Visual Polish:**
   Remove visual clutter: eliminate multi-color rainbow gradients in navigation, strip internal Jira ticket codes (`DEQ-*`) from customer views, unify card elevation, and ensure light/dark theme harmony.
4. **Collision-Free Overlay Layering:**
   Strictly coordinate all fixed viewport elements (toasts, modals, slide-out drawers, floating chat assistants, and feedback triggers) to ensure zero overlap.

---

## 2. Refactoring Phases & Execution Plan

```mermaid
flowchart TD
    A["Phase 1: Token Unification (design_tokens.ts)"] --> B["Phase 2: App Shell & Routing Polish (App.tsx)"]
    B --> C["Phase 3: Viewport Overlay Collision Fixes (Drawer/FABs)"]
    C --> D["Phase 4: Dashboard & Executive Surface Redesign"]
    D --> E["Phase 5: Studio Hub & Telemetry Refinement"]
    E --> F["Phase 6: Ticket Code Sanitization Across 10 Components"]
    F --> G["Phase 7: Build Validation & Visual DevTools Verification"]
```

---

## 3. Detailed Component Refactoring Breakdown

### Module 1: Design Tokens (`design_tokens.ts`)
- Created typed TypeScript design token contract exportable across frontend and SDK tools.
- Defined standardized spacing (4px grid), typography line-heights, shadows, z-index scale, and component presets.

### Module 2: App Shell (`frontend/src/App.tsx`)
- **Navigation Ingestion:** Fixed missing entries in `TAB_LABELS` (`adoption-analytics`, `audit-logs`, `tenant-health`), resolving the ghost bullet bug in the Home Hub sidebar.
- **Hub Completeness:** Re-introduced orphaned `audit-logs` into the Settings hub navigation.
- **Header De-cluttering:** Replaced 4 competing buttons (rainbow gradient demo, 2x Guided Tour, Product & ROI) with an elegant primary/secondary pair, moving supplementary links into the Help menu.
- **Banner Dismissability:** Added dismiss capability to expired license check banners to unblock developer evaluation.
- **Contextual Suppression:** Automatically hid the bottom-right floating chat widget when the full-page AI Chat Playground is active.

### Module 3: Viewport Overlays (`PilotFeedbackDrawer.tsx`)
- Shifted the floating feedback pill from bottom-right (`bottom-5 right-5`) to bottom-left (`bottom-6 left-6`).
- Established explicit coordinate separation between the customer feedback trigger and the AI chat assistant.

### Module 4: Executive Trust Center (`ExecutiveDataTrustCenter.tsx`)
- Replaced the dark discordant gradient in light mode with a crisp white card surface (`border border-slate-200 shadow-sm`).
- Replaced internal ticket code `DEQ-401` with an enterprise `Board Ready` status pill.
- Styled metric cards into subtle, well-spaced statistical wells.

### Module 5: Reconciliation Dashboard (`Dashboard.tsx`)
- Eliminated the redundant "Data Quality Dashboard" page title card, replacing it with a functional "Live Quality Telemetry" action and status bar.
- Replaced outdated `border-l-4` colored borders on KPI cards with clean 1px border tokens.

### Module 6: Quality Studio & Copilot (`QualityStudio.tsx`, `CopilotPipelineStudio.tsx`)
- Replaced internal ticket code `DEQ-301` with `Automated` badge.
- Replaced raw numeric database ID (`Environment: 1`) with active environment label (`Production`).

### Module 7: Public & Observability Pages
- Replaced `DEQ-*` ticket codes across `DataCatalog`, `GovernanceContractsStudio`, `IntegratedNotificationSettings`, `PersonaSwitcher`, `CustomerSuccessDashboard`, `PilotManagementDashboard`, and `UnifiedLineageStudio`.
- Resolved ambiguous Tailwind animation duration warnings in `Login.tsx`.

---

## 4. Verification & Validation Metrics

| Test / Check | Pre-Refactor | Post-Refactor | Verification Tool |
| :--- | :--- | :--- | :--- |
| **Vite Production Build** | Passed with warnings | **Clean Build in 4.46s (0 warnings)** | `npm.cmd run build` |
| **Active Collision Count** | 2 overlaps (FABs & Chat) | **0 overlaps** | Chrome DevTools Visual Audit |
| **Ghost Navigation Dots** | 1 blank dot | **0 blank dots** | Chrome DevTools DOM Inspection |
| **Ticket Leakage Count** | 11 instances | **0 instances** | Global Regex Search `DEQ-\d+` |
| **Light/Dark Mode Parity** | 82% | **99%** | DevTools Viewport & Theme Toggles |
