import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Brain, Target, CheckCircle2, XCircle, Loader2, Trophy, Gauge,
  DollarSign, Play, AlertTriangle, RefreshCw, ShieldCheck, FlaskConical, GitCompare, Cpu,
  ChevronDown, ChevronUp, X
} from 'lucide-react';
import {
  apiService,
  ModelEvaluateResponse,
  ModelCompareResponse,
  ModelEvalSummaryResponse,
  ModelEvalConfiguredModel,
  ModelEvalSpec,
  ModelEvalCase,
  ModelCompareRankingEntry,
} from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

const FALLBACK_MODELS: Record<string, string> = {
  ollama: 'mistral',
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o',
  anthropic: 'claude-opus-4-8',
  groq: 'llama3-70b-8192',
  mistral: 'mistral-large-latest',
  deepseek: 'deepseek-chat',
  xai: 'grok-3',
  custom: '',
};

const PROVIDER_ORDER = Object.keys(FALLBACK_MODELS);

const PROVIDER_LABELS: Record<string, string> = {
  ollama: 'Ollama',
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic Claude',
  groq: 'Groq',
  mistral: 'Mistral AI',
  deepseek: 'DeepSeek',
  xai: 'xAI Grok',
  custom: 'Custom Endpoint',
};

const RECOMMENDED_MODELS: Record<string, { id: string; label: string }[]> = {
  gemini: [
    { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (Fast & Recommended)' },
    { id: 'gemini-flash-latest', label: 'gemini-flash-latest (Latest Flash)' },
    { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro (High Reasoning)' },
    { id: 'gemini-flash-lite-latest', label: 'gemini-flash-lite-latest (Ultra Light)' },
  ],
  openai: [
    { id: 'gpt-4o', label: 'gpt-4o (Omni Flagship)' },
    { id: 'gpt-4o-mini', label: 'gpt-4o-mini (Fast & Efficient)' },
    { id: 'o3-mini', label: 'o3-mini (Reasoning)' },
  ],
  anthropic: [
    { id: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
    { id: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
  ],
  ollama: [
    { id: 'mistral', label: 'mistral (7B)' },
    { id: 'llama3', label: 'llama3 (8B)' },
    { id: 'phi3', label: 'phi3 (3.8B)' },
  ],
  groq: [
    { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile' },
    { id: 'llama3-70b-8192', label: 'llama3-70b-8192' },
    { id: 'mixtral-8x7b-32768', label: 'mixtral-8x7b-32768' },
  ],
  mistral: [
    { id: 'mistral-large-latest', label: 'mistral-large-latest' },
    { id: 'mistral-small-latest', label: 'mistral-small-latest' },
  ],
  deepseek: [
    { id: 'deepseek-chat', label: 'deepseek-chat (V3)' },
    { id: 'deepseek-reasoner', label: 'deepseek-reasoner (R1)' },
  ],
  xai: [
    { id: 'grok-3', label: 'grok-3' },
    { id: 'grok-2', label: 'grok-2' },
  ],
  custom: [],
};

function getModelFamilyWarning(providerKey: string, model: string): string | null {
  const m = model.toLowerCase().trim();
  if (!m) return null;
  if (providerKey === 'gemini') {
    if (m.includes('gpt') || m.includes('o1') || m.includes('o3') || m.includes('davinci')) {
      return `"${model}" appears to be an OpenAI model. For Google Gemini, select a Gemini model (e.g. gemini-2.5-flash) or switch the Provider dropdown to OpenAI.`;
    }
    if (m.includes('claude')) {
      return `"${model}" appears to be an Anthropic model. Switch Provider to Anthropic Claude or choose a Gemini model.`;
    }
    if (m.includes('llama') || m.includes('mistral')) {
      return `"${model}" is an open-weights model. Switch Provider to Groq or Ollama to run it.`;
    }
  } else if (providerKey === 'openai') {
    if (m.includes('gemini')) {
      return `"${model}" is a Google Gemini model. Switch Provider to Google Gemini to test with your configured API key.`;
    }
    if (m.includes('claude')) {
      return `"${model}" is an Anthropic model. Switch Provider to Anthropic Claude.`;
    }
  } else if (providerKey === 'anthropic') {
    if (m.includes('gpt') || m.includes('gemini')) {
      return `"${model}" is not an Anthropic model. Recommended Anthropic models start with "claude".`;
    }
  }
  return null;
}

const ACCURACY_STYLE = (percent: number) => {
  if (percent >= 90) {
    return {
      tint: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
      chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
      label: 'Excellent',
      bar: 'bg-emerald-500',
    };
  }
  if (percent >= 70) {
    return {
      tint: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
      chip: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
      label: 'Good',
      bar: 'bg-amber-500',
    };
  }
  return {
    tint: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400',
    chip: 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
    label: 'Poor',
    bar: 'bg-rose-500',
  };
};

const PROVIDER_COLORS: Record<string, { badge: string; dot: string; avatar: string }> = {
  ollama: { badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300', dot: 'bg-amber-500', avatar: 'bg-amber-500' },
  gemini: { badge: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300', dot: 'bg-blue-500', avatar: 'bg-blue-500' },
  openai: { badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300', dot: 'bg-emerald-500', avatar: 'bg-emerald-600' },
  anthropic: { badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300', dot: 'bg-rose-500', avatar: 'bg-rose-500' },
  groq: { badge: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300', dot: 'bg-orange-500', avatar: 'bg-orange-500' },
  mistral: { badge: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300', dot: 'bg-sky-500', avatar: 'bg-sky-500' },
  deepseek: { badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300', dot: 'bg-indigo-500', avatar: 'bg-indigo-500' },
  xai: { badge: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200', dot: 'bg-slate-500', avatar: 'bg-slate-700' },
  custom: { badge: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300', dot: 'bg-violet-500', avatar: 'bg-violet-500' },
};

function providerColor(key: string) {
  return PROVIDER_COLORS[key] || PROVIDER_COLORS.custom;
}

function errMsg(e: unknown, fallback: string): string {
  if (e instanceof Error) return e.message || fallback;
  if (typeof e === 'object' && e !== null && 'message' in e) {
    const m = (e as { message?: unknown }).message;
    if (typeof m === 'string' && m) return m;
  }
  return fallback;
}

const DEFAULT_SPEC = (): ModelEvalSpec => ({
  provider_key: 'ollama',
  model: FALLBACK_MODELS.ollama,
  custom_url: null,
});

const InlineNotice: React.FC<{
  variant: 'info' | 'warning' | 'danger';
  icon: React.ReactNode;
  onDismiss?: () => void;
  children: React.ReactNode;
}> = ({ variant, icon, onDismiss, children }) => {
  const styles = {
    info: 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300',
    warning: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300',
    danger: 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300',
  }[variant];
  return (
    <div role={variant === 'danger' ? 'alert' : 'status'} className={`rounded-xl border ${styles} p-4 text-xs flex items-start gap-2.5`}>
      <span className="shrink-0 mt-0.5">{icon}</span>
      <div className="flex-1 min-w-0">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="shrink-0 -m-1 p-1 rounded-md text-current opacity-60 hover:opacity-100 focus-visible:opacity-100 transition-opacity"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
};

const VerdictBadge: React.FC<{ correct: boolean }> = ({ correct }) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
      correct
        ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
        : 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
    }`}
  >
    {correct ? <CheckCircle2 size={12} className="shrink-0" /> : <XCircle size={12} className="shrink-0" />}
    {correct ? 'PASS' : 'FAIL'}
  </span>
);

const AccuracyBar: React.FC<{ percent: number }> = ({ percent }) => {
  const band = ACCURACY_STYLE(percent);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold ${band.chip}`}>{band.label}</span>
        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">{Math.round(percent)}%</span>
      </div>
      <div
        className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${Math.round(percent)} percent, ${band.label}`}
        aria-label={`Accuracy ${Math.round(percent)} percent`}
      >
        <div
          className={`h-full rounded-full transition-all duration-700 ${band.bar}`}
          style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
        />
      </div>
    </div>
  );
};

export const ModelEvaluation: React.FC = () => {
  const [mode, setMode] = useState<'evaluate' | 'compare'>('evaluate');
  const [specA, setSpecA] = useState<ModelEvalSpec>(DEFAULT_SPEC);
  const [specB, setSpecB] = useState<ModelEvalSpec>({ ...DEFAULT_SPEC(), provider_key: 'openai', model: FALLBACK_MODELS.openai });
  const [summary, setSummary] = useState<ModelEvalSummaryResponse | null>(null);
  const [evalResult, setEvalResult] = useState<ModelEvaluateResponse | null>(null);
  const [compareResult, setCompareResult] = useState<ModelCompareResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [mockDismissed, setMockDismissed] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      const data = await apiService.getModelEvalSummary();
      setSummary(data);
      const enabled = data.configured_models.find(c => c.has_api_key && c.enabled) ||
                      data.configured_models.find(c => c.enabled) ||
                      data.configured_models[0];
      if (enabled) {
        setSpecA(prev => ({
          ...prev,
          provider_key: enabled.provider_key,
          model: enabled.model || FALLBACK_MODELS[enabled.provider_key] || prev.model
        }));
        // Select a different provider for specB so compare mode is ready immediately
        const alt = data.configured_models.find(c => c.provider_key !== enabled.provider_key) || {
          provider_key: enabled.provider_key === 'gemini' ? 'ollama' : 'gemini',
          model: FALLBACK_MODELS[enabled.provider_key === 'gemini' ? 'ollama' : 'gemini'] || '',
        };
        setSpecB(prev => ({
          ...prev,
          provider_key: prev.provider_key !== enabled.provider_key ? prev.provider_key : alt.provider_key,
          model: prev.provider_key !== enabled.provider_key ? prev.model : (alt.model || FALLBACK_MODELS[alt.provider_key] || '')
        }));
      }
    } catch (e) {
      setSummaryError(errMsg(e, 'Failed to load provider configurations.'));
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    setMockDismissed(false);
  }, [evalResult, compareResult]);

  const providers = useCallback((): ModelEvalConfiguredModel[] => {
    const configMap = new Map<string, ModelEvalConfiguredModel>();
    if (summary?.configured_models) {
      for (const cm of summary.configured_models) {
        configMap.set(cm.provider_key, cm);
      }
    }
    return PROVIDER_ORDER.map(pk => {
      const cfg = configMap.get(pk);
      return {
        provider_key: pk,
        model: cfg?.model || FALLBACK_MODELS[pk] || '',
        enabled: cfg ? cfg.enabled : pk === 'ollama',
        is_default: cfg ? cfg.is_default : pk === 'ollama',
        has_api_key: cfg ? cfg.has_api_key : false,
      };
    });
  }, [summary]);

  const onRun = async () => {
    if (!specA.model.trim()) {
      setError('Please enter a model name for the first model.');
      return;
    }
    if (mode === 'compare' && !specB.model.trim()) {
      setError('Please enter a model name for the second model.');
      return;
    }
    if (
      mode === 'compare' &&
      specA.provider_key === specB.provider_key &&
      specA.model.trim() === specB.model.trim()
    ) {
      setError('The two models must be different. Choose a distinct provider/model for the comparison.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (mode === 'evaluate') {
        const payload = {
          provider_key: specA.provider_key,
          model: specA.model.trim(),
          custom_url: specA.custom_url?.trim() || null,
          cases: null as ModelEvalCase[] | null,
        };
        const data = await apiService.evaluateModel(payload);
        setEvalResult(data);
        setCompareResult(null);
        toast.success('Model evaluation complete', `${data.provider_key}/${data.model}: ${data.summary.accuracy_percent}% accuracy`);
      } else {
        const payload = {
          models: [
            { provider_key: specA.provider_key, model: specA.model.trim(), custom_url: specA.custom_url?.trim() || null },
            { provider_key: specB.provider_key, model: specB.model.trim(), custom_url: specB.custom_url?.trim() || null },
          ],
          cases: null as ModelEvalCase[] | null,
        };
        const data = await apiService.compareModels(payload);
        setCompareResult(data);
        setEvalResult(null);
        toast.success('Model comparison complete', `${data.models.length} models compared`);
      }
      loadSummary();
    } catch (e) {
      const msg = errMsg(e, 'The evaluation failed. Please try again.');
      setError(msg);
      toast.error('Model evaluation failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const sourceBanner =
    (evalResult && evalResult.source === 'mock') || (compareResult && compareResult.source === 'mock');

  const leader = compareResult?.ranking[0];

  return (
    <div className="space-y-6" aria-busy={loading}>
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 shrink-0 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 flex items-center justify-center">
            <FlaskConical size={16} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">AI Model Validation</h2>
              <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Golden Set Benchmark
              </span>
              {evalResult?.source === 'live' && (
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                  <CheckCircle2 size={12} /> Live Model
                </span>
              )}
              {evalResult?.source === 'mixed' && (
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                  <ShieldCheck size={12} /> Mixed (Live + Fallback)
                </span>
              )}
              {(evalResult?.source === 'mock' || compareResult?.source === 'mock') && (
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                  <ShieldCheck size={12} /> Offline Mock
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Evaluate model accuracy, latency and cost against built-in factual &amp; JSON-transformation test cases.
            </p>
          </div>
        </div>
        <button
          onClick={loadSummary}
          disabled={loading}
          className="inline-flex items-center gap-2 text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh status
        </button>
      </div>

      {summaryError && (
        <InlineNotice
          variant="warning"
          icon={<AlertTriangle size={16} />}
          onDismiss={() => setSummaryError(null)}
        >
          <span className="font-semibold">Provider list unavailable. </span>
          {summaryError}
        </InlineNotice>
      )}

      {sourceBanner && !mockDismissed && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2" role="status">
          <ShieldCheck size={16} className="shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold">Simulated / offline mode. </span>
            No live API response was received for this provider, so answers were simulated by a deterministic benchmark generator.
          </div>
          <button
            type="button"
            onClick={() => setMockDismissed(true)}
            aria-label="Dismiss offline mode notice"
            className="shrink-0 -m-1 p-1 rounded-md text-amber-600/70 dark:text-amber-400/70 hover:text-amber-800 dark:hover:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {(evalResult?.source === 'mixed' || compareResult?.source === 'mixed') && !mockDismissed && (
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 p-4 text-xs text-blue-800 dark:text-blue-300 flex items-start gap-2" role="status">
          <ShieldCheck size={16} className="shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold">Mixed live / fallback mode. </span>
            Live calls succeeded for some benchmark cases, while others used fallback simulation due to provider rate limits or demand spikes.
          </div>
          <button
            type="button"
            onClick={() => setMockDismissed(true)}
            aria-label="Dismiss notice"
            className="shrink-0 -m-1 p-1 rounded-md text-blue-600/70 dark:text-blue-400/70 hover:text-blue-800 dark:hover:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Configure & run */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Configure &amp; run</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {summary ? `${summary.configured_count} providers available` : 'Loading provider configurations…'}
            </p>
          </div>
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 w-fit" role="tablist" aria-label="Evaluation mode">
            {(
              [
                { id: 'evaluate', label: 'Single Model', icon: Target },
                { id: 'compare', label: 'Compare Models', icon: GitCompare },
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={mode === tab.id}
                  onClick={() => setMode(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${mode === tab.id
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
                >
                  <Icon size={14} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {mode === 'compare' && (
          <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200 dark:border-slate-700 flex items-start gap-2.5">
            <GitCompare size={16} className="text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">How Model Comparison works: </span>
              Compare <strong>two different Gemini models</strong> (e.g. <code className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">gemini-2.5-flash</code> vs <code className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">gemini-flash-latest</code>) using your active Gemini key, or compare <strong>Google Gemini vs another provider</strong> (e.g. OpenAI or Ollama). Unconfigured providers run using deterministic benchmark simulation.
            </div>
          </div>
        )}

        <div className={`grid gap-4 ${mode === 'compare' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
          {/* Model A */}
          <div className={`space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 ${mode === 'compare' ? '' : 'max-w-xl'}`}>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Cpu size={14} className="text-indigo-500 dark:text-indigo-400" />
              Model A
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="eval-provider-a" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Provider
                </label>
                <select
                  id="eval-provider-a"
                  value={specA.provider_key}
                  onChange={e => {
                    const pk = e.target.value;
                    const match = providers().find(p => p.provider_key === pk);
                    const defaultModel = (match && match.model) ? match.model : (FALLBACK_MODELS[pk] || '');
                    setSpecA(prev => ({
                      ...prev,
                      provider_key: pk,
                      model: defaultModel,
                    }));
                    setSpecB(prev => {
                      if (prev.provider_key === pk && prev.model === defaultModel) {
                        const recs = RECOMMENDED_MODELS[pk] || [];
                        const alt = recs.length > 1 ? recs[1].id : (FALLBACK_MODELS[pk] || '');
                        return { ...prev, model: alt !== defaultModel ? alt : 'custom' };
                      }
                      return prev;
                    });
                  }}
                  className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {providers().map(p => (
                    <option key={p.provider_key} value={p.provider_key}>
                      {PROVIDER_LABELS[p.provider_key] ?? p.provider_key}
                      {p.has_api_key ? ' (Key Configured)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="eval-model-a" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Model name
                </label>
                <input
                  id="eval-model-a"
                  list="model-suggestions-a"
                  type="text"
                  value={specA.model}
                  onChange={e => setSpecA(prev => ({ ...prev, model: e.target.value }))}
                  placeholder="e.g. gemini-2.5-flash"
                  className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400"
                />
                <datalist id="model-suggestions-a">
                  {(RECOMMENDED_MODELS[specA.provider_key] || []).map(r => (
                    <option key={r.id} value={r.id}>{r.label}</option>
                  ))}
                </datalist>
                {(RECOMMENDED_MODELS[specA.provider_key] || []).length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className="text-[10px] text-slate-400">Presets:</span>
                    {(RECOMMENDED_MODELS[specA.provider_key] || []).slice(0, 3).map(r => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSpecA(prev => ({ ...prev, model: r.id }))}
                        className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                          specA.model === r.id
                            ? 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-700 font-semibold'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {r.id}
                      </button>
                    ))}
                  </div>
                )}
                {getModelFamilyWarning(specA.provider_key, specA.model) && (
                  <p className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400 flex items-start gap-1">
                    <span>⚠️</span>
                    <span>{getModelFamilyWarning(specA.provider_key, specA.model)}</span>
                  </p>
                )}
              </div>
            </div>
            {specA.provider_key === 'custom' && (
              <div>
                <label htmlFor="eval-url-a" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Custom endpoint URL (optional)
                </label>
                <input
                  id="eval-url-a"
                  type="url"
                  value={specA.custom_url || ''}
                  onChange={e => setSpecA(prev => ({ ...prev, custom_url: e.target.value }))}
                  placeholder="https://api.openai-compatible.com/v1"
                  className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400"
                />
              </div>
            )}
          </div>

          {/* Model B (compare only) */}
          {mode === 'compare' && (
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Cpu size={14} className="text-indigo-500 dark:text-indigo-400" />
                Model B
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="eval-provider-b" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Provider
                  </label>
                  <select
                    id="eval-provider-b"
                    value={specB.provider_key}
                    onChange={e => {
                      const pk = e.target.value;
                      const match = providers().find(p => p.provider_key === pk);
                      let defaultModel = (match && match.model) ? match.model : (FALLBACK_MODELS[pk] || '');
                      if (specA.provider_key === pk && specA.model === defaultModel) {
                        const recs = RECOMMENDED_MODELS[pk] || [];
                        if (recs.length > 1) {
                          defaultModel = recs[1].id;
                        } else if (pk === 'gemini') {
                          defaultModel = 'gemini-flash-latest';
                        }
                      }
                      setSpecB(prev => ({
                        ...prev,
                        provider_key: pk,
                        model: defaultModel,
                      }));
                    }}
                    className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {providers().map(p => (
                      <option key={p.provider_key} value={p.provider_key}>
                        {PROVIDER_LABELS[p.provider_key] ?? p.provider_key}
                        {p.has_api_key ? ' (Key Configured)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="eval-model-b" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Model name
                  </label>
                  <input
                    id="eval-model-b"
                    list="model-suggestions-b"
                    type="text"
                    value={specB.model}
                    onChange={e => setSpecB(prev => ({ ...prev, model: e.target.value }))}
                    placeholder="e.g. gemini-flash-latest"
                    className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400"
                  />
                  <datalist id="model-suggestions-b">
                    {(RECOMMENDED_MODELS[specB.provider_key] || []).map(r => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </datalist>
                  {(RECOMMENDED_MODELS[specB.provider_key] || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="text-[10px] text-slate-400">Presets:</span>
                      {(RECOMMENDED_MODELS[specB.provider_key] || []).slice(0, 3).map(r => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSpecB(prev => ({ ...prev, model: r.id }))}
                          className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                            specB.model === r.id
                              ? 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-700 font-semibold'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          {r.id}
                        </button>
                      ))}
                    </div>
                  )}
                  {getModelFamilyWarning(specB.provider_key, specB.model) && (
                    <p className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400 flex items-start gap-1">
                      <span>⚠️</span>
                      <span>{getModelFamilyWarning(specB.provider_key, specB.model)}</span>
                    </p>
                  )}
                </div>
              </div>
              {specB.provider_key === 'custom' && (
                <div>
                  <label htmlFor="eval-url-b" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Custom endpoint URL (optional)
                  </label>
                  <input
                    id="eval-url-b"
                    type="url"
                    value={specB.custom_url || ''}
                    onChange={e => setSpecB(prev => ({ ...prev, custom_url: e.target.value }))}
                    placeholder="https://api.openai-compatible.com/v1"
                    className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={onRun}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
            {loading
              ? mode === 'compare' ? 'Comparing models…' : 'Evaluating model…'
              : mode === 'compare' ? 'Compare Models' : 'Run Evaluation'}
          </button>
          {(evalResult || compareResult) && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Last run: {summary?.last_run ? new Date(String(summary.last_run.timestamp)).toLocaleString() : new Date().toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {/* Results */}
      {evalResult && mode === 'evaluate' && (
        <EvalResults result={evalResult} />
      )}
      {compareResult && mode === 'compare' && (
        <CompareResults result={compareResult} leader={leader} />
      )}

      {!evalResult && !compareResult && !loading && (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 flex flex-col items-center justify-center text-center gap-3">
          <Brain size={32} className="text-slate-300 dark:text-slate-600" />
          <div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No evaluation run yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              Pick a model above and run a single-model evaluation or a head-to-head comparison against the built-in
              golden test set. Works fully offline via deterministic mock mode.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Single-model results ─────────────────────────────────────────────────── */
const EvalResults: React.FC<{ result: ModelEvaluateResponse }> = ({ result }) => {
  const { summary } = result;
  const [trayOpen, setTrayOpen] = useState(true);

  const perCaseColumns: ColumnDef<any>[] = useMemo(() => [
    {
      key: 'id',
      header: 'Case',
      sortable: true,
      render: pc => <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{pc.id}</span>
    },
    {
      key: 'prompt',
      header: 'Prompt',
      sortable: true,
      render: pc => <div className="text-slate-700 dark:text-slate-300 max-w-[220px]"><CellText text={pc.prompt} /></div>
    },
    {
      key: 'expected',
      header: 'Expected',
      sortable: true,
      render: pc => <div className="text-slate-700 dark:text-slate-300 max-w-[200px]"><CellText text={pc.expected} /></div>
    },
    {
      key: 'answer',
      header: 'Model answer',
      sortable: true,
      render: pc => (
        <div className="max-w-[200px]">
          <div className={pc.correct ? 'text-slate-700 dark:text-slate-300' : 'text-rose-700 dark:text-rose-300'}>
            <CellText text={pc.answer} />
          </div>
          {pc.reason && <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{pc.reason}</p>}
        </div>
      )
    },
    {
      key: 'correct',
      header: 'Verdict',
      sortable: true,
      render: pc => <VerdictBadge correct={pc.correct} />
    },
    {
      key: 'latency_ms',
      header: 'Latency',
      sortable: true,
      render: pc => <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">{pc.latency_ms.toFixed(0)} ms</span>
    }
  ], []);
  return (
    <div className="space-y-4">
      {/* Metric cards */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Accuracy"
          value={`${summary.accuracy_percent}%`}
          subtext={`${summary.correct}/${summary.total_cases} cases passed`}
          trend={{ direction: summary.accuracy_percent >= 80 ? 'up' : 'down', value: `${summary.accuracy_percent.toFixed(1)}%`, isPositive: summary.accuracy_percent >= 80 }}
          icon={<Target size={18} />}
          variant={summary.accuracy_percent >= 80 ? 'success' : 'failure'}
        />
        <StandardMetricsCard
          label="Avg Latency"
          value={`${summary.avg_latency_ms} ms`}
          subtext="per evaluation case"
          trend={{ direction: summary.avg_latency_ms < 1000 ? 'up' : 'down', value: 'Inference', isPositive: summary.avg_latency_ms < 1000 }}
          icon={<Gauge size={18} />}
          variant="info"
        />
        <StandardMetricsCard
          label="Est. Cost"
          value={`$${summary.cost_usd.toFixed(5)}`}
          subtext="total run cost"
          trend={{ direction: 'neutral', value: 'Optimized', isPositive: true }}
          icon={<DollarSign size={18} />}
          variant="warning"
        />
        <StandardMetricsCard
          label="Execution Source"
          value={result.source === 'live' ? 'Live Calls' : result.source === 'mixed' ? 'Mixed' : 'Mock'}
          subtext={result.source === 'live' ? 'real model calls' : 'offline simulation'}
          trend={{ direction: result.source === 'live' ? 'up' : 'neutral', value: result.source.toUpperCase(), isPositive: result.source === 'live' }}
          icon={<FlaskConical size={18} />}
          variant="governance"
        />
      </StandardKPIGrid>

      <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {result.provider_key} / {result.model}
          </span>
          <span className="text-slate-500 dark:text-slate-400">{Math.round(summary.accuracy_percent)}% accuracy</span>
        </div>
        <AccuracyBar percent={summary.accuracy_percent} />
      </div>

      {/* Per-case table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Per-case results</h3>
          <button
            type="button"
            onClick={() => setTrayOpen(o => !o)}
            aria-expanded={trayOpen}
            aria-controls="per-case-tray"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
          >
            {trayOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            <span>{summary.total_cases} cases</span>
          </button>
        </div>
        <div id="per-case-tray" className={trayOpen ? 'p-2' : 'hidden'}>
          <StandardTable
            columns={perCaseColumns}
            data={result.per_case}
            keyExtractor={pc => pc.id}
            pagination={true}
            defaultPageSize={10}
            pageSizeOptions={[5, 10, 25, 50]}
            dense={true}
          />
        </div>
      </div>
    </div>
  );
};

/* ── Comparison results ───────────────────────────────────────────────────── */
const CompareResults: React.FC<{
  result: ModelCompareResponse;
  leader?: ModelCompareRankingEntry;
}> = ({ result, leader }) => {
  const leaderKey = leader ? `${leader.provider_key}|${leader.model}` : '';

  const compareColumns: ColumnDef<any>[] = useMemo(() => {
    const base: ColumnDef<any>[] = [
      {
        key: 'id',
        header: 'Case',
        sortable: true,
        render: pc => <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{pc.id}</span>
      },
      {
        key: 'prompt',
        header: 'Prompt',
        sortable: true,
        render: pc => <div className="text-slate-700 dark:text-slate-300 max-w-[200px]"><CellText text={pc.prompt} /></div>
      },
      {
        key: 'expected',
        header: 'Expected',
        sortable: true,
        render: pc => <div className="text-slate-700 dark:text-slate-300 max-w-[180px]"><CellText text={pc.expected} /></div>
      }
    ];

    result.models.forEach((m, mIdx) => {
      base.push({
        key: `${m.provider_key}|${m.model}`,
        header: `${m.provider_key}/${m.model}`,
        render: pc => {
          const r = pc.results?.[mIdx];
          if (!r) return null;
          return (
            <div className="flex items-start gap-2 max-w-[200px]">
              <VerdictBadge correct={r.correct} />
              <div className="min-w-0">
                <div className={r.correct ? 'text-slate-700 dark:text-slate-300' : 'text-rose-700 dark:text-rose-300'}>
                  <CellText text={r.answer} />
                </div>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">{r.latency_ms?.toFixed?.(0) ?? 0} ms</span>
              </div>
            </div>
          );
        }
      });
    });

    return base;
  }, [result.models]);
  return (
    <div className="space-y-4">
      {/* Ranking */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Trophy size={16} className="text-amber-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Model ranking</h3>
        </div>
        <ol className="space-y-2">
          {result.ranking.map(entry => {
            const isLeader = `${entry.provider_key}|${entry.model}` === leaderKey;
            const colors = providerColor(entry.provider_key);
            return (
              <li
                key={`${entry.provider_key}|${entry.model}`}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                  isLeader
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 ring-2 ring-amber-300/60 dark:ring-amber-700/50'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`h-8 w-8 shrink-0 rounded-lg ${colors.avatar} text-white text-xs font-bold flex items-center justify-center`}>
                    {entry.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{entry.model}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${colors.badge}`}>{entry.provider_key}</span>
                      {isLeader && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-white">
                          <Trophy size={10} /> LEADER
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Correct on {entry.accuracy_percent}% of cases</span>
                  </div>
                </div>
                <span className="text-lg font-black text-slate-900 dark:text-white shrink-0">{entry.accuracy_percent}%</span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Per-model metric cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {result.models.map(m => {
          const colors = providerColor(m.provider_key);
          return (
            <div key={`${m.provider_key}|${m.model}`} className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <span className={`h-7 w-7 rounded-lg ${colors.avatar} text-white text-[11px] font-bold flex items-center justify-center`}>
                  {m.provider_key.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{m.model}</p>
                  <p className={`text-[10px] font-medium ${colors.badge} w-fit px-1.5 py-0.5 rounded`}>{m.provider_key}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">Accuracy</span>
                  <span className="font-bold text-slate-900 dark:text-white">{m.metrics.accuracy_percent}%</span>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">Latency</span>
                  <span className="font-bold text-slate-900 dark:text-white">{m.metrics.avg_latency_ms} ms</span>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">Cost</span>
                  <span className="font-bold text-slate-900 dark:text-white">${m.metrics.cost_usd.toFixed(5)}</span>
                </div>
              </div>
              <AccuracyBar percent={m.metrics.accuracy_percent} />
            </div>
          );
        })}
      </div>

      {/* Side-by-side per-case table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Side-by-side per-case results</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">{result.per_case.length} cases</span>
        </div>
        <div className="p-2">
          <StandardTable
            columns={compareColumns}
            data={result.per_case}
            keyExtractor={pc => pc.id}
            pagination={true}
            defaultPageSize={10}
            pageSizeOptions={[5, 10, 25, 50]}
            dense={true}
          />
        </div>
      </div>
    </div>
  );
};

/* ── Small shared bits ────────────────────────────────────────────────────── */
const CellText: React.FC<{ text: string }> = ({ text }) => (
  <span className="block break-words whitespace-pre-wrap text-[11px] leading-relaxed">{text || '—'}</span>
);

const MetricCard: React.FC<{
  icon: React.ReactNode;
  tint: string;
  label: string;
  value: string;
  sub: string;
}> = ({ icon, tint, label, value, sub }) => (
  <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all flex items-start justify-between gap-2">
    <div>
      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</p>
      <p className="text-xl font-black text-slate-900 dark:text-white mt-1 leading-none">{value}</p>
      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">{sub}</p>
    </div>
    <div className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center ${tint}`}>{icon}</div>
  </div>
);

export default ModelEvaluation;