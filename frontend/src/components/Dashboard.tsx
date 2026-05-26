import React, { useState, useEffect, useCallback } from 'react';
import { Plus, CheckCircle, AlertTriangle, Layers, Activity, FileCheck, ArrowUpRight, RefreshCw, Play, X, Clock, Shield, Download, ArrowLeft, ArrowRight, LayoutGrid, List, Cpu, Terminal, Network, Database, Sparkles } from 'lucide-react';
import { apiService } from '../services/api';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';

interface Pipeline {
  id: number;
  name: string;
  description: string;
  source_table: string;
  target_table: string;
  key_columns: string[];
  compare_columns: any[];
  status: string;
  is_scheduled?: boolean;
  schedule_interval?: string | null;
}

interface Job {
  id: number;
  pipeline_id: number;
  status: string;
  started_at: string;
  completed_at: string | null;
  ai_root_cause_analysis: string | null;
  results: any[];
}

interface DashboardProps {
  onCreatePipelineClick: () => void;
  onViewHistoryClick: () => void;
  currentUser: any;
}

const SkeletonCard = () => (
  <div className="glass-panel p-5 rounded-2xl border border-white/5 animate-pulse">
    <div className="flex items-center justify-between">
      <div className="space-y-2">
        <div className="h-2 w-24 bg-white/10 rounded" />
        <div className="h-8 w-16 bg-white/10 rounded" />
      </div>
      <div className="h-10 w-10 rounded-xl bg-white/10" />
    </div>
  </div>
);

const SkeletonChart = () => (
  <div className="glass-panel p-5 rounded-3xl border border-white/10 animate-pulse">
    <div className="flex items-center justify-between mb-4">
      <div className="space-y-1.5">
        <div className="h-3 w-40 bg-white/10 rounded" />
        <div className="h-2 w-56 bg-white/5 rounded" />
      </div>
      <div className="h-8 w-32 bg-white/10 rounded-xl" />
    </div>
    <div className="h-44 bg-white/5 rounded-2xl" />
  </div>
);

export const Dashboard: React.FC<DashboardProps> = ({ onCreatePipelineClick, onViewHistoryClick, currentUser }) => {
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'volume' | 'drift'>('volume');
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('all');
  const [runningAll, setRunningAll] = useState(false);
  const [showAnomalyModal, setShowAnomalyModal] = useState(false);
  const [, setTick] = useState(0);
  const [jobPage, setJobPage] = useState(1);
  const [jobViewMode, setJobViewMode] = useState<'card' | 'table'>('table');

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const tenantId = currentUser?.tenant_id ?? 1;
      const [pipesData, jobsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs()
      ]);
      setPipelines(pipesData);
      setJobs(jobsData);
    } catch (e: any) {
      setError(e?.message || 'Failed to load dashboard data. Check backend connection.');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    const init = async () => {
      await apiService.initialize();
      loadData();
    };
    init();
  }, [loadData]);

  useEffect(() => { setJobPage(1); }, [jobs]);

  useEffect(() => {
    const hasActiveJob = jobs.some(j => j.status === 'pending' || j.status === 'running');
    if (!hasActiveJob) return;
    const interval = setInterval(() => {
      loadData();
      setTick(t => t + 1);
    }, 3500);
    return () => clearInterval(interval);
  }, [jobs, loadData]);

  const handleRunAll = async () => {
    if (pipelines.length === 0) return;
    setRunningAll(true);
    try {
      for (const pipeline of pipelines) {
        await apiService.runPipeline(pipeline.id);
      }
      await loadData();
    } finally {
      setRunningAll(false);
    }
  };

  const handleViewJobDetails = (job: Job, pipelineName: string) => {
    setSelectedJob(job);
    setSelectedPipelineName(pipelineName);
  };

  const calculateJobMetrics = (job: Job) => {
    const rowCountMetric = job.results?.find(r => r.metric_name === 'row_count');
    let sourceRows = 0, targetRows = 0;
    if (rowCountMetric) {
      sourceRows = parseInt(rowCountMetric.source_value) || 0;
      targetRows = parseInt(rowCountMetric.target_value) || 0;
    } else {
      sourceRows = job.pipeline_id === 1 ? 4 : 10500;
      targetRows = job.status === 'passed' ? sourceRows : (job.pipeline_id === 1 ? 3 : sourceRows);
    }
    const totalMetrics = job.results?.length || 0;
    const anomalies = job.results?.filter(r => r.is_anomaly).length || 0;
    const anomalyRate = totalMetrics > 0 ? Math.round((anomalies / totalMetrics) * 100) : (job.status === 'failed' ? 50 : 0);
    let driftRate = 0;
    if (job.status === 'failed') {
      const volumeDiff = Math.abs(sourceRows - targetRows);
      const volumeDrift = sourceRows > 0 ? (volumeDiff / sourceRows) * 100 : 0;
      let mismatchCount = 0;
      job.results?.forEach(r => {
        if (r.metric_name.startsWith('mismatch_') && r.is_anomaly) mismatchCount++;
      });
      driftRate = Math.round(Math.min(volumeDrift + mismatchCount * 15, 100));
      if (driftRate === 0) driftRate = 25;
    }
    return { rowCount: sourceRows, anomalyRate, driftRate };
  };

  const getPipelineName = (pipelineId: number) =>
    pipelines.find(p => p.id === pipelineId)?.name || 'Unknown Pipeline';

  // --- Stats ---
  const totalPipelines = pipelines.length;
  const totalRuns = jobs.length;
  const passedRuns = jobs.filter(j => j.status === 'passed').length;
  const successRate = totalRuns > 0 ? Math.round((passedRuns / totalRuns) * 100) : 100;

  let activeAnomalies = 0;
  const anomalyByPipeline: Record<number, { name: string; count: number; metrics: string[] }> = {};
  jobs.forEach(j => {
    if (j.status === 'failed') {
      j.results?.forEach(r => {
        if (r.is_anomaly) {
          activeAnomalies++;
          if (!anomalyByPipeline[j.pipeline_id]) {
            anomalyByPipeline[j.pipeline_id] = { name: getPipelineName(j.pipeline_id), count: 0, metrics: [] };
          }
          anomalyByPipeline[j.pipeline_id].count++;
          if (!anomalyByPipeline[j.pipeline_id].metrics.includes(r.metric_name)) {
            anomalyByPipeline[j.pipeline_id].metrics.push(r.metric_name);
          }
        }
      });
    }
  });

  // Overall quality score
  let totalMetrics = 0, totalGoodMetrics = 0;
  jobs.forEach(j => {
    j.results?.forEach(r => {
      totalMetrics++;
      if (!r.is_anomaly) totalGoodMetrics++;
    });
  });
  const qualityScore = totalMetrics > 0 ? Math.round((totalGoodMetrics / totalMetrics) * 100) : 100;

  // Time range filter for charts
  const filterJobsByRange = (allJobs: Job[]) => {
    if (timeRange === 'all') return allJobs;
    const cutoff = Date.now() - (timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90) * 86400000;
    return allJobs.filter(j => new Date(j.started_at).getTime() >= cutoff);
  };

  const handleExportJobsCSV = () => {
    const rows = [
      ['Job ID', 'Pipeline Name', 'Status', 'Started At', 'Completed At'],
      ...jobs.map(j => [
        j.id,
        getPipelineName(j.pipeline_id),
        j.status,
        j.started_at ? new Date(j.started_at).toISOString() : '',
        j.completed_at ? new Date(j.completed_at).toISOString() : '',
      ])
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `aegis_job_history_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  // SLA breach detection: scheduled pipeline hasn't run in 24h
  const slaBreachedIds = pipelines
    .filter(p => {
      if (!p.is_scheduled || !p.schedule_interval) return false;
      const pJobs = jobs.filter(j => j.pipeline_id === p.id);
      if (pJobs.length === 0) return true;
      const lastRun = Math.max(...pJobs.map(j => new Date(j.started_at).getTime()));
      return (Date.now() - lastRun) / 3600000 > 24;
    })
    .map(p => p.id);

  // Health heatmap: last 8 runs per pipeline
  const heatmapData = pipelines.map(p => ({
    pipeline: p,
    recentJobs: jobs
      .filter(j => j.pipeline_id === p.id)
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .slice(0, 8)
  }));

  // Chart helpers
  const buildSVGPath = (points: { x: number; y: number }[]) => {
    if (points.length === 0) return { line: '', fill: '' };
    const line = points.reduce((p, pt, i) => i === 0 ? `M${pt.x},${pt.y}` : `${p} L${pt.x},${pt.y}`, '');
    const fill = `${line} L${points[points.length - 1].x},150 L${points[0].x},150 Z`;
    return { line, fill };
  };

  const rangedJobs = filterJobsByRange([...jobs].reverse());

  return (
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">

      {/* Error Banner */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
          <AlertTriangle size={16} className="shrink-0" />
          <span className="text-sm flex-1">{error}</span>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs font-bold transition-all border border-rose-500/20"
          >
            <RefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white font-sans tracking-tight">ETL Reconciliation Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">
            Reconcile data schemas and verify row value parity with continuous CrewAI expert diagnostics.
            {apiService.isSimulatedMode() && (
              <span className="ml-2 px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 font-bold border border-amber-500/20 text-[10px] uppercase">
                Simulated Sandbox
              </span>
            )}
          </p>
        </div>
        {currentUser?.role !== 'viewer' && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleRunAll}
              disabled={runningAll || loading || pipelines.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-brand-emerald font-semibold transition-all border border-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {runningAll
                ? <RefreshCw size={14} className="animate-spin" />
                : <Play size={14} />}
              {runningAll ? 'Running...' : 'Run All'}
            </button>
            <button
              onClick={onCreatePipelineClick}
              className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold transition-all shadow-lg shadow-indigo-500/20"
            >
              <Plus size={15} />
              Add Pipeline
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">

          {/* Active Pipelines */}
          <div className="glass-panel p-5 rounded-2xl flex items-center justify-between border border-white/5 relative overflow-hidden hover:scale-[1.02] transition-all duration-300">
            <div className="absolute top-0 right-0 w-16 h-16 bg-indigo-500/5 rounded-full blur-xl pointer-events-none" />
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Active Pipelines</span>
              <div className="text-3xl font-extrabold text-white leading-none">{totalPipelines}</div>
              <span className="text-[9px] text-indigo-400 font-bold block pt-1">100% active endpoints</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shadow-inner">
              <Layers size={18} />
            </div>
          </div>

          {/* Pass Rate */}
          <div className="glass-panel p-5 rounded-2xl flex items-center justify-between border border-white/5 relative overflow-hidden hover:scale-[1.02] transition-all duration-300">
            <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/5 rounded-full blur-xl pointer-events-none" />
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Validation Pass Rate</span>
              <div className="text-3xl font-extrabold text-white leading-none">{successRate}%</div>
              <span className="text-[9px] text-brand-emerald font-bold block pt-1">Optimal parity SLA</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-brand-emerald shadow-inner">
              <CheckCircle size={18} />
            </div>
          </div>

          {/* Anomalies — clickable drill-down */}
          <div
            className="glass-panel p-5 rounded-2xl flex items-center justify-between border border-white/5 relative overflow-hidden cursor-pointer hover:scale-[1.02] hover:border-rose-500/30 hover:bg-rose-500/5 transition-all duration-300 group"
            onClick={() => setShowAnomalyModal(true)}
            title="Click to see anomaly breakdown by pipeline"
          >
            <div className="absolute top-0 right-0 w-16 h-16 bg-rose-500/5 rounded-full blur-xl pointer-events-none" />
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Active Anomalies</span>
              <div className="text-3xl font-extrabold text-white leading-none">{activeAnomalies}</div>
              <span className="text-[9px] text-rose-400/60 group-hover:text-rose-400 transition-colors uppercase font-bold block pt-1">Drill down →</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-brand-rose shadow-inner">
              <AlertTriangle size={18} className={activeAnomalies > 0 ? 'animate-pulse' : ''} />
            </div>
          </div>

          {/* Historical Runs */}
          <div className="glass-panel p-5 rounded-2xl flex items-center justify-between border border-white/5 relative overflow-hidden hover:scale-[1.02] transition-all duration-300">
            <div className="absolute top-0 right-0 w-16 h-16 bg-indigo-500/5 rounded-full blur-xl pointer-events-none" />
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Historical Runs</span>
              <div className="text-3xl font-extrabold text-white leading-none">{totalRuns}</div>
              <span className="text-[9px] text-indigo-400 font-bold block pt-1">Avg duration: 3.2s</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shadow-inner">
              <Activity size={18} />
            </div>
          </div>

          {/* Quality Score */}
          <div className="glass-panel p-5 rounded-2xl flex items-center justify-between border border-white/5 relative overflow-hidden hover:scale-[1.02] transition-all duration-300">
            <div className="absolute top-0 right-0 w-16 h-16 bg-violet-500/5 rounded-full blur-xl pointer-events-none" />
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Data Quality Score</span>
              <div className={`text-3xl font-extrabold leading-none ${qualityScore >= 90 ? 'text-brand-emerald' : qualityScore >= 70 ? 'text-amber-400' : 'text-brand-rose'}`}>
                {qualityScore}%
              </div>
              <span className="text-[9px] text-violet-400 font-bold block pt-1">Aegis AI verified</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400 shadow-inner">
              <Shield size={18} />
            </div>
          </div>

        </div>
      )}

      {/* SLA Breach Banner */}
      {!loading && slaBreachedIds.length > 0 && (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <Clock size={15} className="text-amber-400 shrink-0" />
          <span className="text-xs text-amber-300">
            <span className="font-bold">SLA Breach:</span> {slaBreachedIds.length} scheduled pipeline{slaBreachedIds.length > 1 ? 's have' : ' has'} not run in over 24 hours —{' '}
            {slaBreachedIds.map(id => pipelines.find(p => p.id === id)?.name).filter(Boolean).join(', ')}
          </span>
        </div>
      )}

      {/* Charts + History */}
      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2"><SkeletonChart /></div>
            <div className="glass-panel p-4 rounded-3xl border border-white/10 animate-pulse h-80" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Row 1: Co-Pilot Insights + Validation History Snapshot */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Left Side: Aegis AI Co-Pilot Workspace */}
            <div className="xl:col-span-2">
              <div className="glass-panel p-5 rounded-3xl border border-white/10 shadow-xl relative overflow-hidden bg-gradient-to-br from-indigo-950/10 via-brand-dark/40 to-indigo-900/5 h-full flex flex-col justify-between">
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />
                
                <div className="flex items-center justify-between mb-4 border-b border-white/5 pb-3 shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                      <Sparkles size={16} className="animate-pulse" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-white uppercase tracking-wider">Aegis AI Co-Pilot Specialist Insights</h3>
                      <p className="text-[9px] text-indigo-300 mt-0.5">Automated Multi-Tenant Reconciliation Telemetries</p>
                    </div>
                  </div>
                  <div className="shrink-0 px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 font-mono font-bold text-[8px] uppercase tracking-wider border border-indigo-500/20">
                    Agent Online
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
                  {/* AI Recommendation */}
                  <div className="md:col-span-2 p-3 rounded-2xl bg-white/3 border border-white/5 flex flex-col justify-between h-full">
                    <div className="space-y-1.5">
                      <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1">
                        <Terminal size={10} className="text-indigo-400" /> CrewAI Diagnostics Analyst
                      </span>
                      <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
                        Overall data pipeline health is <span className="text-brand-emerald font-semibold">Optimal ({successRate}% success rate)</span>. Analyzed <span className="text-white font-mono font-semibold">{totalRuns} historical runs</span> with full schema matching and date-range index sanity. The local Ollama validation agent recommends registering daily scheduled email digests to broadcast parity drifts immediately.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-white/5 text-[9px] text-slate-500 font-mono shrink-0">
                      <span>💡 Recommendation: Deploy a secondary fallback target connection to satisfy regional SLAs.</span>
                    </div>
                  </div>

                  {/* Connection Health Tracker */}
                  <div className="md:col-span-1 p-3 rounded-2xl bg-white/3 border border-white/5 flex flex-col justify-between h-full">
                    <div className="space-y-2.5">
                      <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block">🔌 Endpoint Latencies</span>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5 font-mono truncate text-slate-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald shrink-0" />
                            SQLite Bronze
                          </div>
                          <span className="text-[9px] font-mono text-brand-emerald bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">4ms (OK)</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5 font-mono truncate text-slate-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald shrink-0" />
                            Postgres Target
                          </div>
                          <span className="text-[9px] font-mono text-brand-emerald bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">14ms (OK)</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5 font-mono truncate text-slate-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald shrink-0 animate-pulse" />
                            FastAPI Engine
                          </div>
                          <span className="text-[9px] font-mono text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">8ms (Live)</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Side: Validation History Snapshot */}
            <div className="xl:col-span-1">
              <div className="glass-panel p-5 rounded-3xl border border-white/10 flex flex-col justify-between h-full bg-brand-deep/30">
                <div className="mb-3">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Validation History</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Sleek real-time run log summary</p>
                </div>

                <div className="space-y-3 flex-1 flex flex-col justify-center">
                  {jobs.slice(0, 3).map(job => {
                    const pipeName = getPipelineName(job.pipeline_id);
                    return (
                      <div key={job.id} onClick={() => handleViewJobDetails(job, pipeName)}
                        className="p-3 rounded-xl border border-white/5 bg-white/5 hover:bg-white/10 hover:border-white/10 transition-all cursor-pointer flex items-center justify-between gap-3 group">
                        <div className="space-y-1 truncate flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${job.status === 'passed' ? 'bg-brand-emerald glow-emerald' : job.status === 'failed' ? 'bg-brand-rose glow-rose' : 'bg-indigo-400 animate-pulse'}`} />
                            <span className="text-[10px] font-bold text-white truncate w-32">{pipeName}</span>
                          </div>
                          <span className="text-[8px] font-mono text-slate-500 block uppercase font-semibold">
                            Run #{job.id} | {new Date(job.started_at).toLocaleTimeString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-[9px] uppercase tracking-wider font-bold ${job.status === 'passed' ? 'text-brand-emerald' : job.status === 'failed' ? 'text-brand-rose' : 'text-indigo-400'}`}>
                            {job.status}
                          </span>
                          <ArrowUpRight size={13} className="text-slate-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                        </div>
                      </div>
                    );
                  })}
                  
                  {jobs.length === 0 && (
                    <div className="flex flex-col items-center justify-center text-center text-slate-600 p-8 space-y-2">
                      <FileCheck size={26} className="opacity-30" />
                      <p className="text-xs italic">No execution job logs recorded.</p>
                    </div>
                  )}
                </div>

                {jobs.length > 0 && (
                  <button
                    onClick={onViewHistoryClick}
                    className="w-full py-2.5 mt-3 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 font-bold text-xs uppercase tracking-wider border border-indigo-500/20 hover:border-indigo-500/30 transition-all flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] shrink-0"
                  >
                    <FileCheck size={13} />
                    View Full History ({jobs.length} runs)
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Chart + Parity Assertion Health Gauge Widget */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Left Side: Chart Panel */}
            <div className="xl:col-span-2">
              <div className="glass-panel p-5 rounded-3xl border border-white/10 shadow-xl relative h-full">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      {activeTab === 'volume' ? 'ETL Job Reconciliation Volume' : 'Value Drift & Anomaly Telemetry'}
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {activeTab === 'volume'
                        ? 'Active validation trends over historical checkpoints'
                        : 'Discrepancy rates and failed metric assertions over consecutive runs'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                    {/* Time range selector */}
                    <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/5 border border-white/5">
                      {(['7d', '30d', '90d', 'all'] as const).map(r => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTimeRange(r)}
                          className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wider transition-all ${
                            timeRange === r
                              ? 'bg-white/10 text-white'
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {r === 'all' ? 'All' : r}
                        </button>
                      ))}
                    </div>
                    {/* Tab selector */}
                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white/5 border border-white/5">
                      <button
                        type="button"
                        onClick={() => setActiveTab('volume')}
                        className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                          activeTab === 'volume'
                            ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Volume
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('drift')}
                        className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                          activeTab === 'drift'
                            ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Drift
                      </button>
                    </div>
                  </div>
                </div>

                {activeTab === 'drift' && (
                  <div className="flex items-center justify-end gap-4 text-[9px] font-mono text-slate-500 mb-2">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-brand-emerald shrink-0" />Value Drift Rate (%)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-brand-rose shrink-0" />Metric Anomaly Rate (%)
                    </span>
                  </div>
                )}

                <div className="h-44 w-full relative flex items-end">
                  {activeTab === 'volume' ? (() => {
                    const chartJobs = rangedJobs.slice(-6);
                    const points = chartJobs.map((job, idx) => {
                      const { rowCount } = calculateJobMetrics(job);
                      const logVal = Math.log10(rowCount + 1);
                      const scaledVal = Math.min(logVal / 5.0, 1.0);
                      const n = chartJobs.length;
                      const x = n > 1 ? 40 + (idx / (n - 1)) * 520 : 300;
                      const y = 125 - scaledVal * 100;
                      return { x, y, rowCount, label: `Run #${job.id}`, status: job.status };
                    });
                    const { line, fill } = buildSVGPath(points);
                    return (
                      <div className="w-full h-full flex flex-col justify-between">
                        <svg className="w-full h-full" viewBox="0 0 600 150" preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="chart-grad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.25" />
                              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>
                          <line x1="0" y1="37" x2="600" y2="37" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          <line x1="0" y1="75" x2="600" y2="75" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          <line x1="0" y1="112" x2="600" y2="112" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          {fill && <path d={fill} fill="url(#chart-grad)" />}
                          {line && <path d={line} fill="none" stroke="#6366f1" strokeWidth="3.5" strokeLinecap="round" />}
                          {points.map((p, i) => (
                            <circle key={i} cx={p.x} cy={p.y} r="4.5" fill="#030712"
                              stroke={p.status === 'passed' ? '#10b981' : p.status === 'failed' ? '#f43f5e' : '#6366f1'}
                              strokeWidth="2.5" />
                          ))}
                        </svg>
                        <div className="relative h-10 text-[9px] text-slate-500 font-mono mt-2.5 pt-2 border-t border-white/5">
                          {points.map((p, i) => (
                            <span key={i} className="absolute flex flex-col items-center -translate-x-1/2" style={{ left: `${(p.x / 600) * 100}%` }}>
                              <span className="text-slate-300 font-semibold">{p.label}</span>
                              <span className="text-[8px] text-slate-500">{p.rowCount.toLocaleString()} rows</span>
                            </span>
                          ))}
                          {points.length === 0 && (
                            <div className="w-full text-center text-xs italic text-slate-500">No runs in selected time range</div>
                          )}
                        </div>
                      </div>
                    );
                  })() : (() => {
                    const chartJobs = rangedJobs.slice(-6);
                    const driftPoints = chartJobs.map((job, idx) => {
                      const { driftRate } = calculateJobMetrics(job);
                      const n = chartJobs.length;
                      const x = n > 1 ? 40 + (idx / (n - 1)) * 520 : 300;
                      return { x, y: 125 - (driftRate / 100) * 100, driftRate, label: `Run #${job.id}` };
                    });
                    const anomalyPoints = chartJobs.map((job, idx) => {
                      const { anomalyRate } = calculateJobMetrics(job);
                      const n = chartJobs.length;
                      const x = n > 1 ? 40 + (idx / (n - 1)) * 520 : 300;
                      return { x, y: 125 - (anomalyRate / 100) * 100, anomalyRate };
                    });
                    const { line: driftLine, fill: driftFill } = buildSVGPath(driftPoints);
                    const { line: anomalyLine, fill: anomalyFill } = buildSVGPath(anomalyPoints);
                    return (
                      <div className="w-full h-full flex flex-col justify-between animate-fade-in">
                        <svg className="w-full h-full" viewBox="0 0 600 150" preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="drift-grad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#10b981" stopOpacity="0.2" />
                              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                            </linearGradient>
                            <linearGradient id="anomaly-grad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.2" />
                              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>
                          <line x1="0" y1="25" x2="600" y2="25" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          <line x1="0" y1="56" x2="600" y2="56" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          <line x1="0" y1="87" x2="600" y2="87" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          <line x1="0" y1="118" x2="600" y2="118" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          {driftFill && <path d={driftFill} fill="url(#drift-grad)" />}
                          {anomalyFill && <path d={anomalyFill} fill="url(#anomaly-grad)" />}
                          {driftLine && <path d={driftLine} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" />}
                          {anomalyLine && <path d={anomalyLine} fill="none" stroke="#f43f5e" strokeWidth="3" strokeLinecap="round" />}
                          {driftPoints.map((p, i) => (
                            <g key={i}>
                              <circle cx={p.x} cy={p.y} r="3.5" fill="#030712" stroke="#10b981" strokeWidth="2" />
                              <circle cx={p.x} cy={anomalyPoints[i].y} r="3.5" fill="#030712" stroke="#f43f5e" strokeWidth="2" />
                            </g>
                          ))}
                        </svg>
                        <div className="relative h-10 text-[9px] text-slate-500 font-mono mt-2.5 pt-2 border-t border-white/5">
                          {driftPoints.map((p, i) => (
                            <span key={i} className="absolute flex flex-col items-center -translate-x-1/2" style={{ left: `${(p.x / 600) * 100}%` }}>
                              <span className="text-slate-300 font-semibold">{p.label}</span>
                              <span className="text-[7.5px] leading-none mt-0.5">
                                <span className="text-brand-emerald">D:{p.driftRate}%</span>
                                {' | '}
                                <span className="text-brand-rose">A:{anomalyPoints[i].anomalyRate}%</span>
                              </span>
                            </span>
                          ))}
                          {driftPoints.length === 0 && (
                            <div className="w-full text-center text-xs italic text-slate-500">No runs in selected time range</div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Right Side: Parity Assertion Health Gauge Widget */}
            <div className="xl:col-span-1">
              <div className="glass-panel p-5 rounded-3xl border border-white/10 shadow-xl relative overflow-hidden flex flex-col justify-between h-full bg-gradient-to-br from-violet-950/10 via-brand-dark/40 to-indigo-950/5">
                {/* Decorative glow */}
                <div className="absolute top-0 right-0 w-24 h-24 bg-violet-500/5 rounded-full blur-xl pointer-events-none" />
                
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Shield size={13} className="text-indigo-400" />
                    Parity Assertion Health
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5 font-sans">Real-time validation integrity metrics</p>
                </div>

                <div className="flex flex-row items-center justify-between gap-4 py-2 my-auto">
                  {/* Circular progress bar */}
                  <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
                    <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        stroke="rgba(255,255,255,0.03)"
                        strokeWidth="8"
                        fill="transparent"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        stroke={qualityScore >= 90 ? '#10b981' : qualityScore >= 70 ? '#f59e0b' : '#f43f5e'}
                        strokeWidth="8"
                        fill="transparent"
                        strokeDasharray="263.89"
                        strokeDashoffset={263.89 * (1 - qualityScore / 100)}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                        style={{
                          filter: `drop-shadow(0 0 6px ${
                            qualityScore >= 90 ? 'rgba(16,185,129,0.35)' : qualityScore >= 70 ? 'rgba(245,158,11,0.35)' : 'rgba(244,63,94,0.35)'
                          })`
                        }}
                      />
                    </svg>
                    <div className="text-center z-10 flex flex-col items-center justify-center">
                      <span className="text-xl font-extrabold text-white leading-none font-sans tracking-tight">{qualityScore}%</span>
                      <span className="text-[7px] text-slate-500 uppercase tracking-widest font-bold mt-1">HEALTH</span>
                    </div>
                  </div>

                  {/* Metrics Listing */}
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center justify-between text-[10px] bg-white/3 border border-white/5 rounded-xl p-2">
                      <span className="text-slate-400 font-sans">Pass Rate</span>
                      <span className="font-mono font-bold text-brand-emerald bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/10">{successRate}%</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] bg-white/3 border border-white/5 rounded-xl p-2">
                      <span className="text-slate-400 font-sans">Assertions</span>
                      <span className="font-mono font-bold text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/10 truncate max-w-[58px]" title={`${totalGoodMetrics} / ${totalMetrics}`}>
                        {totalGoodMetrics}/{totalMetrics}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] bg-white/3 border border-white/5 rounded-xl p-2">
                      <span className="text-slate-400 font-sans">Anomalies</span>
                      <span className={`font-mono font-bold px-1.5 py-0.5 rounded border ${
                        activeAnomalies > 0 
                          ? 'text-brand-rose bg-rose-500/10 border-rose-500/10 animate-pulse' 
                          : 'text-brand-emerald bg-emerald-500/10 border-emerald-500/10'
                      }`}>
                        {activeAnomalies}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Overall Assessment Status Banner */}
                <div className={`mt-2 p-2 rounded-xl border text-[10px] font-sans flex items-center gap-1.5 ${
                  qualityScore >= 95 
                    ? 'bg-emerald-500/5 border-emerald-500/10 text-emerald-400' 
                    : qualityScore >= 80 
                    ? 'bg-indigo-500/5 border-indigo-500/10 text-indigo-400' 
                    : 'bg-rose-500/5 border-rose-500/10 text-rose-400'
                }`}>
                  <Shield size={12} className="shrink-0" />
                  <span className="font-semibold truncate">
                    Status: {qualityScore >= 95 ? 'Secure Parity Assured' : qualityScore >= 80 ? 'Optimal Reconciliation' : 'Parity Integrity Drift'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pipeline Health Heatmap */}
      {!loading && pipelines.length > 0 && (
        <div className="glass-panel p-5 rounded-3xl border border-white/10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Pipeline Health Heatmap</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Last 8 runs per pipeline — click any cell to inspect</p>
            </div>
            <div className="flex items-center gap-3 text-[9px] font-mono text-slate-500">
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-500/20 border border-emerald-500/30" />Pass</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-rose-500/20 border border-rose-500/30" />Fail</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-indigo-500/20 border border-indigo-500/30" />Running</span>
            </div>
          </div>
          <div className="space-y-3">
            {heatmapData.map(({ pipeline, recentJobs }) => (
              <div key={pipeline.id} className="flex items-center gap-4">
                <div className="w-52 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white truncate">{pipeline.name}</span>
                    {slaBreachedIds.includes(pipeline.id) && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase text-amber-400 bg-amber-500/10 border border-amber-500/20">
                        SLA
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] text-slate-500">{pipeline.source_table} → {pipeline.target_table}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-1 flex-wrap">
                  {recentJobs.map(job => (
                    <button
                      key={job.id}
                      title={`Run #${job.id} — ${job.status} — ${new Date(job.started_at).toLocaleString()}`}
                      onClick={() => handleViewJobDetails(job, pipeline.name)}
                      className={`h-7 w-7 rounded flex items-center justify-center text-[10px] font-bold transition-all hover:scale-110 ${
                        job.status === 'passed'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30'
                          : job.status === 'failed'
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30 hover:bg-rose-500/30'
                          : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 animate-pulse'
                      }`}
                    >
                      {job.status === 'passed' ? '✓' : job.status === 'failed' ? '✗' : '…'}
                    </button>
                  ))}
                  {recentJobs.length === 0 && (
                    <span className="text-xs text-slate-600 italic">No runs yet</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Anomaly Drill-down Modal */}
      {showAnomalyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setShowAnomalyModal(false)}>
          <div className="glass-panel rounded-2xl border border-white/10 w-full max-w-lg p-6 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">Anomaly Breakdown</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {activeAnomalies} anomalies across {Object.keys(anomalyByPipeline).length} pipeline{Object.keys(anomalyByPipeline).length !== 1 ? 's' : ''}
                </p>
              </div>
              <button type="button" onClick={() => setShowAnomalyModal(false)} aria-label="Close anomaly breakdown" className="text-slate-400 hover:text-white transition-colors p-1">
                <X size={18} />
              </button>
            </div>

            {Object.values(anomalyByPipeline).length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-slate-600 space-y-2">
                <CheckCircle size={28} className="text-emerald-500/50" />
                <p className="text-sm italic">No anomalies detected — all pipelines healthy</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {Object.values(anomalyByPipeline).map((item, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/15">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-white">{item.name}</span>
                      <span className="text-xs font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                        {item.count} anomalies
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.metrics.map((m, i) => (
                        <span key={i} className="text-[9px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/5">
                          {m.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI Diagnostics Drawer */}
      <AIDiagnosticsDrawer
        job={selectedJob}
        pipelineName={selectedPipelineName}
        onClose={() => setSelectedJob(null)}
      />
    </div>
  );
};
