import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search, ArrowLeft, ArrowRight, LayoutGrid, List,
  Download, RefreshCw, AlertTriangle, ArrowUpRight, Eye, ArrowUpDown,
  Check, ChevronDown, ChevronLeft, ChevronRight, X, RotateCcw, Trash2
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { apiService } from '../services/api';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';
import { toast } from '../utils/toast';
import { ConfirmModal } from './ConfirmModal';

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
  progress_percent?: number;
  current_step?: string | null;
  estimated_duration_seconds?: number | null;
}

interface Props {
  currentUser: any;
  initialJobId?: number | null;
  onClearInitialJob?: () => void;
}

export const ValidationHistory: React.FC<Props> = ({ 
  currentUser,
  initialJobId,
  onClearInitialJob
}) => {
  const tenantId = currentUser?.tenant_id ?? 1;
  const isAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'tenant_admin' || currentUser?.role === 'admin';

  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Selection and Deletion State
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [singleDeleteId, setSingleDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Dynamic Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'passed' | 'failed' | 'running'>('all');
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('all');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('table');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<string>('id');
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
  const [jobsPerPage, setJobsPerPage] = useState(10);

  // Inspector Drawer State
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pipesData, jobsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs(undefined, tenantId)
      ]);
      setPipelines(pipesData);
      setJobs(jobsData);
    } catch (e: any) {
      setError(e?.message || 'Failed to load validation history. Please check system gateways.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  // Silent background refresh — no loading spinner, fires toasts on state transitions
  const silentRefresh = useCallback(async () => {
    try {
      const [pipesData, jobsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs(undefined, tenantId)
      ]);
      setPipelines(pipesData);
      setJobs(prev => {
        jobsData.forEach((newJob: Job) => {
          const prevJob = prev.find(j => j.id === newJob.id);
          if (
            prevJob &&
            (prevJob.status === 'pending' || prevJob.status === 'running') &&
            newJob.status !== 'pending' && newJob.status !== 'running'
          ) {
            const pipeName = pipesData.find((p: Pipeline) => p.id === newJob.pipeline_id)?.name
              || `Pipeline #${newJob.pipeline_id}`;
            if (newJob.status === 'passed') {
              toast.success('Validation passed', pipeName);
            } else {
              toast.error('Validation failed', pipeName);
            }
          }
        });
        return jobsData;
      });
    } catch {
      // silent — don't surface errors on background polls
    }
  }, [tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialJobId && jobs.length > 0) {
      const match = jobs.find(j => j.id === initialJobId);
      if (match) {
        handleInspectJob(match);
      }
      if (onClearInitialJob) {
        onClearInitialJob();
      }
    }
  }, [initialJobId, jobs, onClearInitialJob]);

  // Poll every 5 s while any job is active; stop automatically when all complete
  useEffect(() => {
    const hasActive = jobs.some(j => j.status === 'pending' || j.status === 'running');
    if (!hasActive) return;
    const t = setInterval(silentRefresh, 5000);
    return () => clearInterval(t);
  }, [jobs, silentRefresh]);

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
      : filterStatus === 'running'
        ? (job.status === 'running' || job.status === 'pending')
        : job.status === filterStatus;

    let matchesTime = true;
    if (timeRange !== 'all') {
      const cutoff = Date.now() - (timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90) * 86400000;
      matchesTime = new Date(job.started_at).getTime() >= cutoff;
    }

    return matchesSearch && matchesStatus && matchesTime;
  });

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Pagination Slice

  const sortedJobs = [...filteredJobs].sort((a, b) => {
    let valA: any = a[sortField as keyof Job];
    let valB: any = b[sortField as keyof Job];
    
    if (sortField === 'pipeline') {
      valA = getPipelineName(a.pipeline_id);
      valB = getPipelineName(b.pipeline_id);
    } else if (sortField === 'results') {
      valA = a.results?.length || 0;
      valB = b.results?.length || 0;
    } else if (sortField === 'drift') {
      valA = a.results?.filter(r => r.is_anomaly).length || 0;
      valB = b.results?.filter(r => r.is_anomaly).length || 0;
    }
    
    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();
    
    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  const totalPages = Math.ceil(sortedJobs.length / jobsPerPage);
  const pagedJobs = sortedJobs.slice((currentPage - 1) * jobsPerPage, currentPage * jobsPerPage);

  const handleToggleSelect = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    const pagedIds = pagedJobs.map(j => j.id);
    const allSelectedOnPage = pagedIds.length > 0 && pagedIds.every(id => selectedIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedIds(prev => prev.filter(id => !pagedIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pagedIds])));
    }
  };

  const executeDelete = async () => {
    setIsDeleting(true);
    try {
      if (singleDeleteId !== null) {
        await apiService.deleteJob(singleDeleteId);
        setSelectedIds(prev => prev.filter(id => id !== singleDeleteId));
        toast.success('Validation run deleted', `Run #${singleDeleteId}`);
      } else if (selectedIds.length > 0) {
        await apiService.bulkDeleteJobs(selectedIds);
        toast.success('Validation runs deleted', `Successfully deleted ${selectedIds.length} runs.`);
        setSelectedIds([]);
      }
      loadData();
    } catch (e: any) {
      toast.error('Deletion failed', e?.message || 'Failed to delete selected runs.');
    } finally {
      setIsDeleting(false);
      setDeleteConfirmOpen(false);
      setSingleDeleteId(null);
    }
  };

  const handleInspectJob = (job: Job) => {
    setSelectedJob(job);
    setSelectedPipelineName(getPipelineName(job.pipeline_id));
  };

  const handleRerun = useCallback(async (job: Job) => {
    try {
      await apiService.rerunJob(job.id, tenantId);
      toast.success('Re-run triggered', getPipelineName(job.pipeline_id));
      setSelectedJob(null);
      loadData();
    } catch (e: any) {
      toast.error('Re-run failed', e?.message || `Could not re-run job #${job.id}`);
    }
  }, [tenantId, loadData]);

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

      {/* ── Control Toolbar ── */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm px-4 py-3">
        <div className="flex items-center gap-3">

          {/* LEFT: search (grows to fill available space) */}
          <div className="relative flex-1 min-w-0 max-w-sm">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search pipeline or Job ID…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-8 py-2 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-700 dark:text-slate-300 placeholder-slate-400 bg-white dark:bg-slate-900 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* RIGHT: filter dropdowns + view toggle + actions */}
          <div className="flex items-center gap-2 shrink-0 ml-auto">

            {/* Status filter dropdown */}
            <div className="relative">
              <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
                className={`pl-3 pr-7 py-2 rounded-lg text-xs font-semibold appearance-none cursor-pointer shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-300 transition-all ${
                  filterStatus !== 'all'
                    ? 'bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <option value="all">All Status</option>
                <option value="passed">✅ Passed</option>
                <option value="failed">❌ Failed</option>
                <option value="running">⏳ Running</option>
              </select>
            </div>

            {/* Time range filter dropdown */}
            <div className="relative">
              <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value as typeof timeRange)}
                className={`pl-3 pr-7 py-2 rounded-lg text-xs font-semibold appearance-none cursor-pointer shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-300 transition-all ${
                  timeRange !== 'all'
                    ? 'bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <option value="all">All Time</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
              </select>
            </div>

            {/* Divider */}
            <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

            {/* View mode toggle */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                title="Card view"
                aria-pressed={viewMode === 'card'}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'card'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-800'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <LayoutGrid size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Table view"
                aria-pressed={viewMode === 'table'}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-800'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <List size={13} />
              </button>
            </div>

            {/* Delete Selected (admin only, shown when rows are checked) */}
            {isAdmin && selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => { setSingleDeleteId(null); setDeleteConfirmOpen(true); }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg bg-red-50 hover:bg-red-100 text-red-600 dark:text-red-400 dark:bg-red-950/20 font-semibold border border-red-200 dark:border-red-900/50 transition-all shadow-sm"
              >
                <Trash2 size={13} />
                Delete ({selectedIds.length})
              </button>
            )}

            {/* Export CSV */}
            {filteredJobs.length > 0 && (
              <button
                onClick={handleExportCSV}
                title="Export to CSV"
                className="flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 transition-all shadow-sm"
              >
                <Download size={13} />
                <span className="hidden sm:inline">Export</span>
              </button>
            )}

            {/* Refresh */}
            <button
              onClick={loadData}
              disabled={loading}
              title="Refresh data"
              className="flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold border border-blue-600 transition-all disabled:opacity-50 shadow-sm"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
          <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
            <div className="h-8 w-8 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0">
              <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Operational Error</span>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold mb-2">{error}</p>
              <button
                onClick={() => { loadData(); setError(null); }}
                className="text-blue-600 dark:text-blue-400 hover:underline text-[10px] font-bold uppercase tracking-wider block"
              >
                🔄 Retry Connection
              </button>
            </div>
            <button 
              onClick={() => setError(null)} 
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        </div>,
        document.body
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
          {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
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
        <div className="flex flex-col items-center justify-center gap-4 text-center p-16 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="h-14 w-14 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
            <Search size={24} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No validation logs found</p>
            <p className="text-xs text-slate-500 mt-1">
              No data parity records match the selected search criteria.
            </p>
          </div>
          <button
            onClick={() => { setSearchTerm(''); setFilterStatus('all'); setTimeRange('all'); }}
            className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-350 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 transition-all active:scale-[0.98] shadow-sm"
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
              const isRunning = job.status === 'running' || job.status === 'pending';
              const isInterrupted = job.status === 'failed' && !!job.ai_root_cause_analysis?.includes('interrupted');
              const hasAnomalies = job.status === 'failed' && !isInterrupted && anomalyCount > 0;
              const statusColor = isPassed ? 'emerald' : isRunning ? 'blue' : isInterrupted ? 'orange' : hasAnomalies ? 'amber' : 'red';
              const statusLabel = isPassed ? 'Passed' : isRunning ? 'Running' : isInterrupted ? 'Interrupted' : hasAnomalies ? 'Mismatch' : 'Failed';
              
              return (
                <div
                  key={job.id}
                  onClick={() => handleInspectJob(job)}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md cursor-pointer transition-all duration-200 relative overflow-hidden group hover:border-blue-200 dark:hover:border-blue-800"
                >
                  {/* Status accent bar */}
                  <div className={`absolute top-0 bottom-0 left-0 w-1 bg-${statusColor}-500`} />

                  <div className="p-5 pl-5 flex items-start gap-3">
                    {/* Checkbox for Admin */}
                    {isAdmin && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(job.id)}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleToggleSelect(job.id);
                        }}
                        className="mt-1 rounded border-slate-300 dark:border-slate-750 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer h-4 w-4"
                      />
                    )}
                    <div className="flex-1 flex items-start justify-between gap-4 min-w-0">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full shrink-0 bg-${statusColor}-500`} />
                          <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{pipeName}</h4>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono uppercase tracking-wide">
                          Run ID #{job.id} · {new Date(job.started_at).toLocaleString()}
                        </p>
                        {isRunning && (
                          <div className="pt-1.5 space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium">
                              <span className="truncate max-w-[150px]">{job.current_step || 'Initializing...'}</span>
                              <span>{job.progress_percent ?? 0}%</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-805 rounded-full h-1.5 overflow-hidden">
                              <div 
                                className="bg-blue-500 h-1.5 rounded-full transition-all duration-500 ease-out" 
                                style={{ width: `${job.progress_percent ?? 0}%` }}
                              />
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            {job.results?.length || 0} assertions
                          </span>
                          {anomalyCount > 0 && (
                            <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 dark:bg-amber-950/20 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-900/50">
                              {anomalyCount} anomalies
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSingleDeleteId(job.id);
                              setDeleteConfirmOpen(true);
                            }}
                            className="h-6 w-6 flex items-center justify-center rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/20 hover:text-red-600 hover:border-red-200 transition-all shadow-sm"
                            title="Delete validation run"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                        {!isRunning && job.status !== 'passed' && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleRerun(job); }}
                            className="h-6 w-6 flex items-center justify-center rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 hover:text-emerald-600 hover:border-emerald-200 transition-all shadow-sm"
                            title="Re-run job"
                            aria-label={`Re-run job #${job.id}`}
                          >
                            <RotateCcw size={11} />
                          </button>
                        )}
                        <span className={`text-[10px] font-bold uppercase tracking-wide text-${statusColor}-600`}>
                          {statusLabel}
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
            <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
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
                      className={`h-8 w-8 rounded-lg text-xs font-semibold transition-all ${currentPage === page
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-350 hover:bg-slate-150 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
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
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>

      ) : (
        /* ── Table View ── */
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider select-none bg-white dark:bg-slate-900">
                  {isAdmin && (
                    <th className="px-4 py-3 w-10 text-center whitespace-nowrap select-none">
                      <input
                        type="checkbox"
                        checked={pagedJobs.length > 0 && pagedJobs.every(j => selectedIds.includes(j.id))}
                        onChange={handleToggleSelectAll}
                        className="rounded border-slate-350 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
                        aria-label="Select all runs on this page"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('id')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                    >
                      <span>Run #</span>
                      <ArrowUpDown size={11} className={sortField === 'id' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('pipeline')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                    >
                      <span>Pipeline</span>
                      <ArrowUpDown size={11} className={sortField === 'pipeline' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                    >
                      <span>Status</span>
                      <ArrowUpDown size={11} className={sortField === 'status' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('results')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                    >
                      <span>Assertions</span>
                      <ArrowUpDown size={11} className={sortField === 'results' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('drift')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                    >
                      <span>Drift Assertions</span>
                      <ArrowUpDown size={11} className={sortField === 'drift' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('started_at')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                    >
                      <span>Started At</span>
                      <ArrowUpDown size={11} className={sortField === 'started_at' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('completed_at')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                    >
                      <span>Completed At</span>
                      <ArrowUpDown size={11} className={sortField === 'completed_at' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-[10px] whitespace-nowrap">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {pagedJobs.map(job => {
                  const pipeName = getPipelineName(job.pipeline_id);
                  const anomalyCount = job.results?.filter(r => r.is_anomaly).length || 0;
                  const isPassed = job.status === 'passed';
                  const isRunning = job.status === 'running' || job.status === 'pending';
                  return (
                    <tr
                      key={job.id}
                      onClick={() => handleInspectJob(job)}
                      className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors group cursor-pointer"
                    >
                      {isAdmin && (
                        <td className="px-4 py-3.5 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(job.id)}
                            onChange={() => handleToggleSelect(job.id)}
                            className="rounded border-slate-350 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
                            aria-label={`Select run #${job.id}`}
                          />
                        </td>
                      )}
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap">
                        #{job.id}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {pipeName}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {(() => {
                          const hasAnomalies = job.status === 'failed' && anomalyCount > 0;
                          const isInterrupted = job.status === 'failed' && !!job.ai_root_cause_analysis?.includes('interrupted');
                          if (isRunning) {
                            return (
                              <div className="flex flex-col gap-1.5 min-w-[130px] max-w-[180px]">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50 animate-pulse w-fit">
                                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                                  Running
                                </span>
                                <div className="space-y-0.5">
                                  <div className="flex justify-between text-[9px] text-slate-450 dark:text-slate-400">
                                    <span className="truncate max-w-[100px]">{job.current_step || 'Processing...'}</span>
                                    <span>{job.progress_percent ?? 0}%</span>
                                  </div>
                                  <div className="w-full bg-slate-100 dark:bg-slate-805 rounded-full h-1 overflow-hidden">
                                    <div 
                                      className="bg-blue-500 h-1 rounded-full transition-all duration-500 ease-out" 
                                      style={{ width: `${job.progress_percent ?? 0}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          if (isInterrupted) {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/20 dark:text-orange-400 dark:border-orange-900/50">
                                <AlertTriangle size={9} className="text-orange-500 shrink-0 mr-0.5" />
                                Interrupted
                              </span>
                            );
                          }
                          return (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${isPassed
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : hasAnomalies
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50'
                                  : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50'
                              }`}>
                              {isPassed ? (
                                <Check size={9} className="text-emerald-500 shrink-0 mr-0.5" />
                              ) : (
                                <AlertTriangle size={9} className={`${hasAnomalies ? 'text-amber-500' : 'text-red-500'} shrink-0 mr-0.5`} />
                              )}
                              {isPassed ? 'Passed' : hasAnomalies ? 'Mismatch' : 'Failed'}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {job.results?.length || 0} asserts
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono whitespace-nowrap">
                        {anomalyCount > 0 ? (
                           <span className="font-semibold text-red-600 dark:text-red-400">{anomalyCount} anomalies</span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic">none</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(job.started_at).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {job.completed_at ? new Date(job.completed_at).toLocaleString() : '—'}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isRunning && job.status !== 'passed' && (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleRerun(job); }}
                              className="h-7 w-7 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-200 dark:hover:border-emerald-800 transition-all shadow-sm"
                              title="Re-run job"
                              aria-label={`Re-run job #${job.id}`}
                            >
                              <RotateCcw size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleInspectJob(job); }}
                            className="h-7 w-7 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-500 hover:border-blue-200 transition-all shadow-sm"
                            title="Inspect job"
                            aria-label={`Inspect job #${job.id}`}
                          >
                            <Eye size={12} />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSingleDeleteId(job.id);
                                setDeleteConfirmOpen(true);
                              }}
                              className="h-7 w-7 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/20 hover:text-red-600 hover:border-red-200 transition-all shadow-sm"
                              title="Delete validation run"
                              aria-label={`Delete run #${job.id}`}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-2xl">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={jobsPerPage}
                    onChange={e => {
                      setJobsPerPage(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold focus:outline-none appearance-none cursor-pointer text-slate-700 dark:text-slate-350"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                  <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <span className="mx-2 text-slate-200">|</span>
                <span>{(currentPage - 1) * jobsPerPage + 1}–{Math.min(currentPage * jobsPerPage, filteredJobs.length)} of {filteredJobs.length} executions</span>
              </div>

              <div className="flex items-center gap-1 select-none">
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ChevronLeft size={14} />
                </button>

                {getPageNumbers().map((page, idx) =>
                  page === '...' ? (
                    <span key={`ellipsis-${idx}`} className="h-8 w-8 flex items-center justify-center text-xs text-slate-400">…</span>
                  ) : (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page as number)}
                      className={`h-8 w-8 rounded-full text-xs font-semibold transition-all border flex items-center justify-center ${currentPage === page
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm'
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
                  className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Confirm Modal ── */}
      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title={singleDeleteId !== null ? "Delete Validation Run" : "Delete Multiple Validation Runs"}
        message={
          singleDeleteId !== null
            ? `Are you sure you want to permanently delete validation run #${singleDeleteId}? This action cannot be undone.`
            : `Are you sure you want to permanently delete the ${selectedIds.length} selected validation runs? This action cannot be undone.`
        }
        confirmText={isDeleting ? "Deleting..." : "Yes, Delete"}
        cancelText="Cancel"
        variant="danger"
        onConfirm={executeDelete}
        onCancel={() => {
          setDeleteConfirmOpen(false);
          setSingleDeleteId(null);
        }}
      />

      {/* ── 4. AI Diagnostics slide-out drawer ── */}
      <AIDiagnosticsDrawer
        job={selectedJob}
        pipelineName={selectedPipelineName}
        onClose={() => setSelectedJob(null)}
        onRerun={handleRerun}
      />
    </div>
  );
};
