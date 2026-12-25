# Dequa AI Inventory — Complete Feature Catalog
**Generated:** 2026-11-21  
**Auditor:** Chief Product Officer, Principal UX Architect, AI Product Architect  
**Platform Version:** Dequa Data Trust Platform v1.1.0  

---

## Executive Summary

This inventory catalogs every artificial intelligence, machine learning, and natural language capability across the Dequa platform. Prior to this audit, AI functionality was fragmented across three competing chat interfaces, disconnected drawers, and conflicting naming conventions ("AI Copilot", "Copilot Studio", "AI Workspace", "AI Studio").

This catalog establishes the architectural taxonomy and baseline for unifying the AI experience into two clearly differentiated pillars:
1. **AI Copilot (The Assistant):** Universal, contextual, ambient helper accessible everywhere via `Cmd+J`.
2. **AI Engineering Hub (The Studio):** Dedicated workspace for building, evaluating, and governing custom AI models, agents, vector embeddings, and synthetic data.

---

## Complete AI Feature Catalog

| ID | Feature Name | Core Component | Screen Location | Primary Users | Secondary Users | Business Value | Usage Frequency | State Before Refactor |
|:---|:---|:---|:---|:---|:---|:---|:---|:---|
| **AI-01** | **OmniPresent AI Copilot** | `OmniPresentAIDrawer.tsx` | Global (`Cmd+J` / Top Nav) | All Data Practitioners | SREs, Executives | Instant query generation, failure explanation, root cause analysis without page leave | Daily (multiple times/hr) | Slide-out drawer with 4 personas, page telemetry |
| **AI-02** | **AI Engineering Hub** | `App.tsx` (Hub `ai`) | Left Sidebar Hub | AI/ML Engineers, Data Engineers | Platform Architects | Centralized hub for building, benchmarking, and governing AI assets | Weekly / Project-driven | Confusingly labeled "AI Workspace" with "Chat" as tab 1 |
| **AI-03** | **Custom Agent Builder** | `CustomAgentBuilder.tsx` | AI Hub → `agents` | Platform Architects | Automation Engineers | Autonomous operational agents replacing manual remediation playbooks | Monthly / Setup | Table/card view of custom personas with tool assignments |
| **AI-04** | **Model Evaluation & Benchmarking** | `ModelEvaluation.tsx` | AI Hub → `model-eval` | AI Architects, FinOps | Security Officers | Side-by-side LLM benchmark on latency, cost, and hallucination | Bi-weekly / Model updates | Matrix comparing Ollama, Gemini, OpenAI, Claude, Groq |
| **AI-05** | **Vector DB & RAG Inspector** | `VectorRAGInspector.tsx` | AI Hub → `vector-rag` | RAG Engineers | Search Developers | Audits vector drift, orphan chunks, and semantic retrieval relevance (MRR/NDCG) | Continuous / Weekly | Vector collection metrics, drift trend charts |
| **AI-06** | **Synthetic Data & Chaos Studio** | `SyntheticDataStudio.tsx` | AI Hub → `synthetic-data` | QA Engineers | Pipeline Developers | Stress-tests pipelines with referentially intact mock data and anomalies | Pre-deployment / Sprints | Schema presets, chaos mutation toggles (nulls, drift) |
| **AI-07** | **AI Data Testing & Profiling** | `AIDataTesting.tsx` | AI Hub → `testing` | Data Quality Engineers | Analytics Engineers | Automated table profiling, NL rule generation, PSI/KS drift check | Daily pipeline authoring | 9 specialized tools (Profiler, NL Builder, SQL Advisor) |
| **AI-08** | **AI Prompt Lab & Testbed** | `AIChatPlayground.tsx` | AI Hub → `playground` | Prompt Engineers | Pipeline Developers | Authoring, testing, and debugging prompt templates with `@` database context | When developing workflows | Full-page chat with token cost and model selector |
| **AI-09** | **Validation Rule Marketplace** | `Marketplace.tsx` | AI Hub → `marketplace` | All Data Engineers | New Onboarding Teams | 1-click import of certified industry rule packs (Fintech, Health, E-com) | Initial setup / Expansion | Catalog cards with 1-click install |
| **AI-10** | **Autonomous Pipeline Copilot** | `CopilotPipelineStudio.tsx` | Quality Hub → `copilot-studio` | Data Engineers | ETL Developers | Smart column mapping, automated diff strategy, and live DAG simulation | Pipeline authoring | Confusingly named "Copilot Studio ✨" |
| **AI-11** | **Self-Healing Pipeline Engine** | `SelfHealingPipeline.tsx` | Quality Hub → `self-healing` | SREs, Data Engineers | On-Call Engineers | Automated schema drift remediation and self-healing SQL patches | Incident response | Drift cards with auto-generated SQL repair scripts |
| **AI-12** | **Anomaly Root Cause Analysis (RCA)** | `AnomalyRcaStudio.tsx` | Observability Hub → `anomaly-rca` | Data SREs | Operations Leads | Multi-dimensional anomaly clustering and root-cause attribution | Incident investigation | Dimension variance heatmaps, correlated metrics |
| **AI-13** | **AI Diagnostics Drawer** | `AIDiagnosticsDrawer.tsx` | Job Run Modals / Drawers | Support Engineers | Pipeline Authors | Line-level diagnostics for failed validation jobs with PII masking | Job failure review | Slide-over drawer with logs, PII masking, fix SQL |
| **AI-14** | **SQL Studio Advisor** | `ScratchpadStudio.tsx` | Platform Hub → `scratchpad` | Analytics Engineers | BI Developers | Pushdown query optimization, index recommendations, schema hints | Daily querying | Integrated SQL editor with execution plans and hints |
| **AI-15** | **Floating Chat Widget** | `FloatingChatWidget.tsx` | Bottom-Right Floating Bubble | All Users | Visitors | Legacy floating chat popover | Daily | **Redundant duplicate** of OmniPresent AI Copilot |
| **AI-16** | **AI Provider Configuration** | `LLMProviderSettings.tsx` | Settings Hub → `llm-config` | Tenant Admins | Superadmins | LLM API key governance, model routing, and local fallback configuration | Administrative setup | Provider cards (OpenAI, Gemini, Ollama, Groq, etc.) |
| **AI-17** | **PII Discovery & Governance** | `PiiGovernanceStudio.tsx` | Intelligence Hub → `pii-governance` | Data Stewards | Compliance Officers | Automated sensitive data detection (SSN, Email, Cards) and masking rules | Weekly audits | Entity classification table with masking policy actions |

---

## Detailed Profiles of Key AI Subsystems

### 1. OmniPresent AI Copilot (`OmniPresentAIDrawer.tsx`)
* **Role:** Universal Contextual Assistant.
* **Invocation:** Keyboard shortcut `Cmd+J` (or `Ctrl+J`), top navigation header button (`✨ AI Copilot ⌘J`), or floating trigger.
* **Context Awareness:** Automatically extracts and injects active workspace tab (`activeTab`), deployment environment (`environment`), and tenant context into the system prompt.
* **Specialized Personas:**
  1. `✨ Data Copilot` (General data trust & reconciliation guidance)
  2. `⚡ SQL & DuckDB Expert` (Pushdown queries, zero-copy federation, comparative assertions)
  3. `🔍 Anomaly & SRE Lead` (Incident root-cause analysis, dimension isolation, self-healing SQL)
  4. `🛡️ Governance & PII Steward` (Data contracts, GDPR/HIPAA compliance, masking policies)
* **Action Handlers:** Direct "Send to SQL Studio" code export, 1-click clipboard copy, and tab switching.

### 2. AI Engineering Hub (Formerly "AI Workspace", `App.tsx`)
* **Role:** AI Infrastructure & Development Environment.
* **Access Point:** Left sidebar primary navigation under the `Brain` icon.
* **Architecture:** Host container for 7 specialized engineering sub-studios:
  1. `Custom Agents`: Building autonomous agent personas with custom tools and memory.
  2. `Model Validation`: Empirical benchmarking of LLMs across latency, cost, and accuracy.
  3. `Vector & RAG`: Inspecting vector embedding drift, orphan chunks, and semantic retrieval relevance.
  4. `Synthetic & Chaos`: Synthesizing stress-test datasets and injecting controlled chaos mutations.
  5. `Data Testing`: Table profilers, natural language assertion builders, and schema drift analyzers.
  6. `Prompt Lab`: Interactive prompt template development with database `@` mentions and token cost accounting.
  7. `Marketplace`: Curated validation rule packs and pipeline templates.

### 3. Autonomous Pipeline Copilot (`CopilotPipelineStudio.tsx`)
* **Role:** Interactive reconciliation and pipeline creation engine.
* **Location:** Quality Studio Hub → `copilot-studio`.
* **Capability:** Smart schema matching across disparate databases (e.g. Postgres to Snowflake), reconciliation strategy auto-selection (Full, Row Count, Schema Only, Aggregate), and live DAG visual execution.
* **Confusion Root Cause:** Previously branded as "Copilot Studio ✨", leading users to mistake it for the general conversational AI Copilot.

---

## Architectural Classification

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       DEQUA UNIFIED AI ARCHITECTURE                         │
├──────────────────────────────────────┬──────────────────────────────────────┤
│               PILLAR 1               │               PILLAR 2               │
│          DEQUA AI COPILOT            │         AI ENGINEERING HUB           │
│        (The Ambient Assistant)       │         (The Builder Studio)         │
├──────────────────────────────────────┼──────────────────────────────────────┤
│ • Universal access via Cmd+J         │ • Dedicated primary sidebar hub      │
│ • Context-aware to active page       │ • Custom Agent Builder               │
│ • 4 Specialized Expert Personas      │ • Model Evaluation & Benchmarks      │
│ • Explain failures & suggest fixes   │ • Vector DB & RAG Inspector          │
│ • Inline query & rule generation     │ • Synthetic Data & Chaos Studio      │
│ • Direct "Send to SQL Studio" action │ • AI Data Testing & NL Profiler      │
│ • Zero-data retention guarantee      │ • Prompt Lab & Template Testbed      │
│ • Single source of conversational AI │ • Pre-built Rule Marketplace         │
└──────────────────────────────────────┴──────────────────────────────────────┘
```
