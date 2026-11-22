import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Cpu,
  Eye, EyeOff, CheckCircle2, Loader2, AlertTriangle,
  Zap, Globe, Key, Star, ExternalLink, X,
  Brain, ChevronDown, Info, LayoutGrid, List, Search,
  Settings2, ChevronLeft, ChevronRight, ArrowUpDown
} from 'lucide-react';
import { apiService } from '../services/api';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ProviderConfig {
  enabled: boolean;
  apiKey: string;
  model: string;
  customUrl: string;
}

type ProviderKey = 'ollama' | 'gemini' | 'openai' | 'anthropic' | 'groq' | 'mistral' | 'deepseek' | 'xai' | 'custom';

interface ProviderMeta {
  key: ProviderKey;
  label: string;
  emoji: string;
  iconBg: string;
  avatarBg: string;
  needsKey: boolean;
  needsUrl: boolean;
  defaultModel: string;
  modelSuggestions: string[];
  keyPlaceholder: string;
  urlPlaceholder?: string;
  keyHint: string;
  docsUrl: string;
  free: boolean;
  badge?: string;
}

const PROVIDERS: ProviderMeta[] = [
  {
    key: 'ollama', label: 'Ollama', emoji: '🦙',
    iconBg: 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800',
    avatarBg: 'bg-amber-500',
    needsKey: false, needsUrl: false, free: true,
    defaultModel: 'mistral',
    modelSuggestions: ['mistral', 'llama3.2:3b', 'phi3:mini', 'llama3:8b', 'codellama'],
    keyPlaceholder: '',
    keyHint: 'Runs fully offline — no API key or internet needed.',
    docsUrl: 'https://ollama.com',
    badge: 'Local',
  },
  {
    key: 'gemini', label: 'Google Gemini', emoji: '✨',
    iconBg: 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800',
    avatarBg: 'bg-blue-500',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'gemini-2.5-flash',
    modelSuggestions: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-3.5-flash'],
    keyPlaceholder: 'AIza…',
    keyHint: 'Free tier available at aistudio.google.com.',
    docsUrl: 'https://aistudio.google.com',
    badge: 'Free tier',
  },
  {
    key: 'openai', label: 'OpenAI', emoji: '🤖',
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800',
    avatarBg: 'bg-emerald-600',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'gpt-4o',
    modelSuggestions: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
    keyPlaceholder: 'sk-…',
    keyHint: 'GPT-4o recommended for best results.',
    docsUrl: 'https://platform.openai.com',
  },
  {
    key: 'anthropic', label: 'Anthropic Claude', emoji: '🧠',
    iconBg: 'bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800',
    avatarBg: 'bg-rose-500',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'claude-opus-4-8',
    modelSuggestions: ['claude-opus-4-8', 'claude-sonnet-5', 'claude-haiku-4-5', 'claude-opus-4-7'],
    keyPlaceholder: 'sk-ant-…',
    keyHint: 'Claude Opus 4.8 — state-of-the-art at code generation and agentic analysis.',
    docsUrl: 'https://platform.claude.com',
  },
  {
    key: 'groq', label: 'Groq', emoji: '⚡',
    iconBg: 'bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800',
    avatarBg: 'bg-orange-500',
    needsKey: true, needsUrl: false, free: true,
    defaultModel: 'llama3-70b-8192',
    modelSuggestions: ['llama3-70b-8192', 'llama3-8b-8192', 'mixtral-8x7b-32768', 'gemma2-9b-it'],
    keyPlaceholder: 'gsk_…',
    keyHint: 'Free tier — Llama 3 70B at very high speed.',
    docsUrl: 'https://console.groq.com',
    badge: 'Free ⚡',
  },
  {
    key: 'mistral', label: 'Mistral AI', emoji: '🌀',
    iconBg: 'bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800',
    avatarBg: 'bg-sky-500',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'mistral-large-latest',
    modelSuggestions: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest', 'open-mixtral-8x22b'],
    keyPlaceholder: '',
    keyHint: 'Strong at code and data tasks.',
    docsUrl: 'https://console.mistral.ai',
  },
  {
    key: 'deepseek', label: 'DeepSeek', emoji: '🐋',
    iconBg: 'bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800',
    avatarBg: 'bg-indigo-500',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'deepseek-chat',
    modelSuggestions: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: 'sk-…',
    keyHint: 'Very low cost with strong coding performance.',
    docsUrl: 'https://platform.deepseek.com',
    badge: 'Low cost',
  },
  {
    key: 'xai', label: 'xAI Grok', emoji: '🚀',
    iconBg: 'bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700',
    avatarBg: 'bg-slate-700',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'grok-3',
    modelSuggestions: ['grok-3', 'grok-3-mini', 'grok-2-latest'],
    keyPlaceholder: 'xai-…',
    keyHint: 'Grok models with real-time knowledge focus.',
    docsUrl: 'https://console.x.ai',
  },
  {
    key: 'custom', label: 'Custom Endpoint', emoji: '🔌',
    iconBg: 'bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800',
    avatarBg: 'bg-violet-500',
    needsKey: false, needsUrl: true, free: false,
    defaultModel: '',
    modelSuggestions: [],
    keyPlaceholder: 'Optional bearer token',
    urlPlaceholder: 'https://api.openai-compatible.com/v1',
    keyHint: 'Any OpenAI-compatible endpoint (LM Studio, OpenRouter, Together AI…)',
    docsUrl: 'https://platform.openai.com/docs/api-reference',
  },
];

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'dequa_llm_provider_configs';
const DEFAULT_PROVIDER_KEY = 'dequa_llm_default_provider';

const DEFAULT_CONFIGS: Record<ProviderKey, ProviderConfig> = {
  ollama:    { enabled: true,  apiKey: '', model: 'mistral',              customUrl: '' },
  gemini:    { enabled: false, apiKey: '', model: 'gemini-2.5-flash',     customUrl: '' },
  openai:    { enabled: false, apiKey: '', model: 'gpt-4o',               customUrl: '' },
  anthropic: { enabled: false, apiKey: '', model: 'claude-opus-4-8',      customUrl: '' },
  groq:      { enabled: false, apiKey: '', model: 'llama3-70b-8192',      customUrl: '' },
  mistral:   { enabled: false, apiKey: '', model: 'mistral-large-latest', customUrl: '' },
  deepseek:  { enabled: false, apiKey: '', model: 'deepseek-chat',        customUrl: '' },
  xai:       { enabled: false, apiKey: '', model: 'grok-3',               customUrl: '' },
  custom:    { enabled: false, apiKey: '', model: '',                     customUrl: '' },
};

export function loadProviderConfigs(): Record<ProviderKey, ProviderConfig> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_CONFIGS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULT_CONFIGS };
}

export function getDefaultProvider(): { provider: string; model: string } {
  try {
    const configs = loadProviderConfigs();
    const key = (localStorage.getItem(DEFAULT_PROVIDER_KEY) as ProviderKey) || 'ollama';
    return { provider: key, model: configs[key]?.model || '' };
  } catch {
    return { provider: 'ollama', model: 'mistral' };
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const LLMProviderSettings: React.FC<{ currentUser?: any }> = ({ currentUser }) => {
  const [configs, setConfigs] = useState<Record<ProviderKey, ProviderConfig>>(loadProviderConfigs);
  const [defaultProvider, setDefaultProviderKey] = useState<ProviderKey>(
    () => (localStorage.getItem(DEFAULT_PROVIDER_KEY) as ProviderKey) || 'ollama'
  );
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState<ProviderKey | null>(null);
  const [testResult, setTestResult] = useState<Record<string, 'ok' | 'fail'>>({});
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Registry controls
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(6);
  const [llmSortField, setLlmSortField] = useState<'label' | 'model' | 'status'>('label');
  const [llmSortDir, setLlmSortDir] = useState<'asc' | 'desc'>('asc');
  const handleLlmSort = (field: 'label' | 'model' | 'status') => {
    if (llmSortField === field) {
      setLlmSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setLlmSortField(field);
      setLlmSortDir('asc');
    }
  };

  // Configure modal
  const [configModal, setConfigModal] = useState<{ open: boolean; key: ProviderKey | null }>({ open: false, key: null });
  const [modalDraft, setModalDraft] = useState<ProviderConfig | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);

  const isViewer = currentUser?.role === 'viewer';

  // Load from backend on mount
  useEffect(() => {
    async function loadBackendSettings() {
      try {
        const backendConfigs = await apiService.getProviderConfigs();
        const mappedConfigs = { ...DEFAULT_CONFIGS };
        let defaultKey: ProviderKey = 'ollama';
        backendConfigs.forEach((c: any) => {
          const key = c.provider_key as ProviderKey;
          if (mappedConfigs[key]) {
            mappedConfigs[key] = {
              enabled: c.enabled,
              apiKey: c.has_api_key ? '••••••••' : '',
              model: c.model || mappedConfigs[key].model || PROVIDERS.find(p => p.key === key)?.defaultModel || '',
              customUrl: c.custom_url || ''
            };
            if (c.is_default) defaultKey = key;
          }
        });
        setConfigs(mappedConfigs);
        setDefaultProviderKey(defaultKey);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(mappedConfigs));
        localStorage.setItem(DEFAULT_PROVIDER_KEY, defaultKey);
      } catch (e) {
        console.error('Failed to load LLM settings from backend', e);
      } finally {
        setLoading(false);
      }
    }
    loadBackendSettings();
  }, []);

  // Debounced auto-save
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(async () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(configs));
        localStorage.setItem(DEFAULT_PROVIDER_KEY, defaultProvider);
        for (const key of Object.keys(configs) as ProviderKey[]) {
          const cfg = configs[key];
          await apiService.saveProviderConfig(key, {
            enabled: cfg.enabled,
            apiKey: cfg.apiKey,
            model: cfg.model,
            customUrl: cfg.customUrl,
            is_default: defaultProvider === key
          });
        }
      } catch (err) {
        console.error('Failed to sync provider configurations', err);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [configs, defaultProvider]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateConfig = (key: ProviderKey, patch: Partial<ProviderConfig>) => {
    if (isViewer) return;
    setConfigs(prev => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  };

  const makeDefault = async (key: ProviderKey) => {
    if (isViewer) return;
    setDefaultProviderKey(key);
    updateConfig(key, { enabled: true });
    try {
      await apiService.setDefaultProvider(key);
      localStorage.setItem(DEFAULT_PROVIDER_KEY, key);
      showToast(`${PROVIDERS.find(p => p.key === key)?.label || key} set as default provider`, 'success');
    } catch (err: any) {
      console.error('Failed to update default provider on server', err);
      showToast(err.message || 'Failed to update default provider on server', 'error');
    }
  };

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const testProvider = async (key: ProviderKey, customDraft?: ProviderConfig) => {
    setTesting(key);
    setTestResult(prev => ({ ...prev, [key]: undefined as any }));
    try {
      const cfg = customDraft || configs[key];
      await apiService.testProviderConfig(key, {
        apiKey: cfg.apiKey,
        model: cfg.model,
        customUrl: cfg.customUrl
      });
      setTestResult(prev => ({ ...prev, [key]: 'ok' }));
      showToast(`${PROVIDERS.find(p => p.key === key)?.label || key} connected ✓`, 'success');
      return true;
    } catch (err: any) {
      setTestResult(prev => ({ ...prev, [key]: 'fail' }));
      const msg = err.message || 'Connection failed — check your API key';
      showToast(msg, 'error');
      return false;
    } finally {
      setTesting(null);
    }
  };

  // Modal open/close
  const openModal = (key: ProviderKey) => {
    setModalDraft({ ...configs[key] });
    setShowKey(false);
    setConfigModal({ open: true, key });
  };

  const closeModal = () => {
    setConfigModal({ open: false, key: null });
    setModalDraft(null);
  };

  const saveModal = async () => {
    if (!configModal.key || !modalDraft) return;
    setSaving(true);
    try {
      await apiService.saveProviderConfig(configModal.key, {
        enabled: modalDraft.enabled,
        apiKey: modalDraft.apiKey,
        model: modalDraft.model,
        customUrl: modalDraft.customUrl,
        is_default: defaultProvider === configModal.key
      });

      if (defaultProvider === configModal.key) {
        await apiService.setDefaultProvider(configModal.key).catch(() => {});
      }

      updateConfig(configModal.key, modalDraft);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...configs, [configModal.key]: modalDraft }));
      showToast(`${modalMeta?.label || 'Provider'} settings saved`, 'success');
      closeModal();
    } catch (err: any) {
      console.error('Failed to save provider settings', err);
      showToast(err.message || 'Failed to save provider settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Filtering + pagination
  const filtered = PROVIDERS.filter(p => {
    const matchSearch = p.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.key.includes(searchTerm.toLowerCase());
    const matchStatus = statusFilter === 'all' ||
      (statusFilter === 'enabled' && configs[p.key].enabled) ||
      (statusFilter === 'disabled' && !configs[p.key].enabled);
    return matchSearch && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage));
  const sortedProviders = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const dir = llmSortDir === 'asc' ? 1 : -1;
      if (llmSortField === 'label') return a.label.localeCompare(b.label) * dir;
      if (llmSortField === 'model') {
        const modA = configs[a.key]?.model || a.defaultModel || '';
        const modB = configs[b.key]?.model || b.defaultModel || '';
        return modA.localeCompare(modB) * dir;
      }
      if (llmSortField === 'status') {
        const enA = configs[a.key]?.enabled ? 1 : 0;
        const enB = configs[b.key]?.enabled ? 1 : 0;
        return (enA - enB) * dir;
      }
      return 0;
    });
  }, [filtered, configs, llmSortField, llmSortDir]);

  const paginated = sortedProviders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const enabledCount = PROVIDERS.filter(p => configs[p.key].enabled).length;

  const modalMeta = configModal.key ? PROVIDERS.find(p => p.key === configModal.key)! : null;

  return (
    <div className="space-y-6">

      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Active Providers"
          value={enabledCount}
          subtext="Configured inference runtimes"
          trend={{ direction: 'neutral', value: `${enabledCount} of ${PROVIDERS.length}`, label: 'active', isPositive: true }}
          icon={<Brain size={18} />}
          variant="default"
        />
        <StandardMetricsCard
          label="Default Engine"
          value={PROVIDERS.find(p => p.key === defaultProvider)?.label || defaultProvider}
          subtext="Primary pipeline copilot LLM"
          trend={{ direction: 'up', value: 'Default', isPositive: true }}
          icon={<Star size={18} />}
          variant="governance"
        />
        <StandardMetricsCard
          label="Local / Free Models"
          value="Ollama Ready"
          subtext="Zero API cost inference"
          trend={{ direction: 'up', value: 'Free Tier', isPositive: true }}
          icon={<Zap size={18} />}
          variant="success"
        />
        <StandardMetricsCard
          label="Provider Health"
          value="Operational"
          subtext="Low-latency API gateways"
          trend={{ direction: 'up', value: '100%', isPositive: true }}
          icon={<Globe size={18} />}
          variant="info"
        />
      </StandardKPIGrid>

      {/* ── Registry container (mirrors UserManagement) ────────────────────── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">

        {/* ── Toolbar ── */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/50 flex items-center justify-center">
              <Brain size={16} className="text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">AI Provider Registry</h2>
              <p className="text-xs text-slate-500 mt-0.5">Configure LLM providers, API keys, and default models</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 w-full lg:w-auto">
            {/* Search */}
            <div className="relative w-full sm:w-52">
              <Search size={13} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search providers..."
                value={searchTerm}
                onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:outline-none transition-all"
              />
            </div>

            {/* Status filter */}
            <div className="relative w-full sm:w-44 shrink-0">
              <select
                value={statusFilter}
                onChange={e => { setStatusFilter(e.target.value as any); setCurrentPage(1); }}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg pl-3 pr-8 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 transition-all appearance-none cursor-pointer font-medium"
              >
                <option value="all">All Providers ({PROVIDERS.length})</option>
                <option value="enabled">Enabled ({enabledCount})</option>
                <option value="disabled">Disabled ({PROVIDERS.length - enabledCount})</option>
              </select>
              <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            {/* View toggle */}
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0 w-full sm:w-auto justify-center sm:justify-start">
              <button type="button" onClick={() => setViewMode('card')} title="Card view"
                className={`p-1.5 rounded-md transition-all ${viewMode === 'card' ? 'bg-indigo-600 text-white' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600'}`}>
                <LayoutGrid size={13} />
              </button>
              <button type="button" onClick={() => setViewMode('table')} title="Table view"
                className={`p-1.5 rounded-md transition-all ${viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600'}`}>
                <List size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* ── Content ── */}
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-slate-400 gap-3">
            <Loader2 size={28} className="animate-spin text-indigo-500" />
            <p className="text-sm">Loading providers...</p>
          </div>
        ) : viewMode === 'card' ? (

          /* ── Card Grid (mirrors UserManagement card layout) ── */
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
            {paginated.length === 0 ? (
              <div className="col-span-full flex flex-col items-center py-16 text-center">
                <Brain size={32} className="text-slate-300 mb-3" />
                <p className="text-sm text-slate-400">No providers match your filter.</p>
              </div>
            ) : paginated.map(meta => {
              const cfg = configs[meta.key];
              const isDefault = defaultProvider === meta.key;
              const result = testResult[meta.key];
              const isTesting = testing === meta.key;

              return (
                <div key={meta.key}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-3.5 flex flex-col gap-2.5 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md transition-all"
                >
                  {/* Avatar + name row */}
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center text-white text-base shrink-0 ${meta.avatarBg}`}>
                        {meta.emoji}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{meta.label}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {cfg.model || meta.defaultModel || '—'}
                        </p>
                      </div>
                    </div>
                    {/* Enable toggle */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cfg.enabled}
                      onClick={() => !isViewer && updateConfig(meta.key, { enabled: !cfg.enabled })}
                      disabled={isViewer}
                      className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${cfg.enabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'}`}
                    >
                      <span className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${cfg.enabled ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                    </button>
                  </div>

                  {/* Badges row */}
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      {isDefault && (
                        <span className="rounded-full px-2 py-0.5 text-[9px] font-bold tracking-wide uppercase bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-0.5">
                          <Star size={7} className="fill-current" /> Default
                        </span>
                      )}
                      {meta.badge && (
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold tracking-wide uppercase border ${
                          meta.free
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}>
                          {meta.badge}
                        </span>
                      )}
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                      cfg.enabled
                        ? 'bg-green-50 text-green-700 border border-green-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}>
                      {cfg.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>

                  {/* Key / URL status */}
                  <div className="text-[10px] text-slate-400">
                    {meta.needsKey ? (
                      cfg.apiKey
                        ? <span className="text-emerald-500 font-semibold inline-flex items-center gap-0.5"><CheckCircle2 size={9} /> Key configured</span>
                        : <span className="text-amber-500 font-semibold inline-flex items-center gap-0.5"><AlertTriangle size={9} /> No API key set</span>
                    ) : meta.needsUrl ? (
                      cfg.customUrl
                        ? <span className="text-emerald-500 font-semibold inline-flex items-center gap-0.5"><CheckCircle2 size={9} /> URL configured</span>
                        : <span className="text-slate-400 inline-flex items-center gap-0.5"><Globe size={9} /> No URL set</span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5"><CheckCircle2 size={9} className="text-emerald-500" /> No key required</span>
                    )}
                    {result === 'ok' && <span className="ml-1.5 text-emerald-500 font-semibold">· Connected ✓</span>}
                    {result === 'fail' && <span className="ml-1.5 text-red-500 font-semibold">· Test failed</span>}
                  </div>

                  {/* Action buttons (mirrors Edit/Delete) */}
                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => openModal(meta.key)}
                      disabled={isViewer}
                      className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold transition-colors disabled:opacity-50"
                    >
                      <Settings2 size={11} /> Configure
                    </button>
                    <button
                      onClick={() => testProvider(meta.key)}
                      disabled={isTesting || !cfg.enabled || isViewer}
                      className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 hover:border-indigo-200 text-slate-600 dark:text-slate-300 hover:text-indigo-600 text-[11px] font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {isTesting ? <Loader2 size={11} className="animate-spin" /> : <Zap size={11} />}
                      {isTesting ? 'Testing…' : 'Test'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

        ) : (

          /* ── Table view ── */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                  <th className="px-5 py-4">
                    <button type="button" onClick={() => handleLlmSort('label')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                      <span>Provider</span>
                      <ArrowUpDown size={11} className={llmSortField === 'label' ? 'text-blue-600' : 'text-slate-400'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">
                    <button type="button" onClick={() => handleLlmSort('model')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                      <span>Model</span>
                      <ArrowUpDown size={11} className={llmSortField === 'model' ? 'text-blue-600' : 'text-slate-400'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">
                    <button type="button" onClick={() => handleLlmSort('status')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                      <span>Status</span>
                      <ArrowUpDown size={11} className={llmSortField === 'status' ? 'text-blue-600' : 'text-slate-400'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">API Key</th>
                  <th className="px-5 py-4">Default</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {paginated.map(meta => {
                  const cfg = configs[meta.key];
                  const isDefault = defaultProvider === meta.key;
                  const isTesting = testing === meta.key;
                  return (
                    <tr key={meta.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className={`h-7 w-7 rounded-full flex items-center justify-center text-white text-sm shrink-0 ${meta.avatarBg}`}>
                            {meta.emoji}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-slate-100">{meta.label}</p>
                            {meta.badge && (
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${
                                meta.free ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}>{meta.badge}</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                        {cfg.model || meta.defaultModel || '—'}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold border ${
                          cfg.enabled ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:border-slate-700'
                        }`}>
                          {cfg.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-500 dark:text-slate-400 text-xs">
                        {meta.needsKey
                          ? cfg.apiKey
                            ? <span className="text-emerald-500 font-semibold">Configured</span>
                            : <span className="text-amber-500 font-semibold">Not set</span>
                          : <span className="text-slate-400">Not required</span>
                        }
                      </td>
                      <td className="px-5 py-4">
                        {isDefault
                          ? <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200"><Star size={7} className="fill-current" /> Default</span>
                          : <button onClick={() => makeDefault(meta.key)} disabled={isViewer} className="text-[10px] text-slate-400 hover:text-indigo-600 disabled:opacity-40 transition-colors">Set default</button>
                        }
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => openModal(meta.key)} disabled={isViewer}
                            className="flex items-center gap-1 py-1 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-600 text-[11px] font-semibold transition-colors disabled:opacity-50">
                            <Settings2 size={10} /> Configure
                          </button>
                          <button onClick={() => testProvider(meta.key)} disabled={isTesting || !cfg.enabled || isViewer}
                            className="flex items-center gap-1 py-1 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 text-slate-600 text-[11px] font-semibold transition-colors disabled:opacity-40">
                            {isTesting ? <Loader2 size={10} className="animate-spin" /> : <Zap size={10} />}
                            {isTesting ? 'Testing…' : 'Test'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Pagination (mirrors UserManagement) ── */}
        {!loading && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2 font-medium">
              <span>Rows per page:</span>
              <div className="relative">
                <select
                  value={itemsPerPage}
                  onChange={e => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="pl-2.5 pr-7 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
              <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
              <span>{filtered.length === 0 ? '0' : `${(currentPage - 1) * itemsPerPage + 1}–${Math.min(currentPage * itemsPerPage, filtered.length)}`} of {filtered.length} providers</span>
            </div>
            <div className="flex items-center gap-1 select-none">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(pg => (
                <button
                  key={pg}
                  onClick={() => setCurrentPage(pg)}
                  className={`h-6 w-6 rounded-md text-xs font-semibold transition-colors ${
                    pg === currentPage
                      ? 'bg-indigo-600 text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {pg}
                </button>
              ))}
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Privacy notice ── */}
      <div className="flex items-start gap-3 px-4 py-3 bg-blue-50/60 dark:bg-blue-950/10 border border-blue-100 dark:border-blue-900/30 rounded-xl">
        <Info size={14} className="text-blue-500 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          API keys are stored encrypted in the backend database, scoped to your tenant.
          Changes auto-save and take effect immediately.
          For team-wide shared models, configure them here and all team members will use the same provider.
        </p>
      </div>

      {/* ── Configure Modal (portal — covers full viewport incl. sidebar) ── */}
      {configModal.open && modalMeta && modalDraft && createPortal(
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[80] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-lg overflow-hidden">

            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className={`h-9 w-9 rounded-full flex items-center justify-center text-white text-xl ${modalMeta.avatarBg}`}>
                  {modalMeta.emoji}
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{modalMeta.label}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{modalMeta.keyHint}</p>
                </div>
              </div>
              <button onClick={closeModal} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                <X size={16} />
              </button>
            </div>

            {/* Modal body */}
            <div className="px-5 py-5 space-y-5">

              {/* Enable + Default row */}
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={modalDraft.enabled}
                    onClick={() => !isViewer && setModalDraft(d => d ? { ...d, enabled: !d.enabled } : d)}
                    disabled={isViewer}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${modalDraft.enabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'}`}
                  >
                    <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${modalDraft.enabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </button>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {modalDraft.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </label>
                {defaultProvider !== configModal.key ? (
                  <button
                    type="button"
                    onClick={() => makeDefault(configModal.key!)}
                    disabled={isViewer}
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 disabled:opacity-40 transition-colors"
                  >
                    <Star size={12} /> Set as default
                  </button>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
                    <Star size={12} className="fill-current" /> Active default
                  </span>
                )}
              </div>

              {/* Model */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">Model</label>
                <input
                  type="text"
                  value={modalDraft.model}
                  onChange={e => setModalDraft(d => d ? { ...d, model: e.target.value } : d)}
                  readOnly={isViewer}
                  placeholder="Type any model name…"
                  list={`modal-models-${configModal.key}`}
                  className="w-full px-3 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/10 focus:outline-none transition-all"
                />
                {modalMeta.modelSuggestions.length > 0 && (
                  <>
                    <datalist id={`modal-models-${configModal.key}`}>
                      {modalMeta.modelSuggestions.map(m => <option key={m} value={m} />)}
                    </datalist>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {modalMeta.modelSuggestions.map(m => (
                        <button key={m} type="button" onClick={() => setModalDraft(d => d ? { ...d, model: m } : d)} disabled={isViewer}
                          className={`text-[11px] px-2 py-0.5 rounded-lg border transition-all disabled:opacity-40 ${
                            modalDraft.model === m
                              ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                              : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:border-indigo-300 hover:text-indigo-600'
                          }`}>{m}</button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* API Key */}
              {(modalMeta.needsKey || modalMeta.key === 'custom') && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400">
                      {modalMeta.key === 'custom' ? 'Bearer Token (optional)' : 'API Key'}
                    </label>
                    <a href={modalMeta.docsUrl} target="_blank" rel="noreferrer"
                      className="flex items-center gap-0.5 text-[11px] text-indigo-500 hover:text-indigo-700 transition-colors">
                      Get key <ExternalLink size={9} />
                    </a>
                  </div>
                  <div className="relative">
                    <Key size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" />
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={modalDraft.apiKey}
                      onChange={e => setModalDraft(d => d ? { ...d, apiKey: e.target.value } : d)}
                      readOnly={isViewer}
                      placeholder={modalMeta.keyPlaceholder || (modalMeta.needsKey ? 'Paste your API key…' : 'Optional')}
                      className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/10 focus:outline-none transition-all font-mono"
                    />
                    <button type="button" onClick={() => setShowKey(s => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                      {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                  <p className={`flex items-center gap-1 mt-1.5 text-[10px] font-semibold ${
                    modalDraft.apiKey ? 'text-emerald-500' : modalMeta.needsKey ? 'text-amber-500' : 'text-slate-400'
                  }`}>
                    {modalDraft.apiKey
                      ? <><CheckCircle2 size={9} /> Stored encrypted in database</>
                      : modalMeta.needsKey
                      ? <><AlertTriangle size={9} /> Required — provider won't work without a key</>
                      : 'Leave blank if not needed'}
                  </p>
                </div>
              )}

              {/* Custom URL */}
              {modalMeta.needsUrl && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">API Base URL</label>
                  <div className="relative">
                    <Globe size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" />
                    <input
                      type="url"
                      value={modalDraft.customUrl}
                      onChange={e => setModalDraft(d => d ? { ...d, customUrl: e.target.value } : d)}
                      readOnly={isViewer}
                      placeholder={modalMeta.urlPlaceholder}
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/10 focus:outline-none transition-all"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {[
                      { label: 'LM Studio', url: 'http://localhost:1234/v1' },
                      { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1' },
                      { label: 'Together AI', url: 'https://api.together.xyz/v1' },
                    ].map(p => (
                      <button key={p.label} type="button" onClick={() => setModalDraft(d => d ? { ...d, customUrl: p.url } : d)} disabled={isViewer}
                        className="text-[11px] px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-violet-300 hover:text-violet-600 disabled:opacity-40 transition-all">
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal footer */}
            <div className="flex items-center justify-between gap-2 px-5 py-4 border-t border-slate-100 dark:border-slate-800">
              <div>
                <button
                  type="button"
                  onClick={() => testProvider(configModal.key!, modalDraft)}
                  disabled={isViewer || testing === configModal.key}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-200 transition-all flex items-center gap-1.5 disabled:opacity-40"
                  title="Test credentials against live AI provider endpoint"
                >
                  {testing === configModal.key ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
                  {testing === configModal.key ? 'Testing…' : 'Test Connection'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={closeModal}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
                  Cancel
                </button>
                <button onClick={saveModal} disabled={isViewer || saving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5">
                  {saving ? <><Loader2 size={12} className="animate-spin" /> Saving…</> : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Toast ── */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[9999] w-full max-w-sm">
          <div className={`flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 shadow-[0_8px_30px_rgb(0,0,0,0.12)] border ${
            toast.type === 'success' ? 'border-emerald-100 dark:border-emerald-900/60' : 'border-red-100 dark:border-red-900/60'
          }`}>
            <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
              toast.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-red-50 dark:bg-red-950/40'
            }`}>
              {toast.type === 'success'
                ? <CheckCircle2 size={16} className="text-emerald-500" />
                : <AlertTriangle size={16} className="text-red-500" />}
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-0.5">
                {toast.type === 'success' ? 'Saved' : 'Error'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{toast.msg}</p>
            </div>
            <button onClick={() => setToast(null)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
