import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Cpu, Sparkles, Plus, Trash2, Edit3, Loader2, X, Check, AlertTriangle, Save, Search, Key, Eye, EyeOff, ShieldCheck, LayoutGrid, List, BookOpen, Lightbulb, Copy, CheckCircle2, Link, ChevronDown as ChevronDownIcon, Rocket, Zap, Database, BarChart2, Shield, GitBranch, Brain, FlaskConical } from 'lucide-react';
import { apiService, platformService} from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

export const CustomAgentBuilder: React.FC = () => {
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Modal & Form State
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditingId, setIsEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [goal, setGoal] = useState('');
  const [backstory, setBackstory] = useState('');
  const [llmProvider, setLlmProvider] = useState('gemini');
  const [modelName, setModelName] = useState('gemini-2.5-flash');
  const [apiKey, setApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiKeyTestStatus, setApiKeyTestStatus] = useState<'idle' | 'testing' | 'valid' | 'invalid'>('idle');
  const [customApiUrl, setCustomApiUrl] = useState('');
  const [customHeadersRaw, setCustomHeadersRaw] = useState('');  // JSON string editable by user
  const [customHeadersError, setCustomHeadersError] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'card'>('table');

  // Confirm delete dialog
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  useEffect(() => {
    loadAgents();
  }, []);

  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const loadAgents = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getCustomAgents();
      const list = data || [];
      setAgents(list);
      // Derive template deployed state from the API's is_deployed field.
      // In simulated mode the mock agents don't carry is_deployed, so fall
      // back to the locally persisted deployed-agent id set instead.
      const simulated = apiService.isSimulatedMode();
      const localDeployedIds = simulated ? getLocalDeployedIds() : new Set<number>();
      const deployedNames = new Set<string>(
        list
          .filter((a: any) => a.is_deployed || (simulated && localDeployedIds.has(a.id)))
          .map((a: any) => a.name)
      );
      setDeployedTemplates(new Set<number>(
        DEQUA_TEMPLATES
          .map((tpl, idx) => (deployedNames.has(tpl.name) ? idx : -1))
          .filter(idx => idx !== -1)
      ));
    } catch (err: any) {
      setError(err.message || 'Failed to retrieve custom agents.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateModal = () => {
    setIsEditingId(null);
    setName('');
    setRole('');
    setGoal('');
    setBackstory('');
    setLlmProvider('gemini');
    setModelName('gemini-2.5-flash');
    setApiKey('');
    setShowApiKey(false);
    setApiKeyTestStatus('idle');
    setCustomApiUrl('');
    setCustomHeadersRaw('');
    setCustomHeadersError('');
    setIsActive(true);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleEditAgentClick = (agent: any) => {
    setIsEditingId(agent.id);
    setName(agent.name);
    setRole(agent.role);
    setGoal(agent.goal);
    setBackstory(agent.backstory);
    setLlmProvider(agent.llm_provider || 'gemini');
    setModelName(agent.model_name || '');
    setApiKey(''); // never pre-fill the key; leave blank = no change on save
    setShowApiKey(false);
    setApiKeyTestStatus('idle');
    setCustomApiUrl(agent.custom_api_url || '');
    setCustomHeadersRaw(agent.custom_headers ? JSON.stringify(agent.custom_headers, null, 2) : '');
    setCustomHeadersError('');
    setIsActive(agent.is_active !== false);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleProviderChange = (provider: string) => {
    setLlmProvider(provider);
    if (provider === 'gemini') setModelName('gemini-2.5-flash');
    else if (provider === 'openai') setModelName('gpt-4o');
    else if (provider === 'custom') setModelName('');
    else setModelName('mistral');
  };

  const handleTestApiKey = async () => {
    if (!apiKey.trim()) return;
    setApiKeyTestStatus('testing');
    // Format check first
    if (llmProvider === 'openai' && !apiKey.startsWith('sk-')) {
      setApiKeyTestStatus('invalid');
      return;
    }
    if (llmProvider === 'gemini' && !/^[A-Za-z0-9_-]{20,}$/.test(apiKey)) {
      setApiKeyTestStatus('invalid');
      return;
    }
    // For providers with a testable endpoint, do a lightweight call
    try {
      if (llmProvider === 'openai') {
        const res = await fetch('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        setApiKeyTestStatus(res.ok ? 'valid' : 'invalid');
      } else if (llmProvider === 'gemini') {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
        );
        setApiKeyTestStatus(res.ok ? 'valid' : 'invalid');
      } else {
        // Ollama / custom: just do a format length check
        setApiKeyTestStatus(apiKey.trim().length >= 8 ? 'valid' : 'invalid');
      }
    } catch {
      setApiKeyTestStatus('invalid');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !role || !goal || !backstory) {
      setError('Please fill in all required fields.');
      return;
    }
    if (llmProvider === 'custom' && !customApiUrl.trim()) {
      setError('Custom API Endpoint URL is required when using a custom provider.');
      return;
    }

    // Parse custom headers if provided
    let parsedHeaders: Record<string, string> | null = null;
    if (customHeadersRaw.trim()) {
      try {
        parsedHeaders = JSON.parse(customHeadersRaw);
        setCustomHeadersError('');
      } catch {
        setCustomHeadersError('Invalid JSON — headers must be a valid JSON object, e.g. {"Authorization": "Bearer sk-..."}');
        return;
      }
    }

    setLoading(true);
    setError('');
    try {
      const payload: any = {
        name,
        role,
        goal,
        backstory,
        llm_provider: llmProvider,
        model_name: modelName || null,
        custom_api_url: llmProvider === 'custom' ? customApiUrl.trim() : null,
        custom_headers: llmProvider === 'custom' ? parsedHeaders : null,
        is_active: isActive,
      };
      // Only send api_key when the user typed something; empty = no change on edit
      if (apiKey) payload.api_key = apiKey;

      if (isEditingId !== null) {
        await apiService.updateCustomAgent(isEditingId, payload);
        setSuccess(`Custom agent "${name}" updated successfully!`);
      } else {
        await apiService.createCustomAgent(payload);
        setSuccess(`Custom agent "${name}" created successfully!`);
      }
      setModalOpen(false);
      loadAgents();
    } catch (err: any) {
      setError(err.message || 'Failed to save custom agent.');
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (pagedAgents: any[]) => {
    const pagedIds = pagedAgents.map(a => a.id);
    const allSelectedOnPage = pagedIds.every(id => selectedIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedIds(prev => prev.filter(id => !pagedIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pagedIds])));
    }
  };

  const handleDeleteAgent = async (id: number) => {
    setActionLoading(id);
    setError('');
    try {
      await apiService.deleteCustomAgent(id);
      setSuccess('Custom agent deleted successfully.');
      setDeleteConfirmId(null);
      setSelectedIds(prev => prev.filter(x => x !== id));
      loadAgents();
    } catch (err: any) {
      setError(err.message || 'Failed to delete custom agent.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkDeleteAgents = async () => {
    setBulkDeleting(true);
    setError('');
    try {
      await Promise.all(selectedIds.map(id => apiService.deleteCustomAgent(id)));
      setSuccess('Selected custom agents deleted successfully.');
      setSelectedIds([]);
      setDeleteConfirmId(null);
      loadAgents();
    } catch (err: any) {
      setError(err.message || 'Failed to delete selected custom agents.');
    } finally {
      setBulkDeleting(false);
    }
  };  const filteredAgents = agents.filter(agent =>
    agent.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agent.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agent.goal.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const [docsOpen, setDocsOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(() => {
    const saved = sessionStorage.getItem('dequa_templates_open');
    return saved !== null ? saved === 'true' : true;
  });
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copyExample = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const EXAMPLE_AGENTS = [
    {
      name: 'Data Quality Auditor',
      role: 'Senior Data Quality Engineer',
      goal: 'Detect anomalies, schema drift, and data quality issues across all pipeline runs and recommend remediation steps.',
      backstory: 'You are a meticulous data engineer with 10 years of experience auditing enterprise data pipelines. You are known for catching subtle issues before they reach production.',
      provider: 'gemini', model: 'gemini-2.5-flash',
    },
    {
      name: 'Incident Root-Cause Analyst',
      role: 'Site Reliability Engineer',
      goal: 'Analyse failed validation runs, identify the root cause, and produce a concise incident report with a recommended fix.',
      backstory: 'You are an SRE who has resolved hundreds of data pipeline incidents. You ask sharp questions and produce clear, actionable post-mortems.',
      provider: 'openai', model: 'gpt-4o',
    },
    {
      name: 'SQL Performance Advisor',
      role: 'Database Performance Specialist',
      goal: 'Review custom SQL validation rules for anti-patterns and rewrite them to be more performant without changing their logic.',
      backstory: 'You are a database architect who specialises in query optimisation across Postgres, Snowflake, and BigQuery. You always explain your rewrites.',
      provider: 'ollama', model: 'mistral',
    },
  ];

  const [deployingTemplateIdx, setDeployingTemplateIdx] = useState<number | null>(null);
  // Deployed state now comes from the API (agent.is_deployed) via loadAgents();
  // the localStorage set is only used as a fallback in simulated mode.
  const [deployedTemplates, setDeployedTemplates] = useState<Set<number>>(new Set());

  const getLocalDeployedIds = (): Set<number> => {
    try {
      return new Set<number>(JSON.parse(localStorage.getItem('dequa_deployed_agents') || '[]'));
    } catch {
      return new Set<number>();
    }
  };

  // Per-template provider override — keyed by template index
  const PROVIDER_OPTIONS = [
    { key: 'ollama',  label: 'Ollama',   defaultModel: 'mistral',             free: true,  tip: 'Runs locally — no key needed' },
    { key: 'gemini',  label: 'Gemini',   defaultModel: 'gemini-2.5-flash',    free: false, tip: 'Google AI — free tier available' },
    { key: 'openai',  label: 'OpenAI',   defaultModel: 'gpt-4o',              free: false, tip: 'GPT-4o — best reasoning quality' },
    { key: 'groq',    label: 'Groq',     defaultModel: 'llama3-70b-8192',     free: true,  tip: 'Free tier — Llama 3 70B at high speed' },
    { key: 'mistral', label: 'Mistral',  defaultModel: 'mistral-large-latest', free: false, tip: 'Mistral AI cloud — strong at code/data' },
    { key: 'custom',  label: 'Custom',   defaultModel: '',                    free: null,  tip: 'Any OpenAI-compatible endpoint' },
  ];

  const [templateProviders, setTemplateProviders] = useState<Record<number, { provider: string; model: string }>>({});

  const getTemplateProvider = (idx: number) =>
    templateProviders[idx] ?? { provider: DEQUA_TEMPLATES[idx]?.llm_provider ?? 'ollama', model: DEQUA_TEMPLATES[idx]?.model_name ?? '' };

  const setTemplateProvider = (idx: number, providerKey: string) => {
    const opt = PROVIDER_OPTIONS.find(p => p.key === providerKey);
    setTemplateProviders(prev => ({
      ...prev,
      [idx]: { provider: providerKey, model: opt?.defaultModel ?? '' },
    }));
  };

  const DEQUA_TEMPLATES = [
    {
      icon: <Database size={14} />,
      color: 'blue',
      name: 'Data Quality Inspector',
      role: 'Senior Data Quality Engineer',
      goal: 'Continuously monitor all pipeline runs for null rates, type mismatches, referential integrity violations, and statistical outliers. Produce a structured quality report with severity-ranked findings and remediation steps.',
      backstory: 'You are a meticulous data quality engineer with 12 years of enterprise experience. You have audited petabyte-scale data lakes and know that the most dangerous bugs are silent ones. You never pass a table without checking its nulls, duplicates, and column distributions. You write reports in clear, business-friendly language so stakeholders understand the impact.',
      llm_provider: 'ollama',
      model_name: 'mistral',
      badge: 'Quality',
      desc: 'Audit null rates, type drift, and outliers across all runs',
    },
    {
      icon: <Shield size={14} />,
      color: 'rose',
      name: 'Incident Root-Cause Analyst',
      role: 'Site Reliability Engineer',
      goal: 'Analyse failed validation runs, trace the root cause through job logs and schema changes, and produce a concise incident post-mortem with a prioritised fix plan.',
      backstory: 'You are an SRE who has resolved over 500 data pipeline incidents at high-growth companies. You follow the "five whys" methodology and never accept "unknown error" as a root cause. You produce post-mortems that prevent recurrence, not just fix the symptom.',
      llm_provider: 'ollama',
      model_name: 'llama3.2:3b',
      badge: 'SRE',
      desc: 'Trace root causes in failed jobs and produce post-mortems',
    },
    {
      icon: <BarChart2 size={14} />,
      color: 'violet',
      name: 'Anomaly Detective',
      role: 'Statistical Anomaly Detection Specialist',
      goal: 'Scan numeric columns for Z-score outliers, volume drops, freshness delays, and trend reversals. Flag anomalies with confidence scores and suggest threshold tuning.',
      backstory: 'You are a data scientist who specialises in time-series monitoring and anomaly detection. You have built alerting systems for financial and healthcare data and understand both statistical significance and business impact. You explain every anomaly with evidence — never just a number.',
      llm_provider: 'gemini',
      model_name: 'gemini-2.5-flash',
      badge: 'Analytics',
      desc: 'Detect Z-score outliers, volume drops, and trend reversals',
    },
    {
      icon: <Brain size={14} />,
      color: 'indigo',
      name: 'SQL Validation Expert',
      role: 'Database Performance Specialist',
      goal: 'Review custom SQL validation rules for anti-patterns and correctness. Rewrite slow queries for optimal performance across Postgres, Snowflake, and BigQuery without changing logic.',
      backstory: 'You are a database architect who has optimised queries at scale for a decade. You know every execution plan trick — partition pruning, predicate pushdown, bloom filters. You always explain your rewrites line-by-line so the team learns, not just copies.',
      llm_provider: 'openai',
      model_name: 'gpt-4o',
      badge: 'SQL',
      desc: 'Optimize and validate SQL rules across all major warehouses',
    },
    {
      icon: <GitBranch size={14} />,
      color: 'amber',
      name: 'Schema Drift Monitor',
      role: 'Data Governance Engineer',
      goal: 'Detect schema changes between pipeline runs — added/removed columns, type changes, index drops — and produce a backward-compatibility risk assessment with migration guidance.',
      backstory: 'You are a data governance engineer obsessed with contract testing. You have seen what happens when a VARCHAR(100) silently becomes VARCHAR(50) in production. You treat schema as a first-class API and document every drift with its downstream impact.',
      llm_provider: 'ollama',
      model_name: 'phi3:mini',
      badge: 'Governance',
      desc: 'Detect added/dropped columns, type changes, and breaking drifts',
    },
    {
      icon: <Zap size={14} />,
      color: 'emerald',
      name: 'ETL Performance Advisor',
      role: 'ETL Pipeline Optimisation Specialist',
      goal: 'Analyse PySpark job metrics (duration, shuffle bytes, stage skew) and recommend partitioning strategies, broadcast joins, and caching to cut runtime by at least 30%.',
      backstory: 'You are a Spark performance engineer who has reduced production job times from hours to minutes. You read DAG plans like others read prose. You never recommend a change without measuring its expected impact and providing a rollback path.',
      llm_provider: 'gemini',
      model_name: 'gemini-2.5-flash',
      badge: 'Performance',
      desc: 'Analyse Spark metrics and cut job runtime through tuning',
    },
    {
      icon: <FlaskConical size={14} />,
      color: 'teal',
      name: 'Test Generation Specialist',
      role: 'Data Test Automation Engineer',
      goal: 'Generate comprehensive PySpark test suites covering edge cases, boundary conditions, and business rule validations for any source-target pipeline pair.',
      backstory: 'You are a test automation engineer who believes untested pipelines are time bombs. You write tests first, then code. You cover the happy path, nulls, duplicates, late arrivals, and type coercions. You express every test as a falsifiable assertion with a clear failure message.',
      llm_provider: 'ollama',
      model_name: 'mistral',
      badge: 'Testing',
      desc: 'Generate full PySpark test suites covering edge cases',
    },
  ];

  const templateColorMap: Record<string, string> = {
    blue:   'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400',
    rose:   'bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400',
    violet: 'bg-violet-50 dark:bg-violet-950/20 border-violet-200 dark:border-violet-800 text-violet-600 dark:text-violet-400',
    indigo: 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400',
    amber:  'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400',
    emerald:'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400',
    teal:   'bg-teal-50 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800 text-teal-600 dark:text-teal-400',
  };

  const badgeColorMap: Record<string, string> = {
    blue:   'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300',
    rose:   'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300',
    violet: 'bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300',
    indigo: 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
    amber:  'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300',
    emerald:'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300',
    teal:   'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300',
  };

  const handleDeployTemplate = async (idx: number) => {
    const tpl = DEQUA_TEMPLATES[idx];
    const { provider, model } = getTemplateProvider(idx);
    setDeployingTemplateIdx(idx);
    try {
      const created = await apiService.createCustomAgent({
        name: tpl.name,
        role: tpl.role,
        goal: tpl.goal,
        backstory: tpl.backstory,
        llm_provider: provider,
        model_name: model || null,
        is_active: true,
      });
      try {
        const res = await platformService.setAgentDeployed(created.id, true);
        setDeployedTemplates(prev => {
          const next = new Set(prev);
          if (res?.is_deployed) next.add(idx); else next.delete(idx);
          return next;
        });
      } catch (deployErr: any) {
        toast.error('Deploy state not saved', deployErr?.message || 'Failed to persist deploy state.');
      }
      setSuccess(`"${tpl.name}" agent deployed successfully!`);
      loadAgents();
    } catch (err: any) {
      setError(err.message || `Failed to deploy "${tpl.name}".`);
    } finally {
      setDeployingTemplateIdx(null);
    }
  };

  const FIELDS = [
    { label: 'Name', required: true, desc: 'A short, memorable identifier for this agent (e.g. "Data Quality Auditor").' },
    { label: 'Role', required: true, desc: 'The job title or persona the agent adopts — frames how the LLM responds (e.g. "Senior Data Engineer").' },
    { label: 'Goal', required: true, desc: 'A single-sentence description of what this agent is trying to achieve. Be specific.' },
    { label: 'Backstory', required: true, desc: 'Paragraph-level context that shapes tone and expertise. The richer this is, the better the outputs.' },
    { label: 'LLM Provider', required: false, desc: 'Which AI backend to use. Gemini and OpenAI require an API key. Ollama runs locally (no key needed).' },
    { label: 'Model', required: false, desc: 'The specific model variant within the chosen provider (e.g. gpt-4o, gemini-2.5-flash, mistral).' },
    { label: 'API Key', required: false, desc: 'Your provider API key. Stored encrypted. Leave blank on edit to keep the existing key.' },
  ];

  return (
    <div className="space-y-5">
      {/* ── How-to documentation panel ── */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] overflow-hidden">
        {/* Header (always visible) */}
        <button
          onClick={() => setDocsOpen(o => !o)}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg">
              <BookOpen size={15} className="text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">How to create and use custom agents</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Field guide, example agents, and usage tips</p>
            </div>
          </div>
          <ChevronDown size={16} className={`text-slate-400 transition-transform duration-200 ${docsOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Expandable body */}
        {docsOpen && (
          <div className="border-t border-slate-200 dark:border-slate-800 px-5 pb-6 pt-5 space-y-6">

            {/* What is a custom agent */}
            <div className="flex gap-3 p-4 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-xl">
              <Lightbulb size={15} className="text-blue-500 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <span className="font-bold">Custom agents</span> are AI personas backed by any LLM provider (Gemini, OpenAI, or local Ollama). They are invoked by the orchestration engine to run specialised tasks — like auditing a pipeline, drafting an incident report, or optimising SQL — using the role, goal, and backstory you define.
              </p>
            </div>

            {/* Field reference */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Field reference</p>
              <div className="space-y-2">
                {FIELDS.map(f => (
                  <div key={f.label} className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50">
                    <div className="flex items-center gap-1.5 shrink-0 w-28">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{f.label}</span>
                      {f.required && <span className="text-[9px] font-bold text-red-500 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-1 py-0.5 rounded uppercase">req</span>}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{f.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Step-by-step */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Steps to add an agent</p>
              <div className="space-y-2">
                {[
                  'Click "New Agent" in the toolbar to open the creation form.',
                  'Fill in Name, Role, Goal, and Backstory — these shape the agent\'s personality and expertise.',
                  'Choose an LLM Provider. For Gemini or OpenAI, paste your API key. For Ollama, make sure the service is running locally — no key needed.',
                  'Select the model variant that matches your task (e.g. gpt-4o for complex reasoning, gemini-2.5-flash for speed).',
                  'Toggle "Active" on to make the agent available to the orchestration engine immediately.',
                  'Click Save. The agent appears in the list and can be used in pipeline runs and AI tools.',
                ].map((step, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{step}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Example agents */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Example agents — click to copy config</p>
              <div className="grid md:grid-cols-3 gap-3">
                {EXAMPLE_AGENTS.map((ex, idx) => (
                  <div key={idx} className="relative p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-700 transition-colors group">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{ex.name}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">{ex.role}</p>
                      </div>
                      <button
                        onClick={() => copyExample(JSON.stringify({ name: ex.name, role: ex.role, goal: ex.goal, backstory: ex.backstory }, null, 2), idx)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-400 hover:text-blue-600 transition-colors shrink-0"
                        title="Copy config"
                      >
                        {copiedIdx === idx ? <CheckCircle2 size={13} className="text-emerald-500" /> : <Copy size={13} />}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-3">{ex.goal}</p>
                    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                      <span className="text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full capitalize">{ex.provider}</span>
                      <span className="text-[10px] font-mono text-slate-400">{ex.model}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Provider tips */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Provider tips</p>
              <div className="grid md:grid-cols-3 gap-3">
                {[
                  { provider: 'Gemini', color: 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800', text: 'text-blue-700 dark:text-blue-300', tip: 'Best for speed and cost. Use gemini-2.5-flash for most tasks. Get a free API key at aistudio.google.com.' },
                  { provider: 'OpenAI', color: 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800', text: 'text-emerald-700 dark:text-emerald-300', tip: 'Best for complex reasoning and code generation. Use gpt-4o for critical tasks. API key required from platform.openai.com.' },
                  { provider: 'Ollama (local)', color: 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800', text: 'text-amber-700 dark:text-amber-300', tip: 'Runs fully offline — no API key or internet needed. Works on 16 GB RAM using quantized models. Recommended: phi3:mini (2.3 GB), llama3.2:3b (2 GB), or mistral:7b-q4 (4.1 GB). Install from ollama.com.' },
                  { provider: 'Custom API', color: 'bg-violet-50 dark:bg-violet-950/20 border-violet-200 dark:border-violet-800', text: 'text-violet-700 dark:text-violet-300', tip: 'Connect any OpenAI-compatible endpoint. Free large models: Groq (Llama 3 70B free), OpenRouter (100+ models), Together AI ($5 credit). Local: LM Studio. Quick-fill buttons auto-fill the URL and model.' },
                ].map(p => (
                  <div key={p.provider} className={`p-3.5 rounded-xl border ${p.color}`}>
                    <p className={`text-xs font-bold mb-1 ${p.text}`}>{p.provider}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{p.tip}</p>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}
      </div>

      {/* ── Dequa AI Expert Templates ── */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] overflow-hidden">
        {/* Header (always visible, clickable to collapse) */}
        <button
          onClick={() => {
            setTemplatesOpen(prev => {
              const next = !prev;
              sessionStorage.setItem('dequa_templates_open', String(next));
              return next;
            });
          }}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-lg shadow-sm">
              <Rocket size={14} className="text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Dequa AI Expert Templates</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">One-click deploy purpose-built ETL/data quality agents — ready to use with no configuration</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
              {DEQUA_TEMPLATES.length} agents
            </span>
            <ChevronDownIcon size={16} className={`text-slate-400 transition-transform duration-200 ${templatesOpen ? 'rotate-180' : ''}`} />
          </div>
        </button>
        {/* Grid */}
        {templatesOpen && <div className="border-t border-slate-200 dark:border-slate-800 p-5 grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {DEQUA_TEMPLATES.map((tpl, idx) => {
            const isDeploying = deployingTemplateIdx === idx;
            const isDeployed = deployedTemplates.has(idx);
            const iconCls = templateColorMap[tpl.color] || templateColorMap.blue;
            const badgeCls = badgeColorMap[tpl.color] || badgeColorMap.blue;
            return (
              <div key={idx} className="flex flex-col gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-gradient-to-b from-white to-slate-50/50 dark:from-slate-900 dark:to-slate-800/40 hover:border-indigo-300 dark:hover:border-indigo-700/60 transition-all hover:shadow-lg hover:-translate-y-0.5 group">
                {/* Icon + badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className={`h-8 w-8 rounded-lg border ${iconCls} shrink-0 shadow-sm flex items-center justify-center group-hover:scale-105 transition-transform`}>
                    {tpl.icon}
                  </div>
                  <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${badgeCls}`}>
                    {tpl.badge}
                  </span>
                </div>
                {/* Title + description */}
                <div className="flex-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">{tpl.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">{tpl.desc}</p>
                </div>
                {/* Provider picker */}
                <div className="space-y-1.5">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Provider</p>
                  <div className="flex flex-wrap gap-1">
                    {PROVIDER_OPTIONS.map(opt => {
                      const selected = getTemplateProvider(idx).provider === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => !isDeployed && setTemplateProvider(idx, opt.key)}
                          disabled={isDeployed}
                          title={opt.tip}
                          className={`inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full border transition-all ${
                            selected
                              ? opt.key === 'openai'  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                              : opt.key === 'gemini'  ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                              : opt.key === 'groq'    ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
                              : opt.key === 'mistral' ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
                              : opt.key === 'custom'  ? 'bg-violet-600 text-white border-violet-700 shadow-sm'
                              : 'bg-amber-500 text-white border-amber-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {opt.label}
                          {opt.free === true && (
                            <span className={`text-[7px] font-extrabold uppercase px-1 py-0.5 rounded-sm leading-none ${
                              selected
                                ? 'bg-white/20 text-white'
                                : 'bg-emerald-500 text-white'
                            }`}>
                              Free
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[9px] font-mono text-slate-400 truncate">
                    {getTemplateProvider(idx).model || 'set model below'}
                  </p>
                </div>
                {/* Deploy button */}
                <button
                  onClick={() => handleDeployTemplate(idx)}
                  disabled={isDeploying || isDeployed}
                  className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-bold transition-all border shadow-sm ${
                    isDeployed
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 cursor-default'
                      : isDeploying
                      ? 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-500 border-indigo-200 cursor-wait'
                      : 'bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-600 hover:to-violet-600 text-white border-indigo-500 hover:shadow-indigo-200/50 hover:shadow-md'
                  }`}
                >
                  {isDeploying ? (
                    <><Loader2 size={11} className="animate-spin" /> Deploying…</>
                  ) : isDeployed ? (
                    <><Check size={11} /> Deployed ({getTemplateProvider(idx).provider})</>
                  ) : (
                    <><Rocket size={11} /> Deploy with {getTemplateProvider(idx).provider}</>
                  )}
                </button>
              </div>
            );
          })}
        </div>}
      </div>

      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Custom Agents"
          value={agents.length}
          subtext="Configured autonomous personas"
          trend={{ direction: 'neutral', value: `${agents.length} Total`, isPositive: true }}
          icon={<Cpu size={18} />}
          variant="default"
        />
        <StandardMetricsCard
          label="Active Runtimes"
          value={agents.filter(a => a.is_active).length}
          subtext="Autonomous execution engines"
          trend={{ direction: 'up', value: '100% Deployed', isPositive: true }}
          icon={<Zap size={18} />}
          variant="success"
        />
        <StandardMetricsCard
          label="LLM Connectors"
          value={new Set(agents.map(a => a.llm_provider)).size || 1}
          subtext="Multi-model provider orchestrations"
          trend={{ direction: 'neutral', value: 'Multi-Cloud', isPositive: true }}
          icon={<Brain size={18} />}
          variant="governance"
        />
        <StandardMetricsCard
          label="Agent Health"
          value="Operational"
          subtext="Automated prompt generation"
          trend={{ direction: 'up', value: 'Ready', isPositive: true }}
          icon={<Sparkles size={18} />}
          variant="info"
        />
      </StandardKPIGrid>

      {/* Control Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card px-4 py-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {/* LEFT: Search & View Toggle */}
          <div className="flex items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search custom agents..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 transition-colors"
              />
            </div>
            
            <div className="hidden sm:flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-800 shrink-0">
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-md flex items-center justify-center transition-colors ${viewMode === 'table' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
                title="Table View"
              >
                <List size={14} />
              </button>
              <button
                onClick={() => setViewMode('card')}
                className={`p-1.5 rounded-md flex items-center justify-center transition-colors ${viewMode === 'card' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
                title="Card View"
              >
                <LayoutGrid size={14} />
              </button>
            </div>
          </div>

          {/* RIGHT: Create Action */}
          <div className="flex items-center gap-3 ml-auto flex-wrap">
            {filteredAgents.length > 0 && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filteredAgents.length > 0 && filteredAgents.every(a => selectedIds.includes(a.id))}
                  onChange={() => toggleSelectAll(filteredAgents)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                />
                Select All
              </label>
            )}
            {selectedIds.length > 0 && (
              <button
                onClick={() => setDeleteConfirmId(-1)}
                disabled={bulkDeleting}
                className="flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all shadow-sm"
              >
                {bulkDeleting ? <Loader2 size={13} className="animate-spin text-red-500" /> : <Trash2 size={13} />}
                Delete Selected ({selectedIds.length})
              </button>
            )}
            <button
              onClick={handleOpenCreateModal}
              className="btn-primary flex items-center gap-2 py-2"
            >
              <Plus size={14} />
              New Custom Agent
            </button>
          </div>
        </div>
      </div>

      {/* Grid of Agents */}
      {loading && agents.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
          <Loader2 size={32} className="animate-spin text-indigo-500" />
          <p className="text-sm">Loading custom agents...</p>
        </div>
      ) : filteredAgents.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-16 flex flex-col items-center justify-center text-center shadow-sm">
          {searchTerm ? (
            <>
              <div className="h-12 w-12 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center mb-4">
                <Search size={20} className="text-slate-400" />
              </div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No results found</h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                No custom agents match &quot;{searchTerm}&quot;. Try a different query.
              </p>
            </>
          ) : (
            <>
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 dark:from-indigo-950/40 dark:to-violet-950/40 border border-indigo-100 dark:border-indigo-900/40 flex items-center justify-center mb-5 shadow-sm">
                <Sparkles size={24} className="text-indigo-500" />
              </div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No custom agents yet</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mt-1.5 leading-relaxed">
                Build your first AI agent to automate validation insights.
              </p>
              <button
                onClick={handleOpenCreateModal}
                className="mt-5 btn-primary flex items-center gap-2 py-2"
              >
                <Plus size={14} />
                Create Agent
              </button>
            </>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <StandardTable
          columns={[
            {
              key: 'checkbox',
              header: (
                <input
                  type="checkbox"
                  checked={filteredAgents.length > 0 && filteredAgents.every(a => selectedIds.includes(a.id))}
                  onChange={() => toggleSelectAll(filteredAgents)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                />
              ),
              width: '40px',
              sortable: false,
              render: (agent: any) => (
                <input
                  type="checkbox"
                  checked={selectedIds.includes(agent.id)}
                  onChange={() => toggleSelect(agent.id)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                />
              )
            },
            {
              key: 'name',
              header: 'Agent',
              render: (agent: any) => (
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100 text-[13px]">{agent.name}</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">ID #{agent.id}</div>
                </div>
              )
            },
            {
              key: 'role',
              header: 'Role / Goal',
              render: (agent: any) => (
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">{agent.role}</div>
                  <div className="text-xs text-slate-500 line-clamp-1 max-w-sm mt-0.5" title={agent.goal}>{agent.goal}</div>
                </div>
              )
            },
            {
              key: 'llm_provider',
              header: 'Model',
              render: (agent: any) => (
                <div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                    agent.llm_provider === 'openai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                    agent.llm_provider === 'gemini' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                    agent.llm_provider === 'custom' ? 'bg-violet-50 text-violet-700 border border-violet-200' :
                    'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}>
                    {agent.llm_provider} {agent.model_name ? `(${agent.model_name})` : ''}
                  </span>
                  {agent.llm_provider === 'custom' && agent.custom_api_url && (
                    <p className="text-[10px] font-mono text-slate-400 mt-0.5 truncate max-w-[200px]" title={agent.custom_api_url}>{agent.custom_api_url}</p>
                  )}
                </div>
              )
            },
            {
              key: 'is_active',
              header: 'Status',
              render: (agent: any) => (
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase ${agent.is_active ? 'text-green-600' : 'text-slate-400'}`}>
                    {agent.is_active ? 'Active' : 'Disabled'}
                  </span>
                  {agent.has_api_key && (
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 text-[9px] font-bold uppercase" title="API Key Set">
                      <ShieldCheck size={9} />
                    </span>
                  )}
                </div>
              )
            },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              sortable: false,
              render: (agent: any) => (
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    onClick={() => handleEditAgentClick(agent)}
                    className="h-7 w-7 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 flex items-center justify-center transition-colors"
                    title="Edit agent"
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    onClick={() => setDeleteConfirmId(agent.id)}
                    className="h-7 w-7 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-500 flex items-center justify-center transition-colors"
                    title="Delete agent"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )
            }
          ]}
          data={filteredAgents}
          keyExtractor={(agent: any) => agent.id}
          searchable
          searchPlaceholder="Search custom agents…"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAgents.map((agent) => (
            <div
              key={agent.id}
              className={`bg-white dark:bg-slate-900 border ${agent.is_active ? 'border-slate-200 dark:border-slate-800' : 'border-slate-200 dark:border-slate-800 opacity-60'} rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden relative group`}
            >
              {/* Top Banner Accent */}
              <div className={`h-1.5 w-full ${agent.llm_provider === 'openai' ? 'bg-emerald-500' : agent.llm_provider === 'gemini' ? 'bg-indigo-500' : agent.llm_provider === 'custom' ? 'bg-violet-500' : 'bg-amber-500'}`} />

              <div className="p-5 flex-1 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(agent.id)}
                      onChange={() => toggleSelect(agent.id)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate" title={agent.name}>{agent.name}</h3>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5">ID #{agent.id} · Mapped per Tenant</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                    agent.llm_provider === 'openai'  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                    agent.llm_provider === 'gemini'  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                    agent.llm_provider === 'custom'  ? 'bg-violet-50 text-violet-700 border border-violet-200' :
                    'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}>
                    {agent.llm_provider} {agent.model_name ? `(${agent.model_name})` : ''}
                  </span>
                </div>

                {/* Persona Specs */}
                <div className="space-y-2.5 flex-1">
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Role</span>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{agent.role}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Goal</span>
                    <span className="text-xs text-slate-600 dark:text-slate-400 leading-normal block">{agent.goal}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Backstory</span>
                    <p className="text-xs text-slate-400 leading-normal italic line-clamp-3" title={agent.backstory}>
                      "{agent.backstory}"
                    </p>
                  </div>
                  {agent.llm_provider === 'custom' && agent.custom_api_url && (
                    <div className="flex items-start gap-1.5 mt-1 p-2 rounded-lg bg-violet-50 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-800">
                      <Link size={10} className="text-violet-500 shrink-0 mt-0.5" />
                      <p className="text-[10px] font-mono text-violet-700 dark:text-violet-300 break-all leading-relaxed">{agent.custom_api_url}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase ${agent.is_active ? 'text-green-600' : 'text-slate-400'}`}>
                    {agent.is_active ? 'Active' : 'Disabled'}
                  </span>
                  {agent.has_api_key && (
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 text-[9px] font-bold uppercase">
                      <ShieldCheck size={9} />
                      Key Set
                    </span>
                  )}
                </div>
                
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleEditAgentClick(agent)}
                    className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors"
                    title="Edit agent"
                  >
                    <Edit3 size={11} />
                  </button>
                  <button
                    onClick={() => setDeleteConfirmId(agent.id)}
                    className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-red-500 flex items-center justify-center shrink-0 shadow-sm transition-colors"
                    title="Delete agent"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* CREATE/EDIT AGENT MODAL */}
      {modalOpen && createPortal(
        <div className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl relative flex flex-col my-8 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
            <header className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/20 shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-indigo-500" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {isEditingId !== null ? 'Configure Custom Agent' : 'Create Custom AI Agent'}
                </h3>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
              >
                <X size={15} />
              </button>
            </header>

            <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 max-h-[70vh]">
              {/* Agent Name */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Agent Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Finance Reconciliation Auditor"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all"
                />
              </div>

              {/* CrewAI Role */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Persona Role *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Decimal Precision Expert"
                  value={role}
                  onChange={e => setRole(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all"
                />
              </div>

              {/* Goal */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Agent Goal *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Verify that transactions reconcile exactly and decimal rounding aligns."
                  value={goal}
                  onChange={e => setGoal(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all"
                />
              </div>

              {/* Backstory */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Agent Backstory *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="You are an audit agent that looks at numeric values in financial tables. You compare source float values and target decimals, isolating rounding mismatches..."
                  value={backstory}
                  onChange={e => setBackstory(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all resize-none"
                />
              </div>

              {/* Model selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">LLM Provider</label>
                  <div className="relative">
                    <select
                      value={llmProvider}
                      onChange={e => handleProviderChange(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer"
                    >
                      <option value="gemini">Gemini</option>
                      <option value="openai">OpenAI (GPT)</option>
                      <option value="ollama">Ollama (Local)</option>
                      <option value="custom">Custom API</option>
                    </select>
                    <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Model Name
                    {llmProvider === 'custom' && <span className="text-slate-300 dark:text-slate-600 font-normal normal-case ml-1">(optional)</span>}
                  </label>
                  <input
                    type="text"
                    placeholder={llmProvider === 'custom' ? 'e.g. gpt-4, claude-3' : 'e.g. gemini-2.5-flash'}
                    value={modelName}
                    onChange={e => setModelName(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all"
                  />
                </div>
              </div>

              {/* Ollama lightweight model picker — shown only when provider = ollama */}
              {llmProvider === 'ollama' && (
                <div className="space-y-3 p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cpu size={12} className="text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">Lightweight Models for Low-Memory Systems</span>
                    </div>
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">Works on 16 GB RAM</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Click a model to select it. Run <code className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1 rounded text-[10px]">ollama pull &lt;model&gt;</code> in your terminal first.</p>
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      { name: 'phi3:mini',         ram: '~2.3 GB', speed: 'Very Fast', quality: 'Good',      desc: 'Microsoft Phi-3 Mini — best quality-per-MB. Great for reasoning and code tasks.' },
                      { name: 'gemma2:2b',          ram: '~2.5 GB', speed: 'Very Fast', quality: 'Good',      desc: 'Google Gemma 2B — fast, accurate, works well for data analysis prompts.' },
                      { name: 'tinyllama',          ram: '~1.1 GB', speed: 'Fastest',   quality: 'Basic',     desc: 'TinyLlama 1.1B — runs on almost any machine. Simple tasks only.' },
                      { name: 'llama3.2:1b',        ram: '~1.3 GB', speed: 'Fastest',   quality: 'Basic',     desc: 'Meta Llama 3.2 1B — latest small Llama, good for short structured outputs.' },
                      { name: 'llama3.2:3b',        ram: '~2.0 GB', speed: 'Very Fast', quality: 'Good',      desc: 'Meta Llama 3.2 3B — solid balance of speed and quality for most tasks.' },
                      { name: 'mistral:7b-q4',      ram: '~4.1 GB', speed: 'Fast',      quality: 'Very Good', desc: 'Mistral 7B Q4 quantized — strong reasoning, fits easily in 16 GB RAM.' },
                      { name: 'llama3.1:8b',        ram: '~4.7 GB', speed: 'Fast',      quality: 'Very Good', desc: 'Meta Llama 3.1 8B — excellent for complex data pipeline analysis.' },
                      { name: 'codellama:7b',       ram: '~3.8 GB', speed: 'Fast',      quality: 'Very Good', desc: 'Code Llama 7B — tuned for SQL, Python, and code generation tasks.' },
                    ].map(m => {
                      const isSelected = modelName === m.name;
                      const qualityColor = m.quality === 'Fastest' || m.quality === 'Basic' ? 'text-slate-500' : m.quality === 'Good' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400';
                      return (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() => setModelName(m.name)}
                          className={`w-full text-left flex items-center gap-3 p-2.5 rounded-lg border transition-all ${
                            isSelected
                              ? 'bg-amber-100 dark:bg-amber-900/40 border-amber-400 dark:border-amber-600 ring-1 ring-amber-300 dark:ring-amber-700'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/20'
                          }`}
                        >
                          <div className={`h-3.5 w-3.5 rounded-full border-2 shrink-0 flex items-center justify-center ${isSelected ? 'border-amber-500 bg-amber-500' : 'border-slate-300 dark:border-slate-600'}`}>
                            {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <code className="text-[11px] font-bold font-mono text-slate-800 dark:text-slate-100">{m.name}</code>
                              <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-1.5 py-0.5 rounded-full">{m.ram}</span>
                              <span className={`text-[10px] font-semibold ${qualityColor}`}>{m.quality}</span>
                            </div>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{m.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-1 border-t border-amber-200 dark:border-amber-800">
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      <span className="font-bold">To install Ollama:</span> visit <span className="font-mono text-amber-700 dark:text-amber-300">ollama.com</span> → download → run <code className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1 rounded">ollama serve</code> in your terminal. No GPU required for models under 4 GB.
                    </p>
                  </div>
                </div>
              )}

              {/* Custom API fields — shown only when provider = custom */}
              {llmProvider === 'custom' && (
                <div className="space-y-4 p-4 rounded-xl bg-violet-50/60 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-800">
                  <div className="flex items-center gap-2">
                    <Link size={12} className="text-violet-600 dark:text-violet-400 shrink-0" />
                    <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider">Custom API Configuration</span>
                  </div>

                  {/* Quick-fill provider shortcuts */}
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Quick-fill — Large models via free/cheap cloud (no GPU needed)
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {([
                        {
                          name: 'Groq',
                          badge: 'FREE',
                          badgeColor: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
                          color: 'border-emerald-200 dark:border-emerald-800 hover:border-emerald-400',
                          accent: 'text-emerald-600 dark:text-emerald-400',
                          url: 'https://api.groq.com/openai/v1/chat/completions',
                          models: 'llama3-70b-8192 · mixtral-8x7b-32768 · gemma2-9b-it',
                          desc: 'Blazing-fast free inference. Runs Llama 3 70B & Mixtral 8×7B. Get key at console.groq.com.',
                          suggestedModel: 'llama3-70b-8192',
                        },
                        {
                          name: 'OpenRouter',
                          badge: 'FREE TIER',
                          badgeColor: 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700',
                          color: 'border-blue-200 dark:border-blue-800 hover:border-blue-400',
                          accent: 'text-blue-600 dark:text-blue-400',
                          url: 'https://openrouter.ai/api/v1/chat/completions',
                          models: '100+ models incl. free Llama 3.1 405B, Mistral, Claude',
                          desc: 'One API key for 100+ models. Many are free. Get key at openrouter.ai.',
                          suggestedModel: 'meta-llama/llama-3.1-405b-instruct:free',
                        },
                        {
                          name: 'Together AI',
                          badge: '$0.001/1K tokens',
                          badgeColor: 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700',
                          color: 'border-purple-200 dark:border-purple-800 hover:border-purple-400',
                          accent: 'text-purple-600 dark:text-purple-400',
                          url: 'https://api.together.xyz/v1/chat/completions',
                          models: 'Llama 3.1 405B · Mistral · Qwen 72B · CodeLlama 70B',
                          desc: 'Affordable open-source model hosting. $5 free credit on signup. Get key at api.together.ai.',
                          suggestedModel: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
                        },
                        {
                          name: 'Mistral AI',
                          badge: 'FREE TIER',
                          badgeColor: 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-700',
                          color: 'border-orange-200 dark:border-orange-800 hover:border-orange-400',
                          accent: 'text-orange-600 dark:text-orange-400',
                          url: 'https://api.mistral.ai/v1/chat/completions',
                          models: 'mistral-large-latest · codestral · mixtral-8x22b',
                          desc: 'Official Mistral API. Free tier available. Best for code and reasoning tasks. Get key at console.mistral.ai.',
                          suggestedModel: 'mistral-large-latest',
                        },
                        {
                          name: 'Hugging Face',
                          badge: 'FREE',
                          badgeColor: 'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 border-yellow-300 dark:border-yellow-700',
                          color: 'border-yellow-200 dark:border-yellow-800 hover:border-yellow-400',
                          accent: 'text-yellow-600 dark:text-yellow-500',
                          url: 'https://api-inference.huggingface.co/models/',
                          models: 'Falcon 180B · Llama · Mistral · BLOOM · thousands more',
                          desc: 'Free Inference API for thousands of open-source models. Get token at huggingface.co/settings/tokens.',
                          suggestedModel: 'meta-llama/Meta-Llama-3-70B-Instruct',
                        },
                        {
                          name: 'LM Studio (Local)',
                          badge: 'NO KEY',
                          badgeColor: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600',
                          color: 'border-slate-200 dark:border-slate-700 hover:border-slate-400',
                          accent: 'text-slate-600 dark:text-slate-400',
                          url: `${window.location.protocol}//${window.location.hostname}:1234/v1/chat/completions`,
                          models: 'Any GGUF model — Llama 70B Q4 needs ~40 GB · 13B Q4 ~8 GB',
                          desc: 'GUI app for local model hosting. Download GGUF models from HuggingFace, load in LM Studio, start local server.',
                          suggestedModel: 'local-model',
                        },
                      ] as const).map(p => {
                        const isSelected = customApiUrl === p.url;
                        return (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => {
                              setCustomApiUrl(p.url);
                              setModelName(p.suggestedModel);
                            }}
                            className={`w-full text-left flex items-start gap-3 p-3 rounded-lg border bg-white dark:bg-slate-900 transition-all ${
                              isSelected
                                ? 'border-violet-400 dark:border-violet-600 ring-1 ring-violet-300 dark:ring-violet-700'
                                : `${p.color} dark:bg-slate-900`
                            }`}
                          >
                            <div className={`h-3.5 w-3.5 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${isSelected ? 'border-violet-500 bg-violet-500' : 'border-slate-300 dark:border-slate-600'}`}>
                              {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-xs font-bold ${p.accent}`}>{p.name}</span>
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${p.badgeColor}`}>{p.badge}</span>
                              </div>
                              <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5 truncate">{p.models}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{p.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Endpoint URL */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      API Endpoint URL <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="url"
                      placeholder="https://api.example.com/v1/chat/completions"
                      value={customApiUrl}
                      onChange={e => setCustomApiUrl(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-400 focus:ring-1 focus:ring-violet-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all font-mono"
                    />
                    <p className="text-[10px] text-slate-400">Auto-filled when you pick a provider above, or paste any OpenAI-compatible endpoint.</p>
                  </div>

                  {/* Custom Headers */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      Request Headers <span className="text-slate-300 dark:text-slate-600 font-normal normal-case">(optional JSON)</span>
                    </label>
                    <textarea
                      rows={3}
                      placeholder={'{\n  "Authorization": "Bearer sk-...",\n  "x-custom-header": "value"\n}'}
                      value={customHeadersRaw}
                      onChange={e => {
                        const val = e.target.value;
                        setCustomHeadersRaw(val);
                        if (val.trim()) {
                          try {
                            JSON.parse(val);
                            setCustomHeadersError('');
                          } catch {
                            setCustomHeadersError('Invalid JSON');
                          }
                        } else {
                          setCustomHeadersError('');
                        }
                      }}
                      className={`w-full bg-white dark:bg-slate-900 border ${customHeadersError ? 'border-red-400' : 'border-slate-200 dark:border-slate-800'} focus:border-violet-400 focus:ring-1 focus:ring-violet-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all font-mono resize-none`}
                    />
                    {customHeadersError
                      ? <p className="text-[10px] text-red-500">{customHeadersError}</p>
                      : <p className="text-[10px] text-slate-400">Extra headers sent with every request. API key below is auto-sent as <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">Authorization: Bearer</code>.</p>
                    }
                  </div>
                </div>
              )}

              {/* API Key */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Key size={10} />
                  {llmProvider === 'custom' ? 'Bearer Token / API Key' : 'API Key'}
                  {llmProvider === 'ollama' && <span className="text-slate-300 dark:text-slate-600 font-normal normal-case ml-1">(not needed for local Ollama)</span>}
                  {llmProvider === 'custom' && <span className="text-slate-300 dark:text-slate-600 font-normal normal-case ml-1">(optional — sent as Authorization: Bearer)</span>}
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      placeholder={
                        isEditingId !== null ? 'Leave blank to keep existing key'
                        : llmProvider === 'custom' ? 'Paste your API key or Bearer token'
                        : `Paste your ${llmProvider === 'openai' ? 'OpenAI' : llmProvider === 'gemini' ? 'Gemini' : 'provider'} API key`
                      }
                      value={apiKey}
                      onChange={e => { setApiKey(e.target.value); setApiKeyTestStatus('idle'); }}
                      autoComplete="new-password"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl pl-3 pr-10 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none transition-all font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      tabIndex={-1}
                    >
                      {showApiKey ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleTestApiKey}
                    disabled={!apiKey.trim() || apiKeyTestStatus === 'testing'}
                    className="shrink-0 flex items-center gap-1 px-3 py-2 rounded-xl border text-[11px] font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600"
                  >
                    {apiKeyTestStatus === 'testing' ? (
                      <Loader2 size={11} className="animate-spin" />
                    ) : (
                      <ShieldCheck size={11} />
                    )}
                    Test
                  </button>
                </div>
                {apiKeyTestStatus === 'valid' && (
                  <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Check size={11} /> Valid — key accepted
                  </p>
                )}
                {apiKeyTestStatus === 'invalid' && (
                  <p className="text-[11px] font-semibold text-red-500 flex items-center gap-1">
                    <X size={11} /> Invalid — key rejected or wrong format
                  </p>
                )}
                {apiKeyTestStatus === 'idle' && (
                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    Stored securely on the server. The key is never returned to the browser after saving.
                    {isEditingId !== null && ' Leave blank to keep the current key unchanged.'}
                  </p>
                )}
              </div>

              {/* Status Switch */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Agent Active State</span>
                  <span className="text-xs text-slate-500">Enable or disable this agent inside the AI Studio selector</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsActive(!isActive)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none cursor-pointer ${isActive ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-800'}`}
                >
                  <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${isActive ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
            </form>

            <footer className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleFormSubmit}
                className="btn-primary flex items-center gap-1.5 py-2"
              >
                <Save size={13} /> Save Agent
              </button>
            </footer>
          </div>
        </div>,
        document.body
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmId !== null && createPortal(
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-red-500">
              <AlertTriangle size={22} className="text-red-500 shrink-0" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {deleteConfirmId === -1 ? "Delete Custom Agents" : "Delete Custom Agent"}
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {deleteConfirmId === -1
                ? `Are you sure you want to permanently delete the ${selectedIds.length} selected custom AI agents? This action cannot be undone.`
                : "Are you sure you want to permanently delete this custom AI agent? This action cannot be undone, and the persona will immediately be removed from the AI Studio Playground."}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="btn-secondary"
                disabled={actionLoading !== null || bulkDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteConfirmId === -1 ? handleBulkDeleteAgents() : handleDeleteAgent(deleteConfirmId)}
                className="btn-danger flex items-center gap-1"
                disabled={actionLoading !== null || bulkDeleting}
              >
                {(actionLoading !== null || bulkDeleting) ? <Loader2 size={13} className="animate-spin mr-1" /> : null}
                Yes, Delete
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Toast Notification Portal */}
      {(error || success) && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
          {error && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-950/60 shadow-dropdown text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 fade-in duration-300">
              <AlertTriangle size={16} className="text-red-500 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-0.5">Error</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">{error}</p>
              </div>
              <button onClick={() => setError('')} className="shrink-0 p-1 text-slate-400 hover:text-slate-600 transition-colors">
                <X size={14} />
              </button>
            </div>
          )}
          {success && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-green-200 dark:border-green-950/60 shadow-dropdown text-green-700 dark:text-green-400 text-sm font-medium animate-in slide-in-from-bottom-5 fade-in duration-300">
              <Check size={16} className="text-green-500 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-0.5">Success</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">{success}</p>
              </div>
              <button onClick={() => setSuccess('')} className="shrink-0 p-1 text-slate-400 hover:text-slate-600 transition-colors">
                <X size={14} />
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};

// Helper chevron down
const ChevronDown: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = "" }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="m6 9 6 6 6-6"/>
  </svg>
);
