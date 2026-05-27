import React, { useState, useEffect, useCallback } from 'react';
import {
  FileCheck, Search, ArrowLeft, ArrowRight, LayoutGrid, List,
  Download, RefreshCw, AlertTriangle, ArrowUpRight, Eye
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

  // Derived page range for numbered pagination buttons
  const getPageNumbers = () => {
    const delta = 2;
    const range: (number | '...')[] = [];
    const left = Math.max(2, currentPage - delta);
    const right = Math.min(totalPages - 1, currentPage + delta);
    range.push(1);
    if (left > 2) range.push('...');
    for (let i = left; i <= right; i++) range.push(i);
    if (right < totalPages - 1) range.push('...');
    if (totalPages > 1) range.push(totalPages);
    return range;
  };

  return (
    <div className="space-y-6">

      {/* ── 1. Consolidated Control & Filter Panel ── */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-4">
        {/* Top Row: Title, Run count & Action Buttons */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <FileCheck size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 tracking-tight">Audit Parity Catalog</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {filteredJobs.length} validation run{filteredJobs.length !== 1 ? 's' : ''} in database
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto">
            {filteredJobs.length > 0 && (
              <button
                onClick={handleExportCSV}
                className="flex items-center gap-2 px-3.5 py-2 text-xs rounded-lg bg-white border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 hover:border-slate-300 transition-all active:scale-[0.98] shadow-sm"
              >
                <Download size={13} />
                Export CSV
              </button>
            )}
            <button
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-2 px-3.5 py-2 text-xs rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold border border-blue-600 transition-all disabled:opacity-50 shadow-sm"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>

        {/* Bottom Row: Filter pills, Search & View toggle */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Status filter pills */}
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              {(['all', 'passed', 'failed'] as const).map(status => (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`px-3.5 py-1.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider transition-all ${
                    filterStatus === status
                      ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            {/* Time range filter pills */}
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              {(['7d', '30d', '90d', 'all'] as const).map(range => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`px-3.5 py-1.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider transition-all ${
                    timeRange === range
                      ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {range === 'all' ? 'All Time' : range}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 w-full lg:w-auto">
            {/* Search input */}
            <div className="relative w-full lg:w-60">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search pipeline or Job ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-700 placeholder-slate-400 bg-white focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm font-bold"
                >
                  ×
                </button>
              )}
            </div>

            {/* View mode toggle */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                title="Card view"
                aria-label="Switch to card view"
                aria-pressed={viewMode === 'card'}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'card'
                    ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <LayoutGrid size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Table view"
                aria-label="Switch to table view"
                aria-pressed={viewMode === 'table'}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'table'
                    ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <List size={13} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
          <button
            onClick={loadData}
            className="text-blue-600 hover:text-blue-700 underline text-[10px] font-bold uppercase tracking-widest whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── 3. Job List Viewport ── */}
      {loading && jobs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          {/* Skeleton header */}
          <div className="flex items-center gap-4 px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700">
            {['w-10', 'w-36', 'w-20', 'w-24', 'w-24', 'w-28', 'w-28', 'w-10'].map((w, i) => (
              <div key={i} className={`skeleton h-3 ${w}`} />
            ))}
          </div>
          {/* Skeleton rows */}
          {[0,1,2,3,4,5,6,7].map(i => (
            <div key={i} className="flex items-center gap-4 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <div className="skeleton h-3 w-10" />
              <div className="skeleton h-3.5 w-36" />
              <div className="skeleton h-5 w-20 rounded-full" />
              <div className="skeleton h-3 w-24" />
              <div className="skeleton h-3 w-16" />
              <div className="skeleton h-3 w-28" />
              <div className="skeleton h-3 w-28" />
              <div className="skeleton h-7 w-7 rounded-lg ml-auto" />
            </div>
          ))}
        </div>

      ) : filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 text-center p-16 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="h-14 w-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
            <Search size={24} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700">No validation logs found</p>
            <p className="text-xs text-slate-500 mt-1">
              No data parity records match the selected search criteria.
            </p>
          </div>
          <button
            onClick={() => { setSearchTerm(''); setFilterStatus('all'); setTimeRange('all'); }}
            className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 hover:border-slate-300 transition-all active:scale-[0.98] shadow-sm"
          >
            Reset Filters
          </button>
        </div>

      ) : viewMode === 'card' ? (
        /* ── Card View ── */
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pagedJobs.map(job => {
              const pipeName = getPipelineName(job.pipeline_id);
              const anomalyCount = job.results?.filter(r => r.is_anomaly).length || 0;
              const isPassed = job.status === 'passed';
              return (
                <div
                  key={job.id}
                  onClick={() => handleInspectJob(job)}
                  className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md cursor-pointer transition-all duration-200 relative overflow-hidden group hover:border-blue-200"
                >
                  {/* Status accent bar */}
                  <div className={`absolute top-0 bottom-0 left-0 w-1 ${isPassed ? 'bg-emerald-500' : 'bg-red-500'}`} />

                  <div className="p-5 pl-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${isPassed ? 'bg-emerald-500' : 'bg-red-500'}`} />
                          <h4 className="text-sm font-semibold text-slate-800 truncate">{pipeName}</h4>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono uppercase tracking-wide">
                          Run ID #{job.id} · {new Date(job.started_at).toLocaleString()}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {job.results?.length || 0} assertions
                          </span>
                          {anomalyCount > 0 && (
                            <span className="text-[10px] font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                              {anomalyCount} anomalies
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`text-[10px] font-bold uppercase tracking-wide ${isPassed ? 'text-emerald-600' : 'text-red-600'}`}>
                          {job.status}
                        </span>
                        <ArrowUpRight
                          size={13}
                          className="text-slate-400 group-hover:text-blue-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Card Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                <ArrowLeft size={13} /> Prev
              </button>
              <div className="flex items-center gap-1">
                {getPageNumbers().map((page, idx) =>
                  page === '...' ? (
                    <span key={`ellipsis-${idx}`} className="h-8 w-8 flex items-center justify-center text-xs text-slate-400">…</span>
                  ) : (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page as number)}
                      className={`h-8 w-8 rounded-lg text-xs font-semibold transition-all ${
                        currentPage === page
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {page}
                    </button>
                  )
                )}
              </div>
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>

      ) : (
        /* ── Table View ── */
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">Run #</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">Pipeline</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">Assertions</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">Drift Assertions</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">Started At</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">Completed At</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide text-right whitespace-nowrap">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {pagedJobs.map(job => {
                  const pipeName = getPipelineName(job.pipeline_id);
                  const anomalyCount = job.results?.filter(r => r.is_anomaly).length || 0;
                  const isPassed = job.status === 'passed';
                  return (
                    <tr
                      key={job.id}
                      onClick={() => handleInspectJob(job)}
                      className="border-b border-slate-100 hover:bg-slate-50 transition-colors group cursor-pointer"
                    >
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-400 whitespace-nowrap">
                        #{job.id}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {pipeName}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                          isPassed
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}>
                          {job.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {job.results?.length || 0} asserts
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono whitespace-nowrap">
                        {anomalyCount > 0 ? (
                          <span className="font-semibold text-red-600">{anomalyCount} anomalies</span>
                        ) : (
                          <span className="text-slate-400 italic">none</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {new Date(job.started_at).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {job.completed_at ? new Date(job.completed_at).toLocaleString() : '—'}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleInspectJob(job); }}
                            className="h-7 w-7 flex items-center justify-center rounded-lg bg-slate-100 border border-slate-200 text-slate-500 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all"
                            title="Inspect job"
                            aria-label={`Inspect job #${job.id}`}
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
            <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50">
              <span className="text-xs text-slate-500">
                Showing <span className="font-semibold text-slate-700">{(currentPage - 1) * JOBS_PER_PAGE + 1}–{Math.min(currentPage * JOBS_PER_PAGE, filteredJobs.length)}</span> of <span className="font-semibold text-slate-700">{filteredJobs.length}</span> runs
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="h-8 w-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ArrowLeft size={13} />
                </button>

                {getPageNumbers().map((page, idx) =>
                  page === '...' ? (
                    <span key={`ellipsis-${idx}`} className="h-8 w-8 flex items-center justify-center text-xs text-slate-400">…</span>
                  ) : (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page as number)}
                      className={`h-8 w-8 rounded-lg text-xs font-semibold transition-all ${
                        currentPage === page
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 shadow-sm'
                      }`}
                    >
                      {page}
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="h-8 w-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 4. AI Diagnostics slide-out drawer ── */}
      <AIDiagnosticsDrawer
        job={selectedJob}
        pipelineName={selectedPipelineName}
        onClose={() => setSelectedJob(null)}
      />
    </div>
  );
};
