import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Cpu, Sparkles, Plus, Trash2, Edit3, Loader2, X, Check, AlertTriangle, Save, Search, Key, Eye, EyeOff, ShieldCheck, LayoutGrid, List, BookOpen, Lightbulb, Copy, CheckCircle2 } from 'lucide-react';
import { apiService } from '../services/api';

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
  const [modelName, setModelName] = useState('gemini-1.5-flash');
  const [apiKey, setApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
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
      setAgents(data || []);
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
    setModelName('gemini-1.5-flash');
    setApiKey('');
    setShowApiKey(false);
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
    setIsActive(agent.is_active !== false);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleProviderChange = (provider: string) => {
    setLlmProvider(provider);
    if (provider === 'gemini') {
      setModelName('gemini-1.5-flash');
    } else if (provider === 'openai') {
      setModelName('gpt-4o');
    } else {
      setModelName('mistral');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !role || !goal || !backstory) {
      setError('Please fill in all required fields.');
      return;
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
      provider: 'gemini', model: 'gemini-1.5-flash',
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

  const FIELDS = [
    { label: 'Name', required: true, desc: 'A short, memorable identifier for this agent (e.g. "Data Quality Auditor").' },
    { label: 'Role', required: true, desc: 'The job title or persona the agent adopts — frames how the LLM responds (e.g. "Senior Data Engineer").' },
    { label: 'Goal', required: true, desc: 'A single-sentence description of what this agent is trying to achieve. Be specific.' },
    { label: 'Backstory', required: true, desc: 'Paragraph-level context that shapes tone and expertise. The richer this is, the better the outputs.' },
    { label: 'LLM Provider', required: false, desc: 'Which AI backend to use. Gemini and OpenAI require an API key. Ollama runs locally (no key needed).' },
    { label: 'Model', required: false, desc: 'The specific model variant within the chosen provider (e.g. gpt-4o, gemini-1.5-flash, mistral).' },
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
                  'Select the model variant that matches your task (e.g. gpt-4o for complex reasoning, gemini-1.5-flash for speed).',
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
                  { provider: 'Gemini', color: 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800', text: 'text-blue-700 dark:text-blue-300', tip: 'Best for speed and cost. Use gemini-1.5-flash for most tasks. Get a free API key at aistudio.google.com.' },
                  { provider: 'OpenAI', color: 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800', text: 'text-emerald-700 dark:text-emerald-300', tip: 'Best for complex reasoning and code generation. Use gpt-4o for critical tasks. API key required from platform.openai.com.' },
                  { provider: 'Ollama (local)', color: 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800', text: 'text-amber-700 dark:text-amber-300', tip: 'Runs fully offline — no API key needed. Install Ollama and pull a model (e.g. ollama pull mistral). Ideal for sensitive data.' },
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
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-350 placeholder-slate-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 transition-colors"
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
          <div className="h-12 w-12 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center mb-4">
            <Cpu size={20} className="text-slate-400" />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {searchTerm ? 'No results found' : 'No Custom Agents'}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
            {searchTerm
              ? `No custom agents match "${searchTerm}". Try a different query.`
              : 'You haven\'t defined any custom AI personas yet. Get started by clicking "New Custom Agent" above.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-slate-950/50 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider select-none">
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={filteredAgents.length > 0 && filteredAgents.every(a => selectedIds.includes(a.id))}
                      onChange={() => toggleSelectAll(filteredAgents)}
                      className="rounded border-slate-350 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">Agent</th>
                  <th className="px-4 py-3">Role / Goal</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredAgents.map((agent) => (
                  <tr key={agent.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(agent.id)}
                        onChange={() => toggleSelect(agent.id)}
                        className="rounded border-slate-350 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800 dark:text-slate-100 text-[13px]">{agent.name}</div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">ID #{agent.id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-700 dark:text-slate-350">{agent.role}</div>
                      <div className="text-xs text-slate-500 line-clamp-1 max-w-sm mt-0.5" title={agent.goal}>{agent.goal}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                        agent.llm_provider === 'openai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        agent.llm_provider === 'gemini' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {agent.llm_provider} {agent.model_name ? `(${agent.model_name})` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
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
                    </td>
                    <td className="px-4 py-3">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAgents.map((agent) => (
            <div
              key={agent.id}
              className={`bg-white dark:bg-slate-900 border ${agent.is_active ? 'border-slate-200 dark:border-slate-800' : 'border-slate-200 dark:border-slate-800 opacity-60'} rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden relative group`}
            >
              {/* Top Banner Accent */}
              <div className={`h-1.5 w-full ${agent.llm_provider === 'openai' ? 'bg-emerald-500' : agent.llm_provider === 'gemini' ? 'bg-indigo-500' : 'bg-amber-500'}`} />

              <div className="p-5 flex-1 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(agent.id)}
                      onChange={() => toggleSelect(agent.id)}
                      className="rounded border-slate-350 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate" title={agent.name}>{agent.name}</h3>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5">ID #{agent.id} · Mapped per Tenant</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                    agent.llm_provider === 'openai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                    agent.llm_provider === 'gemini' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                    'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}>
                    {agent.llm_provider} {agent.model_name ? `(${agent.model_name})` : ''}
                  </span>
                </div>

                {/* Persona Specs */}
                <div className="space-y-2.5 flex-1">
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Role</span>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-350">{agent.role}</span>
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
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
                className="p-1.5 text-slate-400 hover:text-slate-650 dark:hover:text-slate-200 rounded-lg transition-colors"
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
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-350 focus:outline-none transition-all"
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
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-350 focus:outline-none transition-all"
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
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-350 focus:outline-none transition-all"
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
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-xs text-slate-700 dark:text-slate-350 focus:outline-none transition-all resize-none"
                />
              </div>

              {/* Model selection */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">LLM Provider</label>
                  <div className="relative">
                    <select
                      value={llmProvider}
                      onChange={e => handleProviderChange(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-700 dark:text-slate-350 focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer"
                    >
                      <option value="gemini">Gemini</option>
                      <option value="openai">OpenAI (GPT)</option>
                      <option value="ollama">Ollama (Local)</option>
                    </select>
                    <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Model Name</label>
                  <input
                    type="text"
                    placeholder="e.g. gemini-1.5-flash"
                    value={modelName}
                    onChange={e => setModelName(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-350 focus:outline-none transition-all"
                  />
                </div>
              </div>

              {/* API Key */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Key size={10} /> API Key
                  {llmProvider === 'ollama' && <span className="text-slate-300 dark:text-slate-600 font-normal normal-case ml-1">(not needed for local Ollama)</span>}
                </label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    placeholder={isEditingId !== null ? 'Leave blank to keep existing key' : `Paste your ${llmProvider === 'openai' ? 'OpenAI' : llmProvider === 'gemini' ? 'Gemini' : 'provider'} API key`}
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    autoComplete="new-password"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-xl pl-3 pr-10 py-2 text-xs text-slate-700 dark:text-slate-350 focus:outline-none transition-all font-mono"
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
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Stored securely on the server. The key is never returned to the browser after saving.
                  {isEditingId !== null && ' Leave blank to keep the current key unchanged.'}
                </p>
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
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-150 dark:border-red-950/60 shadow-dropdown text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 fade-in duration-300">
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
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-green-150 dark:border-green-950/60 shadow-dropdown text-green-700 dark:text-green-400 text-sm font-medium animate-in slide-in-from-bottom-5 fade-in duration-300">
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
