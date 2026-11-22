# Dequa AI Navigation & Hierarchy Audit
**Generated:** 2026-11-21  
**Auditor:** Chief Product Officer, Principal UX Architect, AI Product Architect  
**Platform Version:** Dequa Data Trust Platform v1.1.0  

---

## 1. Evaluation of Hub Naming Candidates

To permanently solve the confusion between **AI Copilot** (the assistant) and the dedicated hub (the engineering platform), five naming candidates were evaluated:

| Candidate Name | Enterprise Authority | Clarity vs Copilot | Modern SaaS Alignment | Score (1-10) | Recommendation |
|:---|:---:|:---:|:---:|:---:|:---|
| **AI Workspace** (Legacy) | 5 / 10 | 3 / 10 | 6 / 10 | **4.7** | **REJECTED.** Generic; implies a generic playground and was confused with the Copilot drawer. |
| **AI Studio** | 6 / 10 | 4 / 10 | 7 / 10 | **5.7** | **REJECTED.** Collides directly with "Quality Studio", "SQL Studio", and "Copilot Studio". |
| **AI Lab** | 5 / 10 | 7 / 10 | 6 / 10 | **6.0** | **REJECTED.** Sounds experimental and pre-production; Fortune 500 enterprises avoid deploying production assets in a "Lab". |
| **AI Development Center** | 8 / 10 | 8 / 10 | 6 / 10 | **7.3** | **REJECTED.** Heavy, bureaucratic phrasing; too long for concise sidebar navigation. |
| **AI Engineering Hub** | **9.8 / 10** | **9.9 / 10** | **9.7 / 10** | **9.8** | **ACCEPTED (WINNER).** Authoritative, crystal clear, aligns with Datadog/Snowflake/Vercel standard. Communicates building, evaluating, and operating AI infrastructure. |

---

## 2. Navigation Structure Redesign

### Left Sidebar Hub Hierarchy
```tsx
// Before (Confusing, Chat-First):
{
  key: 'ai',
  icon: MessageSquare, // ❌ Chat bubble icon
  label: 'AI Workspace', // ❌ Ambiguous
  description: 'AI Copilot, Vector & RAG quality, synthetic chaos data, and custom agents', // ❌ Contains "AI Copilot"
  tabs: ['playground', 'vector-rag', 'synthetic-data', 'testing', 'model-eval', 'marketplace', 'agents'], // ❌ Chat first!
}

// After (Crystal Clear, Engineering-First):
{
  key: 'ai',
  icon: Brain, // ✅ Authoritative ML/AI icon
  label: 'AI Engineering Hub', // ✅ Distinct from Copilot
  description: 'Build, benchmark, and govern custom AI models, agent personas, RAG pipelines, and synthetic data', // ✅ Zero collision
  tabs: ['agents', 'model-eval', 'vector-rag', 'synthetic-data', 'testing', 'playground', 'marketplace'], // ✅ Flagship tools first!
}
```

---

## 3. Sub-Tab Labels & Ordering Transformation

| Tab Key | Before (Legacy) | After (Refactored) | Reason for Change |
|:---|:---|:---|:---|
| `agents` | Position 7: "Custom Agents" | **Position 1: "Custom Agents"** | Elevates autonomous agent authoring to the flagship entry point when opening the hub. |
| `model-eval` | Position 5: "Model Validation" | **Position 2: "Model Validation"** | Positions empirical LLM benchmarking and cost evaluation prominently. |
| `vector-rag` | Position 2: "Vector & RAG" | **Position 3: "Vector & RAG"** | Logical sequence: Agents → Models → Vector Knowledge Bases. |
| `synthetic-data` | Position 3: "Synthetic & Chaos" | **Position 4: "Synthetic & Chaos"** | Stress-testing data pipelines with generated anomalies. |
| `testing` | Position 4: "Data Testing" | **Position 5: "Data Testing"** | Table profiler, natural language rule generator, and drift checks. |
| `playground` | Position 1: "Chat" | **Position 6: "Prompt Lab"** | Renamed from "Chat" to "Prompt Lab" to clarify its role as a prompt template testbed rather than an assistant. |
| `marketplace` | Position 6: "Marketplace" | **Position 7: "Marketplace"** | Pre-built rules and templates catalog. |
| `copilot-studio` *(Quality Hub)* | "Copilot Studio ✨" | **"Pipeline Copilot"** | Eliminates the name collision with the global AI Copilot assistant. |

---

## 4. Top Navigation Bar Copilot Button Redesign

```tsx
// Before (Tiny, cryptic, unlabelled):
<button onClick={() => setAiDrawerOpen(v => !v)} className="p-2 ...">
  <MessageSquare size={16} />
  <span className="hidden xl:inline ...">⌘J</span>
</button>

// After (Prominent, enterprise-grade, instantly recognizable):
<button
  onClick={() => setAiDrawerOpen(v => !v)}
  className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm ..."
>
  <Sparkles size={14} className="text-indigo-500" />
  <span className="hidden sm:inline">AI Copilot</span>
  <kbd className="hidden lg:inline-block text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500 border border-slate-200 dark:border-slate-700">⌘J</kbd>
</button>
```
