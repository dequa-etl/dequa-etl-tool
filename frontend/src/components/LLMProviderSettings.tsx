import React, { useState, useEffect } from 'react';
import {
  Eye, EyeOff, CheckCircle2, Loader2, AlertTriangle,
  Zap, Globe, Key, Star, ExternalLink, Check, X,
  Brain, ChevronDown, ChevronUp, Info
} from 'lucide-react';
import { apiService } from '../services/api';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ProviderConfig {
  enabled: boolean;
  apiKey: string;
  model: string;
  customUrl: string;
}

type ProviderKey = 'ollama' | 'gemini' | 'openai' | 'groq' | 'mistral' | 'custom';

interface ProviderMeta {
  key: ProviderKey;
  label: string;
  emoji: string;
  iconBg: string;
  dotColor: string;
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
    dotColor: 'bg-amber-500',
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
    dotColor: 'bg-blue-500',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'gemini-1.5-flash',
    modelSuggestions: ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash', 'gemini-2.5-pro'],
    keyPlaceholder: 'AIza…',
    keyHint: 'Free tier available at aistudio.google.com.',
    docsUrl: 'https://aistudio.google.com',
    badge: 'Free tier',
  },
  {
    key: 'openai', label: 'OpenAI', emoji: '🤖',
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800',
    dotColor: 'bg-emerald-500',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'gpt-4o',
    modelSuggestions: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
    keyPlaceholder: 'sk-…',
    keyHint: 'GPT-4o recommended for best results.',
    docsUrl: 'https://platform.openai.com',
  },
  {
    key: 'groq', label: 'Groq', emoji: '⚡',
    iconBg: 'bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800',
    dotColor: 'bg-orange-500',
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
    dotColor: 'bg-sky-500',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'mistral-large-latest',
    modelSuggestions: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest', 'open-mixtral-8x22b'],
    keyPlaceholder: '',
    keyHint: 'Strong at code and data tasks.',
    docsUrl: 'https://console.mistral.ai',
  },
  {
    key: 'custom', label: 'Custom Endpoint', emoji: '🔌',
    iconBg: 'bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800',
    dotColor: 'bg-violet-500',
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
// In-memory storage — synced to localStorage for persistence across reloads
// but never sent to any backend server.
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'aegis_llm_provider_configs';
const DEFAULT_PROVIDER_KEY = 'aegis_llm_default_provider';

const DEFAULT_CONFIGS: Record<ProviderKey, ProviderConfig> = {
  ollama:  { enabled: true,  apiKey: '', model: 'mistral',              customUrl: '' },
  gemini:  { enabled: false, apiKey: '', model: 'gemini-1.5-flash',     customUrl: '' },
  openai:  { enabled: false, apiKey: '', model: 'gpt-4o',               customUrl: '' },
  groq:    { enabled: false, apiKey: '', model: 'llama3-70b-8192',      customUrl: '' },
  mistral: { enabled: false, apiKey: '', model: 'mistral-large-latest', customUrl: '' },
  custom:  { enabled: false, apiKey: '', model: '',                     customUrl: '' },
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
  // All state is in-memory. localStorage is used as a persistence layer but
  // the source of truth during the session is these React state variables.
  const [configs, setConfigs] = useState<Record<ProviderKey, ProviderConfig>>(loadProviderConfigs);
  const [defaultProvider, setDefaultProviderKey] = useState<ProviderKey>(
    () => (localStorage.getItem(DEFAULT_PROVIDER_KEY) as ProviderKey) || 'ollama'
  );
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState<ProviderKey | null>(null);
  const [testResult, setTestResult] = useState<Record<string, 'ok' | 'fail'>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const isViewer = currentUser?.role === 'viewer';

  // Auto-save to localStorage whenever state changes (in-memory → persisted in browser only)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(configs));
      localStorage.setItem(DEFAULT_PROVIDER_KEY, defaultProvider);
    } catch { /* quota exceeded or private browsing — silently ignore */ }
  }, [configs, defaultProvider]);

  const update = (key: ProviderKey, patch: Partial<ProviderConfig>) => {
    if (isViewer) return;
    setConfigs(prev => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  };

  const makeDefault = (key: ProviderKey) => {
    if (isViewer) return;
    setDefaultProviderKey(key);
    update(key, { enabled: true });
    showToast('Default provider updated', 'success');
  };

  const toggleExpand = (key: ProviderKey) => {
    setExpanded(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const testProvider = async (key: ProviderKey) => {
    setTesting(key);
    setTestResult(prev => ({ ...prev, [key]: undefined as any }));
    try {
      const res = await apiService.chat('Reply with exactly: ok', {}, key, undefined);
      const ok = res?.text ? 'ok' : 'fail';
      setTestResult(prev => ({ ...prev, [key]: ok }));
      showToast(ok === 'ok' ? `${PROVIDERS.find(p => p.key === key)?.label} connected ✓` : 'Connection failed', ok === 'ok' ? 'success' : 'error');
    } catch {
      setTestResult(prev => ({ ...prev, [key]: 'fail' }));
      showToast('Connection failed — check your API key', 'error');
    } finally {
      setTesting(null);
    }
  };

  const enabledCount = PROVIDERS.filter(p => configs[p.key].enabled).length;

  return (
    <div className="space-y-5">

      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center shadow-md shadow-violet-500/20 shrink-0">
            <Brain size={20} className="text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-black text-slate-900 dark:text-slate-100 leading-tight">AI Provider Settings</h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/50">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Browser-only
              </span>
            </div>
            <div className="flex items-center gap-2.5 mt-0.5 text-xs flex-wrap">
              <span className="font-semibold text-slate-600 dark:text-slate-400">{enabledCount} provider{enabledCount !== 1 ? 's' : ''} enabled</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                Default: {PROVIDERS.find(p => p.key === defaultProvider)?.label ?? defaultProvider}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-500 dark:text-slate-400">Keys never leave your browser</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Viewer warning ──────────────────────────────────────────────────── */}
      {isViewer && (
        <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl text-sm text-amber-700 dark:text-amber-300">
          <AlertTriangle size={15} className="shrink-0" />
          You have viewer access. Contact an admin to change AI provider settings.
        </div>
      )}

      {/* ── Default Provider selector ──────────────────────────────────────── */}
      <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 rounded-2xl shadow-[0_4px_20px_rgb(0,0,0,0.04)] overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
            <Star size={14} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Default Provider</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Used by the AI chat assistant when no provider is explicitly selected</p>
          </div>
        </div>
        <div className="px-5 py-4 flex flex-wrap gap-2">
          {PROVIDERS.map(p => {
            const isSelected = defaultProvider === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => !isViewer && makeDefault(p.key)}
                disabled={isViewer}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/20'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                <span className="text-base leading-none">{p.emoji}</span>
                <span>{p.label}</span>
                {isSelected && <Check size={13} strokeWidth={2.5} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Provider Cards ───────────────────────────────────────────────────── */}
      <div className="space-y-3">
        {PROVIDERS.map(meta => {
          const cfg = configs[meta.key];
          const isDefault = defaultProvider === meta.key;
          const result = testResult[meta.key];
          const isTesting = testing === meta.key;
          const isExpanded = !!expanded[meta.key] || cfg.enabled;

          return (
            <div
              key={meta.key}
              className={`bg-white dark:bg-slate-900 border rounded-2xl shadow-sm overflow-hidden transition-all duration-200 ${
                cfg.enabled
                  ? isDefault
                    ? 'border-indigo-200 dark:border-indigo-800/60 shadow-indigo-500/5'
                    : 'border-slate-200 dark:border-slate-800'
                  : 'border-slate-200/60 dark:border-slate-800/40 opacity-60'
              }`}
            >
              {/* ── Header row ── */}
              <div className="flex items-center gap-4 px-5 py-4">
                {/* Icon */}
                <div className={`h-10 w-10 rounded-xl ${meta.iconBg} flex items-center justify-center text-xl shrink-0`}>
                  {meta.emoji}
                </div>

                {/* Name + hint */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{meta.label}</span>
                    {isDefault && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                        <Star size={8} className="fill-current" /> Default
                      </span>
                    )}
                    {meta.badge && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        meta.free
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}>
                        {meta.badge}
                      </span>
                    )}
                    {result === 'ok' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 size={9} /> Connected
                      </span>
                    )}
                    {result === 'fail' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800">
                        <AlertTriangle size={9} /> Failed
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{meta.keyHint}</p>
                </div>

                {/* Right controls */}
                <div className="flex items-center gap-2 shrink-0">
                  {/* Test */}
                  <button
                    type="button"
                    onClick={() => testProvider(meta.key)}
                    disabled={isTesting || !cfg.enabled || isViewer}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    {isTesting ? <Loader2 size={11} className="animate-spin" /> : <Zap size={11} />}
                    {isTesting ? 'Testing…' : 'Test'}
                  </button>

                  {/* Set default (when enabled but not already default) */}
                  {!isDefault && cfg.enabled && !isViewer && (
                    <button
                      type="button"
                      onClick={() => makeDefault(meta.key)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-indigo-600 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
                    >
                      <Star size={10} /> Set default
                    </button>
                  )}

                  {/* Toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cfg.enabled}
                    onClick={() => !isViewer && update(meta.key, { enabled: !cfg.enabled })}
                    disabled={isViewer}
                    title={cfg.enabled ? 'Disable' : 'Enable'}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed ${
                      cfg.enabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      cfg.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`} />
                  </button>

                  {/* Expand/collapse (when disabled) */}
                  {!cfg.enabled && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(meta.key)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  )}
                </div>
              </div>

              {/* ── Config fields (shown when enabled, or manually expanded) ── */}
              {isExpanded && (
                <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/20 px-5 py-5">
                  <div className="grid sm:grid-cols-2 gap-5">

                    {/* Model */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
                        Model
                      </label>
                      <input
                        type="text"
                        value={cfg.model}
                        onChange={e => update(meta.key, { model: e.target.value })}
                        readOnly={isViewer}
                        placeholder="Type any model name…"
                        list={`models-${meta.key}`}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/10 focus:outline-none transition-all"
                      />
                      {meta.modelSuggestions.length > 0 && (
                        <>
                          <datalist id={`models-${meta.key}`}>
                            {meta.modelSuggestions.map(m => <option key={m} value={m} />)}
                          </datalist>
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                            {meta.modelSuggestions.map(m => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => update(meta.key, { model: m })}
                                disabled={isViewer}
                                className={`text-xs px-2.5 py-1 rounded-lg border transition-all disabled:opacity-40 ${
                                  cfg.model === m
                                    ? 'bg-indigo-600 text-white border-indigo-600 font-semibold shadow-sm'
                                    : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                                }`}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-2">
                            Or type any model name directly above — future releases and custom fine-tunes just work.
                          </p>
                        </>
                      )}
                    </div>

                    {/* API Key / free notice */}
                    {meta.needsKey || meta.key === 'custom' ? (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                            {meta.key === 'custom' ? 'Bearer Token (optional)' : 'API Key'}
                          </label>
                          <a
                            href={meta.docsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1 text-[11px] text-indigo-500 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                          >
                            Get key <ExternalLink size={9} />
                          </a>
                        </div>
                        <div className="relative">
                          <Key size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600 pointer-events-none" />
                          <input
                            type={showKey[meta.key] ? 'text' : 'password'}
                            value={cfg.apiKey}
                            onChange={e => update(meta.key, { apiKey: e.target.value })}
                            readOnly={isViewer}
                            placeholder={meta.keyPlaceholder || (meta.needsKey ? 'Paste your API key…' : 'Optional')}
                            className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/10 focus:outline-none transition-all font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKey(s => ({ ...s, [meta.key]: !s[meta.key] }))}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                          >
                            {showKey[meta.key] ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                        <div className={`flex items-center gap-1.5 mt-2 text-[11px] font-semibold ${
                          cfg.apiKey ? 'text-emerald-500' : meta.needsKey ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'
                        }`}>
                          {cfg.apiKey
                            ? <><CheckCircle2 size={10} /> Key configured — stored in browser only</>
                            : meta.needsKey
                            ? <><AlertTriangle size={10} /> Required — provider won't work without a key</>
                            : 'Leave blank if not needed'}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3 px-4 py-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-xl">
                        <CheckCircle2 size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">No API key needed</p>
                          <p className="text-xs text-emerald-600/80 dark:text-emerald-400/70 mt-0.5">
                            {meta.label} runs locally on your machine.{' '}
                            <a href={meta.docsUrl} target="_blank" rel="noreferrer" className="underline hover:no-underline">
                              Setup guide →
                            </a>
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Custom URL */}
                    {meta.needsUrl && (
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
                          API Base URL
                        </label>
                        <div className="relative">
                          <Globe size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600 pointer-events-none" />
                          <input
                            type="url"
                            value={cfg.customUrl}
                            onChange={e => update(meta.key, { customUrl: e.target.value })}
                            readOnly={isViewer}
                            placeholder={meta.urlPlaceholder}
                            className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/10 focus:outline-none transition-all"
                          />
                        </div>
                        <div className="flex items-center gap-2 flex-wrap mt-2.5">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">Quick fill:</span>
                          {[
                            { label: 'LM Studio',   url: 'http://localhost:1234/v1' },
                            { label: 'OpenRouter',  url: 'https://openrouter.ai/api/v1' },
                            { label: 'Together AI', url: 'https://api.together.xyz/v1' },
                            { label: 'Groq',        url: 'https://api.groq.com/openai/v1' },
                          ].map(p => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => update(meta.key, { customUrl: p.url })}
                              disabled={isViewer}
                              className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-violet-300 hover:text-violet-600 dark:hover:text-violet-400 disabled:opacity-40 transition-all"
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Privacy notice ──────────────────────────────────────────────────── */}
      <div className="flex items-start gap-3 px-4 py-3 bg-blue-50/60 dark:bg-blue-950/10 border border-blue-100 dark:border-blue-900/30 rounded-xl">
        <Info size={14} className="text-blue-500 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          All AI provider settings — including API keys — are stored <span className="font-semibold text-slate-700 dark:text-slate-300">in your browser's local storage only</span> and are never sent to Aegis servers or any backend database.
          Changes take effect immediately and are saved automatically.
          For team-wide shared LLM keys, configure them in{' '}
          <span className="font-semibold text-indigo-600 dark:text-indigo-400">AI Assistant → Custom Agents</span>.
        </p>
      </div>

      {/* ── Toast ───────────────────────────────────────────────────────────── */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[9999] w-full max-w-sm animate-in slide-in-from-bottom-4 fade-in duration-200">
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
            <button
              onClick={() => setToast(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
