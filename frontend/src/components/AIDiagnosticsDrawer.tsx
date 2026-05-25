import React from 'react';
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

  if (!job) return null;

  const handleCopy = () => {
    if (job.ai_root_cause_analysis) {
      navigator.clipboard.writeText(job.ai_root_cause_analysis);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Ultra-robust inline Markdown parser for beautiful AI Diagnostics reports
  const renderMarkdown = (text: string) => {
    return text.split('\n').map((line, index) => {
      // Headers
      if (line.startsWith('### ')) {
        return <h3 key={index} className="text-lg font-bold text-white mt-4 mb-2 border-b border-indigo-500/20 pb-1 glow-text-indigo">{line.replace('### ', '')}</h3>;
      }
      if (line.startsWith('#### ')) {
        return <h4 key={index} className="text-md font-semibold text-indigo-300 mt-3 mb-1">{line.replace('#### ', '')}</h4>;
      }
      // Action Plans / Bullet points
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return (
          <li key={index} className="ml-4 list-disc text-slate-300 text-sm py-0.5">
            {line.substring(2)}
          </li>
        );
      }
      if (/^\d+\.\s/.test(line)) {
        return (
          <li key={index} className="ml-4 list-decimal text-slate-300 text-sm py-0.5">
            {line.replace(/^\d+\.\s/, '')}
          </li>
        );
      }
      // Code blocks or commands
      if (line.startsWith('`') && line.endsWith('`')) {
        return (
          <pre key={index} className="bg-brand-deep/80 text-emerald-400 p-2.5 rounded border border-emerald-500/10 font-mono text-xs my-2 overflow-x-auto">
            {line.replace(/`/g, '')}
          </pre>
        );
      }
      if (line.trim() === '') return <div key={index} className="h-2" />;
      
      // Standard Paragraph text
      return <p key={index} className="text-slate-300 text-sm leading-relaxed mb-1.5">{line}</p>;
    });
  };

  const getDuration = (start: string, end: string | null) => {
    if (!end) return 'Running...';
    const duration = new Date(end).getTime() - new Date(start).getTime();
    return `${(duration / 1000).toFixed(1)}s`;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-brand-deep/60 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />

      {/* Slide-out Panel */}
      <div className="relative w-full max-w-2xl bg-brand-dark/95 border-l border-white/10 shadow-2xl flex flex-col h-full z-10 transition-transform duration-300">
        
        {/* Drawer Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-brand-deep/30">
          <div>
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${job.status === 'passed' ? 'bg-brand-emerald glow-emerald' : 'bg-brand-rose glow-rose'}`} />
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Validation Diagnostics</span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1 font-sans">{pipelineName}</h2>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Metadata Cards */}
          <div className="grid grid-cols-3 gap-4">
            <div className="glass-panel p-3.5 rounded-xl flex items-center gap-3">
              <Clock className="text-indigo-400" size={20} />
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-medium">Duration</span>
                <span className="text-sm font-semibold text-white">{getDuration(job.started_at, job.completed_at)}</span>
              </div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl flex items-center gap-3">
              {job.status === 'passed' ? (
                <CheckCircle className="text-brand-emerald" size={20} />
              ) : (
                <AlertTriangle className="text-brand-rose animate-pulse" size={20} />
              )}
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-medium">Status</span>
                <span className={`text-sm font-semibold uppercase ${job.status === 'passed' ? 'text-brand-emerald' : 'text-brand-rose'}`}>
                  {job.status}
                </span>
              </div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl flex items-center gap-3">
              <div className="text-indigo-400 font-bold text-lg">#</div>
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-medium">Job ID</span>
                <span className="text-sm font-semibold text-white">#{job.id}</span>
              </div>
            </div>
          </div>

          {/* Granular Reconciliation Results */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3">Reconciliation Metrics</h3>
            <div className="glass-panel rounded-xl overflow-hidden border border-white/5">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white/5 border-b border-white/10 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    <th className="p-3">Metric Name</th>
                    <th className="p-3 text-center">Source (Bronze)</th>
                    <th className="p-3 text-center">Target (Gold)</th>
                    <th className="p-3 text-center">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {job.results.map((metric, i) => (
                    <tr key={i} className="text-xs hover:bg-white/5 transition-colors">
                      <td className="p-3 font-semibold text-slate-200">{metric.metric_name.replace(/_/g, ' ')}</td>
                      <td className="p-3 text-center font-mono text-slate-400">{metric.source_value || 'N/A'}</td>
                      <td className="p-3 text-center font-mono text-slate-400">{metric.target_value || 'N/A'}</td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                          metric.is_anomaly 
                            ? 'bg-brand-rose/10 text-brand-rose border border-brand-rose/20' 
                            : 'bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/20'
                        }`}>
                          {metric.is_anomaly ? 'Anomaly' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {job.results.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-4 text-center text-xs text-slate-500 italic">No metrics captured for this run.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Side-by-Side Mismatched Data Samples Preview (#38) */}
          {job.mismatch_samples && job.mismatch_samples.length > 0 && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
                🔎 Discrepant Data Previews
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 uppercase tracking-wide font-sans">
                  Top 10 samples
                </span>
              </h3>
              <div className="glass-panel rounded-xl overflow-hidden border border-white/5 bg-brand-dark/40">
                <div className="overflow-x-auto font-sans">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-white/5 border-b border-white/10 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        <th className="p-3">Primary Key</th>
                        <th className="p-3">Drifted Column</th>
                        <th className="p-3 text-center">Source (Bronze)</th>
                        <th className="p-3 text-center">Target (Gold)</th>
                        <th className="p-3 text-right">Failure Mode</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono">
                      {job.mismatch_samples.map((sample, i) => (
                        <tr key={i} className="hover:bg-white/5 transition-colors">
                          <td className="p-3 font-semibold text-slate-300">{sample.key}</td>
                          <td className="p-3 text-indigo-400 font-bold">{sample.column}</td>
                          <td className="p-3 text-center text-brand-rose bg-brand-rose/5 font-bold">{sample.source_value}</td>
                          <td className="p-3 text-center text-brand-emerald bg-brand-emerald/5 font-bold">{sample.target_value}</td>
                          <td className="p-3 text-right text-slate-400 text-[10px] uppercase font-sans font-semibold">
                            {sample.type || 'Value Mismatch'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 italic mt-1.5 leading-normal">
                💡 Red denotes Source values; Green denotes Target values where value drift occurred.
              </p>
            </div>
          )}

          {/* AI Root Cause Analysis Reports */}
          {job.ai_root_cause_analysis && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">AI Remediation Diagnosis</h3>
                <button 
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-all font-medium border border-white/5"
                >
                  {copied ? <Check size={13} className="text-brand-emerald" /> : <Copy size={13} />}
                  {copied ? 'Copied!' : 'Copy Diagnosis'}
                </button>
              </div>
              <div className="glass-panel p-5 rounded-2xl border border-indigo-500/15 bg-gradient-to-br from-brand-dark via-indigo-950/10 to-brand-dark">
                <div className="flex gap-3 mb-4 border-b border-indigo-500/10 pb-3">
                  <div className="h-8 w-8 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400 font-bold">
                    AI
                  </div>
                  <div>
                    <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">CrewAI Analyzer Expert</span>
                    <span className="text-slate-400 block text-xs">Diagnostic reports generated successfully.</span>
                  </div>
                </div>
                <div className="space-y-2 prose prose-invert max-w-none">
                  {renderMarkdown(job.ai_root_cause_analysis)}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
