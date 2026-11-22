# Script: generate_developer_execution_plan.py
# Generates the definitive developer execution backlog


import os
import json
import datetime

ARTIFACT_DIR = r"C:\Users\velmo\.gemini\antigravity\brain\432ac1cd-48bf-4ec9-b644-338a5bf4e9a4"
os.makedirs(ARTIFACT_DIR, exist_ok=True)

def write_execution_plan():
    content = """# Dequa Platform: Developer-Ready Execution Backlog & Technical Migration Plan
**Document ID:** DEQUA-CTO-EXEC-010  
**Author:** Chief Technology Officer (CTO) & Principal SaaS Architect  
**Date:** November 2026  
**Target:** Engineering Leads, Frontend Engineers, Backend Platform Engineers, QA SRE  
**Status:** READY FOR IMMEDIATE SPRINT EXECUTION  

---

> [!IMPORTANT]
> **CTO Executive Mandate: The Build Phase Begins**  
> We have completed all architectural audits. We have consensus across CPO, CTO, UX, and Investors.  
> Our strategy is validated: **We are building the unified AI-Powered Data Trust Platform**.  
> 
> **Zero Rewrites Rule:** Do NOT rewrite underlying validation algorithms, database pushdowns, or Celery pipelines. We are wrapping existing, battle-tested components into unified studios, right-sizing our navigation from 49 tabs down to 18 views across 6 hubs, and introducing an omnipresent `Cmd+J` AI assistant drawer.  
> 
> Maintain 100% test pass rate (340/340 pytest suite) and zero breaking API changes at every step.

---

## 1. Master Feature Disposition Matrix (All 49 Tabs / 64 Components)

| Feature / Tab | Current File | Target Action | Target Destination | Exact Implementation Changes |
| :--- | :--- | :---: | :--- | :--- |
| `dashboard` | `Dashboard.tsx` | **KEEP** | Hub 1: Home (`#tab=home`) | Add Executive Data Trust Center summary tile. |
| `reports` | `ScheduledReports.tsx` | **MOVE** | Hub 1: Home (`#tab=reports`) | Relocate tab into Home Hub; add 1-click board PDF dispatch. |
| `copilot-studio` | `CopilotPipelineStudio.tsx`| **MERGE** | Hub 2: Quality Studio (`#tab=pipeline-studio`) | Consolidate into `QualityStudio.tsx` as AI Mode toggle. |
| `pipelines` | `PipelineWizard.tsx` | **MERGE** | Hub 2: Quality Studio (`#tab=pipeline-studio`) | Consolidate into `QualityStudio.tsx` as Step Mode toggle. |
| `visual-canvas` | `VisualPipelineCanvas.tsx` | **MERGE** | Hub 2: Quality Studio (`#tab=pipeline-studio`) | Consolidate into `QualityStudio.tsx` as Canvas Mode toggle. |
| `history` | `ValidationHistory.tsx` | **KEEP** | Hub 2: Quality Studio (`#tab=runs`) | Add in-place triggers for Cell Diff modal and Auto-Fix drawer. |
| `data-diff` | `TabularDataDiff.tsx` | **CONVERT** | Modal in `ValidationHistory.tsx` | Render as `<TabularDataDiffModal isOpen={...} />`. |
| `self-healing` | `AutonomousSelfHealing.tsx` | **CONVERT** | Drawer in `ValidationHistory.tsx` | Render as slide-out remediation drawer on failed run logs. |
| `cicd-gate` | `CICDQualityGate.tsx` | **MERGE** | Hub 2: Quality Studio (`#tab=cicd-gitops`) | Group under Deploy tab in Quality Studio. |
| `gitops` | `GitOpsPanel.tsx` | **MERGE** | Hub 2: Quality Studio (`#tab=cicd-gitops`) | Tab 2 under Deploy in Quality Studio. |
| `marketplace` | `ValidationMarketplace.tsx` | **CONVERT** | Drawer in `PipelineStudio` | Opens as a side drawer when user clicks "Browse Rule Packs". |
| `synthetic-data`| `SyntheticDataStudio.tsx` | **CONVERT** | Modal in `PipelineStudio` | Opens as modal when user clicks "Generate Chaos Test Data". |
| `incidents` | `IncidentBoard.tsx` | **KEEP** | Hub 3: Observability (`#tab=incidents`) | Embed `AnomalyRCASuite` inside incident card details drawer. |
| `anomaly-rca` | `AnomalyRCASuite.tsx` | **CONVERT** | Drawer in `IncidentBoard.tsx` | Render inside `<IncidentDetailsDrawer>` component. |
| `metrics` | `MetricsObservability.tsx`| **KEEP** | Hub 3: Observability (`#tab=metrics`) | Core SRE metrics, DQS score breakdown, and downtime MTTR. |
| `trends` | `TrendValidation.tsx` | **KEEP** | Hub 3: Observability (`#tab=trends`) | Statistical volume anomaly bands and time-series drifts. |
| `health` | `SystemHealth.tsx` | **MOVE** | Hub 3: Observability (`#tab=system-health`) | Move from Settings into Observability; combine with FinOps. |
| `finops` | `FinOpsCostManager.tsx` | **MERGE** | Hub 3: Observability (`#tab=system-health`) | Render as sub-tab "Warehouse Spend & Credits". |
| `bi-validation` | `BIValidationPanel.tsx` | **MOVE** | Hub 3: Observability (`#tab=bi-validation`) | Move under Observability; reconciles Tableau/PowerBI vs DB. |
| `catalog` | `DataCatalog.tsx` | **KEEP** | Hub 4: Data Intelligence (`#tab=catalog`) | Embed Data Mesh domain filters and Lakehouse specs tab. |
| `data-mesh` | `DataMeshStudio.tsx` | **MERGE** | Filter in `DataCatalog.tsx` | Convert domain governance into primary filter in catalog. |
| `lakehouse` | `LakehouseInspector.tsx` | **MERGE** | Tab in `DataCatalog.tsx` | Render as "Lakehouse Metadata" tab inside table detail view. |
| `lineage` | `DataLineage.tsx` | **MERGE** | Hub 4: Data Intelligence (`#tab=lineage`) | Merge with Column Lineage into `UnifiedLineageStudio.tsx`. |
| `column-lineage`| `ColumnLineageBlastRadius.tsx`| **MERGE** | Hub 4: Data Intelligence (`#tab=lineage`) | Column ports & blast radius simulator inside Lineage Studio. |
| `data-contracts`| `DataContractManager.tsx` | **MERGE** | Hub 4: Data Intelligence (`#tab=contracts`) | Lean YAML editor & compliance badges under Contracts tab. |
| `schema-registry`| `SchemaRegistryExplorer.tsx` | **MERGE** | Hub 4: Data Intelligence (`#tab=contracts`) | Version history & schema diff inspector under Contracts tab. |
| `connections` | `DataConnections.tsx` | **KEEP** | Hub 5: Data Platform (`#tab=connections`) | Database, Cloud Warehouse, Object Storage, and local uploads. |
| `scratchpad` | `SqlScratchpad.tsx` | **MERGE** | Hub 5: Data Platform (`#tab=sql-studio`) | Consolidate into `SQLStudio.tsx` with engine mode selector. |
| `query-federation`| `QueryFederationStudio.tsx`| **MERGE** | Hub 5: Data Platform (`#tab=sql-studio`) | DuckDB cross-source virtual engine toggle in `SQLStudio.tsx`. |
| `cdc` | `CDCConnectorManager.tsx` | **MERGE** | Hub 5: Data Platform (`#tab=streaming-cdc`) | Connectors tab inside real-time streaming hub. |
| `streaming` | `StreamingDLQManager.tsx` | **MERGE** | Hub 5: Data Platform (`#tab=streaming-cdc`) | Lag metrics & 1-click poison pill DLQ triage tab. |
| `orchestration` | `OrchestrationManager.tsx` | **KEEP** | Hub 5: Data Platform (`#tab=orchestration`) | Declarative DAG pipeline scheduler. |
| `reverse-etl` | `ReverseEtlManager.tsx` | **MOVE** | Hub 5: Data Platform (`#tab=reverse-etl`) | Retained as operational activation engine tab. |
| `playground` | `AIChatPlayground.tsx` | **CONVERT** | Global Drawer (`Cmd+J`) | Transformed into `<OmniPresentAIDrawer>` accessible everywhere. |
| `testing` | `AIDataTesting.tsx` | **MERGE** | Hub 6: AI Workspace (`#tab=ai-profiling`) | Automated table profiling & baseline assertion generator. |
| `agents` | `CustomAgentBuilder.tsx` | **MOVE** | Hub 6: AI Workspace (`#tab=ai-advanced`) | Custom CrewAI agent personas tab in AI Workspace. |
| `model-eval` | `ModelEvaluation.tsx` | **MOVE** | Hub 6: AI Workspace (`#tab=ai-advanced`) | Golden dataset LLM benchmark tab in AI Workspace. |
| `vector-rag` | `VectorRAGInspector.tsx` | **MOVE** | Hub 6: AI Workspace (`#tab=ai-advanced`) | Embedding drift & RAG quality tab in AI Workspace. |
| `access-control`| `ABACSecurityStudio.tsx` | **MERGE** | Modal/Settings (`#tab=settings-security`)| Merged with PII Governance into unified Security Center. |
| `pii-governance`| `PIIGovernanceStudio.tsx` | **MERGE** | Modal/Settings (`#tab=settings-security`)| Automated PII detection linked to dynamic masking policies. |
| `management` | `UserManagement.tsx` | **KEEP** | Settings (`#tab=settings-users`) | Tenant team members, RBAC roles, invitations, and SSO. |
| `alerts` | `AlertSettings.tsx` | **MERGE** | Settings (`#tab=settings-integrations`) | Consolidated outbound notification channels. |
| `ticket-integrations`| `TicketIntegrationSettings.tsx`| **MERGE** | Settings (`#tab=settings-integrations`) | Two-way sync with Jira, ServiceNow, and Azure DevOps. |
| `developer` | `DeveloperPortal.tsx` | **KEEP** | Settings (`#tab=settings-developer`) | API keys, bearer tokens, SDK code snippets, Swagger. |
| `license` | `LicenseSettings.tsx` | **KEEP** | Settings (`#tab=settings-license`) | Enterprise on-prem license activation. |
| `billing` | `BillingSettings.tsx` | **KEEP** | Settings (`#tab=settings-billing`) | SaaS subscription tiers and Stripe billing. |
| `docs` | `Documentation.tsx` | **KEEP** | Global Header / Help Modal | Enterprise documentation and guides. |

---

## 2. Exact Frontend File Changes

### Files to Create (6 New Consolidated Primitives)
1. **`frontend/src/components/OmniPresentAIDrawer.tsx` (New):**  
   Global slide-out drawer triggered by `Cmd+J` or top-header chat icon. Preserves conversation history in `localStorage`, injects active context (selected table, active tenant, run errors), and features an agent persona selector.
2. **`frontend/src/components/SQLStudio.tsx` (New):**  
   Consolidates `SqlScratchpad.tsx` and `QueryFederationStudio.tsx`. Monaco editor with an engine mode toggle: `[ Direct Database Pushdown | Virtual Warehouse (DuckDB Federation) ]`.
3. **`frontend/src/components/QualityStudio.tsx` (New):**  
   Unified container for the Quality lifecycle (`Build`, `Validate`, `Observe`, `Deploy`). Houses the Canvas / Step view switcher, Step 4 rule generation, and embedded diff modals.
4. **`frontend/src/components/UnifiedLineageStudio.tsx` (New):**  
   Consolidates `DataLineage.tsx` and `ColumnLineageBlastRadius.tsx` into an interactive ReactFlow canvas supporting table-level graphs with expandable column ports.
5. **`frontend/src/components/ExecutiveDataTrustCenter.tsx` (New):**  
   The executive CDO/VP Data single-pane surface in `Home`: DQS score, SLA attainment, open risks, failing domains, and board-ready PDF generation.
6. **`frontend/src/components/PersonaSwitcher.tsx` (New):**  
   Top-nav dropdown allowing users to select their persona (`Data Engineer | QA | Analyst | SRE | Executive`), dynamically setting their default landing hub.

### Files to Modify
1. **`frontend/src/App.tsx`:**  
   Update `HUBS` array to the 6 target hubs, define 18 active `Tab` types, register legacy redirect router, mount `<OmniPresentAIDrawer>` globally.
2. **`frontend/src/services/api.ts`:**  
   Add unified query execution endpoint call `apiService.executeQuery({ engine: 'direct' | 'federated', sql, connectionId })`.
3. **`frontend/src/components/IncidentBoard.tsx`:**  
   Import and render `AnomalyRCASuite` directly inside `<IncidentDetailsDrawer>`.
4. **`frontend/src/components/ValidationHistory.tsx`:**  
   Import and render `TabularDataDiff` as an in-place modal and `AutonomousSelfHealing` as a remediation drawer.
5. **`frontend/src/components/DataCatalog.tsx`:**  
   Add domain filter pills (Data Mesh) and a "Lakehouse Metadata" tab inside the table detail drawer.

### Files to Safely Archive / Prune
1. `FormatConverterStep.tsx` $\rightarrow$ Consolidated into Pipeline Source selection.
2. `TableObservabilityPanel.tsx` $\rightarrow$ Consolidated into Data Catalog table preview.

---

## 3. Exact Route & Navigation Changes in `App.tsx`

### New `type Tab` Definition (18 Core Primary Views)
```typescript
export type Tab =
  // Hub 1: Home
  | 'trust-center' | 'reports'
  // Hub 2: Quality Studio
  | 'pipeline-studio' | 'runs' | 'cicd-gitops'
  // Hub 3: Observability
  | 'incidents' | 'metrics' | 'trends' | 'system-health' | 'bi-validation'
  // Hub 4: Data Intelligence
  | 'catalog' | 'lineage' | 'contracts'
  // Hub 5: Data Platform
  | 'connections' | 'sql-studio' | 'streaming-cdc' | 'orchestration' | 'reverse-etl'
  // Hub 6: AI Workspace
  | 'ai-copilot' | 'ai-profiling' | 'ai-advanced';
```

### New `HUBS` Configuration Array
```typescript
export const HUBS: Hub[] = [
  {
    key: 'home',
    label: 'Home',
    icon: LayoutDashboard,
    description: 'Executive Data Trust Center, SLAs, and scheduled reports',
    tabs: ['trust-center', 'reports'],
    tint: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
  },
  {
    key: 'quality',
    label: 'Quality Studio',
    icon: Layers,
    description: 'Build, validate, observe, and deploy data validation pipelines',
    tabs: ['pipeline-studio', 'runs', 'cicd-gitops'],
    tint: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400'
  },
  {
    key: 'observability',
    label: 'Observability',
    icon: Activity,
    description: 'Incidents, Anomaly RCA, SRE telemetry, trends, and BI validation',
    tabs: ['incidents', 'metrics', 'trends', 'system-health', 'bi-validation'],
    tint: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
  },
  {
    key: 'intelligence',
    label: 'Data Intelligence',
    icon: BookOpen,
    description: 'Data catalog, mesh domains, column lineage, and data contracts',
    tabs: ['catalog', 'lineage', 'contracts'],
    tint: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
  },
  {
    key: 'platform',
    label: 'Data Platform',
    icon: Boxes,
    description: 'Connections, SQL Studio, CDC streaming, orchestration, and Reverse ETL',
    tabs: ['connections', 'sql-studio', 'streaming-cdc', 'orchestration', 'reverse-etl'],
    tint: 'bg-teal-50 text-teal-600 dark:bg-teal-950/50 dark:text-teal-400'
  },
  {
    key: 'ai',
    label: 'AI Workspace',
    icon: MessageSquare,
    description: 'Conversational copilot, NL rule builder, profiling, and agent studio',
    tabs: ['ai-copilot', 'ai-profiling', 'ai-advanced'],
    tint: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
  }
];
```

---

## 4. Backend API Changes & Backwards Compatibility

### Unified Query Execution Router (`backend/app/api/router.py`)
Add the consolidated query endpoint while retaining existing endpoints as aliases:

```python
@router.post("/query/execute")
async def execute_query(
    payload: QueryExecutionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    \"\"\"
    Consolidated query execution handler supporting:
    - engine='direct': Pushes SQL down to native database connection.
    - engine='federated': Vectorized cross-source zero-copy join via DuckDB & Arrow.
    \"\"\"
    if payload.engine == "federated":
        return await query_federation_service.execute_federated_sql(
            tenant_id=current_user.tenant_id,
            sql=payload.sql
        )
    else:
        return await connection_service.execute_adhoc_query(
            connection_id=payload.connection_id,
            tenant_id=current_user.tenant_id,
            sql=payload.sql,
            limit=payload.limit or 500
        )
```

Existing endpoints (`/api/v1/connections/:id/execute` and `/api/v1/federation/query`) remain active and internally call `execute_query` to ensure 100% backward compatibility.

---

## 5. Database Schema Impact & Migrations

**Zero Breaking Migrations Required.**  
The consolidation operates cleanly on top of the existing PostgreSQL schema:
1. `pipelines`, `validation_jobs`, `connections`, `data_contracts`, and `incidents` tables require no schema changes.
2. Optional additive migration: Add `default_persona` (string, default `'data_engineer'`) to the `users` table to persist role-based default landing preferences across browser sessions.

---

## 6. Testing & QA Regression Strategy

1. **Backend Verification:** Execute full automated test suite after each sprint merge:
   ```powershell
   python -m pytest backend/tests/ -q
   # Target: 340 passed, 0 failed, 0 skipped
   ```
2. **Deep-Link Regression Test:** Automated Playwright test verifying that all 49 legacy hash links (`#tab=copilot-studio`, `#tab=scratchpad`, `#tab=column-lineage`) seamlessly redirect to their new consolidated studios without 404 or state errors.
3. **Multi-Tenancy Sanity Check:** Verify that persona switcher and drawer state are completely scoped to `tenant_id` and do not leak across users.

---

## 7. Developer-Ready Sprint Backlog (JIRA Ready with Story Points)

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│ SPRINT 1: NAVIGATION FOUNDATION & QUICK WINS (18 Story Points)                                  │
├──────────┬────────────────────────────────────────────────────────────────────────────┬─────────┤
│ Ticket   │ Description & Acceptance Criteria                                          │ Points  │
├──────────┼────────────────────────────────────────────────────────────────────────────┼─────────┤
│ DEQ-101  │ Build <OmniPresentAIDrawer> with Cmd+J global shortcut and context inject  │ 5 pts   │
│ DEQ-102  │ Merge SqlScratchpad & QueryFederationStudio into <SQLStudio> with toggle   │ 3 pts   │
│ DEQ-103  │ Embed AnomalyRCASuite inside IncidentBoard details drawer                  │ 2 pts   │
│ DEQ-104  │ Embed TabularDataDiff modal into ValidationHistory mismatch rows           │ 2 pts   │
│ DEQ-105  │ Restructure App.tsx HUBS into the 6 target hubs with 18 tabs               │ 3 pts   │
│ DEQ-106  │ Implement legacy hash parameter redirect router in App.tsx                 │ 2 pts   │
│ DEQ-107  │ Move SystemHealth and FinOps into Observability Hub                        │ 1 pt    │
└──────────┴────────────────────────────────────────────────────────────────────────────┴─────────┘

┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│ SPRINT 2: DATA INTELLIGENCE & OBSERVABILITY CONSOLIDATION (24 Story Points)                     │
├──────────┬────────────────────────────────────────────────────────────────────────────┬─────────┤
│ Ticket   │ Description & Acceptance Criteria                                          │ Points  │
├──────────┼────────────────────────────────────────────────────────────────────────────┼─────────┤
│ DEQ-201  │ Merge DataLineage & ColumnLineageBlastRadius into <UnifiedLineageStudio>   │ 8 pts   │
│ DEQ-202  │ Add Data Mesh domain filter dropdown to DataCatalog                        │ 3 pts   │
│ DEQ-203  │ Embed Lakehouse metadata tab inside DataCatalog table detail drawer        │ 3 pts   │
│ DEQ-204  │ Combine DataContractManager & SchemaRegistryExplorer into Contracts Tab    │ 5 pts   │
│ DEQ-205  │ Relocate BIValidationPanel as Tab 4 inside Observability Hub               │ 3 pts   │
│ DEQ-206  │ Combine AlertSettings and TicketIntegrationSettings in Settings            │ 2 pts   │
└──────────┴────────────────────────────────────────────────────────────────────────────┴─────────┘

┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│ SPRINT 3: QUALITY STUDIO & PERSONA NAVIGATION (32 Story Points)                                 │
├──────────┬────────────────────────────────────────────────────────────────────────────┬─────────┤
│ Ticket   │ Description & Acceptance Criteria                                          │ Points  │
├──────────┼────────────────────────────────────────────────────────────────────────────┼─────────┤
│ DEQ-301  │ Create <QualityStudio> container with Build/Validate/Observe/Deploy tabs   │ 8 pts   │
│ DEQ-302  │ Harmonize PipelineWizard, Canvas, and Copilot into single state engine     │ 8 pts   │
│ DEQ-303  │ Embed ValidationMarketplace pack browser as side drawer in Step 4          │ 3 pts   │
│ DEQ-304  │ Embed SyntheticDataStudio chaos generator as modal in Step 4               │ 3 pts   │
│ DEQ-305  │ Position ReverseEtlManager cleanly inside Data Platform Hub                │ 2 pts   │
│ DEQ-306  │ Build <PersonaSwitcher> in top nav with smart default landing routes       │ 5 pts   │
│ DEQ-307  │ Embed AutonomousSelfHealing SQL patch generator inside run failure logs    │ 3 pts   │
└──────────┴────────────────────────────────────────────────────────────────────────────┴─────────┘

┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│ SPRINT 4: EXECUTIVE TRUST CENTER & ENTERPRISE HARDENING (20 Story Points)                       │
├──────────┬────────────────────────────────────────────────────────────────────────────┬─────────┤
│ Ticket   │ Description & Acceptance Criteria                                          │ Points  │
├──────────┼────────────────────────────────────────────────────────────────────────────┼─────────┤
│ DEQ-401  │ Build <ExecutiveDataTrustCenter> surface in Home                           │ 8 pts   │
│ DEQ-402  │ Implement 1-Click Board-Ready PDF report generation and email dispatch     │ 5 pts   │
│ DEQ-403  │ Run comprehensive 340-test regression verification & Playwright deep links │ 3 pts   │
│ DEQ-404  │ Update user onboarding walkthrough tour and API Swagger docs               │ 2 pts   │
│ DEQ-405  │ Perform bundle optimization and prune dead components                      │ 2 pts   │
└──────────┴────────────────────────────────────────────────────────────────────────────┴─────────┘
```

**Total Backlog:** 94 Story Points across 4 Sprints (8 Weeks).  
**Sprint 1 is ready for immediate engineering takeoff.**
"""
    filepath = os.path.join(ARTIFACT_DIR, "developer_execution_plan.md")
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(content.strip() + "\n")
    
    meta_path = filepath + ".metadata.json"
    meta = {
        "summary": "Developer-ready CTO execution plan and technical migration backlog: master disposition matrix, exact frontend file changes, route changes in App.tsx, unified API endpoints, and a 94-point JIRA sprint backlog (Sprints 1-4).",
        "updatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "userFacing": True
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print(f"[OK] developer_execution_plan.md generated ({len(content)} chars)")

if __name__ == "__main__":
    write_execution_plan()
