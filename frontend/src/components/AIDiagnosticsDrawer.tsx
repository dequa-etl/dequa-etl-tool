import React from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle, CheckCircle, Clock, Copy, Check } from 'lucide-react';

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
}

interface DrawerProps {
  job: Job | null;
  pipelineName: string;
  onClose: () => void;
}

export const AIDiagnosticsDrawer: React.FC<DrawerProps> = ({ job, pipelineName, onClose }) => {
  const [copied, setCopied] = React.useState(false);
  const [showMetrics, setShowMetrics] = React.useState(true);

  if (!job) return null;

  const handleCopy = () => {
    if (job.ai_root_cause_analysis) {
      navigator.clipboard.writeText(job.ai_root_cause_analysis);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Ultra-robust inline Markdown parser for beautiful AI Diagnostics reports
  const parseInlineMarkdown = (text: string): React.ReactNode[] => {
    // Regex to match **bold** or `code` or *italic*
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
          <code key={index} className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-xs text-indigo-650 dark:text-indigo-400 font-semibold">
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return (
          <em key={index} className="italic text-slate-850 dark:text-slate-250">
            {part.slice(1, -1)}
          </em>
        );
      }
      return part;
    });
  };

  const renderMarkdown = (text: string) => {
    return text.split('\n').map((rawLine, index) => {
      const line = rawLine.trim();
      
      // Empty lines
      if (line === '') {
        return <div key={index} className="h-2" />;
      }
      
      // Headers
      if (line.startsWith('### ')) {
        const headerText = line.substring(4);
        return (
          <h3 key={index} className="text-sm font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mt-5 mb-2 pb-1 flex items-center gap-2 border-b border-indigo-50 dark:border-indigo-900/40">
            {parseInlineMarkdown(headerText)}
          </h3>
        );
      }
      if (line.startsWith('#### ')) {
        const headerText = line.substring(5);
        return (
          <h4 key={index} className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-405 mt-4 mb-1.5">
            {parseInlineMarkdown(headerText)}
          </h4>
        );
      }
      
      // Bulleted lists (-, *, •)
      if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
        const bulletText = line.substring(2);
        return (
          <div key={index} className="flex items-start gap-2.5 my-1.5 pl-2">
            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0" />
            <span className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
              {parseInlineMarkdown(bulletText)}
            </span>
          </div>
        );
      }
      
      // Numbered lists (1., 2., etc.)
      const numberedMatch = line.match(/^(\d+)\.\s/);
      if (numberedMatch) {
        const num = numberedMatch[1];
        const numText = line.substring(numberedMatch[0].length);
        return (
          <div key={index} className="flex items-start gap-3 my-2.5 pl-2">
            <span className="flex items-center justify-center h-5 w-5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-150 dark:border-indigo-900/40 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5 select-none">
              {num}
            </span>
            <span className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
              {parseInlineMarkdown(numText)}
            </span>
          </div>
        );
      }
      
      // Code blocks (lines wrapped in backticks)
      if (line.startsWith('`') && line.endsWith('`') && line.length > 2) {
        return (
          <pre key={index} className="bg-slate-50 dark:bg-slate-800/50 text-emerald-700 dark:text-emerald-400 p-2.5 rounded border border-slate-200 dark:border-slate-700 font-mono text-xs my-2 overflow-x-auto">
            {line.replace(/`/g, '')}
          </pre>
        );
      }
      
      // Standard Paragraph text
      return (
        <p key={index} className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed mb-1.5">
          {parseInlineMarkdown(rawLine)}
        </p>
      );
    });
  };

  const getDuration = (start: string, end: string | null) => {
    if (!end) return 'Running...';
    const duration = new Date(end).getTime() - new Date(start).getTime();
    return `${(duration / 1000).toFixed(1)}s`;
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/15 dark-backdrop backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Slide-out Panel */}
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 panel-elevated flex flex-col h-full max-h-screen overflow-hidden z-10 transition-transform duration-300">

        {/* Drawer Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50" style={{boxShadow:'0 2px 8px rgba(15,23,42,0.05)'}}>
          <div>
            <div className="flex items-center gap-2">
              {(() => {
                const isPassed = job.status === 'passed';
                const hasAnomalies = job.status === 'failed' && Array.isArray(job.results) && job.results.some((r: any) => r.is_anomaly);
                const dotCls = isPassed
                  ? 'bg-brand-emerald glow-emerald'
                  : hasAnomalies
                    ? 'bg-amber-500 shadow-[0_0_8px_#f59e0b]'
                    : 'bg-brand-rose glow-rose';
                return <span className={`h-2.5 w-2.5 rounded-full ${dotCls}`} />;
              })()}
              <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">Validation Diagnostics</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-200 mt-1 font-sans">{pipelineName}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
          >
            <X size={18} />
          </button>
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
                const hasAnomalies = job.status === 'failed' && Array.isArray(job.results) && job.results.some((r: any) => r.is_anomaly);
                const iconBoxCls = isPassed
                  ? 'bg-emerald-50 icon-glow-green'
                  : hasAnomalies
                    ? 'bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50'
                    : 'bg-rose-50 icon-glow-red';
                const labelCls = isPassed
                  ? 'text-emerald-600'
                  : hasAnomalies
                    ? 'text-amber-600'
                    : 'text-rose-600';
                const labelText = isPassed
                  ? 'Passed'
                  : hasAnomalies
                    ? 'Mismatch'
                    : 'Failed';

                return (
                  <>
                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${iconBoxCls}`}>
                      {isPassed ? (
                        <CheckCircle className="text-emerald-600" size={16} />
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
            
            {showMetrics && (
              <div className="mt-3 bg-white dark:bg-slate-800 rounded-xl overflow-x-auto border border-slate-200 dark:border-slate-700 shadow-card animate-in fade-in slide-in-from-top-2 duration-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400" style={{boxShadow:'0 1px 3px rgba(15,23,42,0.04)'}}>
                    <th className="p-3">Metric Name</th>
                    <th className="p-3 text-center">Source</th>
                    <th className="p-3 text-center">Destination</th>
                    <th className="p-3 text-center">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {job.results.map((metric, i) => (
                    <tr key={i} className="text-xs hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-3 font-semibold text-slate-700 dark:text-slate-300">{metric.metric_name.replace(/_/g, ' ')}</td>
                      <td className="p-3 text-center font-mono text-slate-500 dark:text-slate-400">{metric.source_value || 'N/A'}</td>
                      <td className="p-3 text-center font-mono text-slate-500 dark:text-slate-400">{metric.target_value || 'N/A'}</td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                          metric.is_anomaly
                            ? 'bg-red-50 text-red-600 border border-red-200'
                            : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                        }`}>
                          {metric.is_anomaly ? 'Anomaly' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {job.results.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-4 text-center text-xs text-slate-500 dark:text-slate-400 italic">No metrics captured for this run.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

          {/* Side-by-Side Mismatched Data Samples Preview (#38) */}
          {job.mismatch_samples && job.mismatch_samples.length > 0 && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-2">
                🔎 Discrepant Data Previews
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-600 border border-indigo-200 uppercase tracking-wide font-sans">
                  Top 10 samples
                </span>
              </h3>
              <div className="bg-white dark:bg-slate-800 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-card">
                <div className="overflow-x-auto font-sans">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="p-3">Primary Key</th>
                        <th className="p-3">Drifted Column</th>
                        <th className="p-3 text-center">Source</th>
                        <th className="p-3 text-center">Destination</th>
                        <th className="p-3 text-right">Failure Mode</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                      {job.mismatch_samples.map((sample, i) => (
                        <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                          <td className="p-3 font-semibold text-slate-600 dark:text-slate-400">{sample.key}</td>
                          <td className="p-3 text-indigo-600 font-bold">{sample.column}</td>
                          <td className="p-3 text-center text-red-600 bg-red-50/50 font-bold">{sample.source_value}</td>
                          <td className="p-3 text-center text-emerald-600 bg-emerald-50/50 font-bold">{sample.target_value}</td>
                          <td className="p-3 text-right text-slate-500 dark:text-slate-400 text-[10px] uppercase font-sans font-semibold">
                            {sample.type || 'Value Drift'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 italic mt-1.5 leading-normal">
                💡 Red denotes Source values; Green denotes Destination values where value drift occurred.
              </p>
            </div>
          )}

          {/* AI Root Cause Analysis Reports */}
          {job.ai_root_cause_analysis && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">AI Remediation Diagnosis</h3>
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all font-medium border border-slate-200 dark:border-slate-700"
                >
                  {copied ? <Check size={13} className="text-brand-emerald" /> : <Copy size={13} />}
                  {copied ? 'Copied!' : 'Copy Diagnosis'}
                </button>
              </div>
              <div className="ai-remediation-box p-5 rounded-2xl border shadow-elevated">
                <div className="flex gap-3 mb-4 border-b border-indigo-100 dark:border-indigo-800 pb-3">
                  <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center border border-indigo-200 text-indigo-600 font-bold">
                    AI
                  </div>
                  <div>
                    <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider">CrewAI Analyzer Expert</span>
                    <span className="text-slate-500 dark:text-slate-400 block text-xs">Diagnostic reports generated successfully.</span>
                  </div>
                </div>
                <div className="space-y-2 prose prose-slate max-w-none">
                  {renderMarkdown(job.ai_root_cause_analysis)}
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
