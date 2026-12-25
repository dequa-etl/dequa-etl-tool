# Dequa AI Overlap & Rationalization Report
**Generated:** 2026-11-21  
**Auditor:** Chief Product Officer, Principal UX Architect, AI Product Architect  
**Platform Version:** Dequa Data Trust Platform v1.1.0  

---

## 1. AI Feature Overlap Matrix

The following matrix quantifies the functional and conceptual overlap across AI features in Dequa prior to refactoring:

| Feature A | Feature B | Overlap % | Functional Conflict / Redundancy | Resolution / Merge Action |
|:---|:---|:---:|:---|:---|
| **FloatingChatWidget** | **OmniPresentAIDrawer** | **95%** | Both render a global, floating conversational interface accessible on every page, with separate message histories, duplicate LLM calls, and different provider selectors. | **MERGE / RETIRE DUPLICATE:** Unify the floating button to act as the direct launcher for `OmniPresentAIDrawer`. Eliminate duplicate chat state. |
| **AIChatPlayground** ("Chat") | **OmniPresentAIDrawer** | **80%** | Both present a general conversational prompt box to answer ETL and SQL questions. Having "Chat" as tab 1 in "AI Workspace" makes the entire hub look like a duplicate of the Copilot. | **REFOCUS & RENAME:** Reposition `AIChatPlayground` to **"Prompt Lab & Testbed"** dedicated to authoring prompt templates with database context, token cost estimation, and script generation. |
| **CopilotPipelineStudio** ("Copilot Studio") | **OmniPresentAIDrawer** | **45%** (Name Collision) | "Copilot Studio" in Quality Studio collides with "AI Copilot" in the header. Users cannot tell which one creates pipelines and which one answers questions. | **RENAME TAB:** Rename from "Copilot Studio ✨" to **"Pipeline Copilot"** (or "Auto Pipeline Builder"). Clarify subtitle to "Continuous Data Guard & Reconciliation DAG". |
| **CustomAgentBuilder** | **AI Workspace Hub** | **30%** (Hierarchy) | Custom Agent Builder was buried at the end of the AI Workspace tab list, while it is actually the flagship capability of the engineering studio. | **RE-ORDER:** Elevate **Custom Agents** to Tab 1 of the AI Engineering Hub, establishing an immediate engineering mental model. |
| **NL Rule Builder** (`AIDataTesting`) | **Copilot Rule Generation** | **70%** | Users can ask Copilot "Suggest 5 rules" or go to Data Testing → NL Rule Builder. | **CLEAR DIVISION OF LABELS:** Copilot provides conversational, ad-hoc rule suggestions in the drawer. Data Testing provides full batch table profiling, PSI/KS drift checks, and rule persistence into pipelines. |
| **Anomaly RCA Studio** | **Copilot SRE Persona** | **60%** | Both diagnose pipeline failures and anomalous metrics. | **COMPLEMENTARY INTEGRATION:** SRE Persona in Copilot acts as an interactive concierge that deep-links directly into Anomaly RCA Studio with pre-filtered dimensions. |
| **SQL Advisor** (`ScratchpadStudio`) | **Copilot SQL Persona** | **55%** | Both generate and optimize SQL queries and explain pushdown execution plans. | **ACTION DISPATCH:** Copilot's SQL code blocks include a "Send to SQL Studio" action button that dispatches directly to Scratchpad with zero copy-pasting. |
| **AIDiagnosticsDrawer** | **Copilot Incident RCA** | **65%** | Both provide root-cause analysis for failed validation runs. | **SPECIALIZED ROLES:** `AIDiagnosticsDrawer` is job-execution-specific (opened from run logs with PII masking and raw data diffs). Copilot is platform-wide conversational reasoning. |

---

## 2. Clutter Decisions: KEEP, MERGE, REMOVE

### KEEP List (High Value, Differentiated Capabilities)
1. **OmniPresentAIDrawer (`OmniPresentAIDrawer.tsx`)**
   - *Status:* **KEEP as CANONICAL AI COPILOT**.
   - *Reasoning:* Best-in-class slide-out drawer architecture, 4 specialized personas, page context awareness, `Cmd+J` hotkey, non-intrusive.
2. **Custom Agent Builder (`CustomAgentBuilder.tsx`)**
   - *Status:* **KEEP as FLAGSHIP of AI ENGINEERING HUB**.
   - *Reasoning:* Core enterprise capability allowing organizations to deploy autonomous remediation personas with custom tools and API keys.
3. **Model Evaluation & Benchmarking (`ModelEvaluation.tsx`)**
   - *Status:* **KEEP in AI ENGINEERING HUB**.
   - *Reasoning:* Essential FinOps and model governance tool comparing latency, cost, and accuracy across LLMs.
4. **Vector DB & RAG Inspector (`VectorRAGInspector.tsx`)**
   - *Status:* **KEEP in AI ENGINEERING HUB**.
   - *Reasoning:* Cutting-edge enterprise RAG auditing (embedding drift, orphan chunks, retrieval relevance).
5. **Synthetic Test Data & Chaos Studio (`SyntheticDataStudio.tsx`)**
   - *Status:* **KEEP in AI ENGINEERING HUB**.
   - *Reasoning:* Critical for GDPR-compliant testing and stress-testing pipelines with controlled anomalies.
6. **AI Data Testing & Profiler (`AIDataTesting.tsx`)**
   - *Status:* **KEEP in AI ENGINEERING HUB**.
   - *Reasoning:* High-velocity table profiler, drift analyzer, and rule generator.
7. **Autonomous Pipeline Copilot (`CopilotPipelineStudio.tsx`)**
   - *Status:* **KEEP in QUALITY STUDIO** (re-labeled as "Pipeline Copilot").
   - *Reasoning:* Interactive reconciliation wizard with smart column mapping and live DAG simulation.
8. **Anomaly RCA & Diagnostics (`AnomalyRcaStudio.tsx`, `AIDiagnosticsDrawer.tsx`)**
   - *Status:* **KEEP in OBSERVABILITY / JOB RUNS**.
   - *Reasoning:* Deep diagnostic drill-down for failed pipeline runs.

---

### MERGE List (Consolidated to Eliminate Redundancy)
1. **Floating Chat Widget (`FloatingChatWidget.tsx`)**
   - *Action:* **MERGE into OmniPresent AI Copilot Launcher**.
   - *Resolution:* Replace the duplicate floating chat interface with a unified floating launcher button. When clicked, it activates `OmniPresentAIDrawer` (`setAiDrawerOpen(true)`). Users now have **one single conversational history**, **one set of personas**, and **zero duplicate state**.
2. **AI Workspace "Chat" Tab (`AIChatPlayground.tsx`)**
   - *Action:* **MERGE & REFOCUS into "Prompt Lab & Testbed"**.
   - *Resolution:* Re-label from "Chat" / "AI Studio" to **"Prompt Lab"**. Reposition its purpose strictly as a developer testbed for authoring and evaluating prompt templates with database context (`@` mentions) and tracking token costs, rather than masquerading as a general-purpose chat assistant.

---

### REMOVE List (Eliminated Code / UI Clutter)
1. **Duplicate Floating Chat Panel State (`FloatingChatWidget` Popover)**:
   - Eliminated the redundant floating popover window that competed with `OmniPresentAIDrawer`.
2. **Duplicate "#tab=ai-copilot" Routing to Playground**:
   - Removed legacy redirect that routed `#tab=ai-copilot` to the playground tab; `#tab=ai-copilot` now cleanly triggers the Copilot drawer.
3. **Confusing "AI Copilot" wording inside "AI Workspace" Description**:
   - Purged all references to "AI Copilot" from the AI Engineering Hub description to prevent mental model collisions.
