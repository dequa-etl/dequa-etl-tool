import React, { useState, useEffect, useCallback } from 'react';
import {
  FileCheck, Search, ArrowLeft, ArrowRight, LayoutGrid, List,
  Download, RefreshCw, X, Loader2, Clock, CheckCircle, AlertTriangle,
  ArrowUpRight, Play, Eye
} from 'lucide-react';
import { apiService } from '../services/api';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';

interface Pipeline {
  id: number;
  name: string;
  description: string;
  source_table: string;
  target_table: string;
  status: string;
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

interface Props {
  currentUser: any;
}

export const ValidationHistory: React.FC<Props> = ({ currentUser }) => {
  const tenantId = currentUser?.tenant_id ?? 1;

  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Dynamic Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'passed' | 'failed'>('all');
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('all');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('table');
  const [currentPage, setCurrentPage] = useState(1);

  // Inspector Drawer State
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pipesData, jobsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs()
      ]);
      setPipelines(pipesData);
      setJobs(jobsData);
    } catch (e: any) {
      setError(e?.message || 'Failed to load validation history. Please check system gateways.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus, timeRange]);

  const getPipelineName = (pipelineId: number) =>
    pipelines.find(p => p.id === pipelineId)?.name || `Pipeline #${pipelineId}`;

  // Filter Jobs list
  const filteredJobs = jobs.filter(job => {
    const pipeName = getPipelineName(job.pipeline_id);
    
    const matchesSearch = searchTerm.trim() === ''
      ? true
      : pipeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(job.id).includes(searchTerm);

    const matchesStatus = filterStatus === 'all'
      ? true
      : job.status === filterStatus;

    let matchesTime = true;
    if (timeRange !== 'all') {
      const cutoff = Date.now() - (timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90) * 86400000;
      matchesTime = new Date(job.started_at).getTime() >= cutoff;
    }

    return matchesSearch && matchesStatus && matchesTime;
  });

  // Pagination Slice
  const JOBS_PER_PAGE = 10;
  const totalPages = Math.ceil(filteredJobs.length / JOBS_PER_PAGE);
  const pagedJobs = filteredJobs.slice((currentPage - 1) * JOBS_PER_PAGE, currentPage * JOBS_PER_PAGE);

  const handleInspectJob = (job: Job) => {
    setSelectedJob(job);
    setSelectedPipelineName(getPipelineName(job.pipeline_id));
  };

  const handleExportCSV = () => {
    const rows = [
      ['Job ID', 'Pipeline Name', 'Status', 'Started At', 'Completed At', 'Total Assertions', 'Anomalies'],
      ...filteredJobs.map(j => [
        j.id,
        getPipelineName(j.pipeline_id),
        j.status,
        j.started_at ? new Date(j.started_at).toISOString() : '',
        j.completed_at ? new Date(j.completed_at).toISOString() : '',
        j.results?.length || 0,
        j.results?.filter(r => r.is_anomaly).length || 0
      ])
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `aegis_validation_history_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-6 pr-1">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <FileCheck size={20} />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white uppercase tracking-wider">Validation History</h2>
            <p className="text-xs text-slate-500">Comprehensive audit trail of historical data parity assertion logs</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {filteredJobs.length > 0 && (
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold border border-white/10 hover:border-white/20 transition-all active:scale-[0.98]"
            >
              <Download size={13} />
              Export Config CSV
            </button>
          )}
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 font-semibold border border-indigo-500/20 hover:border-indigo-500/30 transition-all disabled:opacity-40"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} />
            <span>{error}</span>
          </div>
          <button onClick={loadData} className="text-indigo-400 hover:text-indigo-300 underline uppercase tracking-widest text-[9px] font-bold">Retry</button>
        </div>
      )}

      {/* 2. Operations Panel */}
      <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 flex flex-col xl:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 self-start xl:self-auto">
          <div className="h-9 w-9 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
            <FileCheck size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Historical Runs</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">Showing {filteredJobs.length} validation runs in catalog</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full xl:w-auto">
          {/* Status Filter */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0 w-full sm:w-auto justify-center">
            {(['all', 'passed', 'failed'] as const).map(status => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider transition-all ${
                  filterStatus === status 
                    ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          {/* Time range Filter */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0 w-full sm:w-auto justify-center">
            {(['7d', '30d', '90d', 'all'] as const).map(range => (
              <button
                key={range}
                onClick={() => setTimeRange(range)}
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider transition-all ${
                  timeRange === range 
                    ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {range === 'all' ? 'All Time' : range}
              </button>
            ))}
          </div>

          {/* Search bar */}
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3.5 text-slate-500 pointer-events-none top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by pipeline or Job ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white/5 border border-white/10 focus:border-indigo-500 focus:bg-indigo-500/5 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition-all"
            />
          </div>

          {/* View toggle */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0">
            <button type="button" onClick={() => setViewMode('card')} title="Card view"
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'card' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <LayoutGrid size={13} />
            </button>
            <button type="button" onClick={() => setViewMode('table')} title="Table view"
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'table' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <List size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* 3. Job lists viewport */}
      {loading && jobs.length === 0 ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-slate-500 text-sm p-16">
          <Loader2 size={20} className="animate-spin text-indigo-400" /> Loading assertion logs history...
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center p-16 glass-panel rounded-3xl border border-white/5 bg-brand-dark/20">
          <div className="h-16 w-16 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-center text-slate-600">
            <Search size={28} className="animate-pulse" />
          </div>
          <div>
            <p className="text-white font-bold">No validation logs found</p>
            <p className="text-slate-500 text-xs mt-1">We couldn't find any data parity records matching the selected search criteria.</p>
          </div>
          <button
            onClick={() => { setSearchTerm(''); setFilterStatus('all'); setTimeRange('all'); }}
            className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-xs font-bold uppercase tracking-wider hover:bg-white/10 transition-all active:scale-[0.98]"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'card' ? (
        <div className="space-y-3 flex-1 pr-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pagedJobs.map(job => {
              const pipeName = getPipelineName(job.pipeline_id);
              const anomalyCount = job.results?.filter(r => r.is_anomaly).length || 0;
              return (
                <div
                  key={job.id}
                  onClick={() => handleInspectJob(job)}
                  className="glass-panel p-5 rounded-2xl border border-white/8 bg-brand-dark/60 hover:bg-white/[0.02] cursor-pointer transition-all duration-300 relative overflow-hidden group hover:scale-[1.005]"
                >
                  <div className={`absolute top-0 bottom-0 left-0 w-1 transition-all group-hover:w-1.5 ${
                    job.status === 'passed' ? 'bg-brand-emerald' : 'bg-brand-rose'
                  }`} />
                  
                  <div className="flex items-start justify-between gap-4 pl-1">
                    <div className="space-y-1.5 truncate">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${
                          job.status === 'passed' ? 'bg-brand-emerald glow-emerald' : 'bg-brand-rose glow-rose'
                        }`} />
                        <h4 className="text-sm font-bold text-white truncate max-w-[220px]">{pipeName}</h4>
                      </div>
                      <p className="text-[10px] text-slate-500 font-mono block uppercase font-semibold">
                        Run ID #{job.id} · {new Date(job.started_at).toLocaleString()}
                      </p>
                      
                      <div className="flex flex-wrap items-center gap-2 pt-1.5">
                        <span className="text-[9px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/5">
                          Assertions: {job.results?.length || 0}
                        </span>
                        {anomalyCount > 0 && (
                          <span className="text-[9px] font-mono font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                            Anomalies: {anomalyCount}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 text-slate-400 group-hover:text-white transition-colors">
                      <span className={`text-[10px] font-extrabold uppercase tracking-wider ${
                        job.status === 'passed' ? 'text-brand-emerald' : 'text-brand-rose'
                      }`}>
                        {job.status}
                      </span>
                      <ArrowUpRight size={14} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Card Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-6 border-t border-white/5 mt-4">
              <button type="button" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-[10px] text-slate-500 font-mono tracking-wider">
                Page <span className="text-white font-bold">{currentPage}</span> of <span className="text-white font-bold">{totalPages}</span>
                <span className="ml-2 text-slate-600">({filteredJobs.length} total runs)</span>
              </span>
              <button type="button" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-brand-dark/40 shadow-xl flex-1 flex flex-col min-h-0 justify-between">
          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left border-collapse border-spacing-0">
              <thead>
                <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02] sticky top-0 backdrop-blur z-10">
                  <th className="px-6 py-4">Run #</th>
                  <th className="px-6 py-4">Pipeline</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Assertions</th>
                  <th className="px-6 py-4">Drift Assertions</th>
                  <th className="px-6 py-4">Started At</th>
                  <th className="px-6 py-4">Completed At</th>
                  <th className="px-6 py-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs text-slate-300">
                {pagedJobs.map(job => {
                  const pipeName = getPipelineName(job.pipeline_id);
                  const anomalyCount = job.results?.filter(r => r.is_anomaly).length || 0;
                  return (
                    <tr
                      key={job.id}
                      onClick={() => handleInspectJob(job)}
                      className="hover:bg-white/[0.02] transition-colors group cursor-pointer"
                    >
                      <td className="px-6 py-4 font-mono text-slate-400">#{job.id}</td>
                      <td className="px-6 py-4 font-bold text-white font-sans">{pipeName}</td>
                      <td className="px-6 py-4">
                        <span className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border shadow-sm ${
                          job.status === 'passed' 
                            ? 'bg-brand-emerald/10 text-brand-emerald border-brand-emerald/20' 
                            : 'bg-brand-rose/10 text-brand-rose border-brand-rose/20'
                        }`}>
                          {job.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-400">{job.results?.length || 0} asserts</td>
                      <td className="px-6 py-4 font-mono">
                        {anomalyCount > 0 ? (
                          <span className="text-rose-400 font-bold">{anomalyCount} anomalies</span>
                        ) : (
                          <span className="text-slate-500 italic">none</span>
                        )}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500">{new Date(job.started_at).toLocaleString()}</td>
                      <td className="px-6 py-4 font-mono text-slate-500">
                        {job.completed_at ? new Date(job.completed_at).toLocaleString() : '—'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleInspectJob(job); }}
                            className="p-1.5 rounded-lg bg-white/5 border border-white/5 text-slate-400 group-hover:text-indigo-400 group-hover:border-indigo-500/30 transition-all flex items-center justify-center"
                          >
                            <Eye size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-white/5 shrink-0 bg-white/[0.01]">
              <button type="button" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-[10px] text-slate-500 font-mono">
                Page <span className="text-white font-bold">{currentPage}</span> of <span className="text-white font-bold">{totalPages}</span>
                <span className="ml-2 text-slate-600">({filteredJobs.length} total runs)</span>
              </span>
              <button type="button" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4. AI Diagnostics slide-out drawer */}
      <AIDiagnosticsDrawer
        job={selectedJob}
        pipelineName={selectedPipelineName}
        onClose={() => setSelectedJob(null)}
      />
    </div>
  );
};
