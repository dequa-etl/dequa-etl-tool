# Aegis ETL Platform — UX Improvements Roadmap

> Audited: 2026-06-18 | 15 pages reviewed | Status tracked inline

---

## Legend
- ✅ Done
- 🔄 In Progress
- ⬜ Pending
- 🔴 High priority
- 🟡 Medium priority
- 🟢 Lower priority

---

## Global Patterns (apply across all pages)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| G1 | Destructive actions have no confirmation | Add `ConfirmModal` before any irreversible action | 🔴 | ✅ |
| G2 | Input validation fires only on submit | Real-time validation with inline error messages | 🔴 | ✅ |
| G3 | Async buttons give no in-flight feedback | Disable + spinner on the button itself while awaiting | 🔴 | ✅ |
| G4 | Empty list states are blank space | Contextual empty-state card with CTA per page | 🔴 | ✅ |
| G5 | Filter/search/sort state resets on reload | `usePersistedState` hook (user-namespaced localStorage) | 🔴 | ✅ |

---

## Page-by-Page Improvements

---

### 1. Dashboard

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| D1 | Blank when no pipelines exist | Empty state card: "Create your first pipeline" CTA | 🔴 | ✅ |
| D2 | CSV/PDF export — no in-progress indicator | Disable button + spinner during export | 🔴 | ✅ |
| D3 | No "Reset Grid Layout" button | Add reset button next to grid mode toggle | 🟡 | ✅ |
| D4 | Bulk delete has no confirmation | Wrap in ConfirmModal | 🔴 | ✅ |
| D5 | AI Diagnostics drawer has no skeleton | Add skeleton loader while data fetches | 🟡 | ✅ |
| D6 | Export fails silently | Show error toast on failure | 🔴 | ✅ |
| D7 | No keyboard navigation in job table | Arrow keys navigate rows; Enter to select | 🟡 | ⬜ |
| D8 | Compare runs feature missing | Select 2 jobs → side-by-side pass rate diff | 🟢 | ⬜ |

---

### 2. Pipeline Wizard (PipelineWizard)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| P1 | No step progress indicator | Step bar at top: "Step X of Y — [Name]" | 🔴 | ✅ |
| P2 | Unsaved changes lost on navigation | "Unsaved Changes" warning prompt | 🔴 | ⬜ |
| P3 | Save without name opens wrong flow | Opens settings sidebar (pencil icon flow) | 🔴 | ✅ |
| P4 | Watermark column uses name heuristics only | Fetch real DB data types for date/time detection | 🔴 | ✅ |
| P5 | List search/sort not persisted | `usePersistedState` for search, sort, per-page | 🔴 | ✅ |
| P6 | Incremental validation buried in settings | Moved to Validation Strategy drawer | 🔴 | ✅ |
| P7 | Schedule node shows READY despite config | Fixed `getNodeState()` for schedule + ai_diagnostics | 🔴 | ✅ |

---

### 3. Trend & Volume Validation (TrendValidation)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| T1 | No bulk edit for selected checks | Bulk Edit drawer: Anomaly Criteria, Notifications, Schedule | 🔴 | ✅ |
| T2 | No Select All checkbox | Header checkbox with indeterminate state | 🔴 | ✅ |
| T3 | Dual listbox arrows have no item counts | "Move all 12 →" with count | 🟡 | ✅ |
| T4 | Bulk apply sections don't validate before saving | Highlight unfilled section if toggle enabled but fields empty | 🔴 | ✅ |
| T5 | Search not persisted across sessions | `usePersistedState` | 🔴 | ✅ |
| T6 | Watermark column uses name heuristic only | Real DB type endpoint `/columns-with-types` | 🔴 | ✅ |
| T7 | Custom cron — no humanized preview | Show "Daily at 09:00 UTC" below cron input | 🟡 | ✅ |

---

### 4. Validation History (ValidationHistory)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| VH1 | Timeline color bar has no legend | Color swatches + step names above timeline | 🔴 | ✅ |
| VH2 | Sort direction not visible on column headers | ↑/↓ arrow on active sort column | 🔴 | ✅ |
| VH3 | "Rerun job" has no confirmation | Confirm modal showing last run error | 🟡 | ✅ |
| VH4 | Created incident has no link-back badge | "Incident #42 created" badge on the run row | 🟡 | ✅ |
| VH5 | Filters/sort/view not persisted | `usePersistedState` for all filter state | 🔴 | ✅ |
| VH6 | No "Follow job" real-time log stream | WebSocket subscribe on job select, live append | 🟡 | ⬜ |
| VH7 | No job comparison view | Select 2 runs → side-by-side breakdown | 🟢 | ⬜ |
| VH8 | Bulk rerun missing | Date range picker → rerun all failed in range | 🟢 | ⬜ |

---

### 5. Incident Triage Board (IncidentBoard)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| IB1 | Archive feature missing | is_archived flag, Archive tab, backend endpoint | 🔴 | ⬜ |
| IB2 | No bulk actions | Checkboxes → bulk assign, severity, resolve | 🔴 | ⬜ |
| IB3 | AI confidence score unexplained | Tooltip: "Confidence based on pattern analysis" | 🟡 | ✅ |
| IB4 | Assignee email not validated | onBlur email regex with red border | 🔴 | ✅ |
| IB5 | No preset filter buttons | "All / Critical / Unassigned / My Issues" quick pills | 🟡 | ✅ |
| IB6 | Drag-drop fails silently | Error toast with reason if API fails | 🔴 | ✅ |
| IB7 | Search/severity filter not persisted | `usePersistedState` | 🔴 | ✅ |
| IB8 | No "Snooze" feature | "Resolve for 24h, reopen if fires again" | 🟢 | ⬜ |
| IB9 | No related incidents link | "2 more incidents from same pipeline" link | 🟢 | ⬜ |

---

### 6. Data Connections (DataConnections)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| DC1 | Form doesn't reset on DB type switch | Clear stale fields when formType changes | 🔴 | ✅ |
| DC2 | "Test failed" shows no reason | Parse error type: credentials / timeout / unreachable | 🔴 | ✅ |
| DC3 | Bulk delete has no confirmation | ConfirmModal with connection names | 🔴 | ✅ |
| DC4 | File upload has no progress bar | `<progress>` element with bytes uploaded | 🟡 | ✅ |
| DC5 | Password toggle missing tooltip | `title="Show/hide password"` | 🟢 | ✅ |
| DC6 | Search/sort/view not persisted | `usePersistedState` | 🔴 | ✅ |
| DC7 | Connection health badge missing | Weekly ping job, green/amber/red badge on list | 🔴 | ⬜ |
| DC8 | No "Clone Connection" feature | Duplicate existing with minor tweaks | 🟢 | ⬜ |
| DC9 | Query runner results not paginated | Paginate results table (100 rows at a time) | 🟡 | ⬜ |

---

### 7. Data Lineage (DataLineage)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| DL1 | No "Clear Trace" button for column lineage | Button next to column field selector | 🟡 | ✅ |
| DL2 | Zoom level not shown | "Zoom: 120%" label next to +/− controls | 🟡 | ✅ |
| DL3 | SVG export gives no feedback | Success toast after file downloads | 🟢 | ✅ |
| DL4 | Status filter is stacked radio buttons | Horizontal toggle group: `[passed | failed | no_runs]` | 🟡 | ✅ |
| DL5 | Search/sort/view/filter not persisted | `usePersistedState` | 🔴 | ✅ |
| DL6 | No keyboard navigation on graph | Tab through nodes, Enter to select | 🟢 | ⬜ |
| DL7 | No lineage diff view | Compare 2 timestamps, show added/removed edges | 🟢 | ⬜ |

---

### 8. Scheduled Reports (ScheduledReports)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| SR1 | "Send Now" has no confirmation | ConfirmModal: "Send to X recipients?" | 🔴 | ✅ |
| SR2 | Recipient emails not validated | Split by comma, validate each, red border | 🔴 | ✅ |
| SR3 | No "Regenerate Summary" button | Button + "Generated by Gemini at HH:MM" footer | 🟡 | ✅ |
| SR4 | "Failed-only" toggle shows no affected count | "2 reports affected" badge | 🟡 | ✅ |
| SR5 | Search/sort not persisted | `usePersistedState` | 🔴 | ✅ |
| SR6 | No report preview before send | "Preview" modal with sample output | 🟢 | ⬜ |
| SR7 | Bulk delete shows count only | Show report names in confirmation | 🟡 | ✅ |

---

### 9. User Management (UserManagement)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| UM1 | Invite link has no copy button | "Copy" icon button with clipboard toast | 🔴 | ✅ |
| UM2 | Password strength lacks criteria tooltip | "Min 8 chars, 1 uppercase, 1 number, 1 special" | 🟡 | ✅ |
| UM3 | Role filter shows no user count per role | "Superadmin (2)" in dropdown options | 🟡 | ✅ |
| UM4 | No "Revoke All Sessions" button | Button in Sessions tab with confirmation | 🔴 | ✅ |
| UM5 | KPI cards not clickable to filter | onClick auto-filters list to that role/status | 🟡 | ✅ |
| UM6 | "Never logged in" vs "invited" indistinct | "Invited — awaiting first login" badge | 🟡 | ✅ |
| UM7 | Search/sort/view/tab not persisted | `usePersistedState` | 🔴 | ✅ |
| UM8 | No "Bulk Invite" via CSV upload | CSV upload → batch invite with roles | 🟢 | ⬜ |
| UM9 | No login history timeline | Per-user activity with date/IP/device | 🟢 | ⬜ |

---

### 10. Data Catalog (DataCatalog)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| CAT1 | PII tag has no definition tooltip | "PII = Personally Identifiable Information (SSN, email…)" | 🟡 | ✅ |
| CAT2 | "Failing" health badge has no drill-down | Link to show specific failure reason | 🔴 | ✅ |
| CAT3 | Search results mix terms and columns | Visual separator: "Terms" / "Columns" sections | 🟡 | ✅ |
| CAT4 | Category filter buttons don't filter | Wire onClick to filter the list | 🔴 | ✅ |
| CAT5 | Column profile bar has no tooltip | Hover: value + count + % of total | 🟡 | ✅ |
| CAT6 | Glossary changes no sync indicator | "Saving…" / "Saved ✓" inline indicator | 🟢 | ✅ |

---

### 11. Validation Marketplace (ValidationMarketplace)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| VM1 | Rule type badges have no explanation | `title="Unique: No duplicate values in column"` | 🟡 | ✅ |
| VM2 | "Apply Pack" has no preview | Diff modal: "12 added, 2 replaced" | 🔴 | ✅ |
| VM3 | Pack details fail silently | Error message + Retry button when rules don't load | 🔴 | ✅ |
| VM4 | Industry icons decorative only | Legend row below filter chips | 🟢 | ✅ |
| VM5 | Recommendations not ranked | Sort by confidence desc by default | 🟡 | ✅ |

---

### 12. Custom Agent Builder (CustomAgentBuilder)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| CA1 | JSON headers input has no validation | Syntax highlight + red border on invalid JSON | 🔴 | ✅ |
| CA2 | API key has no test button | "Test Key" → ping provider, show ✓ or ✗ | 🔴 | ✅ |
| CA3 | ✦ symbol means "free" — not obvious | Replace with "Free" badge | 🟢 | ✅ |
| CA4 | Deployed state resets on page reload | Persist deployed set to localStorage | 🟡 | ✅ |
| CA5 | No "Test Agent" before deploying | Send sample prompt, show response in modal | 🟢 | ⬜ |
| CA6 | No agent versioning | Save multiple versions, rollback capability | 🟢 | ⬜ |

---

### 13. AI Chat Playground (AIChatPlayground)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| ACP1 | Provider shows name but not model variant | "Gemini (1.5 Flash)" in selector | 🟡 | ✅ |
| ACP2 | No token cost estimate | "≈ $0.003" next to token count | 🟡 | ✅ |
| ACP3 | "Validate Tables" not in pipeline preview | Button to check if tables exist in connections | 🟡 | ✅ |
| ACP4 | No "Copy Chat" export | Copy conversation as markdown | 🟢 | ✅ |
| ACP5 | Prompt templates buried | Move to prominent position above chat | 🟡 | ✅ |
| ACP6 | No full-featured code editor | CodeMirror with syntax highlighting + line numbers | 🟢 | ⬜ |

---

### 14. Alert Settings (AlertSettings)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| AS1 | Bulk delete channels has no confirmation | ConfirmModal with channel names | 🔴 | ✅ |
| AS2 | "Test Alert" fails without reason | Show "401 Unauthorized" vs "Connection Timeout" | 🔴 | ✅ |
| AS3 | "Undo Delete" missing | Soft-delete for 7 days, restore button | 🟡 | ✅ |
| AS4 | Rate limit fields have no examples | "Max 10 per hour: if 50 fire, queue the rest" | 🟢 | ✅ |
| AS5 | SMTP config is a nested modal | Collapse to inline sub-section with toggle | 🟡 | ✅ |
| AS6 | Email digest options confusing | Clarify "Hourly Digest" vs "Daily Digest" with example times | 🟢 | ✅ |

---

### 15. System Health (SystemHealth)

| # | Issue | Fix | Priority | Status |
|---|-------|-----|----------|--------|
| SH1 | Log filter shows no counts | "All (45) | Warnings (12) | Errors (3)" | 🟡 | ✅ |
| SH2 | Threshold modal has no current-value bar | Show current CPU% vs threshold% inline | 🔴 | ✅ |
| SH3 | "Trigger Push Probe" is unexplained | `title="Send browser notification to verify services are down"` | 🟢 | ✅ |
| SH4 | Refresh interval fixed at 8s | Dropdown: 5s / 10s / 30s / 60s | 🟡 | ✅ |
| SH5 | Sparklines have no time window label | "Last 12 readings" below each sparkline | 🟢 | ✅ |
| SH6 | No service dependency graph | Show which services depend on which | 🟢 | ⬜ |

---

## Medium Improvements (1–3 days each)

| # | Feature | Pages | Priority | Status |
|---|---------|-------|----------|--------|
| M1 | Connection health badge (weekly ping) | DataConnections | 🔴 | ⬜ |
| M2 | Follow-job real-time stream | ValidationHistory | 🔴 | ⬜ |
| M3 | Bulk actions on IncidentBoard | IncidentBoard | 🔴 | ⬜ |
| M4 | Archive resolved incidents | IncidentBoard | 🔴 | ⬜ |
| M5 | Job comparison view | ValidationHistory | 🟡 | ⬜ |
| M6 | Smarter empty states (why empty) | All list pages | 🟡 | ⬜ |
| M7 | Keyboard navigation (arrow keys in tables) | Dashboard, ValidationHistory | 🟡 | ⬜ |
| M8 | "Dry Run" validation preview | PipelineWizard, TrendValidation | 🟡 | ⬜ |

---

## Bigger Improvements (1–2 weeks each)

| # | Feature | Priority | Status |
|---|---------|----------|--------|
| B1 | Onboarding / first-run 3-step checklist overlay | 🔴 | ⬜ |
| B2 | Column-level lineage drill-down (click table → column panel) | 🟡 | ⬜ |
| B3 | Incident "Snooze" feature | 🟡 | ⬜ |
| B4 | Glossary ↔ Lineage integration | 🟡 | ⬜ |
| B5 | Bulk user invite via CSV | 🟢 | ⬜ |
| B6 | Agent cost calculator | 🟢 | ⬜ |
| B7 | Report analytics (open rates, click-throughs) | 🟢 | ⬜ |
| B8 | Login history timeline per user | 🟢 | ⬜ |

---

## Implementation Notes

### Shared components to create/extend
- `ConfirmModal` — already exists, use consistently everywhere
- `EmptyState` — create reusable component: `<EmptyState icon title message action />`
- `usePersistedState` — created at `src/hooks/usePersistedState.ts`
- `ValidationHelper` — create `src/utils/validation.ts` with `isValidEmail`, `isValidCron`, `isValidJSON`

### Key localStorage keys added (user-namespaced: `aegis_ps_{userId}_{key}`)
| Key | Component | What |
|-----|-----------|------|
| `vh_search` | ValidationHistory | Search term |
| `vh_filter_status` | ValidationHistory | Status filter |
| `vh_time_range` | ValidationHistory | Time range |
| `vh_view_mode` | ValidationHistory | Card/table/timeline |
| `vh_sort_field` | ValidationHistory | Sort column |
| `vh_sort_dir` | ValidationHistory | Sort direction |
| `vh_jobs_per_page` | ValidationHistory | Rows per page |
| `ib_search` | IncidentBoard | Search term |
| `ib_severity` | IncidentBoard | Severity filter |
| `tv_search` | TrendValidation | Search term |
| `dc_search` | DataConnections | Search term |
| `dc_view_mode` | DataConnections | Card/table |
| `dc_sort_field` | DataConnections | Sort column |
| `dc_sort_dir` | DataConnections | Sort direction |
| `dc_items_per_page` | DataConnections | Items per page |
| `dl_search` | DataLineage | Search term |
| `dl_filter_status` | DataLineage | Status filter |
| `dl_view_mode` | DataLineage | Card/table |
| `dl_sort_field` | DataLineage | Sort column |
| `dl_sort_dir` | DataLineage | Sort direction |
| `dl_per_page` | DataLineage | Items per page |
| `sr_search` | ScheduledReports | Search term |
| `sr_sort_field` | ScheduledReports | Sort column |
| `sr_sort_dir` | ScheduledReports | Sort direction |
| `um_search` | UserManagement | Search term |
| `um_view_mode` | UserManagement | Card/table |
| `um_role_filter` | UserManagement | Role filter |
| `um_sort_field` | UserManagement | Sort column |
| `um_sort_dir` | UserManagement | Sort direction |
| `um_active_tab` | UserManagement | Users/Sessions tab |
| `pw_search` | PipelineWizard | Search term |
| `pw_sort_field` | PipelineWizard | Sort column |
| `pw_sort_dir` | PipelineWizard | Sort direction |
| `pw_per_page` | PipelineWizard | Items per page |
