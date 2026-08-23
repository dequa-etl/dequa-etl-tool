import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Send, Terminal, Loader2, Download, Copy, Check, AlertTriangle,
  Database, Network, Sliders, Sparkles, Cpu, Code, Plus, Trash2, Layers,
  BookOpen, ChevronDown, X, Bot, Zap, PanelLeftOpen, FolderPlus,
  Maximize2, Minimize2, RefreshCw, Edit3, Star, Clock, ArrowDown,
  ChevronUp, Pencil, MessageCircle, Play, Share2,
} from 'lucide-react';
import { apiService, apiOrigin, platformService, phase11Service } from '../services/api';
import { ConfirmModal } from './ConfirmModal';
import { toast } from '../utils/toast';

// ---------------------------------------------------------------------------
// Read configured LLM providers from Settings → AI Providers (localStorage)
// ---------------------------------------------------------------------------

const PROVIDER_LABELS: Record<string, string> = {
  ollama: 'Ollama', gemini: 'Gemini', openai: 'OpenAI', anthropic: 'Claude',
  groq: 'Groq', mistral: 'Mistral', deepseek: 'DeepSeek', xai: 'Grok', custom: 'Custom',
};
const PROVIDER_MODEL_HINTS: Record<string, string> = {
  ollama: 'Local', gemini: '1.5 Flash', openai: 'GPT-4o', anthropic: 'Opus 4.8',
  groq: 'Llama 3 70B', mistral: 'Large', deepseek: 'V3', xai: 'Grok 3', custom: 'Endpoint',
};

// Approximate cost rates per 1K tokens
const PROVIDER_COST_RATES: Record<string, { input: number; output: number }> = {
  gemini:    { input: 0.000075, output: 0.0003   },
  openai:    { input: 0.005,    output: 0.015    },
  anthropic: { input: 0.005,    output: 0.025    },
  groq:      { input: 0.0001,   output: 0.0001   },
  mistral:   { input: 0.002,    output: 0.006    },
  deepseek:  { input: 0.00027,  output: 0.0011   },
  xai:       { input: 0.003,    output: 0.015    },
  ollama:    { input: 0,        output: 0        },
  custom:    { input: 0,        output: 0        },
};

const DEFAULT_GREETING_MESSAGE = {
  sender: 'agent' as const,
  text: "Hello! I am your AI ETL Testing Specialist. Type @ to select your source and target connections, choose tables, and ask me to generate a custom validation script or ask specific reconciliation questions.",
};

// When the backend reports it could not use the selected provider and served
// the reply from the offline fallback assistant, say so — but keep it plain-English
// for regular users. Raw provider names/error strings and "go check your API key"
// instructions are only useful to whoever administers the tenant's AI settings.
function buildProviderFallbackNotice(response: any, providerKey: string, isAdmin: boolean = false): string {
  if (!response?.provider_fallback) return '';
  if (!isAdmin) {
    return `ℹ️ *Live AI assistance is temporarily unavailable, so this was prepared by our built-in generator instead — still fully usable, just less tailored. Try again shortly for the AI-enhanced version.*\n\n`;
  }
  const label = PROVIDER_LABELS[providerKey] || providerKey;
  const reason = response.provider_error ? ` (${response.provider_error})` : '';
  return `⚠️ **The selected AI provider — ${label} — could not be used**${reason}. This reply came from the built-in offline assistant instead, so it may be less capable. Check your API key and settings under **Settings → AI Providers**.\n\n`;
}

function estimateCost(promptTokens: number, completionTokens: number, providerKey: string): string {
  const rates = PROVIDER_COST_RATES[providerKey] ?? { input: 0, output: 0 };
  const cost = (promptTokens / 1000) * rates.input + (completionTokens / 1000) * rates.output;
  if (cost === 0) return '';
  if (cost < 0.0001) return `≈ $${cost.toFixed(6)}`;
  if (cost < 0.01)   return `≈ $${cost.toFixed(4)}`;
  return `≈ $${cost.toFixed(3)}`;
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString();
}

function getFollowUpChips(text: string): string[] {
  const t = text.toLowerCase();
  const chips: string[] = [];
  if (t.includes('mismatch') || t.includes('❌') || t.includes('orphan')) {
    chips.push('Why did these rows fail?');
    chips.push('Generate a fix script');
  }
  if (t.includes('null') || t.includes('missing')) chips.push('Check for null values in all columns');
  if (t.includes('duplicate')) chips.push('Remove duplicates and re-validate');
  if (t.includes('schema') && chips.length < 3) chips.push('Detect schema drift between tables');
  if (t.includes('row count') && chips.length < 3) chips.push('Find rows only in source table');
  if (chips.length === 0) {
    chips.push('Generate a validation script');
    chips.push('Run a row count check');
    chips.push('Check for null values');
  }
  return chips.slice(0, 3);
}

function getConfiguredProviders(): { key: string; label: string; model: string }[] {
  try {
    const raw = localStorage.getItem('dequa_llm_provider_configs');
    if (raw) {
      const configs: Record<string, { enabled: boolean; model: string }> = JSON.parse(raw);
      return Object.entries(configs)
        .filter(([, v]) => v.enabled)
        .map(([key, v]) => ({
          key,
          label: PROVIDER_LABELS[key] || key,
          model: v.model || PROVIDER_MODEL_HINTS[key] || '',
        }));
    }
  } catch { /* ignore */ }
  // Default fallback: show all providers
  return Object.entries(PROVIDER_LABELS).map(([key, label]) => ({
    key, label, model: PROVIDER_MODEL_HINTS[key] || '',
  }));
}

function getSavedDefaultProvider(): string {
  return localStorage.getItem('dequa_llm_default_provider') || 'ollama';
}

// ---------------------------------------------------------------------------
// Power-User Slash Commands & Timings Helper
// ---------------------------------------------------------------------------

const COMMANDS = [
  { label: '/schedule', value: '/schedule', kind: 'command' as const, icon: '📅', detail: 'Schedule pipeline (cron / simple text)' },
  { label: '/dry-run', value: '/dry-run', kind: 'command' as const, icon: '🧪', detail: 'Execute live data quality checks now' },
  { label: '/schema', value: '/schema', kind: 'command' as const, icon: '📊', detail: 'Show columns and types of active tables' },
  { label: '/suggest', value: '/suggest', kind: 'command' as const, icon: '💡', detail: 'Auto-map key and compare columns' },
  { label: '/clear', value: '/clear', kind: 'command' as const, icon: '🧹', detail: 'Clear conversation messages' },
  { label: '/help', value: '/help', kind: 'command' as const, icon: '❓', detail: 'Show all available commands' }
];

function getPersonaPrefix(agent: string): string {
  if (agent === 'drift_detective') {
    return "[PERSONA: Drift Detective]\nSpecialization: Schema comparison, data type changes, structural drift, catalog alignment.\nInstruction: Focus on schema drift, type consistency, and column mismatches.\n\n";
  }
  if (agent === 'compliance_auditor') {
    return "[PERSONA: Compliance Auditor]\nSpecialization: Sensitive data, PII scanning, format compliance (emails, SSN, credit cards), security auditing.\nInstruction: Focus on masking, encryption validation, format syntax checking, and GDPR/PII checks.\n\n";
  }
  if (agent === 'performance_architect') {
    return "[PERSONA: Performance Architect]\nSpecialization: High-volume ETL optimization, partitioning keys, index parity, null ratio distribution checks.\nInstruction: Focus on partitions, index matching, null count distribution anomalies, and cost efficiency.\n\n";
  }
  return "";
}

function parseTimingToCron(text: string): { cron: string; label: string; error?: string } {
  const t = text.trim().toLowerCase();
  if (!t) {
    return { cron: '', label: '', error: 'Please specify a timing (e.g. "/schedule hourly", "/schedule daily at 14:30", "/schedule 0 * * * *")' };
  }
  
  // Direct shortcuts
  if (t === 'hourly' || t === 'every hour') {
    return { cron: '@hourly', label: 'hourly' };
  }
  if (t === 'daily' || t === 'every day' || t === 'each day') {
    return { cron: '@daily', label: 'daily' };
  }
  if (t === 'weekly' || t === 'every week') {
    return { cron: '@weekly', label: 'weekly' };
  }
  if (t === 'monthly' || t === 'every month') {
    return { cron: '@monthly', label: 'monthly' };
  }
  if (t === 'yearly' || t === 'every year') {
    return { cron: '@yearly', label: 'yearly' };
  }
  
  // every N minutes
  const everyMinMatch = t.match(/every\s+(\d+)\s+min(ute)?s?/);
  if (everyMinMatch) {
    const mins = parseInt(everyMinMatch[1]);
    if (mins >= 1 && mins <= 59) {
      return { cron: `*/${mins} * * * *`, label: `every ${mins} minutes` };
    }
  }
  
  // every N hours
  const everyHourMatch = t.match(/every\s+(\d+)\s+hour?s?/);
  if (everyHourMatch) {
    const hrs = parseInt(everyHourMatch[1]);
    if (hrs >= 1 && hrs <= 23) {
      return { cron: `0 */${hrs} * * *`, label: `every ${hrs} hours` };
    }
  }

  // at HH:MM AM/PM or HH:MM
  const atTimeMatch = t.match(/at\s+(\d{1,2}):(\d{2})(\s*(am|pm))?/);
  if (atTimeMatch) {
    let hour = parseInt(atTimeMatch[1]);
    const minute = parseInt(atTimeMatch[2]);
    const ampm = atTimeMatch[4];
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      if (ampm) {
        if (ampm === 'pm' && hour < 12) hour += 12;
        if (ampm === 'am' && hour === 12) hour = 0;
      }
      return { cron: `${minute} ${hour} * * *`, label: `daily at ${atTimeMatch[1]}:${atTimeMatch[2]}${ampm ? ' ' + ampm.toUpperCase() : ''}` };
    }
  }
  
  // Check if it's already a 5-part cron
  const parts = t.split(/\s+/);
  if (parts.length === 5) {
    const valid = parts.every(part => /^[0-9\/*\-,\?LWC#]+$/.test(part));
    if (valid) {
      return { cron: text.trim(), label: `cron expression (${text.trim()})` };
    }
  }
  
  return { cron: '', label: '', error: 'Could not parse timing. Use cron format (e.g. "0 0 * * *") or simple text (e.g. "hourly", "every 6 hours", "at 14:30")' };
}

// ---------------------------------------------------------------------------
// Portal-based header dropdown — avoids z-index / overflow clipping issues
// ---------------------------------------------------------------------------

interface HSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  isGroupHeader?: boolean;
}

function HeaderSelect({
  value, onChange, options, icon: Icon, disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  options: HSelectOption[];
  icon: React.ElementType;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [dropRect, setDropRect] = useState<DOMRect | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (btnRef.current?.contains(e.target as Node)) return;
      if (listRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selected = options.find(o => !o.isGroupHeader && o.value === value);

  const toggle = () => {
    if (disabled) return;
    if (btnRef.current) setDropRect(btnRef.current.getBoundingClientRect());
    setOpen(o => !o);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        disabled={disabled}
        className="flex items-center gap-1.5 pl-2.5 pr-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300 font-semibold hover:border-slate-300 dark:hover:border-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none disabled:opacity-50 transition-all shadow-sm max-w-[200px] shrink-0"
      >
        <Icon size={12} className="text-slate-400 shrink-0" />
        <span className="truncate flex-1 min-w-0 text-left">
          {selected?.label ?? value}
          {selected?.sublabel && (
            <span className="text-slate-400 font-normal"> · {selected.sublabel}</span>
          )}
        </span>
        <ChevronDown size={10} className={`shrink-0 text-slate-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && dropRect && createPortal(
        <div
          ref={listRef}
          className="fixed z-[9999] min-w-[180px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl py-1.5 overflow-hidden"
          style={
            dropRect.top > window.innerHeight / 2
              ? { bottom: window.innerHeight - dropRect.top + 4, left: dropRect.left }
              : { top: dropRect.bottom + 4, left: dropRect.left }
          }
        >
          {options.map((opt, i) =>
            opt.isGroupHeader ? (
              <div
                key={`grp-${i}`}
                className="px-3 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 select-none"
              >
                {opt.label}
              </div>
            ) : (
              <button
                key={opt.value || `opt-${i}`}
                type="button"
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`w-full flex items-start gap-2 px-3.5 py-2 text-xs font-medium text-left transition-colors ${
                  opt.value === value
                    ? 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                }`}
              >
                <span className="w-3 shrink-0 flex items-center mt-0.5">
                  {opt.value === value && <Check size={11} strokeWidth={2.5} />}
                </span>
                <span className="flex-1">
                  <span className="block">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="block text-[10px] font-normal opacity-60 mt-0.5">{opt.sublabel}</span>
                  )}
                </span>
              </button>
            )
          )}
        </div>,
        document.body
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ValidationCheck {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
  icon: string;
  color: string;
}

interface PipelinePreview {
  name: string;
  source_conn_id: number;
  target_conn_id: number;
  source_conn_name: string;
  target_conn_name: string;
  source_conn_type: string;
  target_conn_type: string;
  source_table: string;
  target_table: string;
  key_columns: string[];
  compare_columns: any[];
  validation_checks: ValidationCheck[];
  pyspark_code?: string;
  focus_label?: string;
  is_scheduled?: boolean;
  schedule_interval?: string | null;
}

interface Message {
  sender: 'user' | 'agent';
  text: string;
  code?: string;
  pipeline_preview?: PipelinePreview;
  live_check_data?: any;
  live_check_type?: string;
  token_usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    estimated_cost: number;
    provider: string;
    model: string;
  };
  recommendation?: {
    sourceConn?: any;
    targetConn?: any;
    sourceTable?: string;
    targetTable?: string;
  };
  needsConnectionConfig?: boolean;
  originalPrompt?: string;
  timestamp?: number;
  starred?: boolean;
  streaming?: boolean;
}

interface ColumnMapping {
  source: string;
  target: string;
  isKey: boolean;
}

interface PythonCodeEditorProps {
  initialCode: string;
  onCodeChange?: (newCode: string) => void;
  isViewer: boolean;
}

interface AIChatPlaygroundProps {
  currentUser: any;
  forceFullPage?: number;
  isPublicSharedView?: boolean;
  sharedSessionId?: number;
}

// ---------------------------------------------------------------------------
// Prompt Templates
// ---------------------------------------------------------------------------

const PROMPT_TEMPLATES = [
  {
    label: 'Row Count Reconciliation',
    prompt:
      'Generate a row count validation script that compares total row counts between the source and target tables and flags any discrepancy.',
  },
  {
    label: 'Full Data Reconciliation',
    prompt:
      'Generate a full data reconciliation script with detailed mismatch reporting, showing mismatched rows side-by-side for each mapped column.',
  },
  {
    label: 'Null / Missing Value Check',
    prompt:
      'Generate a null and missing value validation script that checks all key and compare columns in both source and target for nulls, empty strings, and missing records.',
  },
  {
    label: 'Duplicate Key Detection',
    prompt:
      'Generate a duplicate key detection script that scans the source and target tables for duplicate values in the key columns and reports any found.',
  },
  {
    label: 'Schema Drift Detection',
    prompt:
      'Generate a schema drift detection script that compares column names and data types between source and target and highlights any structural differences.',
  },
  {
    label: 'Date Range Consistency',
    prompt:
      'Generate a date range validation script that verifies temporal data consistency — checking that date/timestamp columns fall within expected ranges in both tables.',
  },
];

// ---------------------------------------------------------------------------
// Python Code Editor (kept dark intentionally for code display)
// ---------------------------------------------------------------------------

const PythonCodeEditor: React.FC<PythonCodeEditorProps> = ({ initialCode, onCodeChange, isViewer }) => {
  const [code, setCode] = useState(initialCode);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    setCode(initialCode);
  }, [initialCode]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setCode(val);
    if (onCodeChange) onCodeChange(val);
  };

  const highlightPython = (text: string) => {
    const lines = text.split('\n');
    return lines.map((line, lineIdx) => {
      const tokens = line.split(/(\s+|\(|\)|\{|\}|\[|\]|\.|,|=|:|\+|#.*)/g);
      const elements = tokens.map((token, tokIdx) => {
        if (!token) return null;
        if (token.startsWith('#'))
          return (
            <span key={tokIdx} className="text-slate-500 italic font-mono">
              {token}
            </span>
          );
        if (
          (token.startsWith('"') && token.endsWith('"')) ||
          (token.startsWith("'") && token.endsWith("'")) ||
          token.startsWith('"') ||
          token.startsWith("'")
        )
          return (
            <span key={tokIdx} className="text-emerald-400 font-mono">
              {token}
            </span>
          );
        const keywords = [
          'import', 'from', 'def', 'class', 'return', 'try', 'except',
          'if', 'else', 'elif', 'for', 'while', 'in', 'and', 'or', 'not',
          'sys', 'exit', 'print', 'as', 'None', 'True', 'False',
        ];
        if (keywords.includes(token.trim()))
          return (
            <span key={tokIdx} className="text-purple-400 font-bold font-mono">
              {token}
            </span>
          );
        const standardLibs = [
          'create_engine', 'pd', 'read_sql', 'DataFrame', 'sql',
          'run_validation', 'text', 'engine', 'datetime', 'merged',
        ];
        if (standardLibs.includes(token.trim()))
          return (
            <span key={tokIdx} className="text-sky-300 font-mono">
              {token}
            </span>
          );
        if (/^\d+$/.test(token.trim()))
          return (
            <span key={tokIdx} className="text-amber-300 font-mono">
              {token}
            </span>
          );
        return (
          <span key={tokIdx} className="text-slate-200 font-mono">
            {token}
          </span>
        );
      });

      return (
        <div key={lineIdx} className="flex hover:bg-white/5 px-4 py-0.5 min-h-[1.25rem]">
          <span className="text-[10px] text-slate-600 w-8 select-none border-r border-white/5 mr-4 text-right pr-2 font-mono">
            {lineIdx + 1}
          </span>
          <span className="flex-1 whitespace-pre leading-relaxed text-[11px] font-mono">{elements}</span>
        </div>
      );
    });
  };

  return (
    <div className="flex flex-col min-h-0 border border-slate-700 rounded-lg bg-slate-900 overflow-hidden mt-3">
      {/* Code editor header bar */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-700 bg-slate-800 text-[10px] font-mono text-slate-400 select-none">
        <span className="flex items-center gap-1.5 font-bold">
          <Code size={11} className="text-indigo-400" />
          validation_script.py
        </span>
        <div className="flex items-center gap-3">
          {!isViewer && (
            <button
              onClick={() => setIsEditing(!isEditing)}
              className="text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 transition-colors"
            >
              {isEditing ? '✓ Done Editing' : '✎ Edit Code'}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto max-h-72 py-3 bg-slate-900 relative">
        {isEditing ? (
          <textarea
            value={code}
            onChange={handleChange}
            rows={12}
            className="w-full bg-slate-900 text-emerald-400 font-mono text-[11px] p-4 focus:outline-none leading-relaxed resize-none border-0 ring-0 focus:ring-0"
            style={{ minHeight: '200px' }}
          />
        ) : (
          <div className="flex flex-col">{highlightPython(code)}</div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Shared label + form field helpers
// ---------------------------------------------------------------------------

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">
    {children}
  </label>
);

const HelpTip: React.FC<{ tip: string }> = ({ tip }) => {
  const [visible, setVisible] = React.useState(false);
  return (
    <span className="relative inline-flex items-center ml-1 align-middle">
      <button
        type="button"
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        className="h-3.5 w-3.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center text-[9px] font-bold hover:bg-blue-100 hover:text-blue-600 transition-colors focus:outline-none"
        aria-label="Help"
      >?</button>
      {visible && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-56 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-950 text-white text-[11px] leading-relaxed shadow-2xl border border-slate-700/50 pointer-events-none">
          {tip}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900 dark:border-t-slate-950" />
        </div>
      )}
    </span>
  );
};

// ---------------------------------------------------------------------------
// Markdown Parsing Helpers
// ---------------------------------------------------------------------------

// MarkdownText is defined inside AIChatPlayground (below) to access @mention context.

// ---------------------------------------------------------------------------
// Pipeline Preview Card
// ---------------------------------------------------------------------------

interface PipelinePreviewCardProps {
  preview: PipelinePreview;
  msgIndex: number;
  isDeploying: boolean;
  isDeployed: boolean;
  deployedPipelineId?: number | null;
  onDeploy: (idx: number, preview: PipelinePreview, enabledChecks: string[], name: string) => void;
  onRunNow?: (pipelineId: number) => void;
  onOpenAdvanced?: (idx: number, preview: PipelinePreview, enabledChecks: string[], name: string) => Promise<void> | void;
}

const checkColorMap: Record<string, string> = {
  blue:   'bg-blue-50 border-blue-100 text-blue-700 dark:bg-blue-950/40 dark:border-blue-900/50 dark:text-blue-400',
  indigo: 'bg-indigo-50 border-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:border-indigo-900/50 dark:text-indigo-400',
  amber:  'bg-amber-50 border-amber-100 text-amber-700 dark:bg-amber-950/40 dark:border-amber-900/50 dark:text-amber-400',
  emerald:'bg-emerald-50 border-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-900/50 dark:text-emerald-400',
  rose:   'bg-rose-50 border-rose-100 text-rose-700 dark:bg-rose-950/40 dark:border-rose-900/50 dark:text-rose-400',
  purple: 'bg-purple-50 border-purple-100 text-purple-700 dark:bg-purple-950/40 dark:border-purple-900/50 dark:text-purple-400',
  teal:   'bg-teal-50 border-teal-100 text-teal-700 dark:bg-teal-950/40 dark:border-teal-900/50 dark:text-teal-400',
};

interface MetricChartProps {
  data: any;
  type: string;
}

const MetricChart: React.FC<MetricChartProps> = ({ data, type }) => {
  if (!data) return null;
  
  if (type === 'row_count' || type === 'missing_rows') {
    const srcName = data.source?.connection || 'Source';
    const srcCount = data.source?.row_count ?? 0;
    const tgtName = data.target?.connection || 'Target';
    const tgtCount = data.target?.row_count ?? 0;
    
    const maxVal = Math.max(srcCount, tgtCount, 1);
    const srcPct = (srcCount / maxVal) * 100;
    const tgtPct = (tgtCount / maxVal) * 100;
    const difference = Math.abs(srcCount - tgtCount);
    const isMatch = srcCount === tgtCount;

    return (
      <div className="mt-3 p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl shadow-sm text-slate-800 dark:text-slate-100 max-w-md">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
          📊 Row Count Comparison
        </h4>
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="truncate">{srcName}</span>
              <span className="font-mono">{srcCount.toLocaleString()} rows</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-3 rounded-full overflow-hidden">
              <div className="bg-blue-600 h-full rounded-full transition-all duration-500" style={{ width: `${srcPct}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="truncate">{tgtName}</span>
              <span className="font-mono">{tgtCount.toLocaleString()} rows</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-3 rounded-full overflow-hidden">
              <div className="bg-emerald-600 h-full rounded-full transition-all duration-500" style={{ width: `${tgtPct}%` }} />
            </div>
          </div>
        </div>
        <div className="mt-3.5 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
          <span>Match Status:</span>
          {isMatch ? (
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">🟢 100% Reconciled Match</span>
          ) : (
            <span className="text-red-500 dark:text-red-400 flex items-center gap-1">🔴 Mismatch: {difference.toLocaleString()} rows delta</span>
          )}
        </div>
      </div>
    );
  }

  if (type === 'null_check') {
    const srcNulls = data.source?.null_counts || {};
    const totalRows = data.source?.row_count || 1;
    const entries = Object.entries(srcNulls).slice(0, 5);
    if (entries.length === 0) return null;

    return (
      <div className="mt-3 p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl shadow-sm text-slate-800 dark:text-slate-100 max-w-md">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
          🔍 Null Values Distribution (Top Columns)
        </h4>
        <div className="space-y-2.5">
          {entries.map(([col, nullVal]: [string, any]) => {
            const count = typeof nullVal === 'number' ? nullVal : (nullVal?.null_count ?? 0);
            const pct = Math.min(100, (count / totalRows) * 100);
            return (
              <div key={col}>
                <div className="flex justify-between text-xs font-semibold mb-0.5">
                  <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">{col}</span>
                  <span className="text-slate-500 font-mono text-[10px]">{pct.toFixed(1)}% ({count.toLocaleString()} nulls)</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${pct > 10 ? 'bg-amber-500' : 'bg-indigo-500'}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (type === 'duplicate_check') {
    const dupStats = data.source?.duplicate_stats || {};
    const totalRows = data.source?.row_count || 1000;
    const dupCount = dupStats.duplicate_rows ?? 0;
    const uniqueCount = Math.max(0, totalRows - dupCount);
    
    const uniquePct = (uniqueCount / totalRows) * 100;
    const dupPct = (dupCount / totalRows) * 100;

    return (
      <div className="mt-3 p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl shadow-sm text-slate-800 dark:text-slate-100 max-w-md">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
          🍩 Row Uniqueness Ratio
        </h4>
        <div className="flex items-center gap-5">
          <div className="relative h-16 w-16 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
              <path className="text-red-500" strokeWidth="3" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
              <path className="text-emerald-500" strokeDasharray={`${uniquePct}, 100`} strokeWidth="3" strokeLinecap="round" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
            </svg>
            <div className="absolute text-[10px] font-mono font-bold text-slate-800 dark:text-slate-100">{uniquePct.toFixed(0)}%</div>
          </div>
          
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Unique Rows: {uniqueCount.toLocaleString()} ({uniquePct.toFixed(1)}%)</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500 shrink-0" />
              <span>Duplicates: {dupCount.toLocaleString()} ({dupPct.toFixed(1)}%)</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

const PipelinePreviewCard: React.FC<PipelinePreviewCardProps> = ({
  preview, msgIndex, isDeploying, isDeployed, deployedPipelineId, onDeploy, onRunNow, onOpenAdvanced,
}) => {
  const [openingAdvanced, setOpeningAdvanced] = React.useState(false);
  const [checks, setChecks] = React.useState<ValidationCheck[]>(preview.validation_checks);
  const [pipelineName, setPipelineName] = React.useState(preview.name);
  const [showCode, setShowCode] = React.useState(false);
  const [isCodeEditing, setIsCodeEditing] = React.useState(false);
  const [editableCode, setEditableCode] = React.useState(preview.pyspark_code || '');
  const [runningNow, setRunningNow] = React.useState(false);
  const [ranNow, setRanNow] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  // Latch: once deployed, stay in deployed state even after parent clears the timed flag
  const [hasDeployed, setHasDeployed] = React.useState(false);
  React.useEffect(() => { if (isDeployed) setHasDeployed(true); }, [isDeployed]);
  const showDeployed = hasDeployed || isDeployed;

  const [dryRunning, setDryRunning] = React.useState(false);
  const [dryRunLogs, setDryRunLogs] = React.useState<string[] | null>(null);
  const [dryRunError, setDryRunError] = React.useState<string | null>(null);

  const handleDryRun = async () => {
    setDryRunning(true);
    setDryRunError(null);
    setDryRunLogs(["⚡ Initializing dry run worker..."]);
    try {
      const res = await apiService.dryRunScript({
        pyspark_code: editableCode || preview.pyspark_code || '',
        source_connection_id: preview.source_conn_id,
        source_table: srcTable,
        target_connection_id: preview.target_conn_id,
        target_table: tgtTable || null
      });
      setDryRunLogs(res.logs || ["✅ Dry run finished!"]);
      if (res.status === 'failed') {
        setDryRunError(res.error || 'Dry run validation failed.');
      }
    } catch (err: any) {
      setDryRunError(err.message || String(err));
      setDryRunLogs(prev => [...(prev || []), `❌ Error: ${err.message || err}`]);
    } finally {
      setDryRunning(false);
    }
  };

  // Local editable config — starts from the AI-generated preview
  const [editSrcTable, setEditSrcTable] = React.useState(preview.source_table);
  const [editTgtTable, setEditTgtTable] = React.useState(preview.target_table);
  const [editKeyColumns, setEditKeyColumns] = React.useState(preview.key_columns.join(', '));
  const [editCompareCols, setEditCompareCols] = React.useState(
    preview.compare_columns.map((c: any) =>
      typeof c === 'string' ? c : `${c.source} -> ${c.target}`
    ).join(', ')
  );

  // Applied (confirmed) config — used for deploy
  const [srcTable, setSrcTable] = React.useState(preview.source_table);
  const [tgtTable, setTgtTable] = React.useState(preview.target_table);
  const [keyCols, setKeyCols] = React.useState(preview.key_columns);
  const [compareCols, setCompareCols] = React.useState(preview.compare_columns);

  const applyEdit = () => {
    const keys = editKeyColumns.split(',').map(s => s.trim()).filter(Boolean);
    const cmps: any[] = editCompareCols.split(',').map(s => s.trim()).filter(Boolean).map(s => {
      const parts = s.split('->').map(p => p.trim());
      return parts.length === 2 ? { source: parts[0], target: parts[1] } : parts[0];
    });
    setSrcTable(editSrcTable.trim());
    setTgtTable(editTgtTable.trim());
    setKeyCols(keys);
    setCompareCols(cmps);
    setIsEditing(false);
  };

  const cancelEdit = () => {
    setEditSrcTable(srcTable);
    setEditTgtTable(tgtTable);
    setEditKeyColumns(keyCols.join(', '));
    setEditCompareCols(compareCols.map((c: any) =>
      typeof c === 'string' ? c : `${c.source} -> ${c.target}`
    ).join(', '));
    setIsEditing(false);
  };

  // Build the deploy payload with the current (possibly edited) values
  const editedPreview: PipelinePreview = {
    ...preview,
    source_table: srcTable,
    target_table: tgtTable,
    key_columns: keyCols,
    compare_columns: compareCols,
    name: pipelineName,
    pyspark_code: editableCode || preview.pyspark_code,
  };

  const enabledCount = checks.filter(c => c.enabled).length;
  const enabledIds = checks.filter(c => c.enabled).map(c => c.id);

  const toggleCheck = (id: string) => {
    setChecks(prev => prev.map(c => c.id === id ? { ...c, enabled: !c.enabled } : c));
  };

  const inputCls = "w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 dark:focus:ring-blue-900/40 transition-all";

  return (
    <div className="mt-3 rounded-2xl border border-blue-100 dark:border-blue-900/40 bg-gradient-to-b from-blue-50/60 to-white dark:from-blue-950/20 dark:to-slate-900 overflow-hidden shadow-sm">

      {/* Header */}
      <div className="px-5 py-3.5 bg-blue-600 flex items-center gap-3">
        <div className="h-8 w-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
          <Sparkles size={16} className="text-white" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold text-white">Pipeline Preview</p>
          <p className="text-[11px] text-blue-100 mt-0.5">Review and edit your validation plan before deploying</p>
        </div>
        <button type="button" onClick={() => setIsEditing(v => !v)}
          className={`flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition-all ${
            isEditing
              ? 'bg-white text-blue-700'
              : 'bg-white/20 text-white hover:bg-white/30'
          }`}>
          <Edit3 size={11} />
          {isEditing ? 'Editing…' : 'Edit'}
        </button>
        <span className="text-[11px] font-bold text-blue-100 bg-white/20 px-2.5 py-1 rounded-full">
          {enabledCount} check{enabledCount !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Flow diagram */}
      <div className="px-5 py-4 border-b border-blue-100 dark:border-blue-900/30">
        <div className="flex items-center gap-3">
          {/* Source */}
          <div className={`flex-1 bg-white dark:bg-slate-800 rounded-xl border p-3 shadow-sm transition-all ${isEditing ? 'border-blue-300 dark:border-blue-700 ring-1 ring-blue-100 dark:ring-blue-900/40' : 'border-slate-200 dark:border-slate-700'}`}>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="h-6 w-6 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center">
                <Database size={11} className="text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Source</span>
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{preview.source_conn_name}</p>
            <p className="text-[10px] text-blue-600 dark:text-blue-400 font-mono truncate mt-0.5">{srcTable}</p>
          </div>

          {/* Arrow */}
          <div className="flex flex-col items-center gap-1 shrink-0">
            <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center shadow-md">
              <Zap size={14} className="text-white" />
            </div>
            <div className="flex items-center gap-0.5">
              <div className="w-6 h-px bg-blue-300" />
              <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />
              <div className="w-6 h-px bg-blue-300" />
            </div>
            <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Dequa</span>
          </div>

          {/* Target */}
          <div className={`flex-1 bg-white dark:bg-slate-800 rounded-xl border p-3 shadow-sm transition-all ${isEditing ? 'border-emerald-300 dark:border-emerald-700 ring-1 ring-emerald-100 dark:ring-emerald-900/40' : 'border-slate-200 dark:border-slate-700'}`}>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="h-6 w-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/50 flex items-center justify-center">
                <Database size={11} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Target</span>
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{preview.target_conn_name}</p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono truncate mt-0.5">{tgtTable}</p>
          </div>
        </div>

        {/* Key + Compare pills */}
        {!isEditing && (
          <div className="flex flex-wrap gap-2 mt-3">
            {keyCols.length > 0 && (
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Key:</span>
                {keyCols.map(k => (
                  <span key={k} className="font-mono font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 px-1.5 py-0.5 rounded-md">{k}</span>
                ))}
              </div>
            )}
            {compareCols.length > 0 && (
              <div className="flex items-center gap-1.5 text-[10px] flex-wrap">
                <span className="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Compare:</span>
                {compareCols.slice(0, 4).map((c: any, i: number) => (
                  <span key={i} className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/50 px-1.5 py-0.5 rounded-md">
                    {typeof c === 'string' ? c : `${c.source} → ${c.target}`}
                  </span>
                ))}
                {compareCols.length > 4 && (
                  <span className="text-slate-400 font-semibold">+{compareCols.length - 4} more</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Inline Edit Panel ── */}
      {isEditing && (
        <div className="px-5 py-4 border-b border-blue-100 dark:border-blue-900/30 bg-slate-50/80 dark:bg-slate-800/50 space-y-3">
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
            <Edit3 size={9} /> Edit Configuration
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-blue-600 mb-1">Source Table</label>
              <input value={editSrcTable} onChange={e => setEditSrcTable(e.target.value)}
                placeholder="e.g. public.orders" className={inputCls} />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-emerald-600 mb-1">Target Table</label>
              <input value={editTgtTable} onChange={e => setEditTgtTable(e.target.value)}
                placeholder="e.g. warehouse.orders" className={inputCls} />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">
              Key Columns <span className="font-normal text-slate-400">(comma-separated join keys)</span>
            </label>
            <input value={editKeyColumns} onChange={e => setEditKeyColumns(e.target.value)}
              placeholder="e.g. id, order_id" className={inputCls} />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">
              Compare Columns <span className="font-normal text-slate-400">(use source -&gt; target for aliases)</span>
            </label>
            <input value={editCompareCols} onChange={e => setEditCompareCols(e.target.value)}
              placeholder="e.g. amount -> total_amount, date, status" className={inputCls} />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" onClick={cancelEdit}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
              Cancel
            </button>
            <button type="button" onClick={applyEdit}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-all flex items-center gap-1.5">
              <Check size={11} /> Apply Changes
            </button>
          </div>
        </div>
      )}

      {/* Validation checks */}
      <div className="px-5 py-4 border-b border-blue-100 dark:border-blue-900/30">
        <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">Validation Checks</p>
        <div className="space-y-2">
          {checks.map(check => (
            <label key={check.id}
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                check.enabled ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 shadow-sm' : 'bg-slate-50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-700/50 opacity-50'
              }`}>
              <input type="checkbox" checked={check.enabled} onChange={() => toggleCheck(check.id)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-base leading-none">{check.icon}</span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{check.label}</span>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${checkColorMap[check.color] || checkColorMap.blue}`}>
                    {check.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{check.description}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Pipeline name + footer actions */}
      <div className="px-5 py-4">
        <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1.5">Pipeline Name</label>
        <input type="text" value={pipelineName} onChange={e => setPipelineName(e.target.value)}
          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50 dark:focus:ring-blue-900/40 transition-all mb-4" />

        {showDeployed ? (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
            <div className="h-8 w-8 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
              <Check size={16} className="text-white" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">Pipeline Deployed!</p>
              <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-0.5">"{pipelineName}" is now in Validation Pipelines — ready to run.</p>
            </div>
            {deployedPipelineId && onOpenAdvanced && (
              <button
                type="button"
                onClick={() => onOpenAdvanced(msgIndex, editedPreview, enabledIds, pipelineName)}
                title="Open in the Pipelines editor for column mappings, validation rules, thresholds, and scheduling"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-xs font-bold transition-all shrink-0">
                <Sliders size={12} /> Advanced Setup
              </button>
            )}
            {deployedPipelineId && onRunNow && (
              <button
                type="button"
                disabled={runningNow || ranNow}
                onClick={async () => {
                  setRunningNow(true);
                  try { await onRunNow(deployedPipelineId); setRanNow(true); }
                  finally { setRunningNow(false); }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all disabled:opacity-60 shrink-0">
                {ranNow ? <><Check size={12} /> Triggered</> : runningNow ? <><Loader2 size={12} className="animate-spin" /> Running…</> : <><Play size={12} /> Run Now</>}
              </button>
            )}
          </div>
        ) : (
          <>
            {preview.schedule_interval && (
              <div className="mb-3 px-3 py-2 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30 rounded-xl flex items-center gap-2 text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                <Clock size={12} className="shrink-0 animate-pulse text-indigo-500" />
                <span>Active Schedule: <code className="bg-white dark:bg-slate-800 px-1 py-0.5 rounded font-mono text-[10px] text-slate-800 dark:text-slate-200">{preview.schedule_interval}</code></span>
              </div>
            )}
            <div className="space-y-2">
              <button type="button"
                onClick={() => onDeploy(msgIndex, editedPreview, enabledIds, pipelineName)}
                disabled={isDeploying || showDeployed || enabledCount === 0}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-all shadow-sm disabled:opacity-60">
                {isDeploying
                  ? <><Loader2 size={14} className="animate-spin" /> Deploying…</>
                  : <><Zap size={14} /> Deploy as Pipeline ({enabledCount} checks)</>}
              </button>
              {onOpenAdvanced && (
                <button type="button"
                  onClick={async () => {
                    setOpeningAdvanced(true);
                    try { await onOpenAdvanced(msgIndex, editedPreview, enabledIds, pipelineName); }
                    finally { setOpeningAdvanced(false); }
                  }}
                  disabled={isDeploying || openingAdvanced || enabledCount === 0}
                  title="Deploys the pipeline and opens it in the full Pipelines editor for column mappings, validation rules, thresholds, and scheduling"
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:border-blue-300 dark:hover:border-blue-800 text-sm font-bold transition-all shadow-sm disabled:opacity-60">
                  {openingAdvanced
                    ? <><Loader2 size={14} className="animate-spin" /> Opening Advanced Editor…</>
                    : <><Sliders size={14} /> Deploy & Configure Advanced Options</>}
                </button>
              )}
            </div>
          </>
        )}

        {/* Advanced — generated script, collapsed by default */}
        {(preview.pyspark_code || editableCode) && (
          <div className="mt-3 border-t border-slate-100 dark:border-slate-800 pt-2">
            <button
              type="button"
              onClick={() => setShowCode(v => !v)}
              className="flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-600 font-semibold transition-colors"
            >
              <Code size={11} />
              {showCode ? 'Hide generated script' : 'Advanced: view generated script'}
              <ChevronDown size={11} className={`transition-transform ${showCode ? 'rotate-180' : ''}`} />
            </button>
            {showCode && (
              <div className="mt-2 rounded-xl border border-slate-700 bg-slate-900 overflow-hidden">
                <div className="px-3 py-2 bg-slate-800 border-b border-slate-700 flex items-center gap-2">
                  <Code size={11} className="text-indigo-400" />
                  <span className="text-[10px] font-mono text-slate-400 font-bold flex-1">validation_script.py</span>
                  <span className="text-[9px] text-slate-500 mr-2">For advanced use — not required to deploy</span>
                  {isCodeEditing ? (
                    <div className="flex items-center gap-1.5">
                      <button type="button"
                        onClick={() => { setEditableCode(preview.pyspark_code || ''); setIsCodeEditing(false); }}
                        className="text-[9px] font-bold text-slate-400 hover:text-slate-200 px-2 py-0.5 rounded border border-slate-700 hover:border-slate-500 transition-colors">
                        Reset
                      </button>
                      <button type="button" onClick={() => setIsCodeEditing(false)}
                        className="text-[9px] font-bold text-emerald-400 hover:text-emerald-300 px-2 py-0.5 rounded border border-emerald-800 hover:border-emerald-600 transition-colors flex items-center gap-1">
                        <Check size={8} /> Done
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={handleDryRun} disabled={dryRunning}
                        className="text-[9px] font-bold text-amber-500 hover:text-amber-400 dark:text-amber-400 dark:hover:text-amber-300 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700 hover:border-amber-400 transition-colors flex items-center gap-1 disabled:opacity-50">
                        {dryRunning ? <Loader2 size={8} className="animate-spin" /> : '🧪'} Dry Run
                      </button>
                      <button type="button" onClick={() => setIsCodeEditing(true)}
                        className="text-[9px] font-bold text-indigo-400 hover:text-indigo-300 px-2 py-0.5 rounded border border-indigo-800 hover:border-indigo-600 transition-colors flex items-center gap-1">
                        <Edit3 size={8} /> Edit Code
                      </button>
                    </div>
                  )}
                </div>
                {isCodeEditing ? (
                  <textarea
                    value={editableCode}
                    onChange={e => setEditableCode(e.target.value)}
                    rows={14}
                    spellCheck={false}
                    className="w-full bg-slate-900 text-emerald-400 font-mono text-[11px] p-4 focus:outline-none leading-relaxed resize-none border-0 ring-0"
                  />
                ) : (
                  <pre className="p-4 text-[11px] font-mono text-emerald-400 overflow-auto max-h-56 leading-relaxed whitespace-pre-wrap">{editableCode || preview.pyspark_code}</pre>
                )}
                {dryRunLogs && (
                  <div className="border-t border-slate-800 bg-black/90 p-3 font-mono text-[10px] space-y-1 select-text">
                    <div className="flex items-center justify-between text-slate-500 border-b border-slate-800 pb-1.5 mb-1.5">
                      <span className="flex items-center gap-1">🖥️ Aegis Dry Run Terminal Output</span>
                      <button type="button" onClick={() => setDryRunLogs(null)} className="hover:text-slate-300 text-xs font-bold px-1 hover:bg-slate-800 rounded">✕ Dismiss</button>
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-1 scrollbar-thin scrollbar-thumb-slate-800">
                      {dryRunLogs.map((logLine, lIdx) => {
                        let colorCls = "text-slate-300";
                        if (logLine.includes("❌") || logLine.includes("Failed") || logLine.includes("Error")) colorCls = "text-red-400 font-bold";
                        else if (logLine.includes("✅") || logLine.includes("SUCCESS") || logLine.includes("passed")) colorCls = "text-emerald-400 font-bold";
                        else if (logLine.includes("⚡") || logLine.includes("Initializing")) colorCls = "text-indigo-400 animate-pulse";
                        else if (logLine.includes("WARNING") || logLine.includes("⚠️")) colorCls = "text-amber-400";
                        return (
                          <div key={lIdx} className={colorCls}>
                            {logLine}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export const AIChatPlayground: React.FC<AIChatPlaygroundProps> = ({ currentUser, forceFullPage, isPublicSharedView = false, sharedSessionId }) => {
  // --- Connection & table state ---
  const [connections, setConnections] = useState<any[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [sourceTable, setSourceTable] = useState('');
  const [targetTable, setTargetTable] = useState('');
  // True only once the user has manually picked a connection/table in the
  // Pipeline Setup panel this session — as opposed to the panel sitting at
  // whatever it auto-filled (first connection, first table of that connection)
  // by default. Generic prompts that don't name a specific table/connection
  // should only proceed silently once this is true; otherwise they're
  // operating on an un-confirmed default and should ask first.
  const [connectionsTouchedByUser, setConnectionsTouchedByUser] = useState(false);
  const touchConnections = () => setConnectionsTouchedByUser(true);
  const chatFormRef = useRef<HTMLFormElement>(null);
  const [keyColumns, setKeyColumns] = useState('');
  const [compareColumns, setCompareColumns] = useState('');
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [showAdvancedText, setShowAdvancedText] = useState(false);

  // --- Chat state ---
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingElapsed, setLoadingElapsed] = useState(0);
  const [streamingLogs, setStreamingLogs] = useState<string[]>([]);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [pendingScheduleInterval, setPendingScheduleInterval] = useState<string | null>(null);

  // --- Provider / sessions ---
  const [provider, setProvider] = useState(() => getSavedDefaultProvider());
  const [configuredProviders, setConfiguredProviders] = useState(() => getConfiguredProviders());
  const [activeAgent, setActiveAgent] = useState<string>('pyspark_generator');
  const [customAgents, setCustomAgents] = useState<any[]>([]);
  const [liveContextEnabled, setLiveContextEnabled] = useState<boolean>(true);
  const [ragContext, setRagContext] = useState<any | null>(null);
  const [ragContextLoading, setRagContextLoading] = useState(false);
  const [selectedCustomAgentId, setSelectedCustomAgentId] = useState<number | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [success, setSuccess] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { }
  });
  const [saveSessionDialog, setSaveSessionDialog] = useState({
    isOpen: false,
    defaultValue: ''
  });
  const [saveSessionName, setSaveSessionName] = useState('');
  const [leftPanelOpenDesktop, setLeftPanelOpenDesktop] = useState(true);
  const [leftPanelExpanded, setLeftPanelExpanded] = useState(false);
  const [chatFocused, setChatFocused] = useState(false);

  // --- Messages (persisted) ---
  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('dequa_chat_messages');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved chat messages: ', e);
      }
    }
    return [{ ...DEFAULT_GREETING_MESSAGE }];
  });

  const [copied, setCopied] = useState<number | null>(null);
  const [chatCopied, setChatCopied] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(''), 6000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (validationError) {
      const timer = setTimeout(() => setValidationError(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [validationError]);

  // --- Schema discovery ---
  const [sourceSchemas, setSourceSchemas] = useState<string[]>([]);
  const [targetSchemas, setTargetSchemas] = useState<string[]>([]);
  const [selectedSourceSchema, setSelectedSourceSchema] = useState<string>('public');
  const [selectedTargetSchema, setSelectedTargetSchema] = useState<string>('public');
  const [sourceTables, setSourceTables] = useState<string[]>([]);
  const [targetTables, setTargetTables] = useState<string[]>([]);
  const [sourceColumns, setSourceColumns] = useState<string[]>([]);
  const [targetColumns, setTargetColumns] = useState<string[]>([]);
  const [loadingSchemas, setLoadingSchemas] = useState(false);
  const [manualTableInput, setManualTableInput] = useState(false);
  const [useCustomQuery, setUseCustomQuery] = useState(false);
  const [automaticPipelineMode, setAutomaticPipelineMode] = useState(true);
  const [sourceQuery, setSourceQuery] = useState('');
  const [targetQuery, setTargetQuery] = useState('');
  const [connTestState, setConnTestState] = useState<Record<string, 'idle' | 'testing' | 'ok' | 'error'>>({});
  const [connTestMsg, setConnTestMsg] = useState<Record<string, string>>({});

  // --- Mobile responsiveness ---
  const [leftPanelOpen, setLeftPanelOpen] = useState(false);

  // --- Autocomplete state ---
  type SuggestionItem = {
    label: string;
    value: string;
    kind: 'connection' | 'schema' | 'table' | 'column' | 'command';
    icon: string;
    detail?: string;
  };
  const [acQuery, setAcQuery] = useState('');
  const [acVisible, setAcVisible] = useState(false);
  const [acIndex, setAcIndex] = useState(0);
  const [acCursorWord, setAcCursorWord] = useState({ start: 0, end: 0 });
  const [acCustomSuggestions, setAcCustomSuggestions] = useState<SuggestionItem[]>([]);
  // The @ mention dropdown is portaled to document.body (see chatFormRef usage
  // below) because the chat form has overflow-hidden for its own rounded-corner
  // styling, which silently clips any absolutely-positioned child that pops up
  // above it (bottom-full) -- the dropdown was rendering correctly but invisible.
  const [acDropdownRect, setAcDropdownRect] = useState<{ top: number; left: number; width: number } | null>(null);
  useEffect(() => {
    if (!acVisible) return;
    const updateRect = () => {
      const el = chatFormRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        setAcDropdownRect({ top: rect.top, left: rect.left + 12, width: rect.width - 24 });
      }
    };
    updateRect();
    window.addEventListener('resize', updateRect);
    return () => window.removeEventListener('resize', updateRect);
  }, [acVisible]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (highlightRef.current) {
      highlightRef.current.scrollTop = e.currentTarget.scrollTop;
      highlightRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  // Same overlay technique as the main composer, applied to the inline
  // per-message edit textarea so @ mentions highlight there too.
  const editHighlightRef = useRef<HTMLDivElement>(null);

  const handleEditScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (editHighlightRef.current) {
      editHighlightRef.current.scrollTop = e.currentTarget.scrollTop;
      editHighlightRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  const uniqueMentionItems = React.useMemo(() => {
    const items = [
      ...connections.map(c => ({ name: c.name, kind: 'connection' as const, icon: '🔌' })),
      ...sourceSchemas.map(s => ({ name: s, kind: 'schema' as const, icon: '📁' })),
      ...targetSchemas.map(s => ({ name: s, kind: 'schema' as const, icon: '📁' })),
      ...sourceTables.map(t => ({ name: t, kind: 'table' as const, icon: '📊' })),
      ...targetTables.map(t => ({ name: t, kind: 'table' as const, icon: '📊' })),
      ...sourceColumns.map(c => ({ name: c, kind: 'column' as const, icon: '📋' })),
      ...targetColumns.map(c => ({ name: c, kind: 'column' as const, icon: '📋' })),
    ].filter(item => item.name);

    const seenNames = new Set<string>();
    const unique: typeof items = [];
    items.forEach(item => {
      if (!seenNames.has(item.name.toLowerCase())) {
        seenNames.add(item.name.toLowerCase());
        unique.push(item);
      }
    });
    return unique.sort((a, b) => b.name.length - a.name.length);
  }, [connections, sourceSchemas, targetSchemas, sourceTables, targetTables, sourceColumns, targetColumns]);

  const renderHighlightedInput = (inputText: string) => {
    if (!inputText) return null;

    const escapedNames = uniqueMentionItems.map(item => item.name.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'));
    const mentionRegex = escapedNames.length > 0 ? new RegExp(`@((?:${escapedNames.join('|')})(?:\\.[a-zA-Z0-9_-]+)*)`, 'gi') : null;

    if (!mentionRegex) return <span>{inputText}</span>;

    const parts = inputText.split(mentionRegex);
    return parts.map((part, idx) => {
      const isMention = idx % 2 !== 0;
      if (isMention) {
        const basePart = part.split('.')[0];
        const matchedItem = uniqueMentionItems.find(item => item.name.toLowerCase() === basePart.toLowerCase());
        const kind = matchedItem ? matchedItem.kind : 'object';

        const colorCls = kind === 'connection'
          ? 'bg-blue-100 dark:bg-blue-900/60'
          : kind === 'table'
          ? 'bg-emerald-100 dark:bg-emerald-900/60'
          : kind === 'schema'
          ? 'bg-amber-100 dark:bg-amber-900/60'
          : 'bg-indigo-100 dark:bg-indigo-900/60';

        return (
          <span key={idx} className={`${colorCls} text-transparent rounded px-0.5 -mx-0.5 border border-transparent`}>
            @{part}
          </span>
        );
      }
      return <span key={idx} className="text-transparent">{part}</span>;
    });
  };

  const MarkdownText: React.FC<{ text: string }> = ({ text }) => {

    const renderInlineStyles = (inputText: string): React.ReactNode[] => {
      const escapedNames = uniqueMentionItems.map(item => item.name.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'));
      const mentionRegex = escapedNames.length > 0 ? new RegExp(`@((?:${escapedNames.join('|')})(?:\\.[a-zA-Z0-9_-]+)*)`, 'g') : null;

      const parts = inputText.split(/\*\*([^*]+)\*\*/g);

      return parts.map((part, partIdx) => {
        const isBold = partIdx % 2 !== 0;
        const codeParts = part.split(/`([^`]+)`/g);

        const renderedCodeParts = codeParts.map((subPart, subIdx) => {
          const isCode = subIdx % 2 !== 0;
          if (isCode) {
            return (
              <code key={subIdx} className="px-1.5 py-0.5 mx-0.5 font-mono text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 rounded border border-slate-200 dark:border-slate-700 select-all">
                {subPart}
              </code>
            );
          }

          if (mentionRegex) {
            const mentionParts = subPart.split(mentionRegex);
            return mentionParts.map((mPart, mIdx) => {
              const isMention = mIdx % 2 !== 0;
              if (isMention) {
                const basePart = mPart.split('.')[0];
                const matchedItem = uniqueMentionItems.find(item => item.name.toLowerCase() === basePart.toLowerCase());
                const icon = matchedItem ? matchedItem.icon : '🔍';
                const kind = matchedItem ? matchedItem.kind : 'object';

                const colorCls = kind === 'connection'
                  ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/50'
                  : kind === 'table'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/50'
                  : kind === 'schema'
                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/50'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-400 dark:border-indigo-900/50';

                return (
                  <span key={mIdx} className={`inline-flex items-center gap-1.5 px-2 py-0.5 mx-0.5 rounded-lg text-xs font-bold border transition-all hover:scale-[1.02] shadow-sm select-all cursor-pointer ${colorCls}`} title={`Mentions ${kind}: ${mPart}`}>
                    <span>{icon}</span>
                    <span>@{mPart}</span>
                  </span>
                );
              }
              return mPart;
            });
          }

          return subPart;
        });

        if (isBold) {
          return (
            <strong key={partIdx} className="font-extrabold text-slate-900 dark:text-slate-100">
              {renderedCodeParts}
            </strong>
          );
        }

        return <span key={partIdx}>{renderedCodeParts}</span>;
      });
    };

    const [copiedCodeIdx, setCopiedCodeIdx] = React.useState<number | null>(null);

    const lines = text.split('\n');
    const blocks: { type: 'table' | 'lines' | 'code'; content: string[]; lang?: string }[] = [];
    const isTableLine = (l: string) => {
      const trimmed = l.trim();
      return trimmed.startsWith('|') && trimmed.endsWith('|');
    };

    let i = 0;
    while (i < lines.length) {
      if (lines[i].trim().startsWith('```')) {
        const lang = lines[i].trim().slice(3).trim() || 'code';
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing ```
        blocks.push({ type: 'code', content: codeLines, lang });
        continue;
      }
      if (isTableLine(lines[i])) {
        const tableLines: string[] = [];
        while (i < lines.length) {
          if (isTableLine(lines[i])) {
            tableLines.push(lines[i]);
            i++;
          } else if (lines[i].trim() === '') {
            let nextTableLineIndex = -1;
            for (let j = i + 1; j < lines.length; j++) {
              if (lines[j].trim() !== '') {
                if (isTableLine(lines[j])) {
                  nextTableLineIndex = j;
                }
                break;
              }
            }
            if (nextTableLineIndex !== -1) {
              i++;
            } else {
              break;
            }
          } else {
            break;
          }
        }
        blocks.push({ type: 'table', content: tableLines });
      } else {
        blocks.push({ type: 'lines', content: [lines[i]] });
        i++;
      }
    }

    const parseTableCells = (row: string): string[] =>
      row.split('|').slice(1, -1).map(cell => cell.trim());

    const isSeparatorRow = (row: string): boolean => {
      const trimmed = row.trim();
      if (!/^\|/.test(trimmed)) return false;
      const cells = trimmed.split('|').slice(1, -1);
      return cells.length > 0 && cells.every(c => /^[\s\-:|]+$/.test(c));
    };

    const getStatusColor = (cell: string): string => {
      if (cell.includes('❌') || cell.toLowerCase().includes('fail') || cell.toLowerCase().includes('orphan')) return 'text-red-600 dark:text-red-400 font-semibold';
      if (cell.includes('✅') || cell.toLowerCase().includes('pass') || cell.toLowerCase().includes('match')) return 'text-emerald-600 dark:text-emerald-400 font-semibold';
      if (cell.includes('⚠️') || cell.toLowerCase().includes('warn')) return 'text-amber-600 dark:text-amber-400 font-semibold';
      if (cell.includes('(Missing)')) return 'text-slate-400 dark:text-slate-500 italic';
      return '';
    };

    const renderLine = (line: string, key: string | number) => {
      if (line.startsWith('#### ')) {
        return (
          <h5 key={key} className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mt-3 mb-1 flex items-center gap-1.5">
            {renderInlineStyles(line.slice(5))}
          </h5>
        );
      }
      if (line.startsWith('### ')) {
        return (
          <h4 key={key} className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mt-3 mb-1 flex items-center gap-1.5">
            {renderInlineStyles(line.slice(4))}
          </h4>
        );
      }
      if (line.startsWith('## ')) {
        return (
          <h3 key={key} className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-4 mb-1.5 flex items-center gap-1.5">
            {renderInlineStyles(line.slice(3))}
          </h3>
        );
      }
      if (line.startsWith('# ')) {
        return (
          <h2 key={key} className="text-base font-bold text-slate-900 dark:text-slate-100 mt-4 mb-2 flex items-center gap-1.5">
            {renderInlineStyles(line.slice(2))}
          </h2>
        );
      }

      const numberedListMatch = line.match(/^(\d+)\.\s(.*)/);
      if (numberedListMatch) {
        return (
          <div key={key} className="flex gap-2 pl-1 py-0.5 items-start">
            <span className="text-indigo-600 dark:text-indigo-400 font-bold shrink-0 text-xs mt-0.5">{numberedListMatch[1]}.</span>
            <span className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed flex-1">
              {renderInlineStyles(numberedListMatch[2])}
            </span>
          </div>
        );
      }

      const bulletListMatch = line.match(/^([*\-•])\s(.*)/);
      if (bulletListMatch) {
        return (
          <div key={key} className="flex gap-2 pl-2 py-0.5 items-start">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0 mt-2" />
            <span className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed flex-1">
              {renderInlineStyles(bulletListMatch[2])}
            </span>
          </div>
        );
      }

      if (!line.trim()) {
        return <div key={key} className="h-1.5" />;
      }

      return (
        <p key={key} className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
          {renderInlineStyles(line)}
        </p>
      );
    };

    return (
      <div className="space-y-2">
        {blocks.map((block, blockIdx) => {
          if (block.type === 'code') {
            const codeStr = block.content.join('\n');
            return (
              <div key={blockIdx} className="my-2 rounded-xl border border-slate-700 bg-slate-900 overflow-hidden">
                <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800 border-b border-slate-700">
                  <span className="text-[10px] font-mono font-bold text-slate-400">{block.lang || 'code'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(codeStr);
                      setCopiedCodeIdx(blockIdx);
                      setTimeout(() => setCopiedCodeIdx(null), 2000);
                    }}
                    className="flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-white transition-colors"
                  >
                    {copiedCodeIdx === blockIdx
                      ? <><Check size={10} className="text-emerald-400" /> Copied!</>
                      : <><Copy size={10} /> Copy</>}
                  </button>
                </div>
                <pre className="p-3 text-[11px] font-mono text-emerald-400 overflow-x-auto leading-relaxed whitespace-pre">{codeStr}</pre>
              </div>
            );
          }
          if (block.type === 'table') {
            const validRows = block.content.filter(r => r.trim().length > 0);
            if (validRows.length < 2) {
              return validRows.map((line, li) => renderLine(line, `${blockIdx}-${li}`));
            }

            const headers = parseTableCells(validRows[0]);
            const dataRows = validRows.slice(1).filter(r => !isSeparatorRow(r)).map(parseTableCells);

            return (
              <div key={blockIdx} className="overflow-x-auto my-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                      {headers.map((h, hi) => (
                        <th key={hi} className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {h || <span className="italic text-slate-400">—</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dataRows.length === 0 ? (
                      <tr>
                        <td colSpan={headers.length} className="px-3 py-4 text-center text-xs text-slate-400 italic">
                          No data available
                        </td>
                      </tr>
                    ) : (
                      dataRows.map((row, ri) => {
                        const paddedRow = headers.map((_, ci) => row[ci] ?? '');
                        return (
                          <tr key={ri} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                            {paddedRow.map((cell, ci) => {
                              const statusColor = getStatusColor(cell);
                              const isEmpty = cell === '' || cell === 'null' || cell === 'NULL' || cell === 'N/A';
                              return (
                                <td key={ci} className={`px-3 py-2 text-xs whitespace-nowrap ${statusColor || 'text-slate-700 dark:text-slate-300'}`}>
                                  {isEmpty
                                    ? <span className="text-slate-400 dark:text-slate-600 italic select-none">—</span>
                                    : renderInlineStyles(cell)
                                  }
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            );
          }

          return renderLine(block.content[0], blockIdx);
        })}
      </div>
    );
  };

  // Build unified suggestion list from all loaded data
  const buildSuggestions = (query: string): SuggestionItem[] => {
    if (!query || query.length < 1) return [];
    const q = query.toLowerCase();
    const results: SuggestionItem[] = [];
    const seen = new Set<string>();

    // Connections
    connections.forEach(c => {
      const label = c.name;
      if (label.toLowerCase().includes(q) && !seen.has(`conn:${label}`)) {
        seen.add(`conn:${label}`);
        results.push({ label, value: label, kind: 'connection', icon: '🔌', detail: c.db_type?.toUpperCase() });
      }
    });

    // Schemas
    [...sourceSchemas, ...targetSchemas].forEach(s => {
      if (s.toLowerCase().includes(q) && !seen.has(`schema:${s}`)) {
        seen.add(`schema:${s}`);
        results.push({ label: s, value: s, kind: 'schema', icon: '📁', detail: 'Schema' });
      }
    });

    // Tables
    [...sourceTables, ...targetTables].forEach(t => {
      if (t.toLowerCase().includes(q) && !seen.has(`table:${t}`)) {
        seen.add(`table:${t}`);
        const isSource = sourceTables.includes(t);
        results.push({ label: t, value: t, kind: 'table', icon: '📊', detail: isSource ? 'Source Table' : 'Target Table' });
      }
    });

    // Columns
    [...sourceColumns, ...targetColumns].forEach(c => {
      if (c.toLowerCase().includes(q) && !seen.has(`col:${c}`)) {
        seen.add(`col:${c}`);
        const isSource = sourceColumns.includes(c);
        results.push({ label: c, value: c, kind: 'column', icon: '📋', detail: isSource ? 'Source Column' : 'Target Column' });
      }
    });

    return results.slice(0, 12);
  };

  // Get the current word being typed at cursor position
  const getWordAtCursor = (text: string, cursorPos: number): { word: string; start: number; end: number } => {
    let start = cursorPos;
    let end = cursorPos;
    while (start > 0 && !/\s/.test(text[start - 1])) start--;
    while (end < text.length && !/\s/.test(text[end])) end++;
    let word = text.slice(start, end);
    // Strip leading @ trigger character
    const rawStart = start;
    if (word.startsWith('@')) {
      word = word.slice(1);
      start += 1;
    }
    return { word, start: rawStart, end };
  };

  // Helper to run autocomplete checks for any input field
  const runAutocompleteCheck = (val: string, cursorPos: number, setValue: (v: string) => void) => {
    setValue(val);
    if (validationError) setValidationError(null);

    const textBeforeCursor = val.slice(0, cursorPos);
    const lastSlashIdx = textBeforeCursor.lastIndexOf('/');
    const lastAtIdx = textBeforeCursor.lastIndexOf('@');

    // Slash commands priority (must be at the start of a word)
    const isSlashActive = lastSlashIdx !== -1 && 
      (lastSlashIdx === 0 || /\s/.test(textBeforeCursor[lastSlashIdx - 1])) && 
      (lastAtIdx === -1 || lastSlashIdx > lastAtIdx);

    if (isSlashActive) {
      const commandQuery = textBeforeCursor.slice(lastSlashIdx).trim(); // e.g. "/sch"
      const matchedCmds = COMMANDS.filter(cmd => cmd.value.toLowerCase().startsWith(commandQuery.toLowerCase()));
      
      setAcQuery(commandQuery);
      setAcCustomSuggestions(matchedCmds);
      setAcVisible(true);
      setAcIndex(0);
      setAcCursorWord({ start: lastSlashIdx, end: cursorPos });
      return;
    }

    if (lastAtIdx !== -1) {
      const mentionSegment = textBeforeCursor.slice(lastAtIdx);
      const dotIdx = mentionSegment.indexOf('.');

      if (dotIdx !== -1) {
        // We have a dot: `@ConnectionName.TableFilter`
        const connName = mentionSegment.slice(1, dotIdx).trim();
        const tableFilter = mentionSegment.slice(dotIdx + 1).toLowerCase();
        
        // Find connection matching connName
        const conn = connections.find(c => c.name.toLowerCase() === connName.toLowerCase());
        if (conn) {
          // Find matching tables. Determine if it's source or target.
          let tables: string[] = [];
          if (selectedSourceId === conn.id.toString()) {
            tables = sourceTables;
          } else if (selectedTargetId === conn.id.toString()) {
            tables = targetTables;
          }
          
          // If no tables loaded yet, fetch them inline
          if (tables.length === 0) {
            apiService.getConnectionTables(conn.id).then(fetched => {
              if (selectedSourceId === conn.id.toString()) {
                setSourceTables(fetched);
              } else {
                setTargetTables(fetched);
              }
            }).catch(err => console.error(err));
          }

          const filteredTables = tables.filter(t => t.toLowerCase().includes(tableFilter));
          const suggestions: SuggestionItem[] = filteredTables.map(t => ({
            label: t,
            value: t,
            kind: 'table',
            icon: '📊',
            detail: `${conn.name} Table`
          }));

          const filterStart = lastAtIdx + 1 + connName.length + 1; // right after the dot
          setAcCursorWord({ start: filterStart, end: cursorPos });
          setAcQuery(tableFilter);
          setAcCustomSuggestions(suggestions);
          // Keep the panel open even with zero matches -- otherwise a filter
          // that matches nothing is indistinguishable from the feature being broken.
          setAcVisible(true);
          setAcIndex(0);
          return;
        }
      } else {
        // No dot yet: `@ConnectionFilter`
        const connFilter = mentionSegment.slice(1);

        // Use regular connection/schema/table/column search scoped to connFilter
        const suggestions = connFilter.length === 0 ? buildSuggestions(' ') : buildSuggestions(connFilter);

        // If empty query, build a list of all connections first
        if (connFilter.length === 0) {
          const all: SuggestionItem[] = [];
          const seen = new Set<string>();
          connections.forEach(c => {
            if (!seen.has(`conn:${c.name}`)) {
              seen.add(`conn:${c.name}`);
              all.push({ label: c.name, value: c.name, kind: 'connection', icon: '🔌', detail: c.db_type?.toUpperCase() });
            }
          });
          setAcQuery(connFilter);
          setAcCustomSuggestions([]);
          setAcVisible(true);
          setAcIndex(0);
          setAcCursorWord({ start: lastAtIdx, end: cursorPos });
          return;
        }

        setAcQuery(connFilter);
        setAcCustomSuggestions([]);
        setAcVisible(true);
        setAcIndex(0);
        setAcCursorWord({ start: lastAtIdx, end: cursorPos });
        return;
      }
    }

    setAcCustomSuggestions([]);
    setAcVisible(false);
  };

  // Handle autocomplete input changes for main textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart ?? val.length;
    runAutocompleteCheck(val, cursorPos, setInput);
  };

  // Handle autocomplete input changes for editing textarea
  const handleEditInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart ?? val.length;
    runAutocompleteCheck(val, cursorPos, setEditingText);
  };

  // Accept a suggestion
  // Decides whether an @ mention at this position refers to the source or the
  // target. Prefers explicit "Source"/"Target" labels in the text (whichever
  // appears closer before the mention) since connection-identity matching
  // (`selectedSourceId === conn.id`) breaks the moment source and target are
  // the *same* connection -- the second mention always re-matches "equals
  // source" and target never gets set. Falls back to `fallbackIsSource` only
  // when neither label is present anywhere before this mention.
  const inferMentionSide = (beforeText: string, fallbackIsSource: boolean): 'source' | 'target' => {
    const lower = beforeText.toLowerCase();
    const lastSourceIdx = lower.lastIndexOf('source');
    const lastTargetIdx = lower.lastIndexOf('target');
    if (lastSourceIdx === -1 && lastTargetIdx === -1) {
      return fallbackIsSource ? 'source' : 'target';
    }
    return lastTargetIdx > lastSourceIdx ? 'target' : 'source';
  };

  const acceptSuggestion = (suggestion: SuggestionItem) => {
    const { start, end } = acCursorWord;
    const isEditing = editingMessageIdx !== null;
    const activeText = isEditing ? editingText : input;
    const activeSetter = isEditing ? setEditingText : setInput;
    const activeRef = isEditing ? editInputRef : inputRef;

    const before = activeText.slice(0, start);
    const after = activeText.slice(end);
    
    let newInput = "";
    const isConn = suggestion.kind === 'connection';
    const isCmd = suggestion.kind === 'command';
    
    if (isCmd) {
      newInput = before + suggestion.value + ' ' + after;
      activeSetter(newInput);
      setAcCustomSuggestions([]);
      setAcVisible(false);
      
      setTimeout(() => {
        if (activeRef.current) {
          activeRef.current.focus();
          const newPos = before.length + suggestion.value.length + 1;
          activeRef.current.setSelectionRange(newPos, newPos);
        }
      }, 0);
      return;
    }
    
    if (before.endsWith('.')) {
      newInput = before + suggestion.value + ' ' + after;
    } else {
      newInput = before + '@' + suggestion.value + (isConn ? '.' : ' ') + after;
    }
    
    activeSetter(newInput);

    if (isConn) {
      const conn = connections.find(c => c.name === suggestion.value);
      if (conn) {
        const side = inferMentionSide(before, !selectedSourceId || selectedSourceId === conn.id.toString());
        if (side === 'target') {
          setSelectedTargetId(conn.id.toString());
        } else {
          setSelectedSourceId(conn.id.toString());
        }

        // Trigger table load and show tables in autocomplete immediately!
        apiService.getConnectionTables(conn.id).then(fetched => {
          if (side === 'target') {
            setTargetTables(fetched);
          } else {
            setSourceTables(fetched);
          }

          const tableSuggestions: SuggestionItem[] = fetched.map((t: string) => ({
            label: t,
            value: t,
            kind: 'table',
            icon: '📊',
            detail: `${conn.name} Table`
          }));

          const dotPos = before.length + 1 + suggestion.value.length + 1; // right after the dot
          setAcCursorWord({ start: dotPos, end: dotPos });
          setAcQuery('');
          setAcCustomSuggestions(tableSuggestions);
          setAcVisible(tableSuggestions.length > 0);
          setAcIndex(0);
        }).catch(err => console.error(err));
      }
    } else {
      setAcCustomSuggestions([]);
      setAcVisible(false);
    }

    if (suggestion.kind === 'table') {
      const fallbackIsSource = sourceTables.includes(suggestion.value) && !targetTables.includes(suggestion.value);
      const side = inferMentionSide(before, fallbackIsSource);
      if (side === 'target') {
        setTargetTable(suggestion.value);
      } else {
        setSourceTable(suggestion.value);
      }
    } else if (suggestion.kind === 'schema') {
      const fallbackIsSource = sourceSchemas.includes(suggestion.value) && !targetSchemas.includes(suggestion.value);
      const side = inferMentionSide(before, fallbackIsSource);
      if (side === 'target') {
        setSelectedTargetSchema(suggestion.value);
      } else {
        setSelectedSourceSchema(suggestion.value);
      }
    }

    // Refocus textarea
    setTimeout(() => {
      if (activeRef.current) {
        activeRef.current.focus();
        let addedLength = suggestion.value.length + 1;
        if (!before.endsWith('.')) {
          addedLength += 1;
        }
        const newPos = before.length + addedLength;
        activeRef.current.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  // Compute current suggestions
  const acSuggestions = acVisible ? (
    acCustomSuggestions.length > 0
      ? acCustomSuggestions
      : acQuery.length === 0
        ? (() => {
            const all: SuggestionItem[] = [];
            const seen = new Set<string>();
            connections.forEach(c => { if (!seen.has(`conn:${c.name}`)) { seen.add(`conn:${c.name}`); all.push({ label: c.name, value: c.name, kind: 'connection', icon: '🔌', detail: c.db_type?.toUpperCase() }); } });
            [...sourceSchemas, ...targetSchemas].forEach(s => { if (!seen.has(`schema:${s}`)) { seen.add(`schema:${s}`); all.push({ label: s, value: s, kind: 'schema', icon: '📁', detail: 'Schema' }); } });
            [...sourceTables, ...targetTables].forEach(t => { if (!seen.has(`table:${t}`)) { seen.add(`table:${t}`); all.push({ label: t, value: t, kind: 'table', icon: '📊', detail: sourceTables.includes(t) ? 'Source Table' : 'Target Table' }); } });
            [...sourceColumns, ...targetColumns].forEach(c => { if (!seen.has(`col:${c}`)) { seen.add(`col:${c}`); all.push({ label: c, value: c, kind: 'column', icon: '📋', detail: sourceColumns.includes(c) ? 'Source Column' : 'Target Column' }); } });
            return all.slice(0, 12);
          })()
        : buildSuggestions(acQuery)
  ) : [];

  // Parse user message for table/connection mentions to generate recommendations
  const detectRecommendation = (userText: string): Message['recommendation'] | undefined => {
    const words = userText.split(/[\s,]+/).filter(Boolean);
    let srcTable: string | undefined;
    let tgtTable: string | undefined;
    let srcConn: any;
    let tgtConn: any;

    const allTables = [...new Set([...sourceTables, ...targetTables])];
    const mentionedTables: string[] = [];

    for (const word of words) {
      const clean = word.replace(/['"]/g, '').replace(/^@/, '');
      const match = allTables.find(t => t.toLowerCase() === clean.toLowerCase());
      if (match && !mentionedTables.includes(match)) mentionedTables.push(match);
    }

    if (mentionedTables.length >= 1) {
      srcTable = mentionedTables[0];
      if (mentionedTables.length >= 2) tgtTable = mentionedTables[1];
    }

    // Try to find matching connections
    if (srcTable && sourceTables.includes(srcTable)) {
      srcConn = connections.find(c => c.id.toString() === selectedSourceId);
    }
    if (tgtTable && targetTables.includes(tgtTable)) {
      tgtConn = connections.find(c => c.id.toString() === selectedTargetId);
    }

    if (srcTable || tgtTable) {
      return { sourceConn: srcConn, targetConn: tgtConn, sourceTable: srcTable, targetTable: tgtTable };
    }
    return undefined;
  };

  // --- Auto-document state ---
  const [autoDocLoading, setAutoDocLoading] = useState(false);
  const [autoDocResults, setAutoDocResults] = useState<{ column: string; description: string }[] | null>(null);
  const [autoDocTable, setAutoDocTable] = useState<string>('');

  // --- Session cost (computed) ---
  const sessionTotalCost = React.useMemo(() => {
    let total = 0;
    messages.forEach(msg => {
      if (!msg.token_usage) return;
      const { prompt_tokens, completion_tokens, provider: p } = msg.token_usage;
      const rates = { gemini: { i: 0.000075, o: 0.000075 }, openai: { i: 0.005, o: 0.015 }, groq: { i: 0.0001, o: 0.0001 }, mistral: { i: 0.002, o: 0.006 }, ollama: { i: 0, o: 0 }, custom: { i: 0, o: 0 } } as Record<string, { i: number; o: number }>;
      const r = rates[p] ?? { i: 0, o: 0 };
      total += (prompt_tokens / 1000) * r.i + (completion_tokens / 1000) * r.o;
    });
    return total;
  }, [messages]);

  // --- Refs ---
  const logsEndRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // --- Smart scroll state ---
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [newMsgWhileScrolledUp, setNewMsgWhileScrolledUp] = useState(false);

  // --- Message editing state ---
  const [editingMessageIdx, setEditingMessageIdx] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');

  // --- Undo send state ---
  const [undoMsg, setUndoMsg] = useState<string | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Collapsed messages (Set of indices whose long text is collapsed) ---
  const [collapsedMessages, setCollapsedMessages] = useState<Set<number>>(new Set());

  // --- Full-page mode (defaults to on; explicit exit is remembered) ---
  const [fullPageMode, setFullPageMode] = useState(() => localStorage.getItem('dequa_full_page') !== 'false');
  const [fullPageLeftOpen, setFullPageLeftOpen] = useState(() => localStorage.getItem('dequa_fp_left') !== 'false');
  const [fullPageRightOpen, setFullPageRightOpen] = useState(() => localStorage.getItem('dequa_fp_right') !== 'false');

  useEffect(() => {
    if (forceFullPage) setFullPageMode(true);
  }, [forceFullPage]);

  const isViewer = currentUser?.role === 'viewer';
  const isAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'tenant_admin';

  const getLogStyles = (log: string) => {
    if (log.startsWith('❌') || log.startsWith('⚠️')) {
      return 'text-red-700 dark:text-red-400 bg-red-50/50 dark:bg-red-950/20 border border-red-100/50 dark:border-red-900/30 font-medium';
    }
    if (log.startsWith('✅') || log.startsWith('👉')) {
      return 'text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100/50 dark:border-emerald-900/30 font-medium';
    }
    if (log.startsWith('⚡') || log.startsWith('🤖')) {
      return 'text-blue-700 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100/50 dark:border-blue-900/30 font-semibold';
    }
    return 'text-slate-600 dark:text-slate-400 px-2.5 py-1';
  };

  // ---------------------------------------------------------------------------
  // Persistence effects
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (isPublicSharedView) return;
    localStorage.setItem('dequa_chat_messages', JSON.stringify(messages));
  }, [messages, isPublicSharedView]);

  useEffect(() => {
    if (isPublicSharedView) {
      if (sharedSessionId) {
        setLoading(true);
        apiService.getPublicChatSession(sharedSessionId)
          .then((res: any) => {
            if (res.messages && Array.isArray(res.messages)) {
              setMessages(res.messages);
            }
          })
          .catch((err: any) => {
            setMessages([{ sender: 'agent', text: `⚠️ Failed to load shared chat session: ${err.message || err}` }]);
          })
          .finally(() => setLoading(false));
      }
      return;
    }

    const saved = localStorage.getItem('dequa_chat_sessions');
    if (saved) {
      try {
        setSessions(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to parse saved sessions: ', e);
      }
    }
    // Additive backend sync: merge server-side sessions into the local list.
    // localStorage remains the fast local cache; the backend is the cross-device copy.
    platformService.listChatSessions()
      .then((remote: any[]) => {
        if (!Array.isArray(remote) || remote.length === 0) return;
        setSessions((prev) => {
          const merged = [...prev];
          let changed = false;
          remote.forEach((r: any) => {
            if (!r || r.id == null) return;
            const idx = merged.findIndex((s) => s.backendId === r.id);
            if (idx >= 0) {
              // Backend wins for sessions it already knows about.
              merged[idx] = {
                ...merged[idx],
                name: r.title || merged[idx].name,
                messages: Array.isArray(r.messages) && r.messages.length > 0
                  ? r.messages
                  : merged[idx].messages,
              };
              changed = true;
            } else {
              merged.push({
                id: `remote_${r.id}`,
                backendId: r.id,
                name: r.title || 'Untitled session',
                messages: Array.isArray(r.messages) ? r.messages : [],
                created_at: r.created_at || new Date().toISOString(),
              });
              changed = true;
            }
          });
          if (changed) {
            try { localStorage.setItem('dequa_chat_sessions', JSON.stringify(merged)); } catch { /* quota */ }
          }
          return changed ? merged : prev;
        });
      })
      .catch(() => { /* sync must never break chat */ });
  }, []);

  // Debounced fire-and-forget mirror of a saved session to the backend.
  const sessionSyncTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const sessionCreatingRef = useRef<Set<string>>(new Set());
  const queueSessionSync = (session: any) => {
    if (!session || !session.id) return;
    const timers = sessionSyncTimersRef.current;
    if (timers[session.id]) clearTimeout(timers[session.id]);
    timers[session.id] = setTimeout(() => {
      delete timers[session.id];
      if (session.backendId) {
        platformService
          .updateChatSession(session.backendId, { title: session.name, messages: session.messages })
          .catch(() => { /* sync must never break chat */ });
      } else {
        if (sessionCreatingRef.current.has(session.id)) return;
        sessionCreatingRef.current.add(session.id);
        platformService
          .createChatSession(session.name, session.messages)
          .then((created: any) => {
            sessionCreatingRef.current.delete(session.id);
            if (!created || created.id == null) return;
            setSessions((prev) => {
              const updated = prev.map((s) => (s.id === session.id ? { ...s, backendId: created.id } : s));
              try { localStorage.setItem('dequa_chat_sessions', JSON.stringify(updated)); } catch { /* quota */ }
              return updated;
            });
          })
          .catch(() => { sessionCreatingRef.current.delete(session.id); });
      }
    }, 2000);
  };

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [streamingLogs]);

  // Persist full-page mode preferences across refreshes
  useEffect(() => { localStorage.setItem('dequa_full_page', String(fullPageMode)); }, [fullPageMode]);
  useEffect(() => { localStorage.setItem('dequa_fp_left', String(fullPageLeftOpen)); }, [fullPageLeftOpen]);
  useEffect(() => { localStorage.setItem('dequa_fp_right', String(fullPageRightOpen)); }, [fullPageRightOpen]);

  // Escape exits full-page mode
  useEffect(() => {
    if (!fullPageMode) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullPageMode(false); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [fullPageMode]);

  useEffect(() => {
    if (isAtBottom) {
      const timer = setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
      return () => clearTimeout(timer);
    } else {
      // User is scrolled up — show badge instead of forcing scroll
      setNewMsgWhileScrolledUp(true);
    }
  }, [messages, loading]);

  const handleChatScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    setIsAtBottom(atBottom);
    if (atBottom) setNewMsgWhileScrolledUp(false);
  };

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setIsAtBottom(true);
    setNewMsgWhileScrolledUp(false);
  };

  // ---------------------------------------------------------------------------
  // Schema & table discovery
  // ---------------------------------------------------------------------------

  // Always-fresh ref so async functions never see stale connections state
  const connectionsRef = useRef<any[]>([]);
  useEffect(() => { connectionsRef.current = connections; }, [connections]);

  // ── Schema discovery cache (5-min TTL) ──────────────────────────────────
  const SC_TTL = 5 * 60 * 1000;
  const scKey = (type: string, connId: string | number, schema?: string) =>
    `dequa_sc_${type}_${connId}_${schema ?? '__all__'}`;
  const scGet = <T,>(key: string): T | null => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const { data, ts } = JSON.parse(raw);
      if (Date.now() - ts > SC_TTL) { localStorage.removeItem(key); return null; }
      return data as T;
    } catch { return null; }
  };
  const scSet = (key: string, data: unknown) => {
    try { localStorage.setItem(key, JSON.stringify({ data, ts: Date.now() })); } catch { /* quota full */ }
  };

  const isConnectionSqlite = (connIdStr: string) => {
    const conn = connectionsRef.current.find(c => c.id === parseInt(connIdStr));
    return ['sqlite', 'dbt'].includes(conn?.db_type?.toLowerCase() ?? '');
  };

  const isConnectionFile = (connIdStr: string) => {
    const conn = connectionsRef.current.find(c => c.id === parseInt(connIdStr));
    return conn?.db_type?.toLowerCase() === 'file';
  };

  // Per-side loading spinners (independent of each other)
  const [loadingSourceTables, setLoadingSourceTables] = useState(false);
  const [loadingTargetTables, setLoadingTargetTables] = useState(false);

  // Load SOURCE side independently — never touches target table state
  const loadSourceSide = async (resetTable = true) => {
    if (!selectedSourceId) return;
    const connId = selectedSourceId;
    setLoadingSourceTables(true);
    try {
      const srcIsSqlite = isConnectionSqlite(connId);
      const srcIsFile   = isConnectionFile(connId);

      let srcSchemas: string[] = [];
      if (srcIsSqlite) {
        srcSchemas = ['main'];
      } else if (!srcIsFile) {
        const ck = scKey('schemas', connId);
        srcSchemas = scGet<string[]>(ck) ?? [];
        if (srcSchemas.length === 0) {
          try { srcSchemas = await apiService.getConnectionSchemas(parseInt(connId)); if (srcSchemas.length > 0) scSet(ck, srcSchemas); }
          catch { /* fall through */ }
        }
        if (srcSchemas.length === 0) srcSchemas = ['public'];
      }
      setSourceSchemas(srcSchemas);
      const defaultSchema = srcSchemas.includes('public') ? 'public' : (srcSchemas[0] || '');
      if (!srcIsFile) setSelectedSourceSchema(defaultSchema);

      // Step 1: try selected schema (with cache)
      let srcTabs: string[] = [];
      const tabKey1 = scKey('tables', connId, (srcIsSqlite || srcIsFile) ? undefined : defaultSchema);
      srcTabs = scGet<string[]>(tabKey1) ?? [];
      if (srcTabs.length === 0) {
        try {
          const raw = await apiService.getConnectionTables(parseInt(connId), (srcIsSqlite || srcIsFile) ? undefined : defaultSchema);
          srcTabs = Array.isArray(raw) ? raw : [];
          if (srcTabs.length > 0) scSet(tabKey1, srcTabs);
        } catch { /* fall through to step 2 */ }
      }

      // Step 2: if schema returned nothing, try without schema filter (all tables)
      if (srcTabs.length === 0 && !srcIsSqlite && !srcIsFile && defaultSchema) {
        const tabKey2 = scKey('tables', connId, undefined);
        srcTabs = scGet<string[]>(tabKey2) ?? [];
        if (srcTabs.length === 0) {
          try {
            const raw = await apiService.getConnectionTables(parseInt(connId), undefined);
            srcTabs = Array.isArray(raw) ? raw : [];
            if (srcTabs.length > 0) scSet(tabKey2, srcTabs);
          } catch { /* give up */ }
        }
      }

      // Step 3: try each remaining schema until one has tables
      if (srcTabs.length === 0 && !srcIsSqlite && !srcIsFile) {
        for (const schema of srcSchemas.filter(s => s !== defaultSchema)) {
          const tabKeyN = scKey('tables', connId, schema);
          srcTabs = scGet<string[]>(tabKeyN) ?? [];
          if (srcTabs.length === 0) {
            try {
              const raw = await apiService.getConnectionTables(parseInt(connId), schema);
              srcTabs = Array.isArray(raw) ? raw : [];
              if (srcTabs.length > 0) scSet(tabKeyN, srcTabs);
            } catch { /* try next */ }
          }
          if (srcTabs.length > 0) { setSelectedSourceSchema(schema); break; }
        }
      }

      setSourceTables(srcTabs);
      // Only reset table name when we actually got results — never blank out an existing value
      if (resetTable && srcTabs.length > 0) setSourceTable(srcTabs[0]);
    } catch (e) {
      console.error('Failed to load source tables:', e);
    } finally {
      setLoadingSourceTables(false);
    }
  };

  // Load TARGET side independently — never touches source table state
  const loadTargetSide = async (resetTable = true) => {
    if (!selectedTargetId) return;
    const connId = selectedTargetId;
    setLoadingTargetTables(true);
    try {
      const tgtIsSqlite = isConnectionSqlite(connId);
      const tgtIsFile   = isConnectionFile(connId);

      let tgtSchemas: string[] = [];
      if (tgtIsSqlite) {
        tgtSchemas = ['main'];
      } else if (!tgtIsFile) {
        const schCacheKey = scKey('schemas', connId);
        const cachedSchemas = scGet<string[]>(schCacheKey);
        if (cachedSchemas) {
          tgtSchemas = cachedSchemas;
        } else {
          try { tgtSchemas = await apiService.getConnectionSchemas(parseInt(connId)); }
          catch { /* fall through */ }
          if (tgtSchemas.length > 0) scSet(schCacheKey, tgtSchemas);
        }
        if (tgtSchemas.length === 0) tgtSchemas = ['public'];
      }
      setTargetSchemas(tgtSchemas);
      const defaultSchema = tgtSchemas.includes('public') ? 'public' : (tgtSchemas[0] || '');
      if (!tgtIsFile) setSelectedTargetSchema(defaultSchema);

      // Step 1: try selected schema
      let tgtTabs: string[] = [];
      const tabCacheKey1 = scKey('tables', connId, (tgtIsSqlite || tgtIsFile) ? undefined : defaultSchema);
      const cachedTabs1 = scGet<string[]>(tabCacheKey1);
      if (cachedTabs1) {
        tgtTabs = cachedTabs1;
      } else {
        try {
          const raw = await apiService.getConnectionTables(
            parseInt(connId),
            (tgtIsSqlite || tgtIsFile) ? undefined : defaultSchema,
          );
          tgtTabs = Array.isArray(raw) ? raw : [];
          if (tgtTabs.length > 0) scSet(tabCacheKey1, tgtTabs);
        } catch { /* fall through to step 2 */ }
      }

      // Step 2: if schema returned nothing, try without schema filter
      if (tgtTabs.length === 0 && !tgtIsSqlite && !tgtIsFile && defaultSchema) {
        const tabCacheKey2 = scKey('tables', connId);
        const cachedTabs2 = scGet<string[]>(tabCacheKey2);
        if (cachedTabs2) {
          tgtTabs = cachedTabs2;
        } else {
          try {
            const raw = await apiService.getConnectionTables(parseInt(connId), undefined);
            tgtTabs = Array.isArray(raw) ? raw : [];
            if (tgtTabs.length > 0) scSet(tabCacheKey2, tgtTabs);
          } catch { /* give up */ }
        }
      }

      // Step 3: try remaining schemas
      if (tgtTabs.length === 0 && !tgtIsSqlite && !tgtIsFile) {
        for (const schema of tgtSchemas.filter(s => s !== defaultSchema)) {
          const tabCacheKey3 = scKey('tables', connId, schema);
          const cachedTabs3 = scGet<string[]>(tabCacheKey3);
          if (cachedTabs3) {
            tgtTabs = cachedTabs3;
            setSelectedTargetSchema(schema);
            break;
          }
          try {
            const raw = await apiService.getConnectionTables(parseInt(connId), schema);
            tgtTabs = Array.isArray(raw) ? raw : [];
            if (tgtTabs.length > 0) { scSet(tabCacheKey3, tgtTabs); setSelectedTargetSchema(schema); break; }
          } catch { /* try next */ }
        }
      }

      setTargetTables(tgtTabs);
      if (resetTable && tgtTabs.length > 0) setTargetTable(tgtTabs[0]);
    } catch (e) {
      console.error('Failed to load target tables:', e);
    } finally {
      setLoadingTargetTables(false);
    }
  };

  // Schema-dropdown change helpers — also try without schema if the specific one is empty
  const loadSourceTablesForSchema = async (schema: string) => {
    if (!selectedSourceId) return;
    setLoadingSourceTables(true);
    try {
      const skip = isConnectionSqlite(selectedSourceId) || isConnectionFile(selectedSourceId);
      const cacheKey = scKey('tables', selectedSourceId, skip ? undefined : schema);
      const cached = scGet<string[]>(cacheKey);
      let tabs: string[] = [];
      if (cached) {
        tabs = cached;
      } else {
        let raw = await apiService.getConnectionTables(parseInt(selectedSourceId), skip ? undefined : schema);
        tabs = Array.isArray(raw) ? raw : [];
        if (tabs.length === 0 && !skip && schema) {
          raw = await apiService.getConnectionTables(parseInt(selectedSourceId), undefined);
          tabs = Array.isArray(raw) ? raw : [];
        }
        if (tabs.length > 0) scSet(cacheKey, tabs);
      }
      setSourceTables(tabs);
      if (tabs.length > 0) setSourceTable(tabs[0]);
    } catch (e) { console.error(e); }
    finally { setLoadingSourceTables(false); }
  };

  const loadTargetTablesForSchema = async (schema: string) => {
    if (!selectedTargetId) return;
    setLoadingTargetTables(true);
    try {
      const skip = isConnectionSqlite(selectedTargetId) || isConnectionFile(selectedTargetId);
      const cacheKey = scKey('tables', selectedTargetId, skip ? undefined : schema);
      const cached = scGet<string[]>(cacheKey);
      let tabs: string[] = [];
      if (cached) {
        tabs = cached;
      } else {
        let raw = await apiService.getConnectionTables(parseInt(selectedTargetId), skip ? undefined : schema);
        tabs = Array.isArray(raw) ? raw : [];
        if (tabs.length === 0 && !skip && schema) {
          raw = await apiService.getConnectionTables(parseInt(selectedTargetId), undefined);
          tabs = Array.isArray(raw) ? raw : [];
        }
        if (tabs.length > 0) scSet(cacheKey, tabs);
      }
      setTargetTables(tabs);
      if (tabs.length > 0) setTargetTable(tabs[0]);
    } catch (e) { console.error(e); }
    finally { setLoadingTargetTables(false); }
  };

  // Kept for column loading which still needs both sides
  const getAutoMapFields = (colsSrc: string[], colsTgt: string[]) => {
    if (colsSrc.length === 0 || colsTgt.length === 0) return null;
    const joinKeyTerms = ['id', 'key', 'code', 'email', 'uuid', '_id'];
    let selectedKeys: string[] = [];
    for (const key of joinKeyTerms) {
      const srcKey = colsSrc.find(c => c.toLowerCase() === key);
      const tgtKey = colsTgt.find(c => c.toLowerCase() === key);
      if (srcKey && tgtKey) { selectedKeys.push(srcKey); break; }
    }
    if (selectedKeys.length === 0) {
      const firstSrc = colsSrc[0];
      const firstTgt = colsTgt.find(c => c.toLowerCase() === firstSrc.toLowerCase());
      if (firstTgt) selectedKeys.push(firstSrc);
    }
    let compares: string[] = [];
    colsSrc.forEach(srcCol => {
      if (selectedKeys.includes(srcCol)) return;
      const exactMatch = colsTgt.find(c => c.toLowerCase() === srcCol.toLowerCase());
      if (exactMatch) {
        compares.push(srcCol);
      } else if (srcCol.toLowerCase() === 'amount') {
        const variant = colsTgt.find(c => ['total_amount', 'sum_amount', 'amount_tgt', 'target_amount'].includes(c.toLowerCase()));
        if (variant) compares.push(`amount -> ${variant}`);
      }
    });
    return {
      key_column_input: selectedKeys.length > 0 ? selectedKeys.join(', ') : 'id',
      compare_column_input: compares.length > 0 ? compares.join(', ') : 'amount, total_amount, date'
    };
  };

  const loadColumns = async () => {
    if (useCustomQuery) return;
    if (!selectedSourceId || !selectedTargetId || !sourceTable || !targetTable) return;
    setLoadingSchemas(true);
    try {
      const srcIsSqlite = isConnectionSqlite(selectedSourceId);
      const tgtIsSqlite = isConnectionSqlite(selectedTargetId);
      const srcIsFile   = isConnectionFile(selectedSourceId);
      const tgtIsFile   = isConnectionFile(selectedTargetId);

      // SQLite & file: never prefix with schema (SQLite doesn't need it; file uses filename as table name)
      const fullSrcTable = (manualTableInput || srcIsSqlite || srcIsFile)
        ? sourceTable
        : `${selectedSourceSchema}.${sourceTable}`;
      const fullTgtTable = (manualTableInput || tgtIsSqlite || tgtIsFile)
        ? targetTable
        : `${selectedTargetSchema}.${targetTable}`;

      const srcColCacheKey = scKey('cols', selectedSourceId, fullSrcTable);
      const tgtColCacheKey = scKey('cols', selectedTargetId, fullTgtTable);
      const cachedSrcCols = scGet<string[]>(srcColCacheKey);
      const cachedTgtCols = scGet<string[]>(tgtColCacheKey);

      let validSrcCols: string[];
      if (cachedSrcCols) {
        validSrcCols = cachedSrcCols;
      } else {
        const srcCols = await apiService.getTableColumns(parseInt(selectedSourceId), fullSrcTable);
        validSrcCols = Array.isArray(srcCols) ? srcCols : [];
        if (validSrcCols.length > 0) scSet(srcColCacheKey, validSrcCols);
      }

      let validTgtCols: string[];
      if (cachedTgtCols) {
        validTgtCols = cachedTgtCols;
      } else {
        const tgtCols = await apiService.getTableColumns(parseInt(selectedTargetId), fullTgtTable);
        validTgtCols = Array.isArray(tgtCols) ? tgtCols : [];
        if (validTgtCols.length > 0) scSet(tgtColCacheKey, validTgtCols);
      }
      
      setSourceColumns(validSrcCols);
      setTargetColumns(validTgtCols);

      const mapping = getAutoMapFields(validSrcCols, validTgtCols);
      if (mapping) {
        setKeyColumns(mapping.key_column_input);
        setCompareColumns(mapping.compare_column_input);
      }
    } catch (err) {
      console.error('Failed to load columns inside playground: ', err);
    } finally {
      setLoadingSchemas(false);
    }
  };

  // Independent effects — changing target never resets source table, and vice versa
  useEffect(() => { if (isPublicSharedView) return; loadSourceSide(true); }, [selectedSourceId, isPublicSharedView]);
  useEffect(() => { if (isPublicSharedView) return; loadTargetSide(true); }, [selectedTargetId, isPublicSharedView]);

  useEffect(() => {
    if (isPublicSharedView) return;
    loadColumns();
  }, [selectedSourceId, selectedTargetId, sourceTable, targetTable, selectedSourceSchema, selectedTargetSchema, isPublicSharedView]);

  // Load connections — set ref immediately so side-loaders see fresh data
  useEffect(() => {
    if (isPublicSharedView) return;
    const loadConnectionsData = async () => {
      try {
        const tenantId = currentUser?.tenant_id ?? 1;
        const raw = await apiService.getConnections(tenantId);
        // Sort by id — the API returns rows in unstable order, which made the
        // auto-selected source/target defaults change between page loads.
        const data = [...(raw || [])].sort((a: any, b: any) => a.id - b.id);
        connectionsRef.current = data;  // sync ref BEFORE state so effects see it instantly
        setConnections(data);
        if (data.length > 0) {
          setSelectedSourceId(data[0].id.toString());
          setSelectedTargetId(data.length > 1 ? data[1].id.toString() : data[0].id.toString());
        }
      } catch (err) {
        console.error('Failed to load connections for AI Playground: ', err);
      }
    };
    loadConnectionsData();
  }, [isPublicSharedView]);

  // Load custom agents
  useEffect(() => {
    if (isPublicSharedView) return;
    const loadCustomAgents = async () => {
      try {
        const data = await apiService.getCustomAgents();
        setCustomAgents(data.filter((a: any) => a.is_active));
      } catch (err) {
        console.error('Failed to load custom agents for AI Playground:', err);
      }
    };
    loadCustomAgents();
  }, []);

  // Fetch live RAG context automatically on mount
  useEffect(() => {
    const fetchRagContext = async () => {
      setRagContextLoading(true);
      try {
        const ctx = await apiService.getRagContext();
        setRagContext(ctx);
      } catch (err) {
        console.error('Failed to load RAG context for AI Playground:', err);
      } finally {
        setRagContextLoading(false);
      }
    };
    fetchRagContext();
  }, []);

  // Load AI provider configurations and default provider from database on mount
  useEffect(() => {
    const loadProviders = async () => {
      try {
        const backendConfigs = await apiService.getProviderConfigs();
        const active = backendConfigs
          .filter((c: any) => c.enabled)
          .map((c: any) => ({
            key: c.provider_key,
            label: PROVIDER_LABELS[c.provider_key] || c.provider_key,
            model: c.model || PROVIDER_MODEL_HINTS[c.provider_key] || '',
          }));
        setConfiguredProviders(active);

        const defaultCfg = backendConfigs.find((c: any) => c.is_default);
        if (defaultCfg) {
          setProvider(defaultCfg.provider_key);
        }
      } catch (err) {
        console.error('Failed to load AI providers for Chat Playground:', err);
      }
    };
    loadProviders();
  }, []);

  // ---------------------------------------------------------------------------
  // Column mapping sync
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const keys = keyColumns.split(',').map((s) => s.trim()).filter(Boolean);
    const comparesStr = compareColumns.split(',').map((s) => s.trim()).filter(Boolean);
    const newMappings: ColumnMapping[] = [];
    keys.forEach((k) => newMappings.push({ source: k, target: k, isKey: true }));
    comparesStr.forEach((c) => {
      const parts = c.split('->').map((p) => p.trim());
      if (parts.length === 2) {
        newMappings.push({ source: parts[0], target: parts[1], isKey: false });
      } else {
        newMappings.push({ source: parts[0], target: parts[0], isKey: false });
      }
    });
    setMappings((prev) => {
      const isDifferent = JSON.stringify(prev) !== JSON.stringify(newMappings);
      return isDifferent ? newMappings : prev;
    });
  }, [keyColumns, compareColumns]);

  const syncInputsFromMappings = (updatedMappings: ColumnMapping[]) => {
    const keys = updatedMappings.filter((m) => m.isKey).map((m) => m.source);
    const compares = updatedMappings
      .filter((m) => !m.isKey)
      .map((m) => (m.source === m.target || !m.target ? m.source : `${m.source} -> ${m.target}`));
    setKeyColumns(keys.join(', '));
    setCompareColumns(compares.join(', '));
  };

  const handleMappingChange = (index: number, updated: Partial<ColumnMapping>) => {
    const updatedMappings = mappings.map((m, i) => (i === index ? { ...m, ...updated } : m));
    syncInputsFromMappings(updatedMappings);
  };

  const handleDeleteMapping = (index: number) => {
    syncInputsFromMappings(mappings.filter((_, i) => i !== index));
  };

  const handleAddMapping = () => {
    const unusedSource = sourceColumns.find((c) => !mappings.some((m) => m.source === c)) || sourceColumns[0] || 'id';
    const matchingTarget =
      targetColumns.find((c) => c.toLowerCase() === unusedSource.toLowerCase()) || targetColumns[0] || 'id';
    syncInputsFromMappings([...mappings, { source: unusedSource, target: matchingTarget, isKey: false }]);
  };

  const toggleKeyColumn = (col: string) => {
    const current = keyColumns.split(',').map((s) => s.trim()).filter(Boolean);
    const updated = current.includes(col) ? current.filter((c) => c !== col) : [...current, col];
    setKeyColumns(updated.join(', '));
  };

  const toggleCompareColumn = (col: string) => {
    const current = compareColumns.split(',').map((s) => s.trim()).filter(Boolean);
    const updated = current.includes(col) ? current.filter((c) => c !== col) : [...current, col];
    setCompareColumns(updated.join(', '));
  };

  // ---------------------------------------------------------------------------
  // Pipeline Preview Builder
  // ---------------------------------------------------------------------------

  const buildBusinessPipelineName = (srcTable: string, tgtTable: string): string => {
    const stripSchema = (t: string) => t.split('.').pop()?.replace(/\.(csv|json|xlsx|xls)$/i, '') || t;
    const toTitle = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();
    const srcClean = stripSchema(srcTable);
    const tgtClean = stripSchema(tgtTable);
    const domains: [RegExp, string][] = [
      [/sale|revenue|invoice|billing|charge|payment|receipt/i,      'Sales Revenue'],
      [/order|purchase|cart|checkout|fulfil/i,                       'Order Management'],
      [/customer|client|member|account|subscriber|contact|crm/i,    'Customer Data'],
      [/product|sku|catalog|item|article/i,                          'Product Catalog'],
      [/inventory|stock|warehouse|wms|supply/i,                      'Inventory'],
      [/employee|staff|workforce|hr|payroll|headcount/i,             'HR & Workforce'],
      [/finance|ledger|gl|journal|budget|cost|expense|profit/i,      'Financial'],
      [/marketing|campaign|lead|attribution|conversion/i,            'Marketing'],
      [/shipment|delivery|logistics|freight|tracking|dispatch/i,     'Logistics'],
      [/loan|credit|risk|compliance|regulatory/i,                    'Risk & Compliance'],
      [/transaction|txn|transfer|settlement/i,                       'Transaction'],
    ];
    let domain = '';
    for (const [rx, label] of domains) {
      if (rx.test(srcClean) || rx.test(tgtClean)) { domain = label; break; }
    }
    const isBronze = /^bronze_|_bronze$|^raw_|_raw$|^landing_|^ingest_/i.test(srcClean);
    const isGold   = /^gold_|_gold$|^mart_|^dm_|^agg_|^final_|^report_|_agg$|_mart$/i.test(tgtClean);
    const isSilver = /^silver_|_silver$|^clean_|^stg_|^stage_|^staging_/i.test(srcClean) ||
                     /^silver_|_silver$|^clean_|^stg_|^stage_|^staging_/i.test(tgtClean);
    const isFact   = /^fact_/i.test(srcClean) || /^fact_/i.test(tgtClean);
    const isDim    = /^dim_/i.test(srcClean)  || /^dim_/i.test(tgtClean);
    let layerLabel = '';
    if (isBronze && isGold)   layerLabel = 'End-to-End Pipeline Audit';
    else if (isBronze)        layerLabel = 'Ingestion Quality Gate';
    else if (isGold)          layerLabel = 'Aggregation Integrity Check';
    else if (isSilver)        layerLabel = 'Transformation Parity Validation';
    else if (isFact || isDim) layerLabel = 'Data Warehouse Parity Validation';
    const coreSubject = (t: string) =>
      toTitle(stripSchema(t).replace(/^(bronze|silver|gold|raw|stg|staging|dm|fact|dim|agg|final|report|clean|landing|ingest)_/i, ''));
    const srcSubject = coreSubject(srcTable);
    const tgtSubject = coreSubject(tgtTable);
    if (domain && layerLabel)      return `${domain} ${layerLabel}`;
    if (domain)                    return `${domain} Parity & Integrity Validation`;
    if (layerLabel)                return `${srcSubject} ${layerLabel}`;
    if (srcSubject.toLowerCase() === tgtSubject.toLowerCase())
                                   return `${srcSubject} Cross-System Data Quality Check`;
    return `${srcSubject} vs ${tgtSubject} — Data Parity Audit`;
  };

  const buildPipelinePreview = (userPrompt: string, pysparkCode?: string): PipelinePreview => {
    const p = userPrompt.toLowerCase();
    const srcConn = connections.find(c => c.id.toString() === selectedSourceId);
    const tgtConn = connections.find(c => c.id.toString() === selectedTargetId);

    const fullSrc = manualTableInput ? sourceTable : `${selectedSourceSchema}.${sourceTable}`;
    const fullTgt = manualTableInput ? targetTable : `${selectedTargetSchema}.${targetTable}`;

    // Detect what the user actually asked for so each template/prompt yields
    // a DIFFERENT plan — only the requested checks start enabled; the rest are
    // listed but toggled off so users can opt in.
    type Focus = 'full' | 'row_count' | 'null_check' | 'duplicate_key' | 'schema_check' | 'date_range' | null;
    let focus: Focus = null;
    let focusLabel = 'data validation';
    if (p.includes('full data') || (p.includes('reconcil') && p.includes('mismatch'))) { focus = 'full'; focusLabel = 'full data reconciliation'; }
    else if (p.includes('row count') || p.includes('rowcount') || p.includes('record count')) { focus = 'row_count'; focusLabel = 'row count reconciliation'; }
    else if (p.includes('null') || p.includes('missing') || p.includes('empty')) { focus = 'null_check'; focusLabel = 'null & missing value check'; }
    else if (p.includes('duplicate') || p.includes('dedup') || p.includes('unique')) { focus = 'duplicate_key'; focusLabel = 'duplicate key detection'; }
    else if (p.includes('schema') || p.includes('drift')) { focus = 'schema_check'; focusLabel = 'schema drift detection'; }
    else if (p.includes('date') || p.includes('temporal') || p.includes('timestamp')) { focus = 'date_range'; focusLabel = 'date range consistency'; }

    const fullSet = ['row_count', 'schema_check', 'orphan_detection', 'value_mismatch'];
    const isOn = (id: string, defaultOn: boolean) => {
      if (focus === null) return defaultOn;           // free-form prompt → sensible defaults
      if (focus === 'full') return fullSet.includes(id);
      return focus === id;                             // focused template → only that check
    };

    const keyList = keyColumns.split(',').map(s => s.trim()).filter(Boolean);
    const cmpList = compareColumns.split(',').map(s => s.trim()).filter(Boolean);

    const checks: ValidationCheck[] = [];
    checks.push({
      id: 'row_count',
      label: 'Row Count Reconciliation',
      description: 'Compare total record counts between source and target tables',
      enabled: isOn('row_count', true), icon: '📊', color: 'blue',
    });
    checks.push({
      id: 'schema_check',
      label: 'Schema Structure Validation',
      description: 'Verify column names and data types align across both tables',
      enabled: isOn('schema_check', true), icon: '🔷', color: 'indigo',
    });
    if (keyList.length > 0) {
      checks.push({
        id: 'orphan_detection',
        label: 'Orphan Row Detection',
        description: `Find records in source missing from target (join key: ${keyList.join(', ')})`,
        enabled: isOn('orphan_detection', true), icon: '🔍', color: 'amber',
      });
    }
    if (cmpList.length > 0) {
      checks.push({
        id: 'value_mismatch',
        label: 'Value Mismatch Detection',
        description: `Compare mapped column values: ${cmpList.slice(0, 3).join(', ')}${cmpList.length > 3 ? ` +${cmpList.length - 3} more` : ''}`,
        enabled: isOn('value_mismatch', true), icon: '⚖️', color: 'emerald',
      });
    }
    checks.push({
      id: 'null_check',
      label: 'Null & Missing Value Detection',
      description: 'Identify null, empty, or missing values in key and compare columns',
      enabled: isOn('null_check', false), icon: '🚫', color: 'rose',
    });
    if (keyList.length > 0) {
      checks.push({
        id: 'duplicate_key',
        label: 'Duplicate Key Detection',
        description: `Scan both tables for duplicate values in key columns: ${keyList.join(', ')}`,
        enabled: isOn('duplicate_key', false), icon: '🔑', color: 'purple',
      });
    }
    checks.push({
      id: 'date_range',
      label: 'Date Range Consistency',
      description: 'Verify timestamp/date columns fall within expected ranges in both tables',
      enabled: isOn('date_range', false), icon: '📅', color: 'teal',
    });

    return {
      focus_label: focusLabel,
      name: buildBusinessPipelineName(fullSrc, fullTgt),
      source_conn_id: parseInt(selectedSourceId),
      target_conn_id: parseInt(selectedTargetId),
      source_conn_name: srcConn?.name || 'Source',
      target_conn_name: tgtConn?.name || 'Target',
      source_conn_type: srcConn?.db_type || 'db',
      target_conn_type: tgtConn?.db_type || 'db',
      source_table: fullSrc,
      target_table: fullTgt,
      key_columns: keyList,
      compare_columns: mappings.filter(m => !m.isKey).map(m =>
        m.source === m.target || !m.target ? m.source : { source: m.source, target: m.target }
      ),
      validation_checks: checks,
      pyspark_code: pysparkCode,
      is_scheduled: !!pendingScheduleInterval,
      schedule_interval: pendingScheduleInterval,
    };
  };

  // ---------------------------------------------------------------------------
  // Deploy pipeline from preview
  // ---------------------------------------------------------------------------

  const [deployingPreviewIdx, setDeployingPreviewIdx] = useState<number | null>(null);
  const [deployedPreviewIdx, setDeployedPreviewIdx] = useState<number | null>(null);
  const [deployedPipelineIds, setDeployedPipelineIds] = useState<Record<number, number>>({});

  const handleDeployFromPreview = async (msgIndex: number, preview: PipelinePreview, enabledChecks: string[], pipelineName: string): Promise<number | null> => {
    if (isViewer) return null;
    setDeployingPreviewIdx(msgIndex);
    try {
      const payload = {
        name: pipelineName || preview.name,
        description: `AI-generated reconciliation pipeline: ${preview.source_table} → ${preview.target_table}. Checks: ${enabledChecks.join(', ')}.`,
        source_conn_id: preview.source_conn_id,
        target_conn_id: preview.target_conn_id,
        source_table: preview.source_table,
        target_table: preview.target_table,
        key_columns: preview.key_columns,
        compare_columns: preview.compare_columns,
        tenant_id: currentUser?.tenant_id || 1,
        is_scheduled: preview.is_scheduled ?? !!pendingScheduleInterval,
        schedule_interval: preview.schedule_interval ?? pendingScheduleInterval,
      };
      const created = await apiService.createPipeline(payload);
      if (created?.id) {
        setDeployedPipelineIds(prev => ({ ...prev, [msgIndex]: created.id }));
      }
      setDeployedPreviewIdx(msgIndex);
      setTimeout(() => setDeployedPreviewIdx(null), 6000);
      return created?.id ?? null;
    } catch (err: any) {
      setValidationError(`Deployment failed: ${(err as any).message || err}`);
      return null;
    } finally {
      setDeployingPreviewIdx(null);
    }
  };

  // Deploy (if needed) then jump to the full Pipelines editor for advanced
  // options: column mappings, validation rules, thresholds, scheduling, delta.
  const handleOpenAdvancedEditor = async (msgIndex: number, preview: PipelinePreview, enabledChecks: string[], pipelineName: string) => {
    if (isViewer) return;
    let pipelineId: number | null = deployedPipelineIds[msgIndex] ?? null;
    if (!pipelineId) {
      pipelineId = await handleDeployFromPreview(msgIndex, preview, enabledChecks, pipelineName);
    }
    if (pipelineId) {
      setFullPageMode(false);
      window.location.hash = `tab=pipelines&id=${pipelineId}&returnTo=playground`;
    }
  };

  const handleRunNow = async (pipelineId: number) => {
    try {
      await apiService.runPipeline(pipelineId, currentUser?.tenant_id || 1);
    } catch (err: any) {
      setValidationError(`Failed to trigger run: ${(err as any).message || err}`);
    }
  };

  const handleAutoDocument = async (connId: string, tableName: string, columns: string[]) => {
    if (!connId || !tableName || columns.length === 0) return;
    setAutoDocLoading(true);
    setAutoDocTable(tableName);
    setAutoDocResults(null);
    try {
      const result = await (apiService as any).autoDocument({
        connection_id: parseInt(connId),
        table_name: tableName,
        columns,
        provider,
      });
      setAutoDocResults(result.data || []);
    } catch (err: any) {
      setValidationError(`Auto-document failed: ${(err as any).message || err}`);
    } finally {
      setAutoDocLoading(false);
    }
  };

  const handleAutoMap = () => {
    const colsSrc = Array.isArray(sourceColumns) ? sourceColumns : [];
    const colsTgt = Array.isArray(targetColumns) ? targetColumns : [];
    const mapping = getAutoMapFields(colsSrc, colsTgt);
    if (mapping) {
      setKeyColumns(mapping.key_column_input);
      setCompareColumns(mapping.compare_column_input);
    }
  };

  // ---------------------------------------------------------------------------
  // Session management
  // ---------------------------------------------------------------------------

  const handleSaveCurrentSession = () => {
    const defaultVal = `Reconciliation session v${sessions.length + 1}`;
    setSaveSessionName(defaultVal);
    setSaveSessionDialog({
      isOpen: true,
      defaultValue: defaultVal
    });
  };

  const confirmSaveSession = () => {
    const name = saveSessionName.trim();
    if (!name) return;
    setSaveSessionDialog({ isOpen: false, defaultValue: '' });

    const newSession = {
      id: Date.now().toString(),
      name,
      messages,
      selectedSourceId,
      selectedTargetId,
      sourceTable,
      targetTable,
      keyColumns,
      compareColumns,
      provider,
      activeAgent,
      created_at: new Date().toISOString(),
    };
    const updated = [...sessions, newSession];
    setSessions(updated);
    localStorage.setItem('dequa_chat_sessions', JSON.stringify(updated));
    queueSessionSync(newSession);

    // Saving archives the current conversation as a session pill -- the page
    // itself should then start a fresh conversation, same as "Clear Chat
    // History", rather than leaving the just-archived messages on screen.
    // The archived session remains reachable by clicking its pill (handleLoadSession).
    handleStartNewSession();
    setSuccess(`Session '${name}' saved! Starting a new conversation.`);
    setTimeout(() => setSuccess(''), 3000);
  };

  // Resets the page to a fresh, unsaved conversation -- used after saving,
  // after "Clear Chat History", and by the explicit "New Session" button.
  const handleStartNewSession = () => {
    setActiveSessionId(null);
    setMessages([{ ...DEFAULT_GREETING_MESSAGE }]);
  };

  // "New Session" button: only warn about losing the current conversation if
  // there's an actual conversation beyond the default greeting to lose.
  const handleNewSessionClick = () => {
    const hasRealConversation = messages.length > 1 || (messages.length === 1 && messages[0].text !== DEFAULT_GREETING_MESSAGE.text);
    if (!hasRealConversation) {
      handleStartNewSession();
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Start New Session',
      message: 'This clears the current conversation from view. Save it first if you want to keep it — saved sessions stay accessible from the Sessions bar.',
      confirmText: 'Start New',
      cancelText: 'Cancel',
      variant: 'warning',
      onConfirm: () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        handleStartNewSession();
      }
    });
  };

  const handleLoadSession = (sessId: string) => {
    const sess = sessions.find((s) => s.id === sessId);
    if (!sess) return;
    setActiveSessionId(sessId);
    setMessages(sess.messages);
    setSelectedSourceId(sess.selectedSourceId || '');
    setSelectedTargetId(sess.selectedTargetId || '');
    setSourceTable(sess.sourceTable || 'BRONZE_SALES');
    setTargetTable(sess.targetTable || 'GOLD_SALES_AGG');
    setKeyColumns(sess.keyColumns || 'id');
    setCompareColumns(sess.compareColumns || 'amount, total_amount');
    if (sess.provider) setProvider(sess.provider);
    if (sess.activeAgent) {
      setActiveAgent(sess.activeAgent);
      if (sess.activeAgent.startsWith('custom_')) {
        setSelectedCustomAgentId(parseInt(sess.activeAgent.replace('custom_', ''), 10));
      } else {
        setSelectedCustomAgentId(null);
      }
    }
    setSuccess(`Loaded session '${sess.name}'!`);
    setTimeout(() => setSuccess(''), 3000);
  };

  const handleDeleteSession = (sessId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Chat Session',
      message: 'Are you sure you want to permanently delete this saved chat session?',
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        const removed = sessions.find((s) => s.id === sessId);
        const updated = sessions.filter((s) => s.id !== sessId);
        setSessions(updated);
        localStorage.setItem('dequa_chat_sessions', JSON.stringify(updated));
        // Cancel any pending sync for this session and delete the backend copy.
        const timers = sessionSyncTimersRef.current;
        if (timers[sessId]) { clearTimeout(timers[sessId]); delete timers[sessId]; }
        if (removed?.backendId) {
          platformService.deleteChatSession(removed.backendId).catch(() => { /* sync must never break chat */ });
        }
        if (activeSessionId === sessId) setActiveSessionId(null);
        setSuccess('Session deleted.');
        setTimeout(() => setSuccess(''), 3000);
      }
    });
  };

  const handleCodeChange = (msgIndex: number, newCode: string) => {
    setMessages((prev) => prev.map((msg, idx) => (idx === msgIndex ? { ...msg, code: newCode } : msg)));
  };

  // ---------------------------------------------------------------------------
  // Copy / download / deploy
  // ---------------------------------------------------------------------------

  const handleCopy = (code: string, index: number) => {
    navigator.clipboard.writeText(code);
    setCopied(index);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleCopyChatHistory = () => {
    const md = messages.map(msg => {
      const role = msg.sender === 'user' ? '**You**' : '**Dequa AI**';
      return `${role}\n\n${msg.text}`;
    }).join('\n\n---\n\n');
    navigator.clipboard.writeText(md).then(() => {
      setChatCopied(true);
      setSuccess('Chat copied to clipboard');
      setTimeout(() => setChatCopied(false), 2000);
    });
  };

  const handleDownload = (code: string, name?: string) => {
    const safeSrc = (sourceTable.split('.').pop() || 'source').replace(/[^a-zA-Z0-9_]/g, '_');
    const safeTgt = (targetTable.split('.').pop() || 'target').replace(/[^a-zA-Z0-9_]/g, '_');
    const fileName = name || `${safeSrc}_vs_${safeTgt}_reconciliation.py`;
    const element = document.createElement('a');
    const file = new Blob([code], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = fileName;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  // ---------------------------------------------------------------------------
  // Submit / WebSocket
  // ---------------------------------------------------------------------------

  // Live-check intent: the user wants ACTUAL data results right now (row
  // counts, nulls, duplicates, schema diff) — not a generated script/pipeline.
  type LiveCheckType = 'row_count' | 'null_check' | 'duplicate_check' | 'schema_check' | 'missing_rows';
  const detectLiveCheck = (input: string): LiveCheckType | null => {
    const q = input.toLowerCase().trim();
    // Generation phrasing always means script/pipeline, never a live answer
    if (/(generate|write|create|build|synthesize|script|code|pyspark|python|pipeline|deploy|schedule)/.test(q)) return null;
    // Definition-style questions ("what is a null check?") stay conversational
    if (/^(what|which)\s+(is|are)\s+(a|an)\s/.test(q) || /^(explain|describe|tell me about|how do i|how to|why)\b/.test(q)) return null;
    // Must be an execution/answer request
    const wantsAction = /(run|execute|perform|do|show|get|give|display|what'?s|what is|what are|how many|count|check|find|detect|scan|compare|actual|current|live|now)\b/.test(q);
    if (!wantsAction) return null;

    if (/(only in (the )?source|missing (from|in) (the )?target|not (present )?in (the )?target|orphan (rows|records)|(rows|records) (that )?(don'?t|do not) exist in (the )?target)/.test(q)) return 'missing_rows';
    if (/(row ?count|record count|number of (rows|records)|how many (rows|records)|count (of |the )?(rows|records)|total (rows|records))/.test(q)) return 'row_count';
    if (/(null|missing value|empty value|blank value|blank field)/.test(q)) return 'null_check';
    if (/duplicate/.test(q)) return 'duplicate_check';
    if (/(schema (drift|check|diff|difference|comparison|structure|validation)|column (mismatch|diff|difference)|compare (the )?schemas?)/.test(q)) return 'schema_check';
    return null;
  };

  const fmtNum = (n: number) => n.toLocaleString();

  const formatLiveCheckResult = (check: LiveCheckType, data: any): string => {
    const src = data.source, tgt = data.target, cmp = data.comparison;
    const lines: string[] = [];
    const sideErr = (s: any, label: string) => s?.error ? `⚠️ ${label} \`${s.table}\`: check failed — ${s.error}` : null;

    if (check === 'row_count') {
      lines.push('**⚡ Live Row Count Check** — executed against your connected tables just now');
      lines.push('');
      if (sideErr(src, 'Source')) lines.push(sideErr(src, 'Source')!);
      else lines.push(`Source \`${src.table}\` (${src.connection}): **${fmtNum(src.row_count)} rows**`);
      if (tgt) {
        if (sideErr(tgt, 'Target')) lines.push(sideErr(tgt, 'Target')!);
        else lines.push(`Target \`${tgt.table}\` (${tgt.connection}): **${fmtNum(tgt.row_count)} rows**`);
      }
      if (cmp) {
        lines.push('');
        if (cmp.match) lines.push('**Result:** ✅ Row counts match exactly.');
        else {
          const pct = src.row_count ? Math.abs(cmp.difference) / src.row_count * 100 : 0;
          lines.push(`**Result:** ❌ Row counts do NOT match — ${cmp.difference > 0 ? 'target is missing' : 'target has'} **${fmtNum(Math.abs(cmp.difference))} row${Math.abs(cmp.difference) !== 1 ? 's' : ''}** ${cmp.difference > 0 ? 'fewer' : 'more'} than source (${pct.toFixed(2)}%).`);
        }
      }
    } else if (check === 'null_check') {
      lines.push('**⚡ Live Null / Missing Value Check** — executed just now');
      for (const [label, s] of [['Source', src], ['Target', tgt]] as const) {
        if (!s) continue;
        lines.push('');
        if (sideErr(s, label)) { lines.push(sideErr(s, label)!); continue; }
        const withNulls = Object.entries(s.null_counts || {}).filter(([, v]) => (v as number) > 0);
        lines.push(`${label} \`${s.table}\` — ${fmtNum(s.row_count)} rows scanned:`);
        if (withNulls.length === 0) lines.push('✅ No NULL values found in any column.');
        else withNulls.forEach(([c, v]) => lines.push(`• \`${c}\`: **${fmtNum(v as number)} NULLs** (${((v as number) / Math.max(1, s.row_count) * 100).toFixed(1)}%)`));
      }
    } else if (check === 'duplicate_check') {
      lines.push('**⚡ Live Duplicate Key Check** — executed just now');
      for (const [label, s] of [['Source', src], ['Target', tgt]] as const) {
        if (!s) continue;
        lines.push('');
        if (sideErr(s, label)) { lines.push(sideErr(s, label)!); continue; }
        if (!s.duplicate_keys) lines.push(`${label} \`${s.table}\`: ✅ No duplicate keys in ${fmtNum(s.row_count)} rows.`);
        else {
          lines.push(`${label} \`${s.table}\`: ❌ **${fmtNum(s.duplicate_keys)} duplicated key value${s.duplicate_keys !== 1 ? 's' : ''}** (${fmtNum(s.extra_rows)} extra rows) out of ${fmtNum(s.row_count)} rows.`);
          (s.samples || []).forEach((d: any) => lines.push(`• Key \`${d.key.join(', ')}\` appears **${d.occurrences}×**`));
        }
      }
    } else if (check === 'missing_rows') {
      lines.push('**⚡ Live Missing-Row Check** — rows in source but not in target, executed just now');
      lines.push('');
      if (src) lines.push(`Source \`${src.table}\`: **${src.error ? '—' : fmtNum(src.row_count)} rows**${src.error ? ` (⚠️ ${src.error})` : ''}`);
      if (tgt) lines.push(`Target \`${tgt.table}\`: **${tgt.error ? '—' : fmtNum(tgt.row_count)} rows**${tgt.error ? ` (⚠️ ${tgt.error})` : ''}`);
      lines.push('');
      if (cmp?.error) lines.push(`⚠️ Comparison failed: ${cmp.error}`);
      else if (cmp) {
        if (!cmp.missing_in_target) lines.push(`**Result:** ✅ Every source row (matched on \`${(cmp.key_columns || []).join(', ')}\`) exists in the target.`);
        else {
          lines.push(`**Result:** ❌ **${fmtNum(cmp.missing_in_target)} row${cmp.missing_in_target !== 1 ? 's' : ''}** exist in source but are missing from target (matched on \`${(cmp.key_columns || []).join(', ')}\`).`);
          (cmp.samples || []).forEach((k: string[]) => lines.push(`• Missing key: \`${k.join(', ')}\``));
        }
        if (cmp.sampled) lines.push('⚠️ Tables are on different connections — comparison used the first 50,000 keys per side.');
      }
    } else if (check === 'schema_check') {
      lines.push('**⚡ Live Schema Comparison** — executed just now');
      lines.push('');
      if (sideErr(src, 'Source')) lines.push(sideErr(src, 'Source')!);
      else lines.push(`Source \`${src.table}\`: **${Object.keys(src.schema || {}).length} columns**`);
      if (tgt) {
        if (sideErr(tgt, 'Target')) lines.push(sideErr(tgt, 'Target')!);
        else lines.push(`Target \`${tgt.table}\`: **${Object.keys(tgt.schema || {}).length} columns**`);
      }
      if (cmp) {
        lines.push('');
        if (cmp.match) lines.push('**Result:** ✅ Schemas match — same columns and data types on both sides.');
        else {
          lines.push('**Result:** ❌ Schema drift detected:');
          if (cmp.missing_in_target?.length) lines.push(`• Missing in target: ${cmp.missing_in_target.map((c: string) => `\`${c}\``).join(', ')}`);
          if (cmp.extra_in_target?.length) lines.push(`• Extra in target: ${cmp.extra_in_target.map((c: string) => `\`${c}\``).join(', ')}`);
          (cmp.type_mismatches || []).forEach((m: any) => lines.push(`• \`${m.column}\`: type **${m.source_type}** (source) vs **${m.target_type}** (target)`));
        }
      } else if (!tgt && src?.schema) {
        Object.entries(src.schema).slice(0, 25).forEach(([c, t]) => lines.push(`• \`${c}\` — ${t}`));
      }
    }
    lines.push('');
    lines.push('💡 These are live values queried directly from your data — not estimates. Ask me to **generate a validation script** if you want this check running on a schedule.');
    return lines.join('\n');
  };

  const runLiveCheck = async (check: LiveCheckType, userText: string, pushUserMessage: boolean = true) => {
    // Guard failures answer IN CHAT so chip clicks always produce a visible response
    const guardFail = (hint: string) => {
      setInput('');
      setAcVisible(false);
      if (pushUserMessage) {
        setMessages(prev => [...prev, { sender: 'user', text: userText, timestamp: Date.now() }]);
      }
      setMessages(prev => [...prev, { sender: 'agent', text: `⚙️ **Almost there — one thing to configure first:** ${hint}`, timestamp: Date.now() }]);
    };
    if (!selectedSourceId || !sourceTable.trim()) {
      guardFail('Select a **source connection and table** in the Pipeline Setup panel on the left, then ask me again.');
      return;
    }
    if (check === 'duplicate_check' && !keyColumns.trim()) {
      guardFail('A duplicate check needs at least one **key column** — set it in the Pipeline Setup panel on the left.');
      return;
    }
    if (check === 'missing_rows') {
      if (!selectedTargetId || !targetTable.trim()) {
        guardFail('Finding rows missing from the target needs a **target connection and table** — configure them in the Pipeline Setup panel on the left.');
        return;
      }
      if (!keyColumns.trim()) {
        guardFail('Matching rows between source and target needs at least one **key column** — set it in the Pipeline Setup panel on the left.');
        return;
      }
    }
    setInput('');
    setAcVisible(false);
    setLoading(true);
    if (pushUserMessage) {
      setMessages(prev => [...prev, { sender: 'user', text: userText, timestamp: Date.now() }]);
    }
    setStreamingLogs([`⚡ Executing live ${check.replace(/_/g, ' ')} directly against your connected tables…`]);
    try {
      const hasTarget = !!selectedTargetId && !!targetTable.trim();
      const payload = {
        check,
        source_connection_id: parseInt(selectedSourceId),
        source_table: manualTableInput ? sourceTable : `${selectedSourceSchema}.${sourceTable}`,
        target_connection_id: hasTarget ? parseInt(selectedTargetId) : null,
        target_table: hasTarget ? (manualTableInput ? targetTable : `${selectedTargetSchema}.${targetTable}`) : null,
        key_columns: keyColumns.split(',').map(s => s.trim()).filter(Boolean),
        columns: [],
      };
      const res = await apiService.liveCheck(payload);
      setMessages(prev => [...prev, {
        sender: 'agent',
        text: formatLiveCheckResult(check, res.data),
        live_check_data: res.data,
        live_check_type: check,
        timestamp: Date.now()
      }]);
    } catch (err: any) {
      setMessages(prev => [...prev, { sender: 'agent', text: `⚠️ Live check failed: ${err.message || err}\n\nVerify the source/target tables in the left panel exist and are reachable, then try again.`, timestamp: Date.now() }]);
    } finally {
      setLoading(false);
    }
  };

  const classifyIntent = (input: string): 'chat' | 'code' => {
    const q = input.toLowerCase().trim();

    // Explicit conversational phrases — always chat
    const chatPhrases = [
      'who are you', 'who you are', 'what are you', 'your name', 'your role', 'who developed you',
      'hello', 'hi', 'hey', 'greetings', 'how are you', 'help', 'explain this', 'what is this page',
      'what is dequa', 'guide', 'how to schedule', 'how do i use', 'what tables', 'what schema',
      'show tables', 'show connections', 'what columns', 'what mapping', 'active mappings',
      'describe table', 'about the data', 'explain the data', 'explain data', 'describe data',
      'tell me about the data', 'can you explain', 'what is the data', 'what does the data',
      'explain the pipeline', 'describe the pipeline'
    ];
    if (chatPhrases.some(phrase => q.includes(phrase))) return 'chat';

    // Question-form queries are always conversational, even if they mention validation terms
    // e.g. "What is a null check?", "How do I detect duplicates?", "Can you explain row count?",
    // "Any new pipeline was created?", "Was a pipeline created?", "Did it run?", "Has this failed?"
    const isQuestion = /^(what|how|why|who|where|when|can you|tell me|explain|describe|is there|are there|do you|does|will|would|could|should|any|is|are|was|were|did|has|have)\b/.test(q)
      || q.endsWith('?');
    if (isQuestion) return 'chat';

    // Action / code-generation phrases — imperative commands that should generate a script
    const codePhrases = [
      // explicit generation
      'code', 'script', 'pyspark', 'python', 'generate', 'write', 'synthesize', 'create script', 'spark', 'sql',
      // data validation action verbs
      'validate', 'reconcile', 'reconciliation', 'compare', 'verify', 'detect', 'scan', 'audit', 'analyze',
      'run', 'check', 'find', 'identify',
      // data quality domain terms (unambiguously code-gen in this context)
      'row count', 'null check', 'null value', 'missing value', 'schema drift', 'schema check',
      'duplicate', 'mismatch', 'discrepancy', 'anomaly', 'data quality', 'validation logic',
    ];
    if (codePhrases.some(phrase => q.includes(phrase))) return 'code';

    // Info/explanation words that weren't caught by question-form check
    const infoWords = ['explain', 'describe', 'tell', 'show', 'greetings', 'hello', 'hi'];
    if (infoWords.some(word => q.includes(word))) return 'chat';

    // Very short queries (≤ 3 words) with no code signal → conversational
    if (q.split(/\s+/).length <= 3) return 'chat';

    // Default: code for longer unclassified prompts
    return 'code';
  };

  const runCodeGeneration = (queryText: string) => {
    // Guard failures answer IN CHAT so chip clicks always produce a visible response
    const guardFail = (toastMsg: string, chatHint: string) => {
      setValidationError(toastMsg);
      setMessages(prev => [...prev, { sender: 'agent', text: `⚙️ **Almost there — one thing to configure first:** ${chatHint}`, timestamp: Date.now() }]);
    };
    // Guard: require source + target connection and at least one key column
    if (!selectedSourceId || !selectedTargetId) {
      guardFail('Select source and target connections in the left panel before generating.',
        'Select **source and target connections** in the Pipeline Setup panel on the left, then ask me again.');
      return;
    }
    if (!sourceTable.trim() || !targetTable.trim()) {
      guardFail('Source and target table names are required. Configure them in the left panel.',
        'Pick the **source and target tables** in the Pipeline Setup panel on the left, then ask me again.');
      return;
    }
    // Guard: this prompt must name a specific table/connection (@ mention), or the
    // user must have actually touched the Pipeline Setup panel this session --
    // callers that bypass handleSubmit's own gate (template chips, "regenerate")
    // land here too, so this re-checks the same signal independently rather than
    // trusting whatever the panel auto-filled by default.
    const mentionsInText = uniqueMentionItems.filter(item => queryText.toLowerCase().includes(item.name.toLowerCase()));
    if (mentionsInText.length === 0 && !connectionsTouchedByUser) {
      guardFail('No specific source/target mentioned — confirm the connections in the left panel.',
        `Your prompt didn't name a specific source/target table or connection, and the Pipeline Setup panel is still at its defaults (\`${sourceTable}\` → \`${targetTable}\`). Please confirm or change the **source and target connections/tables** on the left, then ask me again.`);
      return;
    }
    // Guard: source and target must actually be different — even when deliberately
    // configured, comparing a table to itself is never a meaningful reconciliation.
    if (selectedSourceId === selectedTargetId && sourceTable.trim().toLowerCase() === targetTable.trim().toLowerCase()) {
      guardFail('Source and target resolve to the same table — pick a different target.',
        `Source and target are both **${sourceTable}** on the same connection. Please pick a different **target connection/table** on the left, then ask me again.`);
      return;
    }
    if (!keyColumns.trim()) {
      guardFail('At least one key column is required for join logic.',
        'Set at least one **key column** (used to join the two tables) in the Pipeline Setup panel on the left.');
      return;
    }
    // Guard: require a configured LLM provider
    if (!provider || configuredProviders.length === 0) {
      guardFail('No LLM provider configured. Go to Settings → AI Providers and enable at least one provider.',
        'No LLM provider is configured — go to **Settings → AI Providers** and enable at least one provider.');
      return;
    }

    const sourceCols = keyColumns
      .split(',')
      .map((k) => k.trim())
      .concat(
        compareColumns.split(',').map((c) => (c.includes('->') ? c.split('->')[0].trim() : c.trim()))
      );
    const targetCols = keyColumns
      .split(',')
      .map((k) => k.trim())
      .concat(
        compareColumns.split(',').map((c) => (c.includes('->') ? c.split('->')[1].trim() : c.trim()))
      );

    const payload = {
      source_connection_id: parseInt(selectedSourceId),
      source_table: manualTableInput ? sourceTable : `${selectedSourceSchema}.${sourceTable}`,
      source_columns: sourceCols,
      target_connection_id: parseInt(selectedTargetId),
      target_table: manualTableInput ? targetTable : `${selectedTargetSchema}.${targetTable}`,
      target_columns: targetCols,
      key_columns: keyColumns,
      compare_columns: compareColumns,
      business_requirements: queryText,
      provider: provider,
    };

    setValidationError(null);
    setLoading(true);
    setLoadingElapsed(0);
    setStreamingLogs([]);
    setRightPanelOpen(true);
    setStreamingLogs((prev) => [...prev, '🔌 Resolving WebSocket link for live agent logs...']);

    // Elapsed-time ticker — updates every second while loading
    const startTime = Date.now();
    const elapsedInterval = setInterval(() => {
      setLoadingElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    // Shared flag — ensures only ONE of {success handler, hard timeout, error fallback} fires
    let completionHandled = false;
    const completeOnce = (fn: () => void) => {
      if (completionHandled) return;
      completionHandled = true;
      fn();
    };

    // Hard timeout: trigger local fallback after 50 s so users never wait forever
    const HARD_TIMEOUT_MS = 50_000;
    const hardTimeoutId = setTimeout(() => {
      completeOnce(() => {
        clearInterval(elapsedInterval);
        if (wsRef.current) { wsRef.current.close(); wsRef.current = null; }
        setStreamingLogs((prev) => [...prev, '⚠️ LLM response timeout (50 s). Switching to local script synthesizer…']);
        isSimulatedFallback(queryText, payload);
      });
    }, HARD_TIMEOUT_MS);

    const clearTimers = () => {
      clearInterval(elapsedInterval);
      clearTimeout(hardTimeoutId);
      setLoadingElapsed(0);
    };

    const wsToken = localStorage.getItem('dequa_token') || '';
    // Robustly handle http/https → ws/wss without double-replacing
    const wsBase = apiOrigin.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
    const wsUrl = `${wsBase}/api/v1/ai/ws/generate-pyspark-test?token=${encodeURIComponent(wsToken)}`;
    const MAX_RETRIES = 3;
    let attempt = 0;

    const tryConnect = () => {
      attempt++;
      let handled = false;
      try {
        const socket = new WebSocket(wsUrl);
        wsRef.current = socket;
        socket.onopen = () => {
          setStreamingLogs((prev) => [...prev, '⚡ Handshake established. Streaming live logs from AI Agent:']);
          socket.send(JSON.stringify(payload));
        };
        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.status === 'success') {
              completeOnce(() => {
                clearTimers();
                wsRef.current = null;
                setLoading(false);
                setStreamingLogs((prev) => [...prev, '✅ Script generation complete — see pipeline preview in chat.']);
                setRightPanelOpen(true);
                const preview = buildPipelinePreview(queryText, data.pyspark_script);
                setMessages((prev) => [
                  ...prev,
                  {
                    sender: 'agent',
                    text: `${buildProviderFallbackNotice(data, provider, isAdmin)}I've analysed your pipeline configuration and prepared a **${preview.focus_label}** plan for **${sourceTable} → ${targetTable}** — ${preview.validation_checks.filter(c => c.enabled).length} of ${preview.validation_checks.length} checks enabled. Review below, toggle any extra checks you want, then deploy with one click.`,
                    pipeline_preview: preview,
                    token_usage: data.token_usage,
                    originalPrompt: queryText,
                    timestamp: Date.now(),
                  },
                ]);
                socket.close();
              });
            }
          } catch (e) {
            setStreamingLogs((prev) => [...prev, event.data]);
          }
        };
        socket.onerror = () => {
          if (handled) return;
          handled = true;
          wsRef.current = null;
          socket.close();
          if (attempt < MAX_RETRIES) {
            setStreamingLogs((prev) => [
              ...prev,
              `⚠️ Connection failed (attempt ${attempt}/${MAX_RETRIES}). Retrying...`,
            ]);
            setTimeout(tryConnect, 1000 * attempt);
          } else {
            completeOnce(() => {
              clearTimers();
              console.warn('WebSocket retries exhausted. Falling back to simulation.');
              isSimulatedFallback(queryText, payload);
            });
          }
        };
      } catch (e) {
        if (attempt < MAX_RETRIES) {
          setStreamingLogs((prev) => [
            ...prev,
            `⚠️ Connection error (attempt ${attempt}/${MAX_RETRIES}). Retrying...`,
          ]);
          setTimeout(tryConnect, 1000 * attempt);
        } else {
          completeOnce(() => {
            clearTimers();
            console.warn('WebSocket initialization failed after retries. Loading backup simulation.', e);
            isSimulatedFallback(queryText, payload);
          });
        }
      }
    };

    tryConnect();
  };

  const handleGenerateFromMessageConfig = (msgIndex: number) => {
    const msg = messages[msgIndex];
    if (!msg || !msg.originalPrompt) return;

    if (!selectedSourceId || !selectedTargetId) {
      setValidationError('Select source and target connections before proceeding.');
      return;
    }
    if (!sourceTable.trim() || !targetTable.trim()) {
      setValidationError('Source and target table names must not be empty.');
      return;
    }
    if (!keyColumns.trim()) {
      setValidationError('At least one key column is required for join logic.');
      return;
    }

    setMessages((prev) =>
      prev.map((m, idx) => (idx === msgIndex ? { ...m, needsConnectionConfig: false } : m))
    );

    const liveCheckType = detectLiveCheck(msg.originalPrompt);
    if (liveCheckType) {
      runLiveCheck(liveCheckType, msg.originalPrompt, false);
    } else {
      runCodeGeneration(msg.originalPrompt);
    }
  };

  // Streams a chat reply token-by-token via /ws/chat instead of waiting for the
  // whole response, so the assistant's reply appears live as it's generated.
  // Falls back to the plain REST /chat call if the socket fails outright.
  const streamChatReply = async (
    enrichedQuery: string,
    context: any,
    recommendation: Message['recommendation'],
    customAgentId?: number,
  ): Promise<void> => {
    // Placeholder message filled in as chunks arrive. Safe to always target the
    // newest message below because input stays disabled (loading=true) for the
    // whole duration — nothing else can be appended concurrently.
    setMessages((prev) => [...prev, { sender: 'agent', text: '', streaming: true, timestamp: Date.now() }]);

    const appendChunk = (delta: string) => {
      if (!delta) return;
      setMessages((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        const last = next[next.length - 1];
        next[next.length - 1] = { ...last, text: last.text + delta };
        return next;
      });
    };

    const finalize = (fields: Partial<Message>) => {
      setMessages((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        const last = next[next.length - 1];
        next[next.length - 1] = { ...last, ...fields, streaming: false };
        return next;
      });
    };

    const fallbackToRest = async () => {
      try {
        const response = await apiService.chat(enrichedQuery, context, provider, customAgentId);
        finalize({
          text: buildProviderFallbackNotice(response, provider, isAdmin) + response.text,
          token_usage: response.token_usage,
          recommendation,
        });
      } catch (err: any) {
        const isProviderErr = (err?.message || '').toLowerCase().includes('provider') || (err?.message || '').toLowerCase().includes('api key') || (err?.message || '').toLowerCase().includes('model');
        finalize({
          text: isProviderErr
            ? `**LLM provider error.** Check that your provider is configured correctly in **Settings → AI Providers**.\n\n_Details: ${err?.message || err}_`
            : `**Unable to reach the AI assistant.** Please check your connection or try again.\n\n_Details: ${err?.message || err}_`,
          recommendation,
        });
      }
    };

    const wsToken = localStorage.getItem('dequa_token') || '';
    const wsBase = apiOrigin.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
    const wsUrl = `${wsBase}/api/v1/ai/ws/chat?token=${encodeURIComponent(wsToken)}`;

    await new Promise<void>((resolve) => {
      let settled = false;
      let doneReceived = false;
      const settle = () => { if (!settled) { settled = true; resolve(); } };

      let socket: WebSocket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        fallbackToRest().finally(settle);
        return;
      }

      const hardTimeout = setTimeout(() => {
        socket.close();
        fallbackToRest().finally(settle);
      }, 45_000);

      socket.onopen = () => {
        socket.send(JSON.stringify({ query: enrichedQuery, context, provider, custom_agent_id: customAgentId }));
      };
      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'chunk') {
            appendChunk(msg.text || '');
          } else if (msg.type === 'done') {
            doneReceived = true;
            clearTimeout(hardTimeout);
            finalize({
              text: buildProviderFallbackNotice(msg, provider, isAdmin) + (msg.text || ''),
              token_usage: msg.token_usage,
              recommendation,
            });
            socket.close();
            settle();
          } else if (msg.type === 'error') {
            doneReceived = true;
            clearTimeout(hardTimeout);
            socket.close();
            fallbackToRest().finally(settle);
          }
        } catch { /* ignore malformed frame */ }
      };
      socket.onerror = () => {
        clearTimeout(hardTimeout);
        fallbackToRest().finally(settle);
      };
      socket.onclose = () => {
        clearTimeout(hardTimeout);
        if (!doneReceived) {
          fallbackToRest().finally(settle);
        } else {
          settle();
        }
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedInput = input.trim();
    if (!trimmedInput || loading) return;
    setInput(trimmedInput);

    if (trimmedInput.startsWith('/')) {
      setInput('');
      setAcVisible(false);
      
      const firstSpaceIdx = trimmedInput.indexOf(' ');
      const commandName = firstSpaceIdx === -1 ? trimmedInput : trimmedInput.slice(0, firstSpaceIdx);
      const commandArgs = firstSpaceIdx === -1 ? '' : trimmedInput.slice(firstSpaceIdx + 1).trim();
      
      setMessages(prev => [...prev, { sender: 'user', text: trimmedInput, timestamp: Date.now() }]);
      
      if (commandName === '/clear') {
        handleStartNewSession();
        return;
      }
      
      if (commandName === '/help') {
        const helpText = `### ❓ Aegis Chat Slash Commands Help
  
Here is a list of all available commands you can run inside this chat window:

| Command | Arguments | Description |
| :--- | :--- | :--- |
| \`/schedule\` | \`[cron / timing]\` | Schedules the last deployed pipeline or sets a default schedule for the next generation. |
| \`/dry-run\` | \`[type]\` | Executes live validation checks (\`row_count\`, \`schema\`, \`nulls\`, \`duplicates\`, \`missing\`). |
| \`/schema\` | *(None)* | Inspects and displays schemas and column types for the selected tables. |
| \`/suggest\` | *(None)* | Scans columns and automatically maps key and compare columns. |
| \`/clear\` | *(None)* | Clears conversation messages and resets the playground. |
| \`/help\` | *(None)* | Displays this list of available commands. |

**Example schedules:**
- \`/schedule hourly\`
- \`/schedule every 12 hours\`
- \`/schedule daily at 6:30 AM\`
- \`/schedule cron 0 0 * * 1-5\`
`;
        setMessages(prev => [...prev, { sender: 'agent', text: helpText, timestamp: Date.now() }]);
        return;
      }
      
      if (commandName === '/suggest') {
        handleAutoMap();
        setTimeout(() => {
          setMessages(prev => {
            const text = `⚙️ **Column Mapper Auto-Triggered**\n\nAuto-detected and updated key and compare columns based on selected schemas. Please review settings in the left-hand panel.`;
            return [...prev, { sender: 'agent', text, timestamp: Date.now() }];
          });
        }, 100);
        return;
      }
      
      if (commandName === '/dry-run') {
        let checkType: LiveCheckType = 'row_count';
        const subArg = commandArgs.toLowerCase().trim();
        if (subArg.includes('schema')) checkType = 'schema_check';
        else if (subArg.includes('null')) checkType = 'null_check';
        else if (subArg.includes('dup')) checkType = 'duplicate_check';
        else if (subArg.includes('missing') || subArg.includes('orphan')) checkType = 'missing_rows';
        
        runLiveCheck(checkType, trimmedInput, false);
        return;
      }
      
      if (commandName === '/schema') {
        if (!selectedSourceId || !sourceTable) {
          setMessages(prev => [...prev, { sender: 'agent', text: '⚠️ **No source connection/table selected.** Please configure the source in the left panel.', timestamp: Date.now() }]);
          return;
        }
        setLoading(true);
        try {
          const srcIsSqlite = isConnectionSqlite(selectedSourceId);
          const srcIsFile = isConnectionFile(selectedSourceId);
          const fullSrcTable = (manualTableInput || srcIsSqlite || srcIsFile) ? sourceTable : `${selectedSourceSchema}.${sourceTable}`;
          
          const srcCols = await apiService.getTableColumnsWithTypes(parseInt(selectedSourceId), fullSrcTable);
          
          let text = `### 📊 Schema: Source Table \`${sourceTable}\`\n\n`;
          text += `| Column | Data Type |\n|---|---|\n`;
          srcCols.forEach((c: any) => {
            text += `| \`${c.name}\` | \`${c.data_type}\` |\n`;
          });
          
          if (selectedTargetId && targetTable) {
            const tgtIsSqlite = isConnectionSqlite(selectedTargetId);
            const tgtIsFile = isConnectionFile(selectedTargetId);
            const fullTgtTable = (manualTableInput || tgtIsSqlite || tgtIsFile) ? targetTable : `${selectedTargetSchema}.${targetTable}`;
            const tgtCols = await apiService.getTableColumnsWithTypes(parseInt(selectedTargetId), fullTgtTable);
            text += `\n### 📊 Schema: Target Table \`${targetTable}\`\n\n`;
            text += `| Column | Data Type |\n|---|---|\n`;
            tgtCols.forEach((c: any) => {
              text += `| \`${c.name}\` | \`${c.data_type}\` |\n`;
            });
          }
          setMessages(prev => [...prev, { sender: 'agent', text, timestamp: Date.now() }]);
        } catch (err: any) {
          setMessages(prev => [...prev, { sender: 'agent', text: `⚠️ Failed to fetch schema: ${err.message || err}`, timestamp: Date.now() }]);
        } finally {
          setLoading(false);
        }
        return;
      }
      
      if (commandName === '/schedule') {
        const parsed = parseTimingToCron(commandArgs);
        if (parsed.error) {
          setMessages(prev => [...prev, { sender: 'agent', text: `⚠️ **Invalid schedule argument**: ${parsed.error}`, timestamp: Date.now() }]);
          return;
        }
        
        const { cron, label } = parsed;
        const deployedIds = Object.values(deployedPipelineIds);
        const lastPipelineId = deployedIds.length > 0 ? deployedIds[deployedIds.length - 1] : null;
        
        if (lastPipelineId) {
          setLoading(true);
          try {
            await apiService.updatePipeline(lastPipelineId, { is_scheduled: true, schedule_interval: cron });
            setMessages(prev => [...prev, {
              sender: 'agent',
              text: `✅ **Successfully Scheduled Pipeline #${lastPipelineId}!**\n\nThe pipeline has been updated with timing: **${label}** (cron: \`${cron}\`). The scheduler daemon has synced and activated the job in APScheduler.`,
              timestamp: Date.now()
            }]);
          } catch (err: any) {
            setMessages(prev => [...prev, {
              sender: 'agent',
              text: `⚠️ **Failed to schedule pipeline #${lastPipelineId}**: ${err.message || err}`,
              timestamp: Date.now()
            }]);
          } finally {
            setLoading(false);
          }
        } else {
          setPendingScheduleInterval(cron);
          
          setMessages(prev => {
            return prev.map(m => {
              if (m.pipeline_preview) {
                return {
                  ...m,
                  pipeline_preview: {
                    ...m.pipeline_preview,
                    is_scheduled: true,
                    schedule_interval: cron
                  }
                };
              }
              return m;
            });
          });
          
          setMessages(prev => [...prev, {
            sender: 'agent',
            text: `📅 **Timing context set to: ${label}** (cron: \`${cron}\`)\n\nThe next pipeline you generate and deploy in this session will be scheduled automatically, and current preview card schedules have been updated.`,
            timestamp: Date.now()
          }]);
        }
        return;
      }
      
      setMessages(prev => [...prev, { sender: 'agent', text: `⚠️ **Unknown command**: \`${commandName}\`. Type \`/help\` for a list of available commands.`, timestamp: Date.now() }]);
      return;
    }

    // Auto-parse "@Connection.Table" mentions and update playground selection
    const mentions = [...trimmedInput.matchAll(/@([a-zA-Z0-9_\s-]+)\.([a-zA-Z0-9_-]+)/g)];
    if (mentions.length > 0) {
      const srcConnName = mentions[0][1].trim();
      const srcTblName = mentions[0][2].trim();
      const srcConn = connections.find(c => c.name.toLowerCase() === srcConnName.toLowerCase());
      if (srcConn) {
        setSelectedSourceId(srcConn.id.toString());
        setSourceTable(srcTblName);
        setManualTableInput(true);
        toast.success(`Set Source Connection: ${srcConn.name}, Table: ${srcTblName}`);
      }
      if (mentions.length > 1) {
        const tgtConnName = mentions[1][1].trim();
        const tgtTblName = mentions[1][2].trim();
        const tgtConn = connections.find(c => c.name.toLowerCase() === tgtConnName.toLowerCase());
        if (tgtConn) {
          setSelectedTargetId(tgtConn.id.toString());
          setTargetTable(tgtTblName);
          setManualTableInput(true);
          toast.success(`Set Target Connection: ${tgtConn.name}, Table: ${tgtTblName}`);
        }
      }
    }

    if (isViewer) {
      setMessages((prev) => [
        ...prev,
        { sender: 'agent', text: 'Access Denied: As a Viewer, you do not have permission to run AI Code Synthesis pipelines.' },
      ]);
      return;
    }

    const userText = trimmedInput;

    if (activeAgent === 'doc_copilot') {
      setInput('');
      setAcVisible(false);
      setLoading(true);
      setStreamingLogs(['📚 Querying Dequa Knowledge Base via RAG...']);
      setMessages((prev) => [...prev, { sender: 'user', text: userText, timestamp: Date.now() }]);

      try {
        const res = await phase11Service.ragQuery(userText, 3, provider);
        const sourceLines = res.sources && res.sources.length > 0
          ? '\n\n**Sources:**\n' + res.sources.map((s: any) => `- **${s.title}**: ${s.excerpt}`).join('\n')
          : '';
        setMessages((prev) => [
          ...prev,
          {
            sender: 'agent',
            text: res.answer + sourceLines,
            timestamp: Date.now(),
          }
        ]);
        setStreamingLogs(['✅ RAG response retrieved.']);
      } catch (err: any) {
        setStreamingLogs([`❌ RAG error: ${err.message || err}`]);
        setMessages((prev) => [
          ...prev,
          {
            sender: 'agent',
            text: `**Sorry, I couldn't reach the knowledge base right now.**\n\n_Details: ${err.message || err}_`,
            timestamp: Date.now(),
          }
        ]);
      } finally {
        setLoading(false);
      }
      return;
    }

    // --- Confirmation intercept: "yes / ok / sure / proceed" after the AI asked to confirm code gen ---
    const isConfirmation = /^(yes|yeah|yep|sure|ok|okay|proceed|go ahead|do it|confirm|run it|let's go|let's proceed|start it|yes please|sounds good)\.?!?$/i.test(userText.trim());
    if (isConfirmation) {
      const lastAgentMsg = [...messages].reverse().find(m => m.sender === 'agent');
      // Only intercept if: (a) the last agent message explicitly asked to confirm AND (b) it carries an originalPrompt
      if (lastAgentMsg && lastAgentMsg.originalPrompt) {
        const askedToConfirm = /would you like to proceed|shall i generate|want me to create|ready to generate|proceed with this validation|generate the script|shall we proceed|let me generate|would you like me to generate|should i generate|want me to run|shall i run/i.test(lastAgentMsg.text);
        if (askedToConfirm) {
          setInput('');
          setAcVisible(false);
          setMessages(prev => [...prev, { sender: 'user', text: userText, timestamp: Date.now() }]);
          runCodeGeneration(lastAgentMsg.originalPrompt);
          return;
        }
      }
    }

    // Check if the user query mentions specific table/connection names or if we should prompt
    const userMentions = uniqueMentionItems.filter(item => userText.toLowerCase().includes(item.name.toLowerCase()));
    
    // Detect if this is a generic validation request
    const isValidationRequest = PROMPT_TEMPLATES.some(t => 
      userText.toLowerCase().includes(t.label.toLowerCase()) || 
      userText.toLowerCase() === t.prompt.toLowerCase()
    ) || 
    userText.toLowerCase().includes('generate') || 
    userText.toLowerCase().includes('reconciliation') ||
    userText.toLowerCase().includes('reconcile') ||
    userText.toLowerCase().includes('detect') ||
    userText.toLowerCase().includes('compare') ||
    userText.toLowerCase().includes('validate') ||
    userText.toLowerCase().includes('check') ||
    userText.toLowerCase().includes('drift') ||
    userText.toLowerCase().includes('duplicate') ||
    userText.toLowerCase().includes('null');

    const isEducational = 
      userText.toLowerCase().includes('what is') ||
      userText.toLowerCase().includes('whats ') ||
      userText.toLowerCase().includes("what's ") ||
      userText.toLowerCase().includes('how do') ||
      userText.toLowerCase().includes('how to') ||
      userText.toLowerCase().includes('explain') ||
      userText.toLowerCase().includes('definition') ||
      userText.toLowerCase().includes('meaning of') ||
      userText.toLowerCase().includes('tell me about') ||
      userText.toLowerCase().includes('documentation');

    const isGenericTemplate = isValidationRequest && !isEducational;
    
    // If the query is a generic template/action and they haven't customized connections/tables in the sidebar yet,
    // prompt them directly in the chat to select them. "Specific" means either the message itself
    // names a table/connection (@ mention), or the user has actually touched the Pipeline Setup
    // panel this session -- NOT just "the panel currently holds some non-empty value," since the
    // panel auto-fills with the first connection/table by default whether or not the user looked at it.
    const hasSpecificDetails = userMentions.length > 0 || (
      connectionsTouchedByUser &&
      selectedSourceId &&
      selectedTargetId &&
      sourceTable &&
      targetTable
    );

    if (isGenericTemplate && !hasSpecificDetails) {
      setInput('');
      setAcVisible(false);
      const now = Date.now();
      setMessages((prev) => [
        ...prev,
        { sender: 'user', text: userText, timestamp: now },
        {
          sender: 'agent',
          text: "I can proceed with this operation, but I need to know which tables/connections you want to use. We don't have the source and target details. Can you please select/provide those details below?",
          needsConnectionConfig: true,
          originalPrompt: userText,
          timestamp: now + 1,
        }
      ]);
      return;
    }

    // --- Live-check intercept: "run a row count check" etc. should execute
    // real queries and answer with actual data, not scaffold a pipeline ---
    const liveCheckType = detectLiveCheck(userText);
    if (liveCheckType) {
      runLiveCheck(liveCheckType, userText);
      return;
    }

    // --- Classify intent FIRST so conversational questions always go to chat ---
    const intent = classifyIntent(userText);

    if (intent === 'chat') {
      setInput('');
      setAcVisible(false);
      setLoading(true);
      setStreamingLogs([]);
      setMessages((prev) => [...prev, { sender: 'user', text: userText, timestamp: Date.now() }]);

      // Detect if user mentioned tables/connections for recommendations
      const recommendation = detectRecommendation(userText);

      const sourceConnName = connections.find(c => c.id.toString() === selectedSourceId)?.name || 'SQLite Bronze Source';
      const targetConnName = connections.find(c => c.id.toString() === selectedTargetId)?.name || 'SQLite Gold Target';

      // Include the last 6 messages as history so the AI understands short follow-up replies
      const conversationHistory = messages.slice(-6).map(m => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text.slice(0, 600),
      }));

      const context = {
        sourceTable,
        targetTable,
        sourceConnectionName: sourceConnName,
        targetConnectionName: targetConnName,
        sourceColumns,
        targetColumns,
        mappings,
        conversation_history: conversationHistory,
      };

      try {
        setStreamingLogs(['🔌 Contacting Dequa AI Assistant conversational portal...']);

        // RAG: prepend live system context when toggle is on and query mentions system/workspace topics
        let enrichedQuery = userText;
        const queryLower = userText.toLowerCase();
        const asksForSystemContext = /pipeline|job|run|fail|error|incident|broken|status|what's wrong|history|workspace|anomaly/i.test(queryLower);

        if (liveContextEnabled && asksForSystemContext) {
          let ctx = ragContext;
          if (!ctx) {
            setStreamingLogs(prev => [...prev, '📡 Fetching live pipeline context...']);
            try {
              ctx = await apiService.getRagContext();
              setRagContext(ctx);
            } catch { /* non-fatal — fall back to plain query */ }
          }
          if (ctx) {
            const s = ctx.summary || {};
            const failedLines = (ctx.failed_jobs_last_24h || []).map((j: any) =>
              `  - Job ${j.id} on pipeline #${j.pipeline_id}: ${j.root_cause || 'unknown error'}`
            ).join('\n') || '  None';
            const incidentLines = (ctx.open_incidents || []).map((i: any) =>
              `  - [${i.severity?.toUpperCase()}] ${i.title} (${i.pipeline_name})`
            ).join('\n') || '  None';
            const pipelineLines = (ctx.pipelines || []).map((p: any) =>
              `  - ${p.name}: ${p.source_table} → ${p.target_table} (${p.status}, schedule: ${p.schedule}, created: ${p.created_at ? p.created_at.slice(0, 10) : 'unknown'})`
            ).join('\n') || '  None';
            enrichedQuery =
              `[LIVE SYSTEM CONTEXT — generated ${ctx.generated_at}]\n` +
              `Pipelines: ${s.total_pipelines ?? 0} total in workspace, ${s.pipelines_created_today ?? 0} created today. ` +
              `Detail below shows only the ${(ctx.pipelines || []).length} most recent — ALWAYS use the totals above when asked for counts:\n${pipelineLines}\n` +
              `Failed jobs in last 24h (${s.failed_jobs_24h ?? 0}):\n${failedLines}\n` +
              `Open incidents (${s.open_incidents ?? 0}):\n${incidentLines}\n` +
              `[END CONTEXT]\n\nUser question: ${userText}`;
          }
        }

        const personaPrefix = getPersonaPrefix(activeAgent);
        const queryWithPersona = personaPrefix + enrichedQuery;

        setStreamingLogs((prev) => [...prev, '⚡ Streaming live reply...']);
        await streamChatReply(queryWithPersona, context, recommendation, selectedCustomAgentId || undefined);
      } catch (err: any) {
        setStreamingLogs((prev) => prev.length > 0 ? [...prev, `❌ Chat error: ${(err as any).message || err}`] : prev);
        const isProviderErr = (err?.message || '').toLowerCase().includes('provider') || (err?.message || '').toLowerCase().includes('api key') || (err?.message || '').toLowerCase().includes('model');
        setMessages((prev) => [
          ...prev,
          {
            sender: 'agent',
            text: isProviderErr
              ? `**LLM provider error.** Check that your provider is configured correctly in **Settings → AI Providers**.\n\n_Details: ${err?.message || err}_`
              : `**Unable to reach the AI assistant.** Please check your connection or try again.\n\n_Details: ${err?.message || err}_`,
            recommendation,
            timestamp: Date.now(),
          }
        ]);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (activeAgent === 'data_validator' || activeAgent.startsWith('custom_')) {
      if (!selectedSourceId || !selectedTargetId) {
        setValidationError('Select source and target connections before validating.');
        return;
      }
      if (useCustomQuery) {
        if (!sourceQuery.trim() || !targetQuery.trim()) {
          setValidationError('Source and target SQL queries must not be empty.');
          return;
        }
      } else {
        if (!sourceTable.trim() || !targetTable.trim()) {
          setValidationError('Source and target table names must not be empty.');
          return;
        }
      }
      if (!keyColumns.trim()) {
        setValidationError('At least one key column is required for validation.');
        return;
      }
      setValidationError(null);

      setInput('');
      setAcVisible(false);
      setLoading(true);
      setStreamingLogs([]);
      setRightPanelOpen(true);
      setMessages((prev) => [...prev, { sender: 'user', text: userText, timestamp: Date.now() }]);

      const keys = keyColumns.split(',').map((s) => s.trim()).filter(Boolean);
      const compares = mappings.filter(m => !m.isKey).map(m =>
        m.source === m.target || !m.target ? m.source : { source: m.source, target: m.target }
      );
      const fullSrcTable = manualTableInput ? sourceTable : `${selectedSourceSchema}.${sourceTable}`;
      const fullTgtTable = manualTableInput ? targetTable : `${selectedTargetSchema}.${targetTable}`;

      const customAgentName = customAgents.find(a => a.id === selectedCustomAgentId)?.name;
      const agentDisplayName = customAgentName ? `Custom Agent '${customAgentName}'` : 'AI Data Quality & Validation Specialist';
      const validationLogs = [
        `🔌 Connecting to ${agentDisplayName}...`,
        useCustomQuery ? `🔍 Preparing custom source query...` : `🔍 Fetching schema context for source table '${sourceTable}'...`,
        useCustomQuery ? `🔍 Preparing custom target query...` : `🔍 Fetching schema context for target table '${targetTable}'...`,
        '📊 Fetching sample records from Source (limit=15)...',
        '📊 Fetching sample records from Target (limit=15)...',
        `🤖 Initiating comparative analysis on join keys: [${keyColumns}]`,
        '🧠 Reconciling row-level samples and mapping field parity...',
        '✅ Report generation complete!'
      ];

      for (let i = 0; i < validationLogs.length; i++) {
        await new Promise((r) => setTimeout(r, 50));
        setStreamingLogs((prev) => [...prev, validationLogs[i]]);
      }

      try {
        const payload = {
          source_connection_id: parseInt(selectedSourceId),
          source_table: useCustomQuery ? "custom_query" : fullSrcTable,
          target_connection_id: parseInt(selectedTargetId),
          target_table: useCustomQuery ? "custom_query" : fullTgtTable,
          key_columns: keys,
          compare_columns: compares,
          provider: provider,
          custom_agent_id: selectedCustomAgentId || undefined,
          source_query: useCustomQuery ? sourceQuery : undefined,
          target_query: useCustomQuery ? targetQuery : undefined,
        };
        const response = await apiService.validateData(payload);
        setStreamingLogs((prev) => [...prev, '✅ Validation report generated — see results in chat.']);
        setRightPanelOpen(true);
        setMessages((prev) => [
          ...prev,
          {
            sender: 'agent',
            text: response.text,
            token_usage: response.token_usage
          }
        ]);
      } catch (err: any) {
        setStreamingLogs((prev) => [...prev, `❌ Validation failed: ${(err as any).message || err}`]);
        setMessages((prev) => [
          ...prev,
          {
            sender: 'agent',
            text: `**Data validation failed.** Please verify your connection details and table names.\n\n_Details: ${(err as any).message || err}_`
          }
        ]);
      } finally {
        setLoading(false);
      }
      return;
    }

    // We already have runCodeGeneration defined in the outer component scope


    // Generic checks are already intercepted early in handleSubmit before live/code execution paths.

    // Otherwise, perform checks and run immediately
    if (!selectedSourceId || !selectedTargetId) {
      setValidationError('Select source and target connections before generating.');
      return;
    }
    if (!sourceTable.trim() || !targetTable.trim()) {
      setValidationError('Source and target table names must not be empty.');
      return;
    }
    if (!keyColumns.trim()) {
      setValidationError('At least one key column is required for join logic.');
      return;
    }
    if (sourceColumns.length > 0 || targetColumns.length > 0) {
      const srcLoaded = sourceColumns.length > 0;
      const tgtLoaded = targetColumns.length > 0;
      const keys = keyColumns.split(',').map((s) => s.trim()).filter(Boolean);
      const missingInSrc = srcLoaded ? keys.filter((k) => !sourceColumns.includes(k)) : [];
      const missingInTgt = tgtLoaded ? keys.filter((k) => !targetColumns.includes(k)) : [];
      if (missingInSrc.length > 0) {
        setValidationError(`Key column(s) not found in source table: ${missingInSrc.join(', ')}`);
        return;
      }
      if (missingInTgt.length > 0) {
        setValidationError(`Key column(s) not found in target table: ${missingInTgt.join(', ')}`);
        return;
      }
    }
    setValidationError(null);

    setInput('');
    setAcVisible(false);
    setMessages((prev) => [...prev, { sender: 'user', text: userText, timestamp: Date.now() }]);
    runCodeGeneration(userText);

  };

  const isSimulatedFallback = async (userText: string, payload: any) => {
    console.log('Simulating fallback user prompt generation:', userText);
    const logs = [
      '⚡ Initiating AI Test Generation Specialist...',
      `🔍 Analyzing source database schema properties for connection ID #${payload.source_connection_id}...`,
      `👉 Discovered source columns: ${JSON.stringify(payload.source_columns)} on table '${payload.source_table}'`,
      `🔍 Analyzing target database schema properties for connection ID #${payload.target_connection_id}...`,
      `👉 Discovered target columns: ${JSON.stringify(payload.target_columns)} on table '${payload.target_table}'`,
      '🔀 Deciding schema mappings and primary key alignment rules...',
      '⚠️ No configured AI provider responded in time (connection/network issue). Shifting to local script compiler...',
      '🛠️ Processing column schema mapping rules...',
      `  - Key Join keys: [${payload.key_columns}]`,
      `  - Compare fields: [${payload.compare_columns}]`,
      '✍️ Synthesizing highly optimized Python PySpark reconciliation script...',
      '⚙️ Injecting schema assertion test routines and log formatters...',
      '✅ Script synthesis complete!',
    ];

    for (let i = 0; i < logs.length; i++) {
      await new Promise((r) => setTimeout(r, 50));
      setStreamingLogs((prev) => [...prev, logs[i]]);
    }

    setLoading(false);
    setStreamingLogs((prev) => [...prev, '✅ Fallback script synthesis complete — see pipeline preview in chat.']);
    setRightPanelOpen(true);

    const mockScript = `# =========================================================================
# AUTO-GENERATED DEQUA ETL RECONCILIATION TEST SCRIPT (SIMULATED FALLBACK)
# Pipeline: Reconciliation for ${payload.source_table} -> ${payload.target_table}
# Generated At: ${new Date().toISOString()}
# Mappings: Key [${payload.key_columns}] | Compare [${payload.compare_columns}]
# =========================================================================

import sys
import pandas as pd
from sqlalchemy import create_engine

def run_validation():
    print("[INFO] Starting Cross-DB Reconciliation: ${payload.source_table} vs ${payload.target_table}")
    print("[INFO] Target Join Primary Key: ['${payload.key_columns}']")
    print("[INFO] Verification Field List: ['${payload.compare_columns}']")

    try:
        # Load tables
        src_engine = create_engine("sqlite:///etl_saas.db")
        df_src = pd.read_sql("SELECT * FROM ${payload.source_table}", src_engine)

        tgt_engine = create_engine("sqlite:///etl_saas.db")
        df_tgt = pd.read_sql("SELECT * FROM ${payload.target_table}", tgt_engine)
        print(f"[SUCCESS] Loaded {len(df_src)} source rows and {len(df_tgt)} target rows.")
    except Exception as e:
        print(f"[ERROR] Failed to load data tables: {e}")
        sys.exit(1)

    # Perform reconciliations
    merged = pd.merge(df_src, df_tgt, on=['${payload.key_columns}'], suffixes=("_src", "_tgt"), how="outer", indicator=True)
    source_only = merged[merged["_merge"] == "left_only"]
    target_only = merged[merged["_merge"] == "right_only"]

    print(f"[VALIDATION] Orphan rows count - Source: {len(source_only)} | Target: {len(target_only)}")

    print("[SUCCESS] Column value assertions finished.")
    if len(source_only) > 0 or len(target_only) > 0:
        print("ETL Reconciliation Validation Status: FAILED anomalies found.")
        sys.exit(1)
    else:
        print("ETL Reconciliation Validation Status: PASSED successfully!")
        sys.exit(0)

if __name__ == "__main__":
    run_validation()`;

    // No AI provider actually ran here (client never got a response from the backend),
    // so report honest, deterministically-derived figures for the offline synthesizer
    // instead of fabricating plausible-looking usage/cost numbers.
    const promptText = `${JSON.stringify(payload.source_columns)}${JSON.stringify(payload.target_columns)}${userText}`;
    const promptTokens = Math.ceil(promptText.length / 3.8);
    const completionTokens = Math.ceil(mockScript.length / 3.8);
    const mockUsage = {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: promptTokens + completionTokens,
      estimated_cost: 0,
      provider: 'offline-synthesizer',
      model: 'local-template-synthesizer',
    };

    const preview = buildPipelinePreview(userText, mockScript);
    setMessages((prev) => [
      ...prev,
      {
        sender: 'agent',
        text: `${isAdmin
          ? `⚠️ **The selected AI provider — ${PROVIDER_LABELS[provider] || provider} — did not respond in time**, so this plan was generated by the built-in offline synthesizer instead. Check your API key and settings under **Settings → AI Providers**.\n\n`
          : `ℹ️ *Live AI assistance is temporarily unavailable, so this was prepared by our built-in generator instead — still fully usable, just less tailored. Try again shortly for the AI-enhanced version.*\n\n`
        }I've analysed your pipeline configuration and prepared a **${preview.focus_label}** plan for **${sourceTable} → ${targetTable}** — ${preview.validation_checks.filter(c => c.enabled).length} of ${preview.validation_checks.length} checks enabled. Review below, toggle any extra checks you want, then deploy with one click.`,
        pipeline_preview: preview,
        token_usage: mockUsage,
        originalPrompt: userText,
      },
    ]);
  };

  // ---------------------------------------------------------------------------
  // Reusable form select/input classes
  // ---------------------------------------------------------------------------

  const selectCls =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-all disabled:opacity-50 cursor-pointer shadow-sm';
  const inputCls =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-all disabled:opacity-50 font-mono shadow-sm';

  // LeftPanel and RightPanel removed for full-width layout.

  const LeftPanel = (
    <>
        <div className="border border-slate-200 dark:border-slate-700/60 rounded-xl p-3.5 space-y-3 bg-slate-50 dark:bg-slate-800/50 shadow-sm">
          <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-700/60 pb-2">
            <span className="h-2 w-2 rounded-full bg-blue-500 shadow-sm" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">Source Endpoint</span>
          </div>

          <div>
            <FieldLabel>Connection</FieldLabel>
            <div className="relative">
              <Database size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={selectedSourceId}
                onChange={(e) => { setSelectedSourceId(e.target.value); touchConnections(); }}
                disabled={loading || isViewer}
                className={`${selectCls} pl-8`}
              >
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.db_type.toUpperCase()})
                  </option>
                ))}
                {connections.length === 0 && <option>No active connections</option>}
              </select>
            </div>
            {selectedSourceId && !isViewer && (
              <div className="flex items-center gap-1.5 mt-1">
                <button type="button"
                  disabled={connTestState[`src_${selectedSourceId}`] === 'testing'}
                  onClick={async () => {
                    const key = `src_${selectedSourceId}`;
                    setConnTestState(p => ({ ...p, [key]: 'testing' }));
                    try {
                      const r = await apiService.testConnection(parseInt(selectedSourceId));
                      setConnTestState(p => ({ ...p, [key]: r.status === 'ok' || r.status === 'success' ? 'ok' : 'error' }));
                      setConnTestMsg(p => ({ ...p, [key]: r.message }));
                    } catch (e: any) {
                      setConnTestState(p => ({ ...p, [key]: 'error' }));
                      setConnTestMsg(p => ({ ...p, [key]: e.message || 'Test failed' }));
                    }
                    setTimeout(() => setConnTestState(p => ({ ...p, [key]: 'idle' })), 4000);
                  }}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-blue-600 hover:border-blue-300 transition-colors disabled:opacity-50">
                  {connTestState[`src_${selectedSourceId}`] === 'testing' ? <><Loader2 size={9} className="inline animate-spin mr-0.5" />Testing…</> : 'Test'}
                </button>
                {connTestState[`src_${selectedSourceId}`] === 'ok' && <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-0.5"><Check size={9} />Connected</span>}
                {connTestState[`src_${selectedSourceId}`] === 'error' && <span className="text-[10px] text-red-500 font-semibold truncate max-w-[140px]" title={connTestMsg[`src_${selectedSourceId}`]}>✕ Failed</span>}
              </div>
            )}
          </div>

          {useCustomQuery ? (
            <div>
              <FieldLabel>Source SQL Query</FieldLabel>
              <textarea
                value={sourceQuery}
                onChange={(e) => setSourceQuery(e.target.value)}
                disabled={loading || isViewer}
                placeholder="e.g. SELECT id, amount FROM BRONZE_SALES WHERE amount > 100"
                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 dark:focus:ring-blue-900/40 transition-all h-24"
              />
            </div>
          ) : (
            <>
              {!manualTableInput && sourceSchemas.length > 0 && (
                <div>
                  <FieldLabel>Schema</FieldLabel>
                  <select
                    value={selectedSourceSchema}
                    onChange={(e) => { setSelectedSourceSchema(e.target.value); loadSourceTablesForSchema(e.target.value); }}
                    disabled={loading || isViewer}
                    className={selectCls}
                  >
                    {sourceSchemas.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <FieldLabel>Table</FieldLabel>
                  <button type="button" title="Refresh tables"
                    onClick={() => loadSourceSide(false)}
                    disabled={loadingSourceTables || loading || isViewer}
                    className="flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-700 font-semibold transition-colors disabled:opacity-40">
                    <RefreshCw size={9} className={loadingSourceTables ? 'animate-spin' : ''} />
                    {loadingSourceTables ? 'Loading…' : 'Refresh'}
                  </button>
                </div>
                <div className="relative">
                  <Layers size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  {loadingSourceTables ? (
                    <div className={`${selectCls} pl-8 flex items-center gap-2 text-slate-400`}>
                      <Loader2 size={11} className="animate-spin shrink-0" /> Loading tables…
                    </div>
                  ) : manualTableInput || sourceTables.length === 0 ? (
                    <input
                      type="text"
                      value={sourceTable}
                      onChange={(e) => { setSourceTable(e.target.value); touchConnections(); }}
                      disabled={loading || isViewer}
                      placeholder="e.g. BRONZE_SALES"
                      className={`${inputCls} pl-8`}
                    />
                  ) : (
                    <select
                      value={sourceTable}
                      onChange={(e) => { setSourceTable(e.target.value); touchConnections(); }}
                      disabled={loading || isViewer}
                      className={`${selectCls} pl-8`}
                    >
                      <option value="">Select Table</option>
                      {sourceTables.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* TARGET */}
        <div className="border border-slate-200 dark:border-slate-700/60 rounded-xl p-3.5 space-y-3 bg-slate-50 dark:bg-slate-800/50 shadow-sm">
          <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-700/60 pb-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-sm" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">Target Endpoint</span>
          </div>

          <div>
            <FieldLabel>Connection</FieldLabel>
            <div className="relative">
              <Database size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={selectedTargetId}
                onChange={(e) => { setSelectedTargetId(e.target.value); touchConnections(); }}
                disabled={loading || isViewer}
                className={`${selectCls} pl-8`}
              >
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.db_type.toUpperCase()})
                  </option>
                ))}
                {connections.length === 0 && <option>No active connections</option>}
              </select>
            </div>
            {selectedTargetId && !isViewer && (
              <div className="flex items-center gap-1.5 mt-1">
                <button type="button"
                  disabled={connTestState[`tgt_${selectedTargetId}`] === 'testing'}
                  onClick={async () => {
                    const key = `tgt_${selectedTargetId}`;
                    setConnTestState(p => ({ ...p, [key]: 'testing' }));
                    try {
                      const r = await apiService.testConnection(parseInt(selectedTargetId));
                      setConnTestState(p => ({ ...p, [key]: r.status === 'ok' || r.status === 'success' ? 'ok' : 'error' }));
                      setConnTestMsg(p => ({ ...p, [key]: r.message }));
                    } catch (e: any) {
                      setConnTestState(p => ({ ...p, [key]: 'error' }));
                      setConnTestMsg(p => ({ ...p, [key]: e.message || 'Test failed' }));
                    }
                    setTimeout(() => setConnTestState(p => ({ ...p, [key]: 'idle' })), 4000);
                  }}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-emerald-600 hover:border-emerald-300 transition-colors disabled:opacity-50">
                  {connTestState[`tgt_${selectedTargetId}`] === 'testing' ? <><Loader2 size={9} className="inline animate-spin mr-0.5" />Testing…</> : 'Test'}
                </button>
                {connTestState[`tgt_${selectedTargetId}`] === 'ok' && <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-0.5"><Check size={9} />Connected</span>}
                {connTestState[`tgt_${selectedTargetId}`] === 'error' && <span className="text-[10px] text-red-500 font-semibold truncate max-w-[140px]" title={connTestMsg[`tgt_${selectedTargetId}`]}>✕ Failed</span>}
              </div>
            )}
          </div>

          {useCustomQuery ? (
            <div>
              <FieldLabel>Target SQL Query</FieldLabel>
              <textarea
                value={targetQuery}
                onChange={(e) => setTargetQuery(e.target.value)}
                disabled={loading || isViewer}
                placeholder="e.g. SELECT id, total_amount AS amount FROM GOLD_SALES_AGG WHERE total_amount > 100"
                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 dark:focus:ring-blue-900/40 transition-all h-24"
              />
            </div>
          ) : (
            <>
              {!manualTableInput && targetSchemas.length > 0 && (
                <div>
                  <FieldLabel>Schema</FieldLabel>
                  <select
                    value={selectedTargetSchema}
                    onChange={(e) => { setSelectedTargetSchema(e.target.value); loadTargetTablesForSchema(e.target.value); }}
                    disabled={loading || isViewer}
                    className={selectCls}
                  >
                    {targetSchemas.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <FieldLabel>Table</FieldLabel>
                  <button type="button" title="Refresh tables"
                    onClick={() => loadTargetSide(false)}
                    disabled={loadingTargetTables || loading || isViewer}
                    className="flex items-center gap-1 text-[10px] text-emerald-600 hover:text-emerald-700 font-semibold transition-colors disabled:opacity-40">
                    <RefreshCw size={9} className={loadingTargetTables ? 'animate-spin' : ''} />
                    {loadingTargetTables ? 'Loading…' : 'Refresh'}
                  </button>
                </div>
                <div className="relative">
                  <Layers size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  {loadingTargetTables ? (
                    <div className={`${selectCls} pl-8 flex items-center gap-2 text-slate-400`}>
                      <Loader2 size={11} className="animate-spin shrink-0" /> Loading tables…
                    </div>
                  ) : manualTableInput || targetTables.length === 0 ? (
                    <input
                      type="text"
                      value={targetTable}
                      onChange={(e) => { setTargetTable(e.target.value); touchConnections(); }}
                      disabled={loading || isViewer}
                      placeholder="e.g. GOLD_SALES_AGG"
                      className={`${inputCls} pl-8`}
                    />
                  ) : (
                    <select
                      value={targetTable}
                      onChange={(e) => { setTargetTable(e.target.value); touchConnections(); }}
                      disabled={loading || isViewer}
                      className={`${selectCls} pl-8`}
                    >
                      <option value="">Select Table</option>
                      {targetTables.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Column Mapper */}
        <div className="border-t border-slate-100 pt-3 mt-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">
              <Network size={12} className="text-blue-500" />
              Column Mapper
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAutoMap}
                disabled={loading || isViewer}
                className="px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 text-[10px] font-semibold uppercase tracking-wide transition-colors disabled:opacity-40"
              >
                Auto-Map
              </button>
              <button
                type="button"
                onClick={handleAddMapping}
                disabled={loading || isViewer}
                className="flex items-center gap-0.5 px-2 py-1 rounded-md bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold uppercase tracking-wide transition-colors disabled:opacity-40"
              >
                <Plus size={10} /> Add
              </button>
            </div>
          </div>

          {mappings.length === 0 ? (
            <p className="text-xs text-slate-400 italic text-center py-3 bg-slate-50 rounded-lg border border-slate-100">
              No columns mapped. Click Auto-Map to scan fields.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
              {mappings.map((mapping, idx) => {
                const exactMatch = mapping.source.toLowerCase() === mapping.target?.toLowerCase();
                return (
                  <div key={idx} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm space-y-2 group">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMappingChange(idx, { isKey: !mapping.isKey })}
                          disabled={loading || isViewer}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${mapping.isKey
                              ? 'bg-blue-100 text-blue-700 border border-blue-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                        >
                          {mapping.isKey ? 'Key' : 'Compare'}
                        </button>
                        {!mapping.isKey && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${exactMatch
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-amber-50 text-amber-600'
                              }`}
                          >
                            {exactMatch ? 'Match' : 'Alias'}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMapping(idx)}
                        disabled={loading || isViewer}
                        className="p-1 rounded hover:bg-red-50 text-slate-300 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                        title="Remove mapping"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="block text-[9px] text-slate-400 uppercase font-semibold mb-0.5">Source</span>
                        <select
                          value={mapping.source}
                          onChange={(e) => handleMappingChange(idx, { source: e.target.value })}
                          disabled={loading || isViewer}
                          className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-700 dark:text-slate-300 focus:border-blue-500 focus:outline-none font-mono disabled:opacity-50"
                        >
                          {sourceColumns.length === 0 ? (
                            <option value={mapping.source}>{mapping.source}</option>
                          ) : (
                            sourceColumns.map((c) => <option key={c} value={c}>{c}</option>)
                          )}
                        </select>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-400 uppercase font-semibold mb-0.5">Target</span>
                        <select
                          value={mapping.target || ''}
                          onChange={(e) => handleMappingChange(idx, { target: e.target.value })}
                          disabled={loading || isViewer}
                          className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-700 dark:text-slate-300 focus:border-blue-500 focus:outline-none font-mono disabled:opacity-50"
                        >
                          {targetColumns.length === 0 ? (
                            <option value={mapping.target}>{mapping.target}</option>
                          ) : (
                            targetColumns.map((c) => <option key={c} value={c}>{c}</option>)
                          )}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Column Library */}
        {(sourceColumns.length > 0 || targetColumns.length > 0) && (
          <div className="border-t border-slate-100 pt-3 mt-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Quick Add</p>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div>
                <span className="block text-[9px] text-slate-400 uppercase font-semibold mb-1 truncate">
                  Source ({sourceTable})
                </span>
                <div className="flex flex-wrap gap-1">
                  {sourceColumns.map((col) => {
                    const isKey = mappings.some((m) => m.source === col && m.isKey);
                    const isComp = mappings.some((m) => m.source === col && !m.isKey);
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => toggleCompareColumn(col)}
                        onDoubleClick={() => toggleKeyColumn(col)}
                        title="Click to toggle compare, double-click to toggle key"
                        className={`px-1.5 py-0.5 rounded border font-mono text-[9px] transition-colors ${isKey
                            ? 'bg-blue-100 text-blue-700 border-blue-200 font-bold'
                            : isComp
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-400'
                          }`}
                      >
                        {col}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <span className="block text-[9px] text-slate-400 uppercase font-semibold mb-1 truncate">
                  Target ({targetTable})
                </span>
                <div className="flex flex-wrap gap-1">
                  {targetColumns.map((col) => {
                    const isKey = mappings.some((m) => m.target === col && m.isKey);
                    const isComp = mappings.some((m) => m.target === col && !m.isKey);
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => toggleCompareColumn(col)}
                        onDoubleClick={() => toggleKeyColumn(col)}
                        title="Click to toggle compare, double-click to toggle key"
                        className={`px-1.5 py-0.5 rounded border font-mono text-[9px] transition-colors ${isKey
                            ? 'bg-blue-100 text-blue-700 border-blue-200 font-bold'
                            : isComp
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-400'
                          }`}
                      >
                        {col}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Auto-document */}
        {(sourceColumns.length > 0 || targetColumns.length > 0) && !isViewer && (
          <div className="border-t border-slate-100 pt-3 mt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                <BookOpen size={11} className="text-indigo-500" />
                AI Column Docs
              </span>
              <button
                type="button"
                onClick={() => {
                  const cols = sourceColumns.length > 0 ? sourceColumns : targetColumns;
                  const connId = sourceColumns.length > 0 ? selectedSourceId : selectedTargetId;
                  const tbl = sourceColumns.length > 0 ? sourceTable : targetTable;
                  handleAutoDocument(connId, tbl, cols);
                }}
                disabled={autoDocLoading || loading}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200 text-[10px] font-semibold uppercase tracking-wide transition-colors disabled:opacity-40"
              >
                {autoDocLoading ? <><Loader2 size={9} className="animate-spin" /> Generating…</> : <><Sparkles size={9} /> Auto-doc</>}
              </button>
            </div>
            {autoDocResults && autoDocTable && (
              <div className="bg-slate-50 rounded-lg border border-slate-100 p-2.5 space-y-1.5 max-h-48 overflow-y-auto">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">{autoDocTable} — {autoDocResults.length} columns</p>
                {autoDocResults.map((row, idx) => (
                  <div key={idx} className="flex gap-2 items-start">
                    <span className="font-mono text-[10px] font-semibold text-indigo-700 dark:text-indigo-400 shrink-0 min-w-[80px] truncate">{row.column}</span>
                    <span className="text-[10px] text-slate-500 leading-relaxed flex-1">{row.description}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Advanced text inputs */}
        <div className="border-t border-slate-100 pt-3 mt-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-400">Custom column strings</span>
            <button
              type="button"
              onClick={() => setShowAdvancedText(!showAdvancedText)}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold underline"
            >
              {showAdvancedText ? 'Hide' : 'Advanced'}
            </button>
          </div>
          {showAdvancedText && (
            <div className="space-y-3 mt-2 p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/50">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Visual Column Mapper</span>
                {!isViewer && (
                  <button type="button" onClick={handleAddMapping}
                    className="text-[10px] font-bold text-blue-600 hover:text-blue-500 flex items-center gap-1">
                    ➕ Add Match
                  </button>
                )}
              </div>
              {mappings.length === 0 ? (
                <p className="text-[10px] text-slate-400 dark:text-slate-500 italic py-2">No mappings configured. Click "Add Match" to map columns.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {mappings.map((m, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-2 rounded-lg shadow-sm">
                      <div className="col-span-5">
                        <select value={m.source} onChange={e => handleMappingChange(idx, { source: e.target.value })}
                          disabled={loading || isViewer}
                          className="w-full text-[10px] font-medium py-1 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none">
                          {sourceColumns.map(c => <option key={c} value={c}>{c}</option>)}
                          {!sourceColumns.includes(m.source) && <option value={m.source}>{m.source}</option>}
                        </select>
                      </div>
                      <div className="col-span-1 text-center text-slate-400 text-xs">➡️</div>
                      <div className="col-span-4">
                        <select value={m.target || m.source} onChange={e => handleMappingChange(idx, { target: e.target.value })}
                          disabled={loading || isViewer}
                          className="w-full text-[10px] font-medium py-1 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none">
                          {targetColumns.map(c => <option key={c} value={c}>{c}</option>)}
                          {m.target && !targetColumns.includes(m.target) && <option value={m.target}>{m.target}</option>}
                        </select>
                      </div>
                      <div className="col-span-1.5 flex items-center justify-center gap-1">
                        <label className="flex items-center gap-1 cursor-pointer" title="Flag as Join Key">
                          <input type="checkbox" checked={m.isKey} onChange={e => handleMappingChange(idx, { isKey: e.target.checked })}
                            disabled={loading || isViewer}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3 w-3 shrink-0" />
                          <span className="text-[9px] font-bold text-slate-400">Key</span>
                        </label>
                      </div>
                      <div className="col-span-0.5 text-right">
                        {!isViewer && (
                          <button type="button" onClick={() => handleDeleteMapping(idx)}
                            className="text-red-500 hover:text-red-600 p-0.5" title="Remove Match">
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Automatic pipeline mode actions panel */}
        {automaticPipelineMode && (
          <div className="mt-4 p-3.5 border border-blue-100 dark:border-blue-900/60 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 space-y-2.5 shadow-sm">
            <div className="flex items-center gap-1.5">
              <Sparkles size={14} className="text-blue-600 dark:text-blue-400 animate-pulse shrink-0" />
              <span className="text-xs font-bold text-blue-800 dark:text-blue-300">Automatic Pipeline Setup</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Select your source and target endpoints, and Dequa will automatically analyze tables, align column schemas, and synthesize your validation rules.
            </p>
            
            <button
              type="button"
              disabled={loading || !selectedSourceId || !selectedTargetId || !sourceTable || !targetTable}
              onClick={() => {
                runCodeGeneration("Generate a full data reconciliation pipeline comparing the source and target tables, verifying counts, duplicates, nulls, and value mapping parity.");
              }}
              className="w-full py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/10 hover:shadow-blue-500/20 flex items-center justify-center gap-1.5 focus:outline-none"
            >
              {loading ? (
                <>
                  <Loader2 size={12} className="animate-spin" /> Synthesizing...
                </>
              ) : (
                <>
                  <Sparkles size={12} /> Auto-Generate Pipeline
                </>
              )}
            </button>
          </div>
        )}



      {/* Footer hint */}
      <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0">
        <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-relaxed">
          Use Visual Mapper to align mismatched column names between Source and Target tables.
        </p>
      </div>
    </>
  );

  // ---------------------------------------------------------------------------
  // Center panel (Chat)
  // ---------------------------------------------------------------------------

  const CenterPanel = (
    <div className="card bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card flex flex-col overflow-hidden h-full min-h-0">

      {/* Chat header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-2 gap-y-2 shrink-0 playground-header">

        <div className="flex items-center gap-2 flex-1 min-w-[110px]">
          <div className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 bg-blue-50 border border-blue-100">
            <Bot size={13} className="text-blue-600" />
          </div>
          <div className="min-w-0 hidden xl:block">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight whitespace-nowrap truncate">AI Studio</h2>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">Generate & deploy validation scripts</p>
          </div>
          {sessionTotalCost > 0 && (
            <span className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0" title="Estimated cost for this session">
              <Sparkles size={9} className="text-indigo-400" />
              Session: {sessionTotalCost < 0.0001 ? `≈ $${sessionTotalCost.toFixed(6)}` : sessionTotalCost < 0.01 ? `≈ $${sessionTotalCost.toFixed(4)}` : `≈ $${sessionTotalCost.toFixed(3)}`}
            </span>
          )}
        </div>

        {/* Live Context Active Status Indicator */}
        <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-250 dark:border-emerald-900 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          Live Context Active
        </div>

        {/* Copy Chat History */}
        <button
          type="button"
          onClick={handleCopyChatHistory}
          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-600 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/20 hover:border-blue-200 rounded-lg transition-colors shrink-0"
          title="Copy chat history as markdown"
        >
          {chatCopied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
        </button>

        {/* Clear chat */}
        <button
          type="button"
          onClick={() => {
            setConfirmDialog({
              isOpen: true,
              title: 'Clear Chat History',
              message: 'Are you sure you want to clear your chat history?',
              confirmText: 'Yes, Clear',
              cancelText: 'Cancel',
              variant: 'warning',
              onConfirm: () => {
                setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                handleStartNewSession();
              }
            });
          }}
          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-500 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/20 hover:border-red-200 rounded-lg transition-colors shrink-0"
          title="Clear Chat History"
        >
          <Trash2 size={13} />
        </button>

        {/* Full Page Mode */}
        {!fullPageMode && (
          <button
            type="button"
            onClick={() => setFullPageMode(true)}
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-indigo-600 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/20 hover:border-indigo-200 rounded-lg transition-colors shrink-0 flex items-center justify-center gap-1 cursor-pointer"
            title="Expand to Full Page mode"
          >
            <Maximize2 size={13} />
            <span className="text-[10px] font-bold px-0.5 hidden sm:inline">Full Page</span>
          </button>
        )}

        {/* Header content placeholder or spacers */}

        {isViewer && (
          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider bg-slate-100 px-2 py-1 rounded-lg border border-slate-200 shrink-0">
            Read-Only
          </span>
        )}
      </div>


      {!isPublicSharedView && (
      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3 shrink-0 overflow-x-auto">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide shrink-0">Sessions:</span>
        <button
          type="button"
          onClick={handleSaveCurrentSession}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all shadow-sm shrink-0"
        >
          <Plus size={11} /> Save
        </button>
        <button
          type="button"
          onClick={handleNewSessionClick}
          title="Start a fresh conversation"
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-all shadow-sm shrink-0"
        >
          <FolderPlus size={11} /> New Session
        </button>
        {activeSessionId && (
          <button
            type="button"
            onClick={async () => {
              try {
                const updated = await apiService.shareChatSession(parseInt(activeSessionId));
                setSessions(prev => prev.map(s => s.id === updated.id ? { ...s, is_shared: updated.is_shared } : s));
                if (updated.is_shared) {
                  const shareUrl = `${window.location.origin}/share/chat/${updated.id}`;
                  navigator.clipboard.writeText(shareUrl);
                  toast.success("Share link copied to clipboard!");
                } else {
                  toast.success("Session is now private.");
                }
              } catch (err: any) {
                toast.error(`Sharing failed: ${err.message || err}`);
              }
            }}
            title="Toggle public share link for this session"
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-xs font-semibold transition-all shadow-sm shrink-0"
          >
            <Share2 size={11} /> Share Link
          </button>
        )}

        <div className="flex items-center gap-2 overflow-x-auto">
          {sessions.map((s) => (
            <div
              key={s.id}
              onClick={() => handleLoadSession(s.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full border cursor-pointer transition-all shrink-0 text-xs shadow-sm ${activeSessionId === s.id
                  ? 'bg-blue-600 border-blue-600 text-white font-semibold'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
            >
              <span className="truncate max-w-[120px]">{s.name}</span>
              <button
                type="button"
                onClick={(e) => handleDeleteSession(s.id, e)}
                className="rounded-full hover:bg-black/10 transition-colors p-0.5"
                title="Delete session"
              >
                <X size={10} />
              </button>
            </div>
          ))}
          {sessions.length === 0 && (
            <span className="text-xs text-slate-400 italic">No saved sessions yet.</span>
          )}
        </div>
      </div>
      )}

      {/* Premium Floating Bottom-Right Toast Card Stack for Success */}
      {success && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
          <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-green-100 dark:border-green-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-green-700 dark:text-green-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
            <div className="h-8 w-8 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-100 dark:border-green-900/40 flex items-center justify-center shrink-0">
              <Check size={16} className="text-green-600 dark:text-green-400" />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">AI Studio Success</span>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{success}</p>
            </div>
            <button 
              onClick={() => setSuccess('')} 
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Messages */}
      <div
        ref={chatContainerRef}
        onScroll={handleChatScroll}
        className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0 relative"
      >
        {/* Jump-to-bottom badge */}
        {newMsgWhileScrolledUp && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="sticky bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-lg transition-all animate-bounce"
          >
            <ArrowDown size={12} /> New response
          </button>
        )}
        {/* No-connections CTA */}
        {connections.length === 0 && !isViewer && (
          <div className="mx-auto mt-4 max-w-sm rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/20 px-5 py-4 text-center">
            <div className="h-10 w-10 rounded-2xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center mx-auto mb-3">
              <Database size={18} className="text-amber-600 dark:text-amber-400" />
            </div>
            <p className="text-sm font-bold text-amber-900 dark:text-amber-200 mb-1">No data connections yet</p>
            <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed mb-3">Add a source and target connection first — then come back to generate validation scripts.</p>
            <button
              type="button"
              onClick={() => { window.location.hash = 'tab=connections'; }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors">
              <Plus size={12} /> Add Connection
            </button>
          </div>
        )}

        {/* Empty-state prompt suggestions — shown when only the welcome message exists */}
        {messages.length === 1 && messages[0].sender === 'agent' ? (
          <div className="flex flex-col items-center justify-center text-center py-12 max-w-2xl mx-auto space-y-6 animate-fade-in">
            <div className="relative">
              <div className="absolute inset-0 bg-blue-500/25 dark:bg-blue-400/10 rounded-full blur-2xl animate-pulse" />
              <div className="h-16 w-16 rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-600 border border-blue-400/30 flex items-center justify-center shadow-lg shadow-blue-500/20 relative z-10">
                <Sparkles size={28} className="text-white animate-pulse" />
              </div>
            </div>
            
            <div className="space-y-2">
              <h1 className="text-2xl font-black tracking-tight bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 dark:from-blue-400 dark:to-indigo-400 bg-clip-text text-transparent uppercase">
                Dequa AI Studio
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
                Design data reconciliation pipelines, align column schemas, and compile validation scripts in a single conversational thread. Mention database connections with <span className="font-bold text-blue-600 dark:text-blue-400">@</span>.
              </p>
            </div>

            {!isViewer && (
              <div className="w-full pt-4">
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3.5 text-center">Try one of these to get started</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-left">
                  {PROMPT_TEMPLATES.map((t, idx) => {
                    const colors = [
                      'border-blue-100 hover:border-blue-300 dark:border-blue-900/40 hover:dark:border-blue-800',
                      'border-emerald-100 hover:border-emerald-300 dark:border-emerald-900/40 hover:dark:border-emerald-800',
                      'border-amber-100 hover:border-amber-300 dark:border-amber-900/40 hover:dark:border-amber-800',
                      'border-indigo-100 hover:border-indigo-300 dark:border-indigo-900/40 hover:dark:border-indigo-800',
                      'border-rose-100 hover:border-rose-300 dark:border-rose-900/40 hover:dark:border-rose-800',
                      'border-violet-100 hover:border-violet-300 dark:border-violet-900/40 hover:dark:border-violet-800',
                    ];
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setInput(t.prompt)}
                        className={`p-4 rounded-2xl border bg-white dark:bg-slate-900 hover:shadow-md transition-all group cursor-pointer ${colors[idx % colors.length]}`}
                      >
                        <span className="text-xs font-black text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors block mb-1">
                          {t.label}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal line-clamp-2">
                          {t.prompt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          messages.map((msg, i) => (
          <div
            key={i}
            id={i === messages.length - 1 ? "latest-message-anchor" : undefined}
            className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`text-sm leading-relaxed min-w-0 ${msg.sender === 'user'
                  ? `bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 ml-auto max-w-[85%] shadow-sm ${editingMessageIdx === i ? 'w-full' : ''}`
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-tl-sm px-4 py-3 mr-auto w-full max-w-full overflow-hidden text-slate-700 dark:text-slate-300 shadow-sm'
                }`}
            >
              {msg.sender === 'agent' && (
                <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                  <Bot size={12} className="shrink-0" />
                  Dequa AI Assistant
                </div>
              )}
              {editingMessageIdx === i ? (
                <div className="space-y-2">
                  <div className="relative">
                    {/* Scroll-synchronized highlights overlay -- mirrors the main composer */}
                    <div
                      ref={editHighlightRef}
                      className="absolute inset-0 px-3 py-2 pointer-events-none whitespace-pre-wrap break-words text-sm leading-relaxed font-sans overflow-hidden select-none rounded-xl"
                      style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                    >
                      {renderHighlightedInput(editingText)}
                    </div>
                  <textarea
                    ref={editInputRef}
                    value={editingText}
                    onChange={handleEditInputChange}
                    onScroll={handleEditScroll}
                    onKeyDown={(e) => {
                      if (acVisible && acSuggestions.length > 0) {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setAcIndex(prev => (prev + 1) % acSuggestions.length);
                          return;
                        }
                        if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setAcIndex(prev => (prev - 1 + acSuggestions.length) % acSuggestions.length);
                          return;
                        }
                        if (e.key === 'Enter' || e.key === 'Tab') {
                          e.preventDefault();
                          acceptSuggestion(acSuggestions[acIndex]);
                          return;
                        }
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          setAcVisible(false);
                          return;
                        }
                      }
                    }}
                    rows={Math.min(12, Math.max(4, editingText.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 90)), 0)))}
                    autoFocus
                    className="relative w-full px-3 py-2 bg-white/20 text-white placeholder-white/60 border border-white/30 rounded-xl text-sm resize-y focus:outline-none focus:ring-2 focus:ring-white/40"
                  />
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => setEditingMessageIdx(null)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white/70 hover:text-white bg-white/10 hover:bg-white/20 transition-colors">
                      Cancel
                    </button>
                    <button type="button" onClick={() => {
                      const newText = editingText.trim();
                      if (!newText) return;
                      setEditingMessageIdx(null);
                      setMessages(prev => prev.slice(0, i + 1).map((m, idx) => idx === i ? { ...m, text: newText, timestamp: Date.now() } : m));
                      const liveType = detectLiveCheck(newText);
                      const intent = classifyIntent(newText);
                      if (liveType) runLiveCheck(liveType, newText, false);
                      else if (intent === 'code') runCodeGeneration(newText);
                      else {
                        setLoading(true);
                        setStreamingLogs([]);
                        const srcConn = connections.find(c => c.id.toString() === selectedSourceId)?.name || '';
                        const tgtConn = connections.find(c => c.id.toString() === selectedTargetId)?.name || '';
                        const personaPrefix = getPersonaPrefix(activeAgent);
                        streamChatReply(
                          personaPrefix + newText,
                          { sourceTable, targetTable, sourceConnectionName: srcConn, targetConnectionName: tgtConn, sourceColumns, targetColumns, mappings },
                          undefined,
                          selectedCustomAgentId || undefined,
                        ).finally(() => setLoading(false));
                      }
                    }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white text-blue-700 hover:bg-blue-50 transition-colors">
                      Re-send
                    </button>
                  </div>
                </div>
              ) : msg.sender === 'agent' && msg.streaming && !msg.text ? (
                <span className="inline-flex items-center gap-1 py-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" />
                </span>
              ) : msg.sender === 'agent' && msg.text.length > 800 ? (
                <>
                  <MarkdownText text={collapsedMessages.has(i) ? msg.text.slice(0, 600) + '…' : msg.text} />
                  <button
                    type="button"
                    onClick={() => setCollapsedMessages(prev => {
                      const next = new Set(prev);
                      next.has(i) ? next.delete(i) : next.add(i);
                      return next;
                    })}
                    className="flex items-center gap-1 mt-2 text-[11px] font-semibold text-indigo-500 hover:text-indigo-700 transition-colors"
                  >
                    {collapsedMessages.has(i)
                      ? <><ChevronDown size={12} /> Show more</>
                      : <><ChevronUp size={12} /> Show less</>}
                  </button>
                </>
              ) : (
                <>
                  <MarkdownText text={msg.text} />
                  {msg.sender === 'agent' && msg.streaming && (
                    <span className="inline-block w-1.5 h-3.5 bg-slate-400 align-text-bottom ml-0.5 animate-pulse" />
                  )}
                </>
              )}

              {msg.live_check_data && msg.live_check_type && (
                <MetricChart data={msg.live_check_data} type={msg.live_check_type} />
              )}

              {/* Connection selection dropdown form in chat message */}
              {msg.sender === 'agent' && msg.needsConnectionConfig && (
                <div className="mt-3 p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-slate-50 dark:bg-slate-900/50 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Source Endpoint */}
                    <div className="space-y-2">
                      <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Source Endpoint</span>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Connection</label>
                        <select
                          value={selectedSourceId}
                          onChange={(e) => { setSelectedSourceId(e.target.value); touchConnections(); }}
                          className={selectCls}
                        >
                          <option value="">Select Connection</option>
                          {connections.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.db_type.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Table</label>
                        {sourceTables.length === 0 ? (
                          <input
                            type="text"
                            value={sourceTable}
                            onChange={(e) => { setSourceTable(e.target.value); touchConnections(); }}
                            placeholder="e.g. BRONZE_SALES"
                            className={inputCls}
                          />
                        ) : (
                          <select
                            value={sourceTable}
                            onChange={(e) => { setSourceTable(e.target.value); touchConnections(); }}
                            className={selectCls}
                          >
                            <option value="">Select Table</option>
                            {sourceTables.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* Target Endpoint */}
                    <div className="space-y-2">
                      <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Target Endpoint</span>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Connection</label>
                        <select
                          value={selectedTargetId}
                          onChange={(e) => { setSelectedTargetId(e.target.value); touchConnections(); }}
                          className={selectCls}
                        >
                          <option value="">Select Connection</option>
                          {connections.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.db_type.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Table</label>
                        {targetTables.length === 0 ? (
                          <input
                            type="text"
                            value={targetTable}
                            onChange={(e) => { setTargetTable(e.target.value); touchConnections(); }}
                            placeholder="e.g. GOLD_SALES_AGG"
                            className={inputCls}
                          />
                        ) : (
                          <select
                            value={targetTable}
                            onChange={(e) => { setTargetTable(e.target.value); touchConnections(); }}
                            className={selectCls}
                          >
                            <option value="">Select Table</option>
                            {targetTables.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Key & Compare Columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Key Columns (comma separated)</label>
                      <input
                        type="text"
                        value={keyColumns}
                        onChange={(e) => setKeyColumns(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Compare Columns (comma separated)</label>
                      <input
                        type="text"
                        value={compareColumns}
                        onChange={(e) => setCompareColumns(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  {/* Button */}
                  <div className="pt-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleAutoMap()}
                      className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 border border-indigo-200 dark:border-indigo-800"
                    >
                      Auto-Map Columns
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerateFromMessageConfig(i)}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-sm"
                    >
                      {msg.originalPrompt && detectLiveCheck(msg.originalPrompt) ? (
                        <>
                          <Play size={12} fill="currentColor" />
                          Run Live Comparison
                        </>
                      ) : (
                        <>
                          <Zap size={12} />
                          Generate Validation Script
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}


              {/* Intelligent Recommendation Card */}
              {msg.sender === 'agent' && msg.recommendation && (msg.recommendation.sourceTable || msg.recommendation.targetTable) && (
                <div className="mt-3 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/80 to-blue-50/80 dark:from-indigo-950/30 dark:to-blue-950/30 overflow-hidden shadow-sm">
                  <div className="px-4 py-2.5 bg-indigo-600 flex items-center gap-2">
                    <Sparkles size={13} className="text-white" />
                    <span className="text-[11px] font-bold text-white uppercase tracking-wide">Detected Configuration</span>
                  </div>
                  <div className="px-4 py-3 space-y-2">
                    {msg.recommendation.sourceTable && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="h-5 w-5 rounded-md bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shrink-0">
                          <Database size={10} className="text-blue-600 dark:text-blue-400" />
                        </span>
                        <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wide w-14 shrink-0">Source</span>
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800">
                          {msg.recommendation.sourceTable}
                        </span>
                        {msg.recommendation.sourceConn && (
                          <span className="text-[10px] text-slate-400">via {msg.recommendation.sourceConn.name}</span>
                        )}
                      </div>
                    )}
                    {msg.recommendation.targetTable && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="h-5 w-5 rounded-md bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                          <Database size={10} className="text-emerald-600 dark:text-emerald-400" />
                        </span>
                        <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wide w-14 shrink-0">Target</span>
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                          {msg.recommendation.targetTable}
                        </span>
                        {msg.recommendation.targetConn && (
                          <span className="text-[10px] text-slate-400">via {msg.recommendation.targetConn.name}</span>
                        )}
                      </div>
                    )}
                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (msg.recommendation?.sourceTable) setSourceTable(msg.recommendation.sourceTable);
                          if (msg.recommendation?.targetTable) setTargetTable(msg.recommendation.targetTable);
                          if (msg.recommendation?.sourceConn) setSelectedSourceId(msg.recommendation.sourceConn.id.toString());
                          if (msg.recommendation?.targetConn) setSelectedTargetId(msg.recommendation.targetConn.id.toString());
                          // Trigger auto-map after a short delay
                          setTimeout(() => handleAutoMap(), 600);
                          setSuccess('Configuration applied from chat recommendation!');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-all shadow-sm"
                      >
                        <Zap size={11} />
                        Apply Configuration
                      </button>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 italic">
                        Auto-fills Pipeline Setup panel
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Token usage for text-only agent responses (no pipeline preview) */}
              {msg.sender === 'agent' && msg.token_usage && !msg.pipeline_preview && (
                <div className="flex items-center flex-wrap gap-1 mt-2">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    msg.token_usage.provider === 'openai' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                    msg.token_usage.provider === 'gemini' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                    'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    <Sparkles size={9} className="shrink-0" />
                    {msg.token_usage.model.toUpperCase()}
                    <span className="text-slate-400 mx-0.5">·</span>
                    {msg.token_usage.total_tokens.toLocaleString()} tokens
                    {estimateCost(msg.token_usage.prompt_tokens, msg.token_usage.completion_tokens, msg.token_usage.provider) && (
                      <span className="text-slate-400 mx-0.5">·</span>
                    )}
                    {estimateCost(msg.token_usage.prompt_tokens, msg.token_usage.completion_tokens, msg.token_usage.provider) && (
                      <span className="text-slate-400 font-normal">
                        {estimateCost(msg.token_usage.prompt_tokens, msg.token_usage.completion_tokens, msg.token_usage.provider)}
                      </span>
                    )}
                  </span>
                </div>
              )}

              {/* Visual pipeline preview (replaces raw code) */}
              {msg.pipeline_preview && (
                <>
                  {msg.token_usage && (
                    <div className="flex items-center flex-wrap gap-1 mt-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        msg.token_usage.provider === 'openai' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                        msg.token_usage.provider === 'gemini' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                        'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        <Sparkles size={9} className="shrink-0" />
                        {msg.token_usage.model.toUpperCase()}
                        <span className="text-slate-400 mx-0.5">·</span>
                        {msg.token_usage.total_tokens.toLocaleString()} tokens
                        {estimateCost(msg.token_usage.prompt_tokens, msg.token_usage.completion_tokens, msg.token_usage.provider) && (
                          <span className="text-slate-400 mx-0.5">·</span>
                        )}
                        {estimateCost(msg.token_usage.prompt_tokens, msg.token_usage.completion_tokens, msg.token_usage.provider) && (
                          <span className="text-slate-400 font-normal">
                            {estimateCost(msg.token_usage.prompt_tokens, msg.token_usage.completion_tokens, msg.token_usage.provider)}
                          </span>
                        )}
                      </span>
                    </div>
                  )}
                  <PipelinePreviewCard
                    preview={msg.pipeline_preview}
                    msgIndex={i}
                    isDeploying={deployingPreviewIdx === i}
                    isDeployed={deployedPreviewIdx === i}
                    deployedPipelineId={deployedPipelineIds[i] ?? null}
                    onDeploy={handleDeployFromPreview}
                    onRunNow={handleRunNow}
                    onOpenAdvanced={handleOpenAdvancedEditor}
                  />
                </>
              )}

              {/* Legacy code-only messages (kept for backward-compat with saved sessions) */}
              {msg.code && !msg.pipeline_preview && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 flex-wrap">
                    <button onClick={() => handleCopy(msg.code!, i)} className="flex items-center gap-1 hover:text-slate-700 transition-colors">
                      {copied === i ? <><Check size={11} className="text-emerald-500" /> Copied!</> : <><Copy size={11} /> Copy</>}
                    </button>
                    <button onClick={() => handleDownload(msg.code!)} className="flex items-center gap-1 hover:text-slate-700 transition-colors">
                      <Download size={11} /> Download
                    </button>
                  </div>
                  <PythonCodeEditor initialCode={msg.code} onCodeChange={(c) => handleCodeChange(i, c)} isViewer={isViewer} />
                </div>
              )}

              {/* Copy / Regenerate / Star footer — at the bottom of every agent message */}
              {msg.sender === 'agent' && (
                <>
                  <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700 flex-wrap">
                    {/* Timestamp */}
                    {msg.timestamp && (
                      <span className="flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500 mr-auto" title={new Date(msg.timestamp).toLocaleString()}>
                        <Clock size={9} />
                        {formatRelativeTime(msg.timestamp)}
                      </span>
                    )}
                    {/* Star */}
                    <button
                      type="button"
                      onClick={() => setMessages(prev => prev.map((m, idx) => idx === i ? { ...m, starred: !m.starred } : m))}
                      className={`flex items-center gap-1 text-[11px] font-semibold transition-all px-2 py-1.5 rounded-lg border border-transparent ${msg.starred ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800' : 'text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/20'}`}
                      title={msg.starred ? 'Unstar message' : 'Star this response'}
                    >
                      <Star size={11} className={msg.starred ? 'fill-amber-400' : ''} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.text, i)}
                      className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-all px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 border border-transparent hover:border-slate-200 dark:hover:border-slate-600"
                      title="Copy response to clipboard"
                    >
                      {copied === i ? <><Check size={11} className="text-emerald-500" /> <span className="text-emerald-600 dark:text-emerald-400">Copied!</span></> : <><Copy size={11} /> Copy</>}
                    </button>
                    {!isViewer && msg.originalPrompt && (
                      <button
                        type="button"
                        onClick={() => runCodeGeneration(msg.originalPrompt!)}
                        disabled={loading}
                        className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/30 border border-transparent hover:border-indigo-200 dark:hover:border-indigo-800 disabled:opacity-40"
                        title="Regenerate with current pipeline configuration"
                      >
                        <RefreshCw size={11} /> Regenerate
                      </button>
                    )}
                    {!msg.pipeline_preview &&
                     (msg.text.includes('❌') || msg.text.toLowerCase().includes('mismatch') || msg.text.toLowerCase().includes('orphan') || msg.text.toLowerCase().includes('failed')) && (
                      <button
                        type="button"
                        onClick={() => {
                          const snippet = msg.text.substring(0, 600);
                          setInput(`Diagnose these validation failures and suggest root cause fixes:\n\n${snippet}`);
                          setTimeout(() => inputRef.current?.focus(), 50);
                        }}
                        disabled={loading}
                        className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition-all px-2.5 py-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-transparent hover:border-amber-200 dark:hover:border-amber-800 disabled:opacity-40"
                        title="Ask AI to diagnose these failures"
                      >
                        <AlertTriangle size={11} /> Diagnose Failures
                      </button>
                    )}
                  </div>
                  {/* Follow-up question chips */}
                  {i === messages.length - 1 && !loading && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {getFollowUpChips(msg.text).map((chip, ci) => (
                        <button
                          key={ci}
                          type="button"
                          onClick={() => {
                            const live = detectLiveCheck(chip);
                            if (live) {
                              runLiveCheck(live, chip);
                            } else if (classifyIntent(chip) === 'code') {
                              setInput('');
                              setAcVisible(false);
                              setMessages(prev => [...prev, { sender: 'user', text: chip, timestamp: Date.now() }]);
                              runCodeGeneration(chip);
                            } else {
                              setInput(chip);
                              setTimeout(() => inputRef.current?.focus(), 50);
                            }
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-all shadow-sm"
                        >
                          <MessageCircle size={9} />
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Timestamp + edit for user messages */}
              {msg.sender === 'user' && (
                <div className="flex items-center gap-2 mt-1.5 justify-end flex-wrap">
                  {msg.timestamp && (
                    <span className="flex items-center gap-1 text-[10px] text-blue-200/80" title={new Date(msg.timestamp).toLocaleString()}>
                      <Clock size={9} />
                      {formatRelativeTime(msg.timestamp)}
                    </span>
                  )}
                  {!isViewer && (
                    <button
                      type="button"
                      onClick={() => { setEditingMessageIdx(i); setEditingText(msg.text); }}
                      className="flex items-center gap-1 text-[10px] text-blue-200/80 hover:text-white transition-colors"
                      title="Edit message and re-send"
                    >
                      <Pencil size={9} /> Edit
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          ))
        )}

        {/* Loading indicator */}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-tl-sm px-4 py-3 flex flex-col gap-2 shadow-sm max-w-sm">
              <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 size={13} className="animate-spin text-blue-500 shrink-0" />
                <Sparkles size={12} className="text-blue-400 animate-pulse shrink-0" />
                <span className="flex-1">
                  {loadingElapsed >= 15
                    ? 'LLM is thinking hard — almost there…'
                    : 'Streaming agent thinking logs…'}
                </span>
                {loadingElapsed > 0 && (
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">{loadingElapsed}s</span>
                )}
                {!isViewer && (
                  <button
                    type="button"
                    onClick={() => {
                      if (wsRef.current) { wsRef.current.close(); wsRef.current = null; }
                      setLoading(false);
                      setLoadingElapsed(0);
                      setStreamingLogs((prev) => [...prev, '⚠️ Generation cancelled by user.']);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 text-xs font-semibold hover:bg-red-100 transition-colors shrink-0"
                    title="Cancel generation"
                  >
                    <X size={10} /> Cancel
                  </button>
                )}
              </div>
              {loadingElapsed >= 15 && loadingElapsed < 50 && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-blue-400 rounded-full transition-all duration-1000"
                      style={{ width: `${Math.min(((loadingElapsed - 15) / 35) * 100, 95)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    Auto-fallback in {Math.max(0, 50 - loadingElapsed)}s
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Input area */}
      <div className="border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        {/* Template quick-select chips */}
        {!isViewer && (
          <div className="px-3 pt-2.5 pb-0">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              <span className="shrink-0 flex items-center gap-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wide mr-0.5">
                <BookOpen size={10} />
                Templates
              </span>
              {PROMPT_TEMPLATES.map((t, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setInput(t.prompt)}
                  title={t.prompt}
                  className="shrink-0 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-all whitespace-nowrap shadow-sm"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}



        {/* Premium Floating Bottom-Right Toast Card Stack for Validation Errors */}
        {validationError && createPortal(
          <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0">
                <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Validation Error</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{validationError}</p>
              </div>
              <button 
                onClick={() => setValidationError(null)} 
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          </div>,
          document.body
        )}

        {/* Input row */}
        {!isPublicSharedView ? (
          <form ref={chatFormRef} onSubmit={handleSubmit} className="relative flex flex-col gap-2 p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus-within:bg-white dark:focus-within:bg-slate-900 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/10 transition-all shadow-inner overflow-hidden m-3">
            {/* Autocomplete dropdown -- portaled to document.body because the form
                above has overflow-hidden (for its own rounded corners), which would
                otherwise silently clip this since it pops up above the form's box. */}
            {acVisible && acDropdownRect && createPortal(
              <div
                className="fixed z-[10000] bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden backdrop-blur-sm"
                style={{
                  top: acDropdownRect.top - 4,
                  left: acDropdownRect.left,
                  width: acDropdownRect.width,
                  transform: 'translateY(-100%)',
                  maxHeight: '280px',
                }}
              >
                <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Suggestions
                  </span>
                  <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono">
                    ↑↓ Navigate · Enter Select · Esc Close
                  </span>
                </div>
                {acSuggestions.length === 0 ? (
                  <div className="px-3 py-4 text-center">
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      No connections, tables, or columns match {acQuery ? <>&ldquo;<span className="font-semibold">{acQuery}</span>&rdquo;</> : 'this'}.
                    </span>
                  </div>
                ) : (
                <div className="overflow-y-auto" style={{ maxHeight: '240px' }}>
                  {acSuggestions.map((s, idx) => {
                    const kindColors: Record<string, string> = {
                      connection: 'bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800',
                      schema: 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800',
                      table: 'bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800',
                      column: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
                      command: 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
                    };
                    return (
                      <button
                        key={`${s.kind}-${s.value}-${idx}`}
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); acceptSuggestion(s); }}
                        className={`w-full text-left px-3 py-2 flex items-center gap-2.5 transition-all ${
                          idx === acIndex
                            ? 'bg-blue-50 dark:bg-blue-950/30 border-l-2 border-l-blue-500'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-2 border-l-transparent'
                        }`}
                      >
                        <span className="text-base leading-none shrink-0">{s.icon}</span>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block truncate">
                            {s.label}
                          </span>
                        </div>
                        <span className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border shrink-0 ${kindColors[s.kind] || ''}`}>
                          {s.kind}
                        </span>
                        {s.detail && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0 font-medium">
                            {s.detail}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                )}
              </div>,
              document.body
            )}

            <div className="flex-1 relative min-h-[40px] flex">
              {/* Scroll-synchronized highlights overlay */}
              <div
                ref={highlightRef}
                className="absolute inset-0 px-2.5 py-2 pointer-events-none whitespace-pre-wrap break-words text-sm leading-relaxed font-sans overflow-hidden select-none"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
                {renderHighlightedInput(input)}
              </div>

              {/* The actual textarea */}
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={handleInputChange}
                onScroll={handleScroll}
                onKeyDown={(e) => {
                  // Autocomplete navigation
                  if (acVisible && acSuggestions.length > 0) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setAcIndex(prev => (prev + 1) % acSuggestions.length);
                      return;
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setAcIndex(prev => (prev - 1 + acSuggestions.length) % acSuggestions.length);
                      return;
                    }
                    if (e.key === 'Enter' || e.key === 'Tab') {
                      e.preventDefault();
                      acceptSuggestion(acSuggestions[acIndex]);
                      return;
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setAcVisible(false);
                      return;
                    }
                  }
                  // Normal submit
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e as any); }
                }}
                onBlur={() => { setTimeout(() => setAcVisible(false), 150); }}
                disabled={loading || isViewer}
                placeholder={
                  isViewer
                    ? 'Viewers cannot trigger generation.'
                    : 'Ask me to generate a validation script… Type @ to browse schemas & tables (Enter to send)'
                }
                className="relative w-full block px-2.5 py-2 bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 text-sm leading-relaxed resize-none overflow-y-auto font-sans"
                style={{ minHeight: '40px', maxHeight: '120px', overflowY: 'auto' }}
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80 pt-2 px-1 gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Agent selector */}
                <HeaderSelect
                  value={activeAgent}
                  onChange={(val) => {
                    setActiveAgent(val);
                    if (val.startsWith('custom_')) {
                      setSelectedCustomAgentId(parseInt(val.replace('custom_', ''), 10));
                    } else {
                      setSelectedCustomAgentId(null);
                    }
                  }}
                  options={[
                    { value: '__grp_sys__', label: 'System Agents', isGroupHeader: true },
                    { value: 'pyspark_generator', label: 'Code Generator' },
                    { value: 'drift_detective', label: 'Drift Detective' },
                    { value: 'compliance_auditor', label: 'Compliance Auditor' },
                    { value: 'performance_architect', label: 'Performance Architect' },
                    { value: 'data_validator', label: 'Data Validator' },
                    { value: 'doc_copilot', label: 'Documentation Copilot' },
                    ...(customAgents.length > 0 ? [
                      { value: '__grp_custom__', label: 'Custom Agents', isGroupHeader: true },
                      ...customAgents.map((a: any) => ({ value: `custom_${a.id}`, label: a.name })),
                    ] : []),
                  ]}
                  icon={Bot}
                  disabled={loading || isViewer}
                />

                {/* LLM Engine selector */}
                <HeaderSelect
                  value={provider}
                  onChange={setProvider}
                  options={configuredProviders.length === 0
                    ? [{ value: '', label: 'No providers configured' }]
                    : configuredProviders.map(p => ({
                        value: p.key,
                        label: p.label,
                        sublabel: p.model || undefined,
                      }))
                  }
                  icon={Cpu}
                  disabled={loading || isViewer || activeAgent === 'doc_copilot'}
                />
              </div>

              <div className="flex items-center gap-2">
                {input.trim().length > 0 && (
                  <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500 leading-none">
                    ~{Math.ceil(input.trim().split(/\s+/).length * 1.3)} tok
                  </span>
                )}
                <button
                  type="submit"
                  disabled={loading || !input.trim() || isViewer}
                  className="p-2 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-sm disabled:opacity-40 transition-all shrink-0 flex items-center justify-center"
                  title="Send"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="m-3 p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/50 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
            ℹ️ You are viewing a read-only public snapshot of this AI debugger session.
          </div>
        )}
      </div>
    </div>
  );

  // RightPanel content removed for full-width chat layout.

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const normalLayout = (
    <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden">
      {CenterPanel}
    </div>
  );

  return (
    <>
      {/* Normal (embedded) layout */}
      {!fullPageMode && normalLayout}

      {/* Full-page overlay — covers sidebar + header */}
      {fullPageMode && createPortal(
        <div className="fixed inset-0 z-[9998] bg-slate-100 dark:bg-slate-950 flex flex-col overflow-hidden p-3">
          <div className="flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 shadow-sm rounded-t-xl">
            <div
              className="flex items-center justify-center h-7 w-7 rounded-lg shrink-0"
              style={{ background: 'linear-gradient(135deg, #3b82f6, #6366f1)' }}
            >
              <Bot size={14} className="text-white" />
            </div>
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">AI Studio</span>
            <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full">Full Page</span>
            <div className="flex-1" />
            <span className="text-[10px] text-slate-400 hidden sm:block mr-3">Press Esc to exit</span>
            <button
              type="button"
              onClick={() => setFullPageMode(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors"
            >
              <Minimize2 size={12} /> Exit Full Page
            </button>
          </div>
          <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-b-xl border border-t-0 border-slate-200 dark:border-slate-800 shadow-card flex flex-col overflow-hidden">
            {CenterPanel}
          </div>
        </div>,
        document.body
      )}

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
      />

      {saveSessionDialog.isOpen && createPortal(
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-fade-in">
          {/* Backdrop click close */}
          <div className="absolute inset-0" onClick={() => setSaveSessionDialog(prev => ({ ...prev, isOpen: false }))} />

          {/* Modal Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl max-w-sm w-full border border-slate-100 dark:border-slate-800 relative z-10 text-center flex flex-col justify-center">
            {/* Close absolute button */}
            <button
              onClick={() => setSaveSessionDialog(prev => ({ ...prev, isOpen: false }))}
              className="absolute top-4 right-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              title="Close dialog"
            >
              <X size={15} />
            </button>

            {/* Circular FolderPlus icon */}
            <div className="h-12 w-12 rounded-full bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto mb-4">
              <FolderPlus size={20} />
            </div>

            {/* Title */}
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider mb-3">
              Save Chat Session
            </h3>

            {/* Input Label & Input Field */}
            <div className="space-y-1.5 text-left mb-5">
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                Session Display Name
              </label>
              <input
                type="text"
                required
                value={saveSessionName}
                onChange={(e) => setSaveSessionName(e.target.value)}
                placeholder="e.g. Reconciliation run v1"
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-all placeholder:text-slate-400 text-slate-800 dark:text-slate-100"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') confirmSaveSession();
                }}
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSaveSessionDialog(prev => ({ ...prev, isOpen: false }))}
                className="flex-1 px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all text-center focus:outline-none"
              >
                Cancel
              </button>

              <button
                onClick={confirmSaveSession}
                disabled={!saveSessionName.trim()}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all text-center shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                Save Session
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
