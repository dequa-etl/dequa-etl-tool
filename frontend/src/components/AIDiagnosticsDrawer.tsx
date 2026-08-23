import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle, CheckCircle, Clock, Copy, Check, Database, Hash, GitCompare, ShieldAlert, Filter, Power, RotateCcw, Maximize2, Minimize2, EyeOff, Trash2, ShieldCheck, AlertCircle, Sparkles, Lock, Terminal, ChevronDown, ChevronUp, Download } from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

const maskValue = (val: any, column: string): string => {
  if (val === null || val === undefined) return '—';
  const str = String(val);
  const colClean = column.toLowerCase();

  // List of PII indicators
  const piiIndicators = ['password', 'ssn', 'email', 'phone', 'mobile', 'card', 'credit_card', 'salary', 'tax_id', 'token', 'secret', 'key'];
  const isPii = piiIndicators.some(indicator => colClean.includes(indicator));

  if (!isPii) return str;

  // Simple masking rules:
  // 1. Email format: keep first char and domain: e***@domain.com
  if (str.includes('@')) {
    const parts = str.split('@');
    const name = parts[0];
    const domain = parts[1];
    if (name.length > 1) {
      return `${name[0]}***@${domain}`;
    }
    return `***@${domain}`;
  }

  // 2. SSN or card number format (digits, hyphens/spaces): mask all but last 4 digits
  const cleanDigits = str.replace(/[^0-9]/g, '');
  if (cleanDigits.length >= 9 && cleanDigits.length <= 16) {
    return `****-****-${str.slice(-4)}`;
  }

  // 3. Default mask
  if (str.length > 4) {
    return `***...${str.slice(-4)}`;
  }
  return '****';
};

const isEmail = (s: string) => s.includes('@') && s.includes('.');

const CopyableCodeBlock: React.FC<{ code: string; language: string }> = ({ code, language }) => {
  const [copied, setCopied] = React.useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="relative my-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 text-xs overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-850 text-[10px] uppercase font-bold tracking-wider text-slate-500 font-sans">
        <span>{language || 'code'}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-slate-200 transition-colors cursor-pointer text-slate-400 font-semibold"
        >
          {copied ? (
            <>
              <Check size={11} className="text-emerald-500 animate-in fade-in zoom-in duration-200" /> Copied!
            </>
          ) : (
            <>
              <Copy size={11} /> Copy
            </>
          )}
        </button>
      </div>
      <pre className="p-4 font-mono text-[11px] overflow-x-auto whitespace-pre leading-relaxed text-emerald-400">
        {code}
      </pre>
    </div>
  );
};

interface ParsedDiagnosis {
  explanation: string;
  mismatchedRecords: string;
  fixActions: string;
  generalDiagnosis: string;
}

const parseDiagnosis = (text: string | null): ParsedDiagnosis => {
  const result: ParsedDiagnosis = {
    explanation: '',
    mismatchedRecords: '',
    fixActions: '',
    generalDiagnosis: ''
  };

  if (!text) return result;

  const sections = text.split(/(?=###\s+)/);

  for (const section of sections) {
    const trimmed = section.trim();
    if (trimmed.startsWith('### Plain English Explanation') || trimmed.toLowerCase().includes('plain english explanation')) {
      result.explanation = trimmed;
    } else if (trimmed.startsWith('### Isolated Mismatched Data Records') || trimmed.toLowerCase().includes('isolated mismatched data records')) {
      result.mismatchedRecords = trimmed;
    } else if (trimmed.startsWith('### AI-Suggested Fix Actions') || trimmed.startsWith('### AI Remediation Action Plan') || trimmed.toLowerCase().includes('suggested fix actions') || trimmed.toLowerCase().includes('remediation action plan')) {
      result.fixActions = trimmed;
    } else if (trimmed.startsWith('### AI Root Cause Diagnosis') || trimmed.toLowerCase().includes('root cause diagnosis')) {
      result.generalDiagnosis = trimmed;
    } else {
      if (trimmed) {
        if (result.generalDiagnosis) {
          result.generalDiagnosis += '\n\n' + trimmed;
        } else {
          result.generalDiagnosis = trimmed;
        }
      }
    }
  }

  return result;
};

interface Metric {
  metric_name: string;
  source_value: string;
  target_value: string;
  is_anomaly: boolean;
}

interface MismatchSample {
  key: string;
  column: string;
  source_value: string;
  target_value: string;
  type: string;
  is_acknowledged?: boolean;
}

interface Job {
  id: number;
  pipeline_id: number;
  status: string;
  started_at: string;
  completed_at: string | null;
  ai_root_cause_analysis: string | null;
  results: Metric[];
  mismatch_samples?: MismatchSample[] | null;
  progress_percent?: number;
  current_step?: string | null;
  estimated_duration_seconds?: number | null;
  step_log?: { step?: string; msg?: string; type?: string; timestamp: string }[] | null;
  has_value_mismatch_export?: boolean;
  has_not_in_target_export?: boolean;
  has_not_in_source_export?: boolean;
}

interface DrawerProps {
  job: Job | null;
  pipelineName: string;
  validationMode?: string;
  onClose: () => void;
  onRerun?: (job: Job) => void;
  /** Optional callback the parent can supply for data refresh. If provided,
   *  the drawer will invoke it on a 5-second poll interval while the job is
   *  running, independently of the 1-second UI elapsed-timer tick. */
  onRefresh?: () => void;
  liveLog?: { msg: string; ts: string }[];
}

// ── Module-level helpers (defined outside the component so they are never
//    re-created on each render and can be safely used inside useMemo hooks) ──

/** Ultra-robust inline Markdown parser for AI Diagnostics report text. */
const parseInlineMarkdown = (text: string): React.ReactNode[] => {
  const regex = /(\*\*.*?\*\*|`.*?`|\*.*?\*)/g;
  const parts = text.split(regex);

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-bold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={index} className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={index} className="italic text-slate-800 dark:text-slate-250">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
};

const renderMarkdown = (text: string): React.ReactNode[] => {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];

  let currentTable: { headers: string[]; rows: string[][] } | null = null;
  let inCodeBlock = false;
  let codeBlockLines: string[] = [];
  let codeBlockLang = '';

  const flushTable = (keyIndex: number) => {
    if (currentTable) {
      const { headers, rows } = currentTable;
      elements.push(
        <div key={`table-${keyIndex}`} className="overflow-x-auto my-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-205 font-semibold">
                {headers.map((cell, idx) => (
                  <th key={idx} className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 whitespace-nowrap">
                    {parseInlineMarkdown(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((rowCells, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                  {rowCells.map((cell, cellIdx) => {
                    let cellClass = "px-3 py-2 text-slate-650 dark:text-slate-300 whitespace-nowrap";
                    if (cell.includes('❌') || cell.toLowerCase().includes('fail') || cell.toLowerCase().includes('orphan')) {
                      cellClass = "px-3 py-2 text-red-600 dark:text-red-400 font-semibold whitespace-nowrap";
                    } else if (cell.includes('✅') || cell.toLowerCase().includes('pass') || cell.toLowerCase().includes('match')) {
                      cellClass = "px-3 py-2 text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap";
                    }
                    return (
                      <td key={cellIdx} className={cellClass}>
                        {parseInlineMarkdown(cell)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      currentTable = null;
    }
  };

  const isTableLine = (l: string) => {
    const trimmed = l.trim();
    return trimmed.startsWith('|') && trimmed.endsWith('|');
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (line.startsWith('```')) {
      if (inCodeBlock) {
        const codeContent = codeBlockLines.join('\n');
        elements.push(
          <CopyableCodeBlock key={`code-block-${i}`} code={codeContent} language={codeBlockLang} />
        );
        inCodeBlock = false;
        codeBlockLines = [];
        codeBlockLang = '';
      } else {
        inCodeBlock = true;
        codeBlockLang = line.substring(3).trim();
      }
      continue;
    }

    if (inCodeBlock) { codeBlockLines.push(rawLine); continue; }

    if (isTableLine(rawLine)) {
      const cells = line.split('|').slice(1, -1).map(c => c.trim());
      const isSeparator = cells.every(c => c.match(/^:?-+:?$/));
      if (isSeparator) { continue; }
      if (!currentTable) { currentTable = { headers: cells, rows: [] }; }
      else { currentTable.rows.push(cells); }
      continue;
    }

    if (line === '') {
      let tableContinues = false;
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].trim() !== '') { if (isTableLine(lines[j])) { tableContinues = true; } break; }
      }
      if (currentTable && tableContinues) { continue; }
    }

    flushTable(i);

    if (line === '') { elements.push(<div key={i} className="h-2" />); continue; }

    // Bare # or ## used as separators — skip silently
    if (line === '#' || line === '##' || line === '###') { continue; }

    if (line.startsWith('# ')) {
      elements.push(
        <h2 key={i} className="text-sm font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mt-5 mb-2 pb-1 flex items-center gap-2 border-b border-indigo-100 dark:border-indigo-900/40">
          {parseInlineMarkdown(line.substring(2))}
        </h2>
      );
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h3 key={i} className="text-sm font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mt-5 mb-2 pb-1 flex items-center gap-2 border-b border-indigo-50 dark:border-indigo-900/40">
          {parseInlineMarkdown(line.substring(3))}
        </h3>
      );
      continue;
    }
    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={i} className="text-sm font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mt-5 mb-2 pb-1 flex items-center gap-2 border-b border-indigo-50 dark:border-indigo-900/40">
          {parseInlineMarkdown(line.substring(4))}
        </h3>
      );
      continue;
    }
    if (line.startsWith('#### ')) {
      elements.push(
        <h4 key={i} className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-405 mt-4 mb-1.5">
          {parseInlineMarkdown(line.substring(5))}
        </h4>
      );
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
      elements.push(
        <div key={i} className="flex items-start gap-2.5 my-1.5 pl-2">
          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0" />
          <span className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
            {parseInlineMarkdown(line.substring(2))}
          </span>
        </div>
      );
      continue;
    }

    const numberedMatch = line.match(/^(\d+)\.\s/);
    if (numberedMatch) {
      elements.push(
        <div key={i} className="flex items-start gap-3 my-2.5 pl-2">
          <span className="flex items-center justify-center h-5 w-5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-150 dark:border-indigo-900/40 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5 select-none">
            {numberedMatch[1]}
          </span>
          <span className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
            {parseInlineMarkdown(line.substring(numberedMatch[0].length))}
          </span>
        </div>
      );
      continue;
    }

    if (line.startsWith('`') && line.endsWith('`') && line.length > 2) {
      elements.push(
        <pre key={i} className="bg-slate-50 dark:bg-slate-800/50 text-emerald-700 dark:text-emerald-400 p-2.5 rounded border border-slate-200 dark:border-slate-700 font-mono text-xs my-2 overflow-x-auto">
          {line.replace(/`/g, '')}
        </pre>
      );
      continue;
    }

    elements.push(
      <p key={i} className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed mb-1.5">
        {parseInlineMarkdown(rawLine)}
      </p>
    );
  }

  flushTable(lines.length);
  return elements;
};

export const AIDiagnosticsDrawer: React.FC<DrawerProps> = ({ job, pipelineName, validationMode, onClose, onRerun, onRefresh, liveLog = [] }) => {
  const [copied, setCopied] = React.useState(false);
  const [showMetrics, setShowMetrics] = React.useState(true);
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [secondsTick, setSecondsTick] = React.useState(0);
  const [showLog, setShowLog] = React.useState(true);
  const logEndRef = React.useRef<HTMLDivElement>(null);
  const logPanelRef = React.useRef<HTMLDivElement>(null);

  // W7 states
  const [acknowledgedAnomalies, setAcknowledgedAnomalies] = React.useState<any[]>([]);
  const [isAckLoading, setIsAckLoading] = React.useState(false);
  const [ackModalOpen, setAckModalOpen] = React.useState(false);
  const [selectedSample, setSelectedSample] = React.useState<MismatchSample | null>(null);
  const [reasonText, setReasonText] = React.useState('');
  const [diagnosing, setDiagnosing] = React.useState(false);
  const [aiRca, setAiRca] = React.useState<string | null>(null);
  const [downloadingCategory, setDownloadingCategory] = React.useState<string | null>(null);
  const [activeMetricTab, setActiveMetricTab] = React.useState<string>('all');
  const [mismatchTypeFilter, setMismatchTypeFilter] = React.useState<string>('all');
  const [mismatchSearch, setMismatchSearch] = React.useState<string>('');

  React.useEffect(() => {
    if (job) {
      setAiRca(job.ai_root_cause_analysis);
      setActiveMetricTab('all');
      setMismatchTypeFilter('all');
      setMismatchSearch('');
    } else {
      setAiRca(null);
    }
  }, [job?.id]);

  const handleDiagnose = async () => {
    if (!job) return;
    try {
      setDiagnosing(true);
      const res = await apiService.diagnoseJob(job.id);
      if (res.status === 'success') {
        setAiRca(res.text);
        job.ai_root_cause_analysis = res.text;
        toast.success("AI Diagnostics Complete", "Root cause analysis report generated successfully.");
      }
    } catch (err: any) {
      toast.error("AI Diagnosis Failed", err.message || "Failed to trigger automated root cause analysis.");
    } finally {
      setDiagnosing(false);
    }
  };

  const handleDownloadMismatch = async (category: "combined" | "value_mismatches" | "not_in_target" | "not_in_source") => {
    if (!job) return;
    setDownloadingCategory(category);
    try {
      await apiService.downloadMismatchExport(job.id, category);
    } catch (err: any) {
      toast.error("Download Failed", err.message || "Could not download mismatch file.");
    } finally {
      setDownloadingCategory(null);
    }
  };

  const fetchAcknowledgedAnomalies = React.useCallback(async () => {
    if (!job?.pipeline_id) return;
    setIsAckLoading(true);
    try {
      const data = await apiService.getAcknowledgedAnomalies(job.pipeline_id);
      setAcknowledgedAnomalies(data);
    } catch (err) {
      console.error("Failed to fetch acknowledged anomalies", err);
    } finally {
      setIsAckLoading(false);
    }
  }, [job?.pipeline_id]);

  React.useEffect(() => {
    if (job?.pipeline_id) {
      fetchAcknowledgedAnomalies();
    } else {
      setAcknowledgedAnomalies([]);
    }
  }, [job?.pipeline_id, fetchAcknowledgedAnomalies]);

  const handleAcknowledgeSubmit = async () => {
    if (!job?.pipeline_id || !selectedSample) return;
    try {
      await apiService.acknowledgeAnomaly(job.pipeline_id, {
        key_value: selectedSample.key,
        column_name: selectedSample.column || undefined,
        reason: reasonText.trim() || undefined,
      });
      fetchAcknowledgedAnomalies();
      setAckModalOpen(false);
      setSelectedSample(null);
      setReasonText('');
    } catch (err) {
      console.error("Failed to acknowledge anomaly", err);
      toast.error("Failed to acknowledge anomaly. Please try again.");
    }
  };

  const handleRevoke = async (anomalyId: number) => {
    if (!job?.pipeline_id) return;
    if (!window.confirm("Are you sure you want to revoke this acknowledgement? This will re-enable alerts/failures for this row in future runs.")) return;
    try {
      await apiService.revokeAcknowledgedAnomaly(job.pipeline_id, anomalyId);
      fetchAcknowledgedAnomalies();
    } catch (err) {
      console.error("Failed to revoke anomaly", err);
      toast.error("Failed to revoke acknowledgement.");
    }
  };

  const isSampleAcknowledged = (sample: MismatchSample) => {
    if (sample.is_acknowledged) return true;
    return acknowledgedAnomalies.some(
      a => String(a.key_value) === String(sample.key) &&
        (a.column_name === sample.column || a.column_name === null)
    );
  };

  // Fix 1 — UI tick: 1-second interval ONLY for the elapsed-timer display.
  // This deliberately does NOT call any API fetch — it only increments secondsTick.
  React.useEffect(() => {
    if (!job || (job.status !== 'running' && job.status !== 'pending')) return;
    const interval = setInterval(() => {
      setSecondsTick(prev => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [job]);

  // Fix 1 — Data-polling interval: 5 seconds, decoupled from the 1-second UI tick.
  // Only fires when the parent provides an onRefresh callback and the job is live.
  // The parent (e.g. PipelineWizard) uses this to refresh job data without being
  // tied to the faster UI counter above.
  React.useEffect(() => {
    if (!onRefresh) return;
    if (!job || (job.status !== 'running' && job.status !== 'pending')) return;
    const dataInterval = setInterval(() => {
      onRefresh();
    }, 5000);
    return () => clearInterval(dataInterval);
  }, [job, onRefresh]);

  // Auto-scroll step log to bottom when job data refreshes during a live run
  React.useEffect(() => {
    if (!job || (job.status !== 'running' && job.status !== 'pending')) return;
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [job?.step_log?.length, job?.status]);

  // Auto-scroll live log panel to bottom on new lines
  React.useEffect(() => {
    if (logPanelRef.current) {
      logPanelRef.current.scrollTop = logPanelRef.current.scrollHeight;
    }
  }, [liveLog.length]);

  const getRemainingTimeText = () => {
    if (!job || !job.started_at) return 'Estimating...';
    const estimated = job.estimated_duration_seconds || 15;
    const elapsed = (Date.now() - new Date(job.started_at).getTime()) / 1000;
    const remaining = Math.max(0, estimated - elapsed);
    if (remaining <= 0) return 'Almost done...';
    return `~${Math.round(remaining)}s remaining`;
  };

  // FIX C — Keyboard accessibility: close drawer on Escape key press.
  // Must be before the "if (!job) return null" early return (hooks must not be conditional).
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Must be before any early return — hooks must be called in the same order every render.
  const parsedRcaSections = useMemo(() => {
    if (!aiRca) return null;
    const parsed = parseDiagnosis(aiRca);
    const hasStructuredData = !!(parsed.explanation || parsed.fixActions);
    return {
      parsed,
      hasStructuredData,
      renderedExplanation: parsed.explanation
        ? renderMarkdown(parsed.explanation.replace(/###\s*(Plain English Explanation|plain english explanation)\s*\n?/, ''))
        : null,
      renderedFixActions: parsed.fixActions
        ? renderMarkdown(parsed.fixActions.replace(/###\s*(AI-Suggested Fix Actions|Suggested Fix Actions|AI Remediation Action Plan)\s*\n?/, ''))
        : null,
      renderedGeneralDiagnosis: parsed.generalDiagnosis
        ? renderMarkdown(parsed.generalDiagnosis.replace(/###\s*(AI Root Cause Diagnosis|AI Root Cause Diagnosis)\s*\n?/, ''))
        : null,
      renderedMismatchedRecords: parsed.mismatchedRecords
        ? renderMarkdown(parsed.mismatchedRecords)
        : null,
      renderedFallback: renderMarkdown(aiRca),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiRca]);

  const availableTabs = useMemo(() => {
    const allResults = job?.results || [];
    const groups = [
      { key: 'schema',            label: 'Schema',          test: (n: string) => n.startsWith('schema_') || n === 'missing_key_columns' },
      { key: 'row_count',         label: 'Row Count',       test: (n: string) => n === 'row_count' },
      { key: 'row_reconciliation',label: 'Row Reconciliation', test: (n: string) => n.startsWith('missing_in_target_') || n.startsWith('orphan_in_target_') || n.startsWith('value_mismatch_') },
      { key: 'key_quality',       label: 'Key Quality',     test: (n: string) => /_key_/.test(n) },
      { key: 'aggregation',       label: 'Aggregation',     test: (n: string) => n.startsWith('agg_') },
      { key: 'data_quality',      label: 'Data Quality',    test: (n: string) => /_col_/.test(n) },
      { key: 'custom_sql',        label: 'Custom SQL',      test: (n: string) => n.startsWith('custom_sql_') },
    ];
    const tabs: { key: string; label: string; count: number; hasAnomaly: boolean }[] = [
      { key: 'all', label: 'All', count: allResults.length, hasAnomaly: allResults.some((r: Metric) => r.is_anomaly) },
    ];
    for (const g of groups) {
      const matching = allResults.filter((r: Metric) => g.test(r.metric_name));
      if (matching.length > 0) {
        tabs.push({ key: g.key, label: g.label, count: matching.length, hasAnomaly: matching.some((r: Metric) => r.is_anomaly) });
      }
    }
    return tabs;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.results]);

  if (!job) return null;

  const handleCopy = () => {
    if (job.ai_root_cause_analysis) {
      navigator.clipboard.writeText(job.ai_root_cause_analysis);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // renderMarkdown is defined at module scope above the component.
  // (old inline copy removed — do not re-add here)


  const getDuration = (start: string, end: string | null) => {
    if (!end) return 'Running...';
    const duration = new Date(end).getTime() - new Date(start).getTime();
    return `${(duration / 1000).toFixed(1)}s`;
  };

  // ── Metrics helpers ──────────────────────────────────────────────────────

  const fmtNum = (v: string | number | null | undefined): string => {
    if (v === null || v === undefined || v === '' || v === 'N/A') return '—';
    const n = typeof v === 'string' ? parseFloat(v) : v;
    if (isNaN(n)) return String(v);
    return n.toLocaleString();
  };

  const parseAgg = (val: string): { cnt?: string; dist?: string; sum?: string } => {
    if (!val) return {};
    return {
      cnt: val.match(/cnt=(-?[\d.]+)/)?.[1],
      dist: val.match(/dist=(-?[\d.]+)/)?.[1],
      sum: val.match(/sum=(-?[\d.]+)/)?.[1],
    };
  };

  const aggColLabel = (rawName: string): string => {
    const noPrefix = rawName.startsWith('agg_') ? rawName.slice(4) : rawName;
    const idx = noPrefix.indexOf('_vs_');
    if (idx === -1) {
      const spaceIdx = noPrefix.indexOf(' vs ');
      return spaceIdx === -1 ? noPrefix.replace(/_/g, ' ') : noPrefix.slice(0, spaceIdx);
    }
    const src = noPrefix.slice(0, idx).replace(/_/g, ' ');
    const tgt = noPrefix.slice(idx + 4).replace(/_/g, ' ');
    return src === tgt ? src : `${src} → ${tgt}`;
  };

  const metricLabel = (name: string): string => {
    const fixed: Record<string, string> = {
      schema_columns_count: 'Schema Columns',
      row_count: 'Row Count',
      missing_key_columns: 'Missing Key Columns',
      missing_in_target_row_count: 'Rows Missing in Target',
      orphan_in_target_row_count: 'Orphan Rows in Target',
    };
    if (fixed[name]) return fixed[name];
    return name
      .replace(/^source_key_/, 'Source — key col: ')
      .replace(/^target_key_/, 'Target — key col: ')
      .replace(/^source_col_/, 'Source — col: ')
      .replace(/^target_col_/, 'Target — col: ')
      .replace(/_nulls$/, ' nulls')
      .replace(/_duplicates$/, ' duplicates')
      .replace(/_/g, ' ');
  };

  type MetCat = 'structure' | 'key' | 'agg' | 'orphan' | 'rule';
  const categorise = (name: string): MetCat => {
    if (['schema_columns_count', 'row_count'].includes(name)) return 'structure';
    if (/^(source|target)_key_/.test(name)) return 'key';
    if (name.startsWith('agg_')) return 'agg';
    if (/missing|orphan/.test(name)) return 'orphan';
    return 'rule';
  };

  const delta = (a?: string, b?: string): string | null => {
    if (!a || !b) return null;
    const na = parseFloat(a), nb = parseFloat(b);
    if (isNaN(na) || isNaN(nb) || na === nb) return null;
    const d = nb - na;
    return (d > 0 ? '+' : '') + d.toLocaleString();
  };

  const MODE_KEY_MAP: Record<string, { key: string; label: string; color: string }> = {
    full:           { key: 'full',           label: 'Full Comparison',  color: 'blue'   },
    full_row_diff:  { key: 'full_row_diff',  label: 'Row-Level Diff',   color: 'indigo' },
    aggregate_only: { key: 'aggregate_only', label: 'Aggregate Only',   color: 'violet' },
    schema_only:    { key: 'schema_only',    label: 'Schema Only',      color: 'orange' },
    row_count_only: { key: 'row_count_only', label: 'Row Count Only',   color: 'slate'  },
  };

  const detectMode = (results: Metric[]) => {
    // If the pipeline's configured mode is known, trust it directly
    if (validationMode && MODE_KEY_MAP[validationMode]) return MODE_KEY_MAP[validationMode];

    const names = results.map(r => r.metric_name);
    const hasSchema = names.some(n => n === 'schema_columns_count' || n.startsWith('schema_drift_'));
    const hasOrphan = names.some(n => n.includes('orphan') || n.includes('missing_in_target'));
    const hasAgg    = names.some(n => n.startsWith('agg_'));
    const hasRowCnt = names.includes('row_count');
    const hasRules  = names.some(n => n.startsWith('source_col_') || n.startsWith('target_col_'));

    if (hasOrphan && hasRowCnt)  return { key: 'full',           label: 'Full Comparison',  color: 'blue'   };
    if (hasOrphan && !hasRowCnt) return { key: 'full_row_diff',  label: 'Row-Level Diff',   color: 'indigo' };
    if (hasAgg && !hasOrphan && !hasRowCnt) return { key: 'aggregate_only', label: 'Aggregate Only', color: 'violet' };
    if (hasSchema && !hasOrphan && !hasAgg) return { key: 'schema_only',    label: 'Schema Only',    color: 'orange' };
    if (hasRowCnt && !hasSchema && !hasOrphan && !hasAgg && !hasRules)
                                 return { key: 'row_count_only', label: 'Row Count Only',   color: 'slate'  };
    return                              { key: 'full',           label: 'Full Comparison',  color: 'blue'   };
  };

  const modeInfo = detectMode(job?.results || []);

  const MODE_BADGE_STYLES: Record<string, string> = {
    blue:   'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50',
    indigo: 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/50',
    violet: 'bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/50',
    orange: 'bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/50',
    slate:  'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700',
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/15 dark-backdrop backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Slide-out Panel */}
      <div className={`relative w-full ${isExpanded ? 'max-w-5xl' : 'max-w-2xl'} bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 panel-elevated flex flex-col h-full max-h-screen overflow-hidden z-10 transition-all duration-300`}>

        {/* Drawer Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50" style={{ boxShadow: '0 2px 8px rgba(15,23,42,0.05)' }}>
          <div>
            <div className="flex items-center gap-2">
              {(() => {
                const isPassed = job.status === 'passed';
                const isRunning = job.status === 'running' || job.status === 'pending';
                const isInterrupted = job.status === 'failed' && !!job.ai_root_cause_analysis?.includes('interrupted');
                const hasAnomalies = job.status === 'mismatch' || (job.status === 'failed' && !isInterrupted && Array.isArray(job.results) && job.results.some((r: any) => r.is_anomaly));
                const dotCls = isPassed
                  ? 'bg-brand-emerald glow-emerald'
                  : isRunning
                    ? 'bg-blue-500 shadow-[0_0_8px_#3b82f6] animate-pulse'
                    : isInterrupted
                      ? 'bg-orange-500 shadow-[0_0_8px_#f97316]'
                      : hasAnomalies
                        ? 'bg-amber-500 shadow-[0_0_8px_#f59e0b]'
                        : 'bg-brand-rose glow-rose';
                return <span className={`h-2.5 w-2.5 rounded-full ${dotCls}`} />;
              })()}
              <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">Validation Diagnostics</span>
              {job.results && job.results.length > 0 && (
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${MODE_BADGE_STYLES[modeInfo.color]}`}>
                  {modeInfo.label}
                </span>
              )}
              {(job.status === 'running' || job.status === 'pending') && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-[10px] font-bold border border-red-200 dark:border-red-800/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  LIVE
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-200 mt-1 font-sans">{pipelineName}</h2>
          </div>
          <div className="flex items-center gap-2">
            {job.results && job.results.length > 0 && job.status !== 'running' && job.status !== 'pending' && (
              <button
                type="button"
                onClick={() => apiService.exportJobResults(job.id, 'csv')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors text-xs font-semibold"
                title="Download results as CSV"
              >
                <Download size={13} />
                Results
              </button>
            )}
            {onRerun && job.status !== 'passed' && job.status !== 'running' && job.status !== 'pending' && (
              <button
                type="button"
                onClick={() => onRerun(job)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors text-xs font-semibold"
                title="Re-run this validation job"
              >
                <RotateCcw size={13} />
                Re-run
              </button>
            )}
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              title={isExpanded ? "Minimize panel" : "Maximize panel"}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
            >
              {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button
              onClick={() => {
                setIsExpanded(false);
                onClose();
              }}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-550 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
              aria-label="Close diagnostics drawer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Metadata Cards */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl flex items-center gap-3 shadow-card hover:shadow-elevated transition-shadow duration-200">
              <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center icon-glow-purple shrink-0">
                <Clock className="text-indigo-600" size={16} />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-medium">Duration</span>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-200">{getDuration(job.started_at, job.completed_at)}</span>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl flex items-center gap-3 shadow-card hover:shadow-elevated transition-shadow duration-200">
              {(() => {
                const isPassed = job.status === 'passed';
                const isRunning = job.status === 'running' || job.status === 'pending';
                const isInterrupted = job.status === 'failed' && !!job.ai_root_cause_analysis?.includes('interrupted');
                const hasAnomalies = job.status === 'mismatch' || (job.status === 'failed' && !isInterrupted && Array.isArray(job.results) && job.results.some((r: any) => r.is_anomaly));
                const iconBoxCls = isPassed
                  ? 'bg-emerald-50 icon-glow-green'
                  : isRunning
                    ? 'bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50'
                    : isInterrupted
                      ? 'bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/50'
                      : hasAnomalies
                        ? 'bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50'
                        : 'bg-rose-50 icon-glow-red';
                const labelCls = isPassed
                  ? 'text-emerald-600'
                  : isRunning
                    ? 'text-blue-600'
                    : isInterrupted
                      ? 'text-orange-600'
                      : hasAnomalies
                        ? 'text-amber-600'
                        : 'text-rose-600';
                const labelText = isPassed
                  ? 'Passed'
                  : isRunning
                    ? 'Running'
                    : isInterrupted
                      ? 'Interrupted'
                      : hasAnomalies
                        ? 'Mismatch'
                        : 'Failed';

                return (
                  <>
                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${iconBoxCls}`}>
                      {isPassed ? (
                        <CheckCircle className="text-emerald-600" size={16} />
                      ) : isRunning ? (
                        <svg className="animate-spin text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" width={16} height={16}>
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                      ) : isInterrupted ? (
                        <Power className="text-orange-500" size={16} />
                      ) : (
                        <AlertTriangle className={`${hasAnomalies ? 'text-amber-500' : 'text-rose-600'} animate-pulse`} size={16} />
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-medium">Status</span>
                      <span className={`text-sm font-semibold uppercase ${labelCls}`}>
                        {labelText}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl flex items-center gap-3 shadow-card hover:shadow-elevated transition-shadow duration-200">
              <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center icon-glow-blue text-blue-600 font-bold text-sm shrink-0">#</div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-medium">Job ID</span>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-200">#{job.id}</span>
              </div>
            </div>
          </div>

          {/* Health Score Card */}
          {job.results && job.results.length > 0 && (() => {
            const total = job.results.length;
            const passed = job.results.filter((r: Metric) => !r.is_anomaly).length;
            const score = Math.round((passed / total) * 100);
            const isHealthy = score >= 80;
            const isDegraded = score >= 50 && score < 80;
            const scoreLabel = isHealthy ? 'Healthy' : isDegraded ? 'Degraded' : 'Critical';
            const containerCls = isHealthy
              ? 'bg-emerald-50 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-900/40'
              : isDegraded
              ? 'bg-amber-50 dark:bg-amber-950/15 border-amber-200 dark:border-amber-900/40'
              : 'bg-red-50 dark:bg-red-950/15 border-red-200 dark:border-red-900/40';
            const textCls = isHealthy
              ? 'text-emerald-700 dark:text-emerald-400'
              : isDegraded
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-red-700 dark:text-red-400';
            const strokeCls = isHealthy ? 'stroke-emerald-500' : isDegraded ? 'stroke-amber-500' : 'stroke-red-500';
            const trackCls = isHealthy ? 'stroke-emerald-100 dark:stroke-emerald-900/40' : isDegraded ? 'stroke-amber-100 dark:stroke-amber-900/40' : 'stroke-red-100 dark:stroke-red-900/40';
            return (
              <div className={`flex items-center gap-5 px-5 py-4 rounded-xl border ${containerCls}`}>
                <div className="relative w-14 h-14 shrink-0">
                  <svg viewBox="0 0 36 36" className="w-14 h-14 -rotate-90">
                    <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.5" className={trackCls} />
                    <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.5"
                      strokeDasharray={`${score} ${100 - score}`} strokeDashoffset="0" strokeLinecap="round"
                      className={strokeCls}
                    />
                  </svg>
                  <span className={`absolute inset-0 flex items-center justify-center text-[11px] font-black ${textCls}`}>{score}%</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`text-sm font-black uppercase tracking-wide ${textCls}`}>{scoreLabel}</span>
                    <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Data Health Score</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{passed} of {total} checks passed</p>
                  <div className="flex flex-wrap gap-3 mt-1.5">
                    <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600"><Check size={9} /> {passed} passed</span>
                    {total - passed > 0 && (
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-red-600">
                        <AlertTriangle size={9} /> {total - passed} {total - passed === 1 ? 'anomaly' : 'anomalies'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Exception Summary — shown whenever there are any breaks */}
          {(() => {
            const getVal = (name: string) => {
              const m = job.results?.find((r: Metric) => r.metric_name === name);
              if (!m) return 0;
              const sv = parseInt(m.source_value || '0', 10);
              const tv = parseInt(m.target_value || '0', 10);
              return sv !== 0 ? sv : tv;
            };
            const missingInTgt  = getVal('missing_in_target_row_count');
            const extraInTgt    = getVal('orphan_in_target_row_count');
            const valueMismatch = getVal('value_mismatch_row_count');
            const total = missingInTgt + extraInTgt + valueMismatch;
            if (total === 0 && !job.has_not_in_target_export && !job.has_not_in_source_export && !job.has_value_mismatch_export) return null;
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-medium tracking-wide">
                    Exception Summary — {total.toLocaleString()} record{total !== 1 ? 's' : ''} with breaks
                  </span>
                  {(job.has_value_mismatch_export || job.has_not_in_target_export || job.has_not_in_source_export) && (
                    <button
                      onClick={() => handleDownloadMismatch('combined')}
                      disabled={!!downloadingCategory}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60 disabled:cursor-wait transition-colors"
                    >
                      <Download size={10} />
                      {downloadingCategory === 'combined' ? 'Downloading…' : 'Download All Exceptions'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-4">
                  {/* Missing in Target */}
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl shadow-card hover:shadow-elevated transition-shadow duration-200 flex flex-col gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${missingInTgt > 0 ? 'bg-red-50 dark:bg-red-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30'}`}>
                        <AlertTriangle size={14} className={missingInTgt > 0 ? 'text-red-500' : 'text-emerald-500'} />
                      </div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-medium leading-tight">Missing in Target</span>
                    </div>
                    <span className={`text-2xl font-bold tabular-nums pl-0.5 ${missingInTgt > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {missingInTgt.toLocaleString()}
                    </span>
                    {missingInTgt > 0 && job.has_not_in_target_export && (
                      <button
                        onClick={() => handleDownloadMismatch('not_in_target')}
                        disabled={!!downloadingCategory}
                        className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-semibold bg-slate-50 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 disabled:opacity-60 disabled:cursor-wait transition-colors"
                      >
                        <Download size={9} />
                        {downloadingCategory === 'not_in_target' ? 'Downloading…' : 'Download CSV'}
                      </button>
                    )}
                  </div>
                  {/* Extra in Target */}
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl shadow-card hover:shadow-elevated transition-shadow duration-200 flex flex-col gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${extraInTgt > 0 ? 'bg-orange-50 dark:bg-orange-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30'}`}>
                        <AlertTriangle size={14} className={extraInTgt > 0 ? 'text-orange-500' : 'text-emerald-500'} />
                      </div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-medium leading-tight">Extra in Target</span>
                    </div>
                    <span className={`text-2xl font-bold tabular-nums pl-0.5 ${extraInTgt > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {extraInTgt.toLocaleString()}
                    </span>
                    {extraInTgt > 0 && job.has_not_in_source_export && (
                      <button
                        onClick={() => handleDownloadMismatch('not_in_source')}
                        disabled={!!downloadingCategory}
                        className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-semibold bg-slate-50 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 disabled:opacity-60 disabled:cursor-wait transition-colors"
                      >
                        <Download size={9} />
                        {downloadingCategory === 'not_in_source' ? 'Downloading…' : 'Download CSV'}
                      </button>
                    )}
                  </div>
                  {/* Value Mismatches */}
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl shadow-card hover:shadow-elevated transition-shadow duration-200 flex flex-col gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${valueMismatch > 0 ? 'bg-violet-50 dark:bg-violet-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30'}`}>
                        <GitCompare size={14} className={valueMismatch > 0 ? 'text-violet-500' : 'text-emerald-500'} />
                      </div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-medium leading-tight">Value Mismatches</span>
                    </div>
                    <span className={`text-2xl font-bold tabular-nums pl-0.5 ${valueMismatch > 0 ? 'text-violet-600 dark:text-violet-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {valueMismatch.toLocaleString()}
                    </span>
                    {valueMismatch > 0 && job.has_value_mismatch_export && (
                      <button
                        onClick={() => handleDownloadMismatch('value_mismatches')}
                        disabled={!!downloadingCategory}
                        className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-semibold bg-slate-50 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 disabled:opacity-60 disabled:cursor-wait transition-colors"
                      >
                        <Download size={9} />
                        {downloadingCategory === 'value_mismatches' ? 'Downloading…' : 'Download CSV'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Real-time Job Progress & Duration Estimate */}
          {(job.status === 'running' || job.status === 'pending') && (
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 rounded-xl border border-blue-100 dark:border-blue-900/40 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    Execution Progress
                  </span>
                </div>
                <span className="text-xs font-semibold text-blue-750 dark:text-blue-405">
                  {getRemainingTimeText()}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {job.current_step || 'Initializing environment...'}
                  </span>
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    {job.progress_percent ?? 0}%
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden shadow-inner">
                  <div
                    className="bg-gradient-to-r from-blue-500 to-indigo-600 h-2 rounded-full transition-all duration-500 ease-out animate-pulse"
                    style={{ width: `${job.progress_percent ?? 0}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Live Execution Log panel — visible when running or when logs exist */}
          {(liveLog.length > 0 || job.status === 'running' || job.status === 'pending') && (
            <div className="rounded-xl border border-slate-800 dark:border-slate-700 bg-slate-950 overflow-hidden">
              {/* Panel header */}
              <button
                type="button"
                onClick={() => setShowLog(v => !v)}
                className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-900 hover:bg-slate-800 transition-colors focus:outline-none"
              >
                <div className="flex items-center gap-2">
                  <Terminal size={13} className="text-emerald-400" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Execution Log
                  </span>
                  {(job.status === 'running' || job.status === 'pending') && (
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-900/50 border border-emerald-700/40 text-emerald-400 text-[9px] font-bold uppercase tracking-wide">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      LIVE
                    </span>
                  )}
                  <span className="text-[10px] text-slate-500 font-mono">{liveLog.length} lines</span>
                </div>
                {showLog ? <ChevronUp size={13} className="text-slate-500" /> : <ChevronDown size={13} className="text-slate-500" />}
              </button>

              {/* Log body */}
              {showLog && (
                <div
                  ref={logPanelRef}
                  className="h-44 overflow-y-auto px-4 py-3 font-mono text-[11px] leading-relaxed space-y-0.5"
                >
                  {liveLog.length === 0 ? (
                    <div className="flex items-center gap-2 text-slate-600 italic">
                      <span className="animate-pulse">▋</span>
                      Waiting for execution to start…
                    </div>
                  ) : (
                    liveLog.map((line, i) => {
                      const ts = line.ts ? new Date(line.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
                      const isError = /error|fail|exception/i.test(line.msg);
                      const isWarn  = /warn|skip|missing/i.test(line.msg);
                      const isGood  = /pass|complet|success|done|finish/i.test(line.msg);
                      const msgColor = isError ? 'text-rose-400' : isWarn ? 'text-amber-400' : isGood ? 'text-emerald-400' : 'text-slate-300';
                      return (
                        <div key={i} className="flex gap-2 min-w-0">
                          <span className="text-slate-600 shrink-0 select-none">{ts}</span>
                          <span className="text-slate-600 shrink-0 select-none">▸</span>
                          <span className={`break-all ${msgColor}`}>{line.msg}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* Log end sentinel — used by auto-scroll during live polling */}
          <div ref={logEndRef} />

          {/* What was checked — mode-based summary strip */}
          {job.results && job.results.length > 0 && (() => {
            const names = (job.results || []).map((r: Metric) => r.metric_name);
            const checks: { label: string; present: boolean; icon: string }[] = [
              { label: 'Row Count',    present: names.includes('row_count'),                                                                  icon: '#' },
              { label: 'Schema',       present: names.some(n => n === 'schema_columns_count' || n.startsWith('schema_drift_')),               icon: '≡' },
              { label: 'Orphan Rows',  present: names.some(n => n.includes('orphan') || n.includes('missing_in_target')),                     icon: '⇄' },
              { label: 'Aggregation',  present: names.some(n => n.startsWith('agg_')),                                                        icon: 'Σ' },
              { label: 'Quality Rules',present: names.some(n => n.startsWith('source_col_') || n.startsWith('target_col_') || n.startsWith('source_key_') || n.startsWith('target_key_')), icon: '✦' },
            ];
            const activeCnt = checks.filter(c => c.present).length;
            if (activeCnt === 0) return null;
            return (
              <div className={`flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl border text-[11px] ${MODE_BADGE_STYLES[modeInfo.color]}`}>
                <span className="font-bold uppercase tracking-wider text-[10px] shrink-0 pr-1 border-r border-current/20 mr-1">Checks</span>
                {checks.map(c => (
                  <span
                    key={c.label}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold transition-opacity ${
                      c.present
                        ? 'opacity-100 bg-white/60 dark:bg-black/20 border-current/30'
                        : 'opacity-35 bg-transparent border-current/10'
                    }`}
                  >
                    <span className={c.present ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>{c.present ? '✓' : '–'}</span>
                    {c.label}
                  </span>
                ))}
              </div>
            );
          })()}

          {/* Diagnostic Tabs */}
          {job.results && job.results.length > 0 && availableTabs.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: 'none' }}>
              {availableTabs.map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveMetricTab(tab.key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-all ${
                    activeMetricTab === tab.key
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.hasAnomaly && tab.key !== 'all' && activeMetricTab !== tab.key && (
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                  )}
                  {tab.label}
                  <span className={`px-1 py-0.5 rounded text-[9px] font-bold ${
                    activeMetricTab === tab.key ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
                  }`}>{tab.count}</span>
                </button>
              ))}
            </div>
          )}

          {/* Granular Reconciliation Results */}
          <div>
            <button
              type="button"
              onClick={() => setShowMetrics(!showMetrics)}
              className="w-full flex items-center justify-between text-left group border-b border-transparent focus:outline-none"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
                Reconciliation Metrics
                <span className="text-[10px] text-slate-400 font-normal lowercase">({showMetrics ? 'click to minimize' : 'click to expand'})</span>
              </h3>
              <span className="text-slate-400 group-hover:text-slate-600 transition-colors text-xs font-semibold select-none">
                {showMetrics ? 'Minimize' : 'Expand'}
              </span>
            </button>

            {showMetrics && (() => {
              const allResults = job.results || [];
              const tabFilter = (name: string): boolean => {
                switch (activeMetricTab) {
                  case 'schema':            return name.startsWith('schema_') || name === 'missing_key_columns';
                  case 'row_count':         return name === 'row_count';
                  case 'row_reconciliation':return name.startsWith('missing_in_target_') || name.startsWith('orphan_in_target_') || name.startsWith('value_mismatch_');
                  case 'key_quality':       return /_key_/.test(name);
                  case 'aggregation':       return name.startsWith('agg_');
                  case 'data_quality':      return /_col_/.test(name);
                  case 'custom_sql':        return name.startsWith('custom_sql_');
                  default:                  return true;
                }
              };
              const results = allResults.filter(m => tabFilter(m.metric_name));
              const structureMs = results.filter(m => categorise(m.metric_name) === 'structure');
              const orphanMs = results.filter(m => categorise(m.metric_name) === 'orphan');
              const keyMs = results.filter(m => categorise(m.metric_name) === 'key');
              const aggMs = results.filter(m => categorise(m.metric_name) === 'agg');
              const ruleMs = results.filter(m => categorise(m.metric_name) === 'rule');
              const totalChecks = results.length;
              const anomalyCount = results.filter(m => m.is_anomaly).length;
              const passedCount = totalChecks - anomalyCount;

              const StatusBadge = ({ ok }: { ok: boolean }) => (
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${ok ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-600 border-red-200'
                  }`}>
                  {ok ? <Check size={8} /> : <AlertTriangle size={8} />}
                  {ok ? 'OK' : 'Anomaly'}
                </span>
              );

              const DeltaBadge = ({ d }: { d: string | null }) =>
                d ? <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold font-mono">{d}</span> : null;

              return (
                <div className="mt-3 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">

                  {/* ── Summary strip ─────────────────────────────────── */}
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{totalChecks} checks</span>
                    <span className="text-slate-200 dark:text-slate-600">|</span>
                    <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600">
                      <Check size={11} /> {passedCount} passed
                    </span>
                    {anomalyCount > 0 && (
                      <>
                        <span className="text-slate-200 dark:text-slate-600">|</span>
                        <span className="flex items-center gap-1 text-xs font-semibold text-red-600">
                          <AlertTriangle size={11} /> {anomalyCount} {anomalyCount === 1 ? 'anomaly' : 'anomalies'}
                        </span>
                      </>
                    )}
                  </div>

                  {/* ── Structure checks (schema + row count) ─────────── */}
                  {structureMs.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Database size={12} className="text-slate-400" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Structure</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {structureMs.map((m, i) => (
                          <div key={i} className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${m.is_anomaly
                              ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            }`}>
                            <div>
                              <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 block mb-0.5">{metricLabel(m.metric_name)}</span>
                              <div className="flex items-center gap-1 font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                                <span>{fmtNum(m.source_value)}</span>
                                <span className="text-slate-300 dark:text-slate-600 text-[10px]">↔</span>
                                <span className={m.is_anomaly ? 'text-red-600' : ''}>{fmtNum(m.target_value)}</span>
                                {m.is_anomaly && <DeltaBadge d={delta(m.source_value, m.target_value)} />}
                              </div>
                            </div>
                            <StatusBadge ok={!m.is_anomaly} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ── Orphan / missing rows ──────────────────────────── */}
                  {orphanMs.length > 0 && (
                    <div className={modeInfo.key === 'full_row_diff' ? 'pl-2 border-l-2 border-indigo-400' : ''}>
                      <div className="flex items-center gap-2 mb-2">
                        <GitCompare size={12} className={modeInfo.key === 'full_row_diff' ? 'text-indigo-400' : 'text-slate-400'} />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Orphan Row Detection</span>
                        {modeInfo.key === 'full_row_diff' && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/40 text-[9px] font-bold">Primary Focus</span>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {orphanMs.map((m, i) => {
                          const count = m.source_value !== '0' ? m.source_value : m.target_value;
                          const isMissing = m.metric_name.includes('missing_in_target');
                          return (
                            <div key={i} className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${m.is_anomaly
                                ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400'
                              }`}>
                              <span>{isMissing ? '↗ Source rows not found in Target' : '↙ Target rows not found in Source'}</span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-sm">{fmtNum(count)}</span>
                                <StatusBadge ok={!m.is_anomaly} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* ── Key column quality ────────────────────────────── */}
                  {keyMs.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Hash size={12} className="text-slate-400" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Key Column Quality</span>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                        <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[480px]">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[9px] uppercase font-bold tracking-wider text-slate-400">
                              <th className="px-3 py-2">Check</th>
                              <th className="px-3 py-2 text-center">Source</th>
                              <th className="px-3 py-2 text-center">Target</th>
                              <th className="px-3 py-2 text-center">Result</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {keyMs.map((m, i) => {
                              const label = metricLabel(m.metric_name);
                              return (
                                <tr key={i} className={`text-xs ${m.is_anomaly ? 'bg-red-50/60 dark:bg-red-950/10' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'} transition-colors`}>
                                  <td className="px-3 py-2.5 font-medium text-slate-700 dark:text-slate-300 capitalize">{label}</td>
                                  <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-600 dark:text-slate-400">{fmtNum(m.source_value)}</td>
                                  <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-600 dark:text-slate-400">{fmtNum(m.target_value)}</td>
                                  <td className="px-3 py-2.5 text-center"><StatusBadge ok={!m.is_anomaly} /></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── Column aggregate reconciliation ───────────────── */}
                  {aggMs.length > 0 && (
                    <div className={modeInfo.key === 'aggregate_only' ? 'pl-2 border-l-2 border-violet-400' : ''}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Filter size={12} className={modeInfo.key === 'aggregate_only' ? 'text-violet-400' : 'text-slate-400'} />
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Column Aggregates
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-[9px] font-bold text-slate-500">{aggMs.length}</span>
                          {modeInfo.key === 'aggregate_only' && (
                            <span className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-950/30 text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-900/40 text-[9px] font-bold">Primary Focus</span>
                          )}
                        </div>
                        {aggMs.some(m => m.is_anomaly) && (
                          <span className="text-[9px] font-semibold text-amber-600 flex items-center gap-1">
                            <AlertTriangle size={9} /> {aggMs.filter(m => m.is_anomaly).length} column{aggMs.filter(m => m.is_anomaly).length > 1 ? 's' : ''} drifted
                          </span>
                        )}
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[520px]">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[9px] uppercase font-bold tracking-wider text-slate-400">
                                <th className="px-3 py-2.5">Column</th>
                                <th className="px-3 py-2.5 text-right">Count</th>
                                <th className="px-3 py-2.5 text-right">Distinct Values</th>
                                <th className="px-3 py-2.5 text-right">Sum</th>
                                <th className="px-3 py-2.5 text-center">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {/* Anomalies first */}
                              {[...aggMs].sort((a, b) => (b.is_anomaly ? 1 : 0) - (a.is_anomaly ? 1 : 0)).map((m, i) => {
                                const src = parseAgg(m.source_value);
                                const tgt = parseAgg(m.target_value);
                                const cntSame = src.cnt === tgt.cnt;
                                const distSame = src.dist === tgt.dist;
                                const sumSame = !src.sum || !tgt.sum || src.sum === tgt.sum;
                                const hasSumAnomaly = src.sum && tgt.sum && src.sum !== tgt.sum;
                                return (
                                  <tr key={i} className={`text-xs transition-colors ${m.is_anomaly
                                      ? 'bg-amber-50/70 dark:bg-amber-950/10 hover:bg-amber-50 dark:hover:bg-amber-950/20'
                                      : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
                                    }`}>
                                    <td className={`px-3 py-2.5 font-semibold max-w-[180px] truncate ${m.is_anomaly ? 'text-slate-800 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}
                                      title={aggColLabel(m.metric_name)}>
                                      {aggColLabel(m.metric_name)}
                                    </td>
                                    {/* Count */}
                                    <td className="px-3 py-2.5 text-right font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                      {cntSame ? (
                                        <span>{fmtNum(src.cnt)}</span>
                                      ) : (
                                        <span>
                                          <span className="text-slate-500">{fmtNum(src.cnt)}</span>
                                          <span className="text-slate-300 dark:text-slate-600 mx-0.5">↔</span>
                                          <span className="text-red-600 font-bold">{fmtNum(tgt.cnt)}</span>
                                          <DeltaBadge d={delta(src.cnt, tgt.cnt)} />
                                        </span>
                                      )}
                                    </td>
                                    {/* Distinct */}
                                    <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                      {distSame ? (
                                        <span className="text-slate-600 dark:text-slate-400">{fmtNum(src.dist)}</span>
                                      ) : (
                                        <span>
                                          <span className="text-slate-500">{fmtNum(src.dist)}</span>
                                          <span className="text-slate-300 dark:text-slate-600 mx-0.5">↔</span>
                                          <span className="text-red-600 font-bold">{fmtNum(tgt.dist)}</span>
                                          <DeltaBadge d={delta(src.dist, tgt.dist)} />
                                        </span>
                                      )}
                                    </td>
                                    {/* Sum */}
                                    <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                      {src.sum || tgt.sum ? (
                                        sumSame ? (
                                          <span className="text-slate-600 dark:text-slate-400">{fmtNum(src.sum)}</span>
                                        ) : (
                                          <span>
                                            <span className="text-slate-500">{fmtNum(src.sum)}</span>
                                            <span className="text-slate-300 mx-0.5">↔</span>
                                            <span className="text-red-600 font-bold">{fmtNum(tgt.sum)}</span>
                                            {hasSumAnomaly && <DeltaBadge d={delta(src.sum, tgt.sum)} />}
                                          </span>
                                        )
                                      ) : (
                                        <span className="text-slate-300 dark:text-slate-600">—</span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5 text-center"><StatusBadge ok={!m.is_anomaly} /></td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── Quality rules ─────────────────────────────────── */}
                  {ruleMs.length > 0 && (() => {
                    // Split: column-profile metrics vs actual validation rules
                    const profileMs = ruleMs.filter(m => /^(source|target)_col_/.test(m.metric_name));
                    const actualRuleMs = ruleMs.filter(m => !/^(source|target)_col_/.test(m.metric_name));

                    // Merge source_col_X_stat + target_col_X_stat → single row per stat
                    type ProfileEntry = { colName: string; stat: string; src?: string; tgt?: string };
                    const profileMap = new Map<string, ProfileEntry>();
                    // Known multi-part stat suffixes must be checked before simple lastIndexOf
                    const KNOWN_STAT_SUFFIXES = ['avg_len', 'min', 'max', 'distinct', 'sum', 'nulls', 'mean'];
                    const parseColStat = (metricName: string): { colName: string; stat: string } => {
                      const rest = metricName.replace(/^(source|target)_col_/, '');
                      for (const s of KNOWN_STAT_SUFFIXES) {
                        const suffix = '_' + s;
                        if (rest.endsWith(suffix)) {
                          const col = rest.slice(0, rest.length - suffix.length);
                          return { colName: col || rest, stat: s };
                        }
                      }
                      const li = rest.lastIndexOf('_');
                      return { colName: li > 0 ? rest.slice(0, li) : rest, stat: li > 0 ? rest.slice(li + 1) : 'value' };
                    };

                    for (const m of profileMs) {
                      const isSrc = m.metric_name.startsWith('source_col_');
                      const { colName, stat } = parseColStat(m.metric_name);
                      const key = `${colName}__${stat}`;
                      const ex = profileMap.get(key) || { colName, stat };
                      if (isSrc) ex.src = m.source_value;
                      else ex.tgt = m.target_value;
                      profileMap.set(key, ex);
                    }

                    // Group by column name preserving insertion order
                    const byCol = new Map<string, ProfileEntry[]>();
                    for (const entry of profileMap.values()) {
                      const arr = byCol.get(entry.colName) || [];
                      arr.push(entry);
                      byCol.set(entry.colName, arr);
                    }

                    const statLabel: Record<string, string> = { min: 'Min', max: 'Max', distinct: 'Distinct', nulls: 'Nulls', mean: 'Mean', sum: 'Sum', avg_len: 'Avg Len' };

                    return (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <ShieldAlert size={12} className="text-slate-400" />
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Column Quality Rules</span>
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                          <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[560px]">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[9px] uppercase font-bold tracking-wider text-slate-400">
                                <th className="px-3 py-2">Rule</th>
                                <th className="px-3 py-2 text-center">Source</th>
                                <th className="px-3 py-2 text-center">Target</th>
                                <th className="px-3 py-2 text-center">Result</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {/* Actual validation rules (row counts, custom rules, etc.) */}
                              {actualRuleMs.map((m, i) => (
                                <tr key={`r-${i}`} className={`text-xs ${m.is_anomaly ? 'bg-red-50/60 dark:bg-red-950/10' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'} transition-colors`}>
                                  <td className="px-3 py-2.5 font-medium text-slate-700 dark:text-slate-300 capitalize">{metricLabel(m.metric_name)}</td>
                                  <td className="px-3 py-2.5 text-center font-mono text-slate-500 dark:text-slate-400">{m.source_value || '—'}</td>
                                  <td className="px-3 py-2.5 text-center font-mono text-slate-500 dark:text-slate-400">{m.target_value || '—'}</td>
                                  <td className="px-3 py-2.5 text-center"><StatusBadge ok={!m.is_anomaly} /></td>
                                </tr>
                              ))}
                              {/* Column profile stats — grouped by column, one row per stat */}
                              {[...byCol.entries()].map(([colName, stats]) =>
                                stats.map((s, si) => {
                                  const srcVal = s.src && s.src !== 'N/A' ? s.src : null;
                                  const tgtVal = s.tgt && s.tgt !== 'N/A' ? s.tgt : null;
                                  const isFirst = si === 0;
                                  // Flag mismatch when both sides are present and values differ
                                  const bothPresent = srcVal !== null && tgtVal !== null;
                                  const isMismatch = bothPresent && srcVal !== tgtVal;
                                  const isKeyedStat = s.stat === 'sum' || s.stat === 'avg_len';
                                  // For numeric sums use relative tolerance to avoid floating-point noise
                                  // (e.g. 1904264.8417999102 vs 1904264.841799906 = ~4e-9 relative diff)
                                  const isSignificantDiff = (() => {
                                    if (!isMismatch) return false;
                                    if (s.stat !== 'sum') return isMismatch;
                                    const sv = parseFloat(srcVal ?? '');
                                    const tv = parseFloat(tgtVal ?? '');
                                    if (isNaN(sv) || isNaN(tv)) return true;
                                    const denom = Math.max(Math.abs(sv), Math.abs(tv), 1e-10);
                                    return Math.abs(sv - tv) / denom > 1e-6; // >0.0001% difference
                                  })();
                                  const isAnomaly = isKeyedStat && isSignificantDiff;
                                  return (
                                    <tr key={`${colName}-${s.stat}`} className={`text-xs transition-colors ${isAnomaly ? 'bg-amber-50/70 dark:bg-amber-950/10' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'}`}>
                                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                                        {isFirst && (
                                          <span className="font-semibold text-blue-600 dark:text-blue-400 text-[11px]">{colName}</span>
                                        )}
                                        <span className="text-slate-300 dark:text-slate-600 pl-1 text-[10px]">·</span>
                                        <span className="ml-0.5 text-slate-500 dark:text-slate-400 font-normal">{statLabel[s.stat] ?? s.stat}</span>
                                        {isAnomaly && <span className="ml-1.5 text-[9px] font-bold text-amber-600 dark:text-amber-400 uppercase">drift</span>}
                                      </td>
                                      <td className={`px-3 py-2.5 text-center font-mono ${isAnomaly ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>{srcVal ?? <span className="text-slate-300 dark:text-slate-600">—</span>}</td>
                                      <td className={`px-3 py-2.5 text-center font-mono ${isAnomaly ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>{tgtVal ?? <span className="text-slate-300 dark:text-slate-600">—</span>}</td>
                                      <td className="px-3 py-2.5 text-center"><StatusBadge ok={!isAnomaly} /></td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* ── Schema Drift Panel (V3) ───────────────────────── */}
                  {(() => {
                    const driftMs = results.filter(m => m.metric_name.startsWith('schema_drift_'));
                    if (driftMs.length === 0) return null;

                    const dropped = driftMs.find(m => m.metric_name === 'schema_drift_source_only_columns');
                    const added = driftMs.find(m => m.metric_name === 'schema_drift_target_only_columns');
                    const typeChng = driftMs.find(m => m.metric_name === 'schema_drift_type_changed');

                    const DriftRow = ({ label, value, color }: { label: string; value: string; color: string }) => (
                      <div className={`flex items-start gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${color}`}>
                        <span className="font-semibold shrink-0 min-w-[110px]">{label}</span>
                        <span className="font-mono text-[11px] break-all">{value}</span>
                      </div>
                    );

                    return (
                      <div className={modeInfo.key === 'schema_only' ? 'pl-2 border-l-2 border-orange-400' : ''}>
                        <div className="flex items-center gap-2 mb-2">
                          <AlertCircle size={12} className="text-orange-400" />
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Schema Drift Detected</span>
                          {modeInfo.key === 'schema_only' && (
                            <span className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-900/40 text-[9px] font-bold">Primary Focus</span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-900/40 text-[9px] font-bold">{driftMs.length} issue{driftMs.length > 1 ? 's' : ''}</span>
                        </div>
                        <div className="space-y-1.5">
                          {dropped && (
                            <DriftRow
                              label="🔴 Dropped cols"
                              value={dropped.source_value}
                              color="bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 text-red-800 dark:text-red-300"
                            />
                          )}
                          {added && (
                            <DriftRow
                              label="🟡 Added cols"
                              value={added.target_value}
                              color="bg-yellow-50 dark:bg-yellow-950/20 border-yellow-200 dark:border-yellow-900/40 text-yellow-800 dark:text-yellow-300"
                            />
                          )}
                          {typeChng && (
                            <div className="rounded-xl border border-orange-200 dark:border-orange-900/40 overflow-hidden">
                              <div className="px-3 py-1.5 bg-orange-50 dark:bg-orange-950/30 border-b border-orange-200 dark:border-orange-900/40 flex items-center gap-2">
                                <span className="text-[9px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">🟠 Type-changed columns</span>
                              </div>
                              <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse min-w-[400px]">
                                <thead>
                                  <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[9px] uppercase font-bold tracking-wider text-slate-400">
                                    <th className="px-3 py-2">Column</th>
                                    <th className="px-3 py-2">Source Type</th>
                                    <th className="px-3 py-2">Target Type</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {typeChng.source_value.split('; ').map((entry, idx) => {
                                    const [col, srcType] = entry.split(':');
                                    const tgtEntry = typeChng.target_value.split('; ')[idx] || '';
                                    const [, tgtType] = tgtEntry.split(':');
                                    return (
                                      <tr key={idx} className="text-xs hover:bg-orange-50/50 dark:hover:bg-orange-950/10 transition-colors">
                                        <td className="px-3 py-2 font-mono font-bold text-slate-700 dark:text-slate-300">{col}</td>
                                        <td className="px-3 py-2 font-mono text-red-600 dark:text-red-400">{srcType}</td>
                                        <td className="px-3 py-2 font-mono text-orange-600 dark:text-orange-400">{tgtType}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {results.length === 0 && (
                    <p className="text-xs text-slate-400 italic text-center py-6">No metrics captured for this run.</p>
                  )}

                </div>
              );
            })()}
          </div>

          {/* Side-by-Side Mismatched Data Samples Preview (#38) */}
          {((job.mismatch_samples && job.mismatch_samples.length > 0) || job.has_value_mismatch_export || job.has_not_in_target_export || job.has_not_in_source_export) && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-2 flex-wrap">
                🔎 Discrepant Data Previews
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/50 uppercase tracking-wide font-sans">
                  Top 10 samples
                </span>
                {(job.has_value_mismatch_export || job.has_not_in_target_export || job.has_not_in_source_export) && (
                  <div className="ml-auto flex items-center">
                    <button
                      onClick={() => handleDownloadMismatch('combined')}
                      disabled={!!downloadingCategory}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/50 hover:bg-indigo-100 dark:hover:bg-indigo-950/50 disabled:opacity-60 disabled:cursor-wait transition-colors font-sans"
                      title="Download all exceptions (value discrepancies, missing records, spurious records) as a single CSV"
                    >
                      <Download size={10} />
                      {downloadingCategory === 'combined' ? 'Downloading…' : 'Download All Exceptions'}
                    </button>
                  </div>
                )}
              </h3>
              {job.mismatch_samples && job.mismatch_samples.length > 0 && (<>
              {/* Mismatch filter bar */}
              <div className="flex items-center gap-2 flex-wrap mb-2">
                {(['all', 'Value Mismatch', 'Orphan In Source', 'Orphan In Target'] as const).map(f => {
                  const count = f === 'all'
                    ? job.mismatch_samples!.length
                    : job.mismatch_samples!.filter(s => s.type === f).length;
                  if (f !== 'all' && count === 0) return null;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setMismatchTypeFilter(f)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-all ${
                        mismatchTypeFilter === f
                          ? 'bg-indigo-600 text-white border-indigo-700'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {f === 'all' ? 'All' : f}
                      <span className="ml-1 opacity-70">{count}</span>
                    </button>
                  );
                })}
                <input
                  type="text"
                  placeholder="Search key or column…"
                  value={mismatchSearch}
                  onChange={e => setMismatchSearch(e.target.value)}
                  className="flex-1 min-w-[140px] max-w-xs px-2.5 py-1 rounded-lg text-[10px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 focus:border-indigo-400"
                />
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-card">
                <div className="overflow-x-auto font-sans">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="p-3">Primary Key</th>
                        <th className="p-3">Drifted Column</th>
                        <th className="p-3 text-center">Source</th>
                        <th className="p-3 text-center">Destination</th>
                        <th className="p-3 text-center">Failure Mode</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                      {job.mismatch_samples.filter(s => {
                        if (mismatchTypeFilter !== 'all' && s.type !== mismatchTypeFilter) return false;
                        if (mismatchSearch.trim()) {
                          const q = mismatchSearch.toLowerCase();
                          return String(s.key).toLowerCase().includes(q) || (s.column || '').toLowerCase().includes(q);
                        }
                        return true;
                      }).map((sample, i) => {
                        const isAcked = isSampleAcknowledged(sample);
                        const colClean = (sample.column || '').toLowerCase();
                        const piiIndicators = ['password', 'ssn', 'email', 'phone', 'mobile', 'card', 'credit_card', 'salary', 'tax_id', 'token', 'secret', 'key'];
                        const isPii = piiIndicators.some(indicator => colClean.includes(indicator));
                        const maskedKey = isEmail(String(sample.key)) ? maskValue(sample.key, 'email') : sample.key;
                        return (
                          <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                            <td className="p-3 font-semibold text-slate-600 dark:text-slate-400">{maskedKey}</td>
                            <td className="p-3 text-indigo-600 font-bold flex items-center gap-1.5">
                              {sample.column}
                              {isPii && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-650 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50" title="Sensitive column masked automatically">
                                  <Lock size={8} /> PII
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center text-red-650 bg-red-50/50 dark:bg-red-950/20 font-bold">{maskValue(sample.source_value, sample.column)}</td>
                            <td className="p-3 text-center text-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20 font-bold">{maskValue(sample.target_value, sample.column)}</td>
                            <td className="p-3 text-center text-slate-500 dark:text-slate-400 text-[10px] uppercase font-sans font-semibold">
                              {sample.type || 'Value Drift'}
                            </td>
                            <td className="p-3 text-right font-sans">
                              {isAcked ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-205/20">
                                  <ShieldCheck size={11} />
                                  Acknowledged
                                </span>
                              ) : (
                                <button
                                  onClick={() => {
                                    setSelectedSample(sample);
                                    setAckModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold rounded bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/30 text-slate-700 dark:text-slate-300 hover:text-indigo-650 dark:hover:text-indigo-400 border border-slate-200 dark:border-slate-700 hover:border-indigo-200 dark:hover:border-indigo-900 transition-all"
                                >
                                  <EyeOff size={11} />
                                  Dismiss
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 italic mt-1.5 leading-normal">
                💡 Red denotes Source values; Green denotes Destination values where value drift occurred.
              </p>
              </>)}

              {/* Acknowledged Ignore Library */}
              <div className="mt-4 border-t border-slate-200 dark:border-slate-700/60 pt-4">
                <div className="flex items-center justify-between mb-3 font-sans">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    🛡️ Acknowledged Ignore Library
                    {acknowledgedAnomalies.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-650 dark:text-slate-350 border border-slate-200 dark:border-slate-700">
                        {acknowledgedAnomalies.length}
                      </span>
                    )}
                  </h4>
                  {isAckLoading && <span className="text-[10px] text-slate-400 italic animate-pulse font-sans">Loading ignore list...</span>}
                </div>

                {acknowledgedAnomalies.length === 0 ? (
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-slate-150 dark:border-slate-700/50 text-center font-sans">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      No anomalies currently ignored for this pipeline. Dismiss discrepant keys above to exclude them from alerts.
                    </p>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-card max-h-48 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-[11px] font-sans font-sans">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[9px] uppercase font-bold text-slate-500 dark:text-slate-400">
                          <th className="p-2.5">Key Value</th>
                          <th className="p-2.5">Column</th>
                          <th className="p-2.5">Reason</th>
                          <th className="p-2.5">By</th>
                          <th className="p-2.5 text-right">Revoke</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
                        {acknowledgedAnomalies.map((ack) => (
                          <tr key={ack.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                            <td className="p-2.5 font-mono font-semibold text-slate-700 dark:text-slate-350">{ack.key_value}</td>
                            <td className="p-2.5 font-sans">
                              {ack.column_name ? (
                                <code className="px-1 py-0.5 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900 rounded font-mono text-[10px]">
                                  {ack.column_name}
                                </code>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">All Columns</span>
                              )}
                            </td>
                            <td className="p-2.5 text-slate-650 dark:text-slate-300 max-w-[200px] truncate font-sans" title={ack.reason}>
                              {ack.reason || <span className="text-[10px] text-slate-400 italic">No reason provided</span>}
                            </td>
                            <td className="p-2.5 text-slate-500 dark:text-slate-400 text-[10px] font-sans">
                              {ack.acknowledged_by}
                            </td>
                            <td className="p-2.5 text-right font-sans">
                              <button
                                onClick={() => handleRevoke(ack.id)}
                                className="p-1 rounded text-red-500 hover:text-red-750 hover:bg-red-50 dark:hover:bg-red-950/20 transition-all"
                                title="Revoke ignore rule"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Manual AI Root Cause Diagnosis Trigger */}
          {(job.status === 'failed' || job.status === 'mismatch') && (
            <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4 font-sans">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-850 dark:text-slate-200 uppercase tracking-wide">Automated Root Cause Diagnostics</h4>
                  <p className="text-2xs text-slate-500 mt-1">Run an AI analysis tracing anomalies, lineage context, and configuration changes.</p>
                </div>
                <button
                  onClick={handleDiagnose}
                  disabled={diagnosing}
                  className="flex items-center gap-2 bg-indigo-650 hover:bg-indigo-700 disabled:bg-indigo-850 text-white rounded-lg px-4 py-2 text-xs font-semibold transition-all shrink-0 font-sans shadow-sm"
                >
                  {diagnosing ? (
                    <>
                      <svg className="animate-spin text-white h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      Analyzing...
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} />
                      {aiRca ? 'Re-run Diagnosis' : 'Run AI Diagnosis'}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* AI Root Cause Analysis Reports — uses memoized parsedRcaSections so
               renderMarkdown only reruns when aiRca changes, not on every 1-second tick */}
          {aiRca && parsedRcaSections && (
            <div className="space-y-4 font-sans">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-450">AI Remediation Diagnosis</h3>
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all font-medium border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  {copied ? <Check size={13} className="text-brand-emerald" /> : <Copy size={13} />}
                  {copied ? 'Copied!' : 'Copy Diagnosis'}
                </button>
              </div>

              {parsedRcaSections.hasStructuredData ? (
                <div className="space-y-4">
                  {/* 1. Plain English Explanation Alert Box */}
                  {parsedRcaSections.renderedExplanation && (
                    <div className="bg-indigo-50/45 dark:bg-indigo-950/15 border border-indigo-100 dark:border-indigo-900/40 p-6 rounded-2xl shadow-sm space-y-2">
                      <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
                        <Sparkles size={15} className="animate-pulse" />
                        <span className="text-xs font-bold uppercase tracking-wider">What Went Wrong (Plain English)</span>
                      </div>
                      <div className="text-slate-750 dark:text-slate-300 text-xs leading-relaxed space-y-1.5">
                        {parsedRcaSections.renderedExplanation}
                      </div>
                    </div>
                  )}

                  {/* 2. Suggested SQL fixes (with copyable code blocks) */}
                  {parsedRcaSections.renderedFixActions && (
                    <div className="space-y-2">
                      <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-450 dark:text-slate-500">AI-Suggested Remediation Actions</h4>
                      <div className="bg-white dark:bg-slate-900/10 p-6 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm text-xs text-slate-750 dark:text-slate-300">
                        {parsedRcaSections.renderedFixActions}
                      </div>
                    </div>
                  )}

                  {/* 3. Technical Diagnosis (if present) */}
                  {(parsedRcaSections.renderedGeneralDiagnosis || parsedRcaSections.renderedMismatchedRecords) && (
                    <div className="space-y-2">
                      <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-450 dark:text-slate-500">Technical Root Cause Details</h4>
                      <div className="bg-slate-50 dark:bg-slate-800/20 p-6 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-inner space-y-3">
                        {parsedRcaSections.renderedGeneralDiagnosis && (
                          <div className="text-xs text-slate-650 dark:text-slate-350 space-y-1.5">
                            {parsedRcaSections.renderedGeneralDiagnosis}
                          </div>
                        )}
                        {parsedRcaSections.renderedMismatchedRecords && (
                          <div className="text-xs space-y-1.5">
                            {parsedRcaSections.renderedMismatchedRecords}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Fallback to legacy/unstructured flat rendering if not partitioned */
                <div className="ai-remediation-box p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-elevated bg-white dark:bg-slate-900">
                  <div className="flex gap-3 mb-4 border-b border-indigo-100 dark:border-indigo-850 pb-3">
                    <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 flex items-center justify-center border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 font-bold">
                      AI
                    </div>
                    <div>
                      <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider">CrewAI Analyzer Expert</span>
                      <span className="text-slate-500 dark:text-slate-400 block text-xs">Diagnostic reports generated successfully.</span>
                    </div>
                  </div>
                  <div className="space-y-2 prose prose-slate dark:prose-invert max-w-none text-xs text-slate-750 dark:text-slate-300">
                    {parsedRcaSections.renderedFallback}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Acknowledge Reason Dialog Modal */}
          {ackModalOpen && selectedSample && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in font-sans">
              <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl p-6 transform scale-100 transition-all">
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-650 dark:text-indigo-400">
                    <AlertCircle size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Dismiss Row Anomaly</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Flag this discrepant row as known or expected.</p>
                  </div>
                </div>

                <div className="space-y-3.5 mb-5">
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/55 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-mono space-y-1">
                    <div className="flex justify-between text-slate-500">
                      <span>Primary Key:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-300">{selectedSample.key}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>Drifted Column:</span>
                      <span className="font-bold text-indigo-650 dark:text-indigo-400">{selectedSample.column}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>Discrepancy:</span>
                      <span className="text-red-500 dark:text-red-400 font-semibold">{selectedSample.source_value} (Src) vs {selectedSample.target_value} (Dest)</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-650 dark:text-slate-350 mb-1.5 uppercase tracking-wider">
                      Acknowledge Reason (Optional)
                    </label>
                    <textarea
                      value={reasonText}
                      onChange={(e) => setReasonText(e.target.value)}
                      placeholder="e.g., Expected rounding drift, customer deleted in sandbox, etc."
                      className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all resize-none h-20"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5">
                  <button
                    onClick={() => {
                      setAckModalOpen(false);
                      setSelectedSample(null);
                      setReasonText('');
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAcknowledgeSubmit}
                    className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-500 dark:hover:bg-indigo-600 shadow-md hover:shadow-lg transition-all"
                  >
                    Acknowledge & Ignore
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>,
    document.body
  );
};
