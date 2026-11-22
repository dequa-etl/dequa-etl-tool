# Dequa Dual-Pillar AI Redesign Specification
**Generated:** 2026-11-21  
**Auditor:** Chief Product Officer, Principal UX Architect, AI Product Architect  
**Platform Version:** Dequa Data Trust Platform v1.1.0  

---

## 1. The Dual-Pillar Paradigm

To guarantee that any user can answer within 5 seconds *"What is AI Copilot?"* and *"What is AI Engineering Hub?"*, the platform enforces a strict architectural boundary:

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                               THE DUAL PILLARS                                │
├───────────────────────────────────────┬───────────────────────────────────────┤
│         PILLAR 1: AI COPILOT          │      PILLAR 2: AI ENGINEERING HUB     │
├───────────────────────────────────────┼───────────────────────────────────────┤
│ "Help me do my job right now."        │ "Build and govern the AI systems."    │
│ • Ubiquitous (Every page in Dequa)    │ • Dedicated Hub (Sidebar navigation)  │
│ • Assistant role                      │ • Builder / Engineer role             │
│ • Invoked via Cmd+J / Top Nav         │ • Navigated via left sidebar          │
│ • Ephemeral slide-over drawer         │ • Full-screen deep engineering suites │
│ • Understands active page context     │ • Configures agents, models & vectors │
│ • Dispatches actions to active tools  │ • Evaluates performance & token costs │
│ • Targeted at ALL platform users      │ • Targeted at AI/Data Architects & QA │
└───────────────────────────────────────┴───────────────────────────────────────┘
```

---

## 2. Pillar 1: AI Copilot (The Ambient Assistant)

### Mental Model
*"I am your intelligent assistant. Wherever you are in Dequa, press Cmd+J and I will explain errors, write SQL, formulate self-healing patches, or audit contracts based on what's currently on your screen."*

### UI Archetype
* **Placement:** Right-hand slide-over drawer (`480px`–`520px` width) with backdrop blur.
* **Top Bar Trigger:** Prominent `[ ✨ AI Copilot  ⌘J ]` button in the app header.
* **Floating Launcher:** Unified bottom-right trigger pill that launches the canonical Copilot Drawer.
* **Personas:** 4 specialized, color-coded expert personas:
  - `✨ Data Copilot`: General validation & pipeline troubleshooting.
  - `⚡ SQL & DuckDB Expert`: Query optimization, comparative assertions.
  - `🔍 Anomaly & SRE Lead`: Root-cause dimension isolation, self-healing SQL.
  - `🛡️ Governance & PII Steward`: GDPR/HIPAA compliance, contract auditing.
* **Cross-Hub Bridge:** An explicit banner inside the drawer informing users:
  *"💡 Looking to build custom agent personas or evaluate LLM models? Open the AI Engineering Hub →"*.

---

## 3. Pillar 2: AI Engineering Hub (The Builder Studio)

### Mental Model
*"I am your AI engineering and testing facility. Here, you construct custom agent personas, benchmark foundation models against golden datasets, audit vector search embeddings, generate synthetic test data, and test prompt templates."*

### UI Archetype
* **Placement:** Sidebar primary navigation with the `Brain` icon.
* **Sub-studios:**
  1. **Custom Agents (`CustomAgentBuilder.tsx`):** Create autonomous agents with system instructions, provider keys, and custom tool bindings.
  2. **Model Validation (`ModelEvaluation.tsx`):** Benchmark LLMs on accuracy, latency, and cost per 1K tokens.
  3. **Vector & RAG (`VectorRAGInspector.tsx`):** Audit vector database collections, drift trends, and retrieval relevance (MRR/NDCG).
  4. **Synthetic & Chaos (`SyntheticDataStudio.tsx`):** Synthesize mock datasets and inject controlled anomalies (null spikes, malformed dates, drift).
  5. **Data Testing (`AIDataTesting.tsx`):** Profile tables, generate rules with plain English, and run drift checks.
  6. **Prompt Lab (`AIChatPlayground.tsx`):** Author, test, and debug prompt templates with database context (`@` mentions) and track token usage.
  7. **Marketplace (`Marketplace.tsx`):** Browse and install pre-built validation rule packages.
* **Orientation Header Banner:**
  *"🛠️ AI Engineering Hub — Configure and benchmark custom AI infrastructure. Looking for real-time help on your data? Press ⌘J to open AI Copilot."*

---

## 4. User Decision Flowchart

```mermaid
flowchart TD
    Start["User wants AI assistance"] --> Goal{"What is your goal?"}
    
    Goal -->|"I want help with my current work (SQL, incident, pipeline error, contract)"| Copilot["Open AI Copilot (Press Cmd+J)"]
    Copilot --> Action["Copilot reads current page context and generates answers, fixes, or queries"]
    
    Goal -->|"I want to build, test, or govern AI assets"| EngineeringHub["Open AI Engineering Hub (Sidebar)"]
    EngineeringHub --> SubTask{"Which AI asset?"}
    SubTask -->|"Autonomous Personas"| Agents["Custom Agents"]
    SubTask -->|"Benchmark LLMs"| ModelEval["Model Validation"]
    SubTask -->|"Audit Embeddings / RAG"| VectorRAG["Vector & RAG"]
    SubTask -->|"Generate Test Data / Anomalies"| Synthetic["Synthetic & Chaos"]
    SubTask -->|"Table Profiling & Rule Generation"| Testing["Data Testing"]
    SubTask -->|"Develop Prompt Templates"| PromptLab["Prompt Lab"]
    SubTask -->|"Pre-built Rule Packs"| Marketplace["Marketplace"]
```
