# Dequa Frontend AI Refactoring Blueprint
**Generated:** 2026-11-21  
**Auditor:** Chief Product Officer, Principal UX Architect, Senior Frontend Architect  
**Platform Version:** Dequa Data Trust Platform v1.1.0  

---

## 1. Architectural Strategy

The frontend refactoring implements the **Dual-Pillar AI Architecture** across five primary files:
1. `frontend/src/App.tsx`:
   - Hub metadata transformation (name, icon, description, tab ordering).
   - Top-navigation Copilot trigger transformation (visible text, sparkles icon, shortcut badge).
   - Sub-tab labels and page titles cleanup.
   - Deep link hash resolver updates.
   - Floating widget integration with canonical Copilot Drawer.
2. `frontend/src/components/FloatingChatWidget.tsx`:
   - Support `onOpenDrawer` prop to unify with `OmniPresentAIDrawer`.
   - Update tooltip and accessibility labels to `"Open AI Copilot (⌘J)"`.
3. `frontend/src/components/OmniPresentAIDrawer.tsx`:
   - Add Assistant Mode header badge.
   - Add contextual quick action prompts that dynamically adapt to the active page (`activeTab`).
   - Add cross-link banner to the AI Engineering Hub.
4. `frontend/src/components/HubLandingView.tsx`:
   - Re-label AI Hub to **AI Engineering & Platform Studio**.
   - Re-order cards to place **Custom Agents** and **Model Validation** first.
   - Re-label `playground` card to **AI Prompt Lab & Testbed**.
5. `frontend/src/components/AIChatPlayground.tsx`:
   - Re-brand header to **AI Prompt Lab & Testbed**.
   - Update default greeting message to reflect prompt authoring & script testbed purpose.
6. `frontend/src/components/GlobalSearch.tsx`:
   - Re-label search entry to **AI Prompt Lab**.

---

## 2. File-by-File Changes Summary

### `frontend/src/App.tsx`
- **Icon:** Import `Brain` from `lucide-react`.
- **Hub Definition (`key: 'ai'`):**
  - `label`: `'AI Engineering Hub'` (was `'AI Workspace'`).
  - `icon`: `Brain` (was `MessageSquare`).
  - `description`: `'Build, benchmark, and govern custom AI models, agent personas, RAG pipelines, and synthetic data'` (eliminated "AI Copilot" wording).
  - `tabs`: Re-ordered to `['agents', 'model-eval', 'vector-rag', 'synthetic-data', 'testing', 'playground', 'marketplace']`.
- **Tab Labels (`TAB_LABELS`):**
  - `'copilot-studio'`: `'Pipeline Copilot'` (was `'Copilot Studio ✨'`).
  - `playground`: `'Prompt Lab'` (was `'Chat'`).
- **Page Titles (`PAGE_TITLES`):**
  - `'copilot-studio'`: `{ title: 'Autonomous Pipeline Copilot', subtitle: 'Continuous Data Guard — AI-assisted reconciliation, smart column mapping, and live DAG simulation' }`.
  - `playground`: `{ title: 'AI Prompt Lab & Testbed', subtitle: 'Author, test, and debug prompt templates and multi-turn system instructions with database context' }`.
  - `agents`: `{ title: 'Custom AI Agents Studio', subtitle: 'Define, configure, and orchestrate autonomous AI personas and toolchains' }`.
  - `'model-eval'`: `{ title: 'LLM Benchmark & Model Evaluation', subtitle: 'Compare accuracy, latency, token costs, and hallucinations across LLMs' }`.
- **Top Bar Copilot Button:**
  - Added text label `AI Copilot`, `Sparkles` icon, and `⌘J` shortcut badge.
- **FloatingChatWidget Usage:**
  - Passed `onOpenDrawer={() => setAiDrawerOpen(true)}` to unify floating launcher with the canonical Copilot Drawer.

### `frontend/src/components/FloatingChatWidget.tsx`
- Added `onOpenDrawer?: () => void` to props interface.
- Clicking the floating action button invokes `onOpenDrawer()`, directly launching `OmniPresentAIDrawer`.

### `frontend/src/components/OmniPresentAIDrawer.tsx`
- Added `Assistant` badge in header.
- Added cross-hub bridge: `"💡 Looking to build custom agent personas or evaluate LLM models? Open AI Engineering Hub →"`.
- Added dynamic contextual prompts based on `activeTab` (e.g., SQL queries on `scratchpad`, RCA on `incidents`, profiling on `catalog`).

### `frontend/src/components/HubLandingView.tsx`
- Updated `ai` hub title to `'AI Engineering & Platform Studio'`.
- Re-ordered cards: Custom Agents → Model Validation → Vector & RAG → Synthetic & Chaos → Data Testing → Prompt Lab → Marketplace.

### `frontend/src/components/AIChatPlayground.tsx`
- Re-branded title to `AI Prompt Lab & Testbed`.
- Updated greeting message to highlight prompt engineering and test script synthesis.
