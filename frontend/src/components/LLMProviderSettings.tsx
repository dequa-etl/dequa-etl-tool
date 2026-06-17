import React, { useState } from 'react';
import {
  Eye, EyeOff, CheckCircle2, Loader2, AlertTriangle,
  Save, Zap, Globe, Key, Star, Info, Check, X, ExternalLink,
  Cpu, Settings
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
  needsKey: boolean;
  needsUrl: boolean;
  defaultModel: string;
  modelSuggestions: string[];
  keyPlaceholder: string;
  urlPlaceholder?: string;
  keyHint: string;
  docsUrl: string;
  free: boolean;
}

const PROVIDERS: ProviderMeta[] = [
  {
    key: 'ollama', label: 'Ollama', emoji: '🦙',
    iconBg: 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800',
    needsKey: false, needsUrl: false, free: true,
    defaultModel: 'mistral',
    modelSuggestions: ['mistral', 'llama3.2:3b', 'phi3:mini', 'llama3:8b', 'codellama'],
    keyPlaceholder: '',
    keyHint: 'Runs fully offline — no API key or internet needed.',
    docsUrl: 'https://ollama.com',
  },
  {
    key: 'gemini', label: 'Google Gemini', emoji: '✨',
    iconBg: 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800',
    needsKey: true, needsUrl: false, free: false,
    defaultModel: 'gemini-1.5-flash',
    modelSuggestions: ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash', 'gemini-2.5-pro'],
    keyPlaceholder: 'AIza…',
    keyHint: 'Free tier available at aistudio.google.com.',
    docsUrl: 'https://aistudio.google.com',
  },
  {
    key: 'openai', label: 'OpenAI', emoji: '🤖',
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800',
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
    needsKey: true, needsUrl: false, free: true,
    defaultModel: 'llama3-70b-8192',
    modelSuggestions: ['llama3-70b-8192', 'llama3-8b-8192', 'mixtral-8x7b-32768', 'gemma2-9b-it'],
    keyPlaceholder: 'gsk_…',
    keyHint: 'Free tier — Llama 3 70B at very high speed.',
    docsUrl: 'https://console.groq.com',
  },
  {
    key: 'mistral', label: 'Mistral AI', emoji: '🌀',
    iconBg: 'bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800',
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
// Storage helpers (exported so FloatingChatWidget + AIChatPlayground can read)
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'aegis_llm_provider_configs';
const DEFAULT_PROVIDER_KEY = 'aegis_llm_default_provider';

export function loadProviderConfigs(): Record<ProviderKey, ProviderConfig> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return {
    ollama:  { enabled: true,  apiKey: '', model: 'mistral',              customUrl: '' },
    gemini:  { enabled: false, apiKey: '', model: 'gemini-1.5-flash',     customUrl: '' },
    openai:  { enabled: false, apiKey: '', model: 'gpt-4o',               customUrl: '' },
    groq:    { enabled: false, apiKey: '', model: 'llama3-70b-8192',      customUrl: '' },
    mistral: { enabled: false, apiKey: '', model: 'mistral-large-latest', customUrl: '' },
    custom:  { enabled: false, apiKey: '', model: '',                     customUrl: '' },
  };
}

export function getDefaultProvider(): { provider: string; model: string } {
  try {
    const configs = loadProviderConfigs();
    const key = (localStorage.getItem(DEFAULT_PROVIDER_KEY) as ProviderKey) || 'gemini';
    return { provider: key, model: configs[key]?.model || '' };
  } catch {
    return { provider: 'gemini', model: 'gemini-1.5-flash' };
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const LLMProviderSettings: React.FC<{ currentUser?: any }> = ({ currentUser }) => {
  const [configs, setConfigs] = useState<Record<ProviderKey, ProviderConfig>>(loadProviderConfigs);
  const [defaultProvider, setDefaultProviderKey] = useState<ProviderKey>(
    () => (localStorage.getItem(DEFAULT_PROVIDER_KEY) as ProviderKey) || 'gemini'
  );
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState<ProviderKey | null>(null);
  const [testResult, setTestResult] = useState<Record<string, 'ok' | 'fail'>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Match the convention used everywhere in the app (lowercase role strings)
  const isViewer = currentUser?.role === 'viewer';

  const update = (key: ProviderKey, patch: Partial<ProviderConfig>) =>
    setConfigs(prev => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  const makeDefault = (key: ProviderKey) => {
    setDefaultProviderKey(key);
    update(key, { enabled: true });
  };

  const testProvider = async (key: ProviderKey) => {
    setTesting(key);
    setTestResult(prev => ({ ...prev, [key]: undefined as any }));
    try {
      const res = await apiService.chat('Reply with exactly: ok', {}, key, undefined);
      setTestResult(prev => ({ ...prev, [key]: res?.text ? 'ok' : 'fail' }));
    } catch {
      setTestResult(prev => ({ ...prev, [key]: 'fail' }));
    } finally {
      setTesting(null);
    }
  };

  const handleSave = () => {
    setSaving(true);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(configs));
      localStorage.setItem(DEFAULT_PROVIDER_KEY, defaultProvider);
      setSaved(true);
      setSuccessMsg('AI provider settings saved successfully.');
      setTimeout(() => { setSaved(false); setSuccessMsg(''); }, 3000);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">

      {/* ── Toolbar ─────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm px-4 py-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Info size={13} className="text-blue-500 shrink-0" />
            <span>
              API keys are stored in your <span className="font-semibold text-slate-700 dark:text-slate-300">browser only</span> — never sent to Aegis servers.
              For team-wide keys, use{' '}
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">AI Assistant → Custom Agents</span>.
            </span>
          </div>
          {!isViewer && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-all shadow-sm shrink-0"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : saved ? <CheckCircle2 size={14} /> : <Save size={14} />}
              {saved ? 'Saved!' : 'Save Changes'}
            </button>
          )}
        </div>
      </div>

      {isViewer && (
        <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl text-sm text-amber-700 dark:text-amber-300">
          <AlertTriangle size={15} className="shrink-0" />
          You have viewer access. Contact an admin to change AI provider settings.
        </div>
      )}

      {/* ── Default Provider ─────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
            <Star size={14} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Default Provider</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Used by the AI chat assistant and template deployments when no provider is specified</p>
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
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-800 dark:hover:text-slate-100'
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

          return (
            <div
              key={meta.key}
              className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden transition-opacity ${
                cfg.enabled ? 'opacity-100' : 'opacity-50'
              }`}
            >
              {/* ── Row 1: header ── */}
              <div className="flex items-center gap-4 px-5 py-4">
                {/* Icon */}
                <div className={`h-10 w-10 rounded-xl ${meta.iconBg} flex items-center justify-center text-xl shrink-0`}>
                  {meta.emoji}
                </div>

                {/* Name + hint */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{meta.label}</span>
                    {isDefault && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                        <Star size={9} className="fill-current" /> Default
                      </span>
                    )}
                    {meta.free && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        Free ✦
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{meta.keyHint}</p>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  {/* Test button */}
                  <button
                    type="button"
                    onClick={() => testProvider(meta.key)}
                    disabled={isTesting || !cfg.enabled}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all disabled:opacity-40 ${
                      result === 'ok'   ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                      : result === 'fail' ? 'bg-red-50 dark:bg-red-950/30 text-red-500 border-red-200 dark:border-red-800'
                      : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300 hover:text-blue-600'
                    }`}
                  >
                    {isTesting ? <Loader2 size={11} className="animate-spin" />
                      : result === 'ok'   ? <CheckCircle2 size={11} />
                      : result === 'fail' ? <AlertTriangle size={11} />
                      : <Zap size={11} />}
                    {isTesting ? 'Testing…' : result === 'ok' ? 'Connected' : result === 'fail' ? 'Failed' : 'Test'}
                  </button>

                  {/* Set default (only when enabled and not already default) */}
                  {!isDefault && cfg.enabled && (
                    <button
                      type="button"
                      onClick={() => !isViewer && makeDefault(meta.key)}
                      disabled={isViewer}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-indigo-600 hover:border-indigo-300 dark:hover:border-indigo-700 disabled:opacity-40 transition-all"
                    >
                      <Star size={10} /> Set default
                    </button>
                  )}

                  {/* Enable/disable toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cfg.enabled}
                    onClick={() => !isViewer && update(meta.key, { enabled: !cfg.enabled })}
                    disabled={isViewer}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed ${
                      cfg.enabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      cfg.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`} />
                  </button>
                </div>
              </div>

              {/* ── Row 2: config fields (only when enabled) ── */}
              {cfg.enabled && (
                <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 px-5 py-5">
                  <div className="grid sm:grid-cols-2 gap-5">

                    {/* Model */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
                        Model
                      </label>
                      <input
                        type="text"
                        value={cfg.model}
                        onChange={e => !isViewer && update(meta.key, { model: e.target.value })}
                        readOnly={isViewer}
                        placeholder="Type any model name (e.g. gemini-3.0-ultra)"
                        list={`models-${meta.key}`}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 focus:outline-none transition-all"
                      />
                      {meta.modelSuggestions.length > 0 && (
                        <>
                          <datalist id={`models-${meta.key}`}>
                            {meta.modelSuggestions.map(m => <option key={m} value={m} />)}
                          </datalist>
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {meta.modelSuggestions.map(m => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => !isViewer && update(meta.key, { model: m })}
                                disabled={isViewer}
                                className={`text-xs px-2.5 py-1 rounded-lg border transition-all disabled:opacity-40 ${
                                  cfg.model === m
                                    ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                                    : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:text-slate-700 dark:hover:text-slate-200'
                                }`}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
                            Or type any model name directly above — future releases and custom fine-tunes just work.
                          </p>
                        </>
                      )}
                    </div>

                    {/* API Key or free-tier notice */}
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
                            className="flex items-center gap-1 text-[11px] text-blue-500 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                          >
                            Get key <ExternalLink size={9} />
                          </a>
                        </div>
                        <div className="relative">
                          <Key size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600 pointer-events-none" />
                          <input
                            type={showKey[meta.key] ? 'text' : 'password'}
                            value={cfg.apiKey}
                            onChange={e => !isViewer && update(meta.key, { apiKey: e.target.value })}
                            readOnly={isViewer}
                            placeholder={meta.keyPlaceholder || (meta.needsKey ? 'Paste your API key…' : 'Optional')}
                            className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 focus:outline-none transition-all font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKey(s => ({ ...s, [meta.key]: !s[meta.key] }))}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                          >
                            {showKey[meta.key] ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                        <p className={`text-[11px] mt-1.5 flex items-center gap-1 ${
                          cfg.apiKey ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500'
                        }`}>
                          {cfg.apiKey
                            ? <><CheckCircle2 size={10} /> Key configured</>
                            : meta.needsKey
                            ? <><AlertTriangle size={10} className="text-amber-400" /> Required — provider won't work without a key</>
                            : 'Leave blank if not needed'}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3 px-4 py-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-lg">
                        <CheckCircle2 size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">No API key needed</p>
                          <p className="text-xs text-emerald-600/80 dark:text-emerald-400/70 mt-0.5">
                            {meta.label} runs locally on your machine.{' '}
                            <a href={meta.docsUrl} target="_blank" rel="noreferrer" className="underline hover:no-underline">
                              Setup guide →
                            </a>
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Custom URL — only for 'custom' provider */}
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
                            onChange={e => !isViewer && update(meta.key, { customUrl: e.target.value })}
                            readOnly={isViewer}
                            placeholder={meta.urlPlaceholder}
                            className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 focus:outline-none transition-all"
                          />
                        </div>
                        <div className="flex items-center gap-2 flex-wrap mt-2">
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
                              onClick={() => !isViewer && update(meta.key, { customUrl: p.url })}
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

      {/* ── Toast notifications ─────────────────────────────────────────────── */}
      {(successMsg || errorMsg) && (
        <div className="fixed bottom-6 right-6 z-[9999] w-full max-w-sm">
          <div className={`flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 shadow-[0_8px_30px_rgb(0,0,0,0.12)] border ${
            successMsg ? 'border-emerald-100 dark:border-emerald-900/60' : 'border-red-100 dark:border-red-900/60'
          }`}>
            <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
              successMsg ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-red-50 dark:bg-red-950/40'
            }`}>
              {successMsg
                ? <CheckCircle2 size={16} className="text-emerald-500" />
                : <AlertTriangle size={16} className="text-red-500" />}
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-0.5">
                {successMsg ? 'Settings Saved' : 'Error'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{successMsg || errorMsg}</p>
            </div>
            <button
              onClick={() => { setSuccessMsg(''); setErrorMsg(''); }}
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
