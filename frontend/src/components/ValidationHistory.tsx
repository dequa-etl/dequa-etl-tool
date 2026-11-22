import { TabularDataDiffModal } from './TabularDataDiffModal';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { BarChart3,
  Search, ArrowLeft, ArrowRight, LayoutGrid, List,
  Download, RefreshCw, AlertTriangle, ArrowUpRight, Eye, ArrowUpDown, ArrowUp, ArrowDown,
  Check, CheckCircle, ChevronDown, ChevronLeft, ChevronRight, X, RotateCcw, Trash2, Clock,
  ShieldAlert, Lock, Globe, Activity, CheckCircle2, AlertOctagon, TrendingUp
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { apiService, apiOrigin } from '../services/api';
import { deepLink } from '../utils/deepLink';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';
import { toast } from '../utils/toast';
import { ConfirmModal } from './ConfirmModal';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

interface Pipeline {
  id: number;
  name: string;
  description: string;
  source_table: string;
  target_table: string;
  status: string;
  is_private?: boolean;
  format_config?: any;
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
  step_log?: { step?: string; msg?: string; type?: string; timestamp: string }[] | null;
}

interface Props {
  currentUser: any;
  initialJobId?: number | null;
  onClearInitialJob?: () => void;
  environment: string;
}

/* Static class maps — Tailwind cannot compile class names built from
   template strings (bg-${color}-500 etc. are dead classes). See
   DESIGN AUDIT REPORT 2026-09-21. */
const STATUS_COLOR_CLASSES: Record<string, { bar: string; dot: string; label: string }> = {
  emerald: { bar: 'bg-emerald-500', dot: 'bg-emerald-500', label: 'text-emerald-600 dark:text-emerald-400' },
  blue:    { bar: 'bg-blue-500',    dot: 'bg-blue-500',    label: 'text-blue-600 dark:text-blue-400' },
  orange:  { bar: 'bg-orange-500',  dot: 'bg-orange-500',  label: 'text-orange-600 dark:text-orange-400' },
  amber:   { bar: 'bg-amber-500',   dot: 'bg-amber-500',   label: 'text-amber-600 dark:text-amber-400' },
  red:     { bar: 'bg-red-500',     dot: 'bg-red-500',     label: 'text-red-600 dark:text-red-400' },
};

const VALIDATION_MODE_CHIP: Record<string, string> = {
  slate:  'bg-slate-50 dark:bg-slate-950/30 border-slate-200 dark:border-slate-900/40 text-slate-700 dark:text-slate-400',
  cyan:   'bg-cyan-50 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-900/40 text-cyan-700 dark:text-cyan-400',
  purple: 'bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-900/40 text-purple-700 dark:text-purple-400',
  indigo: 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900/40 text-indigo-700 dark:text-indigo-400',
  orange: 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-900/40 text-orange-700 dark:text-orange-400',
};

export const ValidationHistory: React.FC<Props> = ({ 
  currentUser,
  initialJobId,
  onClearInitialJob,
  environment
}) => {
  const tenantId = currentUser?.tenant_id ?? 1;
  const isAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'tenant_admin';
  const isViewer = currentUser?.role === 'viewer';

  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobLogs, setJobLogs] = useState<Record<number, { msg: string; ts: string }[]>>({});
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

  // Dynamic Filters State — persisted across sessions per user
  const [searchTerm, setSearchTerm] = usePersistedState('vh_search', '');
  const [filterStatus, setFilterStatus] = usePersistedState<'all' | 'passed' | 'failed' | 'running'>('vh_filter_status', 'all');
  const [timeRange, setTimeRange] = usePersistedState<'7d' | '30d' | '90d' | 'all'>('vh_time_range', 'all');
  const [filterPrivacy, setFilterPrivacy] = usePersistedState<'all' | 'public' | 'private'>('vh_filter_privacy', 'all');
  const [filterValidationMode, setFilterValidationMode] = usePersistedState<string>('vh_filter_validation_mode', 'all');
  const [viewMode, setViewMode] = usePersistedState<'card' | 'table' | 'timeline'>('vh_view_mode', 'table');
  const [currentPage, setCurrentPage] = useState(1);

  const activeFilterCount = [
    searchTerm ? 'search' : '',
    filterStatus !== 'all' ? 'status' : '',
    filterPrivacy !== 'all' ? 'privacy' : '',
    filterValidationMode !== 'all' ? 'mode' : '',
    timeRange !== 'all' ? 'time' : ''
  ].filter(Boolean).length;
  const [sortField, setSortField] = usePersistedState<string>('vh_sort_field', 'id');
  const [sortDirection, setSortDirection] = usePersistedState<'desc' | 'asc'>('vh_sort_dir', 'desc');
  const [jobsPerPage, setJobsPerPage] = usePersistedState<number>('vh_jobs_per_page', 10);

  // Inspector Drawer State
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [diffModalJobId, setDiffModalJobId] = useState<number | null>(null);
  const [diffModalPipeline, setDiffModalPipeline] = useState<string>('');
  const [selectedPipelineName, setSelectedPipelineName] = useState<string>('');

  // Follow Job real-time polling
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  // Rerun confirmation state
  const [rerunConfirmOpen, setRerunConfirmOpen] = useState(false);
  const [pendingRerunJob, setPendingRerunJob] = useState<Job | null>(null);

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
  }, [tenantId, environment]);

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

  // Follow Job: auto-refresh selectedJob while it is in a running state
  useEffect(() => {
    const isRunningState = (status: string | undefined) =>
      status === 'running' || status === 'pending';

    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }

    if (!selectedJob || !isRunningState(selectedJob.status)) {
      prevStatusRef.current = selectedJob?.status ?? null;
      return;
    }

    prevStatusRef.current = selectedJob.status;

    pollRef.current = setInterval(async () => {
      try {
        const jobsData: Job[] = await apiService.getJobs(undefined, tenantId);
        const fresh = jobsData.find((j: Job) => j.id === selectedJob.id);
        if (!fresh) return;

        // Detect running → terminal transition and fire toast
        const wasRunning = isRunningState(prevStatusRef.current ?? undefined);
        const nowTerminal = !isRunningState(fresh.status);
        if (wasRunning && nowTerminal) {
          if (fresh.status === 'passed') {
            toast.success('Run completed — passed!', selectedPipelineName);
          } else {
            toast.error('Run completed — failed', selectedPipelineName);
          }
          // Stop polling once the job is done
          if (pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
          }
        }

        prevStatusRef.current = fresh.status;
        setSelectedJob(fresh);
        setJobs(prev =>
          prev.map(j => (j.id === fresh.id ? { ...j, ...fresh } : j))
        );

        // Auto-scroll to bottom of step log
        logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      } catch {
        // silent — don't surface polling errors
      }
    }, 3000);

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [selectedJob?.id, selectedJob?.status, tenantId, selectedPipelineName]);

  // Subscribe to WebSocket live job status updates in ValidationHistory
  useEffect(() => {
    const wsUrl = `${apiOrigin.replace(/^http/, 'ws')}/api/v1/pipelines/ws/jobs`;
    let socket: WebSocket | null = null;
    let reconnectTimeout: any = null;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        console.log("WebSocket connected to jobs stream in ValidationHistory");
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'job_log' && message.job_id) {
            if (tenantId && message.tenant_id !== tenantId) return;
            setJobLogs(prev => ({
              ...prev,
              [message.job_id]: [...(prev[message.job_id] || []), { msg: message.msg, ts: message.ts }],
            }));
            return;
          }

          if (message.type === 'job_update' && message.job) {
            const updatedJob = message.job;

            // Check if this job belongs to the current tenant
            if (tenantId && updatedJob.tenant_id !== tenantId) {
              return;
            }

            const activeEnv = apiService.getEnvironment();
            if (updatedJob.environment_id != null && activeEnv && String(updatedJob.environment_id) !== activeEnv) {
              return;
            }

            setJobs(prev => {
              const prevJob = prev.find(j => j.id === updatedJob.id);
              // Fire toast notifications for state transitions
              if (
                prevJob &&
                (prevJob.status === 'pending' || prevJob.status === 'running') &&
                updatedJob.status !== 'pending' && updatedJob.status !== 'running'
              ) {
                const pipeName = pipelines.find(p => p.id === updatedJob.pipeline_id)?.name
                  || `Pipeline #${updatedJob.pipeline_id}`;
                if (updatedJob.status === 'passed') {
                  toast.success('Validation passed', pipeName);
                } else {
                  toast.error('Validation failed', pipeName);
                }
              }

              const exists = prev.some(j => j.id === updatedJob.id);
              if (exists) {
                return prev.map(j => j.id === updatedJob.id ? { ...j, ...updatedJob } : j);
              } else {
                return [updatedJob, ...prev];
              }
            });

            // Reload overall metrics (pipelines, etc.) on completion
            if (updatedJob.status === 'passed' || updatedJob.status === 'failed' || updatedJob.status === 'cancelled') {
              loadData();
            }
          }
        } catch (e) {
          console.error("Error parsing job update WebSocket message in ValidationHistory:", e);
        }
      };

      socket.onclose = () => {
        console.log("WebSocket disconnected from jobs stream in ValidationHistory");
        if (isMounted) {
          reconnectTimeout = setTimeout(connect, 3000);
        }
      };

      socket.onerror = () => {
        console.warn("WebSocket disconnect or transport warning on jobs stream in ValidationHistory");
        socket?.close();
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (socket) socket.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [loadData, pipelines, tenantId]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus, timeRange, filterPrivacy, filterValidationMode]);

  // O(1) pipeline lookups — the filter/sort below run them per job
  const pipelineById = useMemo(() => {
    const map = new Map<number, Pipeline>();
    pipelines.forEach(p => map.set(p.id, p));
    return map;
  }, [pipelines]);
  const getPipelineName = (pipelineId: number) =>
    pipelineById.get(pipelineId)?.name || `Pipeline #${pipelineId}`;

  // Filter Jobs list — recomputed only when inputs change, not on every render
  const filteredJobs = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return jobs.filter(job => {
      const pipe = pipelineById.get(job.pipeline_id);
      const pipeName = pipe?.name || `Pipeline #${job.pipeline_id}`;

      const matchesSearch = searchTerm.trim() === ''
        ? true
        : pipeName.toLowerCase().includes(term) ||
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

      const matchesPrivacy = filterPrivacy === 'all'
        ? true
        : filterPrivacy === 'private'
          ? !!pipe?.is_private
          : !pipe?.is_private;

      const matchesValidationMode = filterValidationMode === 'all'
        ? true
        : ((pipe?.format_config as any)?.validation_mode || 'full') === filterValidationMode;

      return matchesSearch && matchesStatus && matchesTime && matchesPrivacy && matchesValidationMode;
    });
  }, [jobs, pipelineById, searchTerm, filterStatus, timeRange, filterPrivacy, filterValidationMode]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Pagination Slice

  const sortedJobs = useMemo(() => [...filteredJobs].sort((a, b) => {
    let valA: any = a[sortField as keyof Job];
    let valB: any = b[sortField as keyof Job];

    if (sortField === 'pipeline') {
      valA = pipelineById.get(a.pipeline_id)?.name || `Pipeline #${a.pipeline_id}`;
      valB = pipelineById.get(b.pipeline_id)?.name || `Pipeline #${b.pipeline_id}`;
    } else if (sortField === 'privacy') {
      valA = pipelineById.get(a.pipeline_id)?.is_private ? 1 : 0;
      valB = pipelineById.get(b.pipeline_id)?.is_private ? 1 : 0;
    } else if (sortField === 'validation_mode') {
      valA = (pipelineById.get(a.pipeline_id)?.format_config as any)?.validation_mode || 'full';
      valB = (pipelineById.get(b.pipeline_id)?.format_config as any)?.validation_mode || 'full';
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
  }), [filteredJobs, pipelineById, sortField, sortDirection]);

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

  const executeRerun = useCallback(async (job: Job) => {
    try {
      await apiService.rerunJob(job.id);
      toast.success('Re-run triggered', getPipelineName(job.pipeline_id));
      setSelectedJob(null);
      loadData();
    } catch (e: any) {
      toast.error('Re-run failed', e?.message || `Could not re-run job #${job.id}`);
    }
  }, [loadData]);

  const handleRerun = useCallback((job: Job) => {
    setPendingRerunJob(job);
    setRerunConfirmOpen(true);
  }, []);

  // N10: promote a failed run to an incident on the triage board
  const [creatingIncidentId, setCreatingIncidentId] = useState<number | null>(null);
  const handleCreateIncident = useCallback(async (job: Job) => {
    if (creatingIncidentId) return;
    try {
      setCreatingIncidentId(job.id);
      const pipeName = getPipelineName(job.pipeline_id);
      const anomalies = (job.results || []).filter((r: any) => r.is_anomaly);
      const description = [
        `Validation run #${job.id} for pipeline "${pipeName}" failed at ${job.completed_at || job.started_at}.`,
        anomalies.length > 0 ? `${anomalies.length} anomalous assertion(s) detected.` : '',
        job.ai_root_cause_analysis ? `\nAI Root Cause Analysis:\n${job.ai_root_cause_analysis}` : '',
      ].filter(Boolean).join('\n');
      await apiService.createIncident({
        pipeline_id: job.pipeline_id,
        job_id: job.id,
        title: `Validation failed: ${pipeName} (run #${job.id})`,
        description,
        severity: 'critical',
      });
      toast.success('Incident Created', 'The failed run is now on the Incident Board.');
      deepLink('tab=incidents');
    } catch (e: any) {
      toast.error('Failed to create incident', e?.message || 'Could not create incident from this run.');
    } finally {
      setCreatingIncidentId(null);
    }
  }, [creatingIncidentId, getPipelineName]);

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
    a.download = `dequa_validation_history_${new Date().toISOString().split('T')[0]}.csv`;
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

  const getStepColorClass = (stepName: string | undefined) => {
    if (!stepName) return 'bg-slate-400';
    const s = stepName.toLowerCase();
    if (s.includes('init') || s.includes('connect')) return 'bg-indigo-500';
    if (s.includes('schema')) return 'bg-violet-500';
    if (s.includes('count')) return 'bg-sky-500';
    if (s.includes('key') || s.includes('quality')) return 'bg-teal-500';
    if (s.includes('aggregate')) return 'bg-emerald-500';
    if (s.includes('row-level') || s.includes('diagnostic')) return 'bg-amber-500';
    if (s.includes('passed') || s.includes('complete') || s.includes('success')) return 'bg-green-500';
    if (s.includes('fail')) return 'bg-red-500';
    return 'bg-slate-500';
  };

  const formatStepDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const renderTimelineView = () => {
    const STEP_LEGEND = [
      { color: 'bg-indigo-500', label: 'Init / Connection' },
      { color: 'bg-violet-500', label: 'Schema Introspection' },
      { color: 'bg-sky-500',    label: 'Row Count Check' },
      { color: 'bg-teal-500',   label: 'Key Column Quality' },
      { color: 'bg-emerald-500',label: 'Column Aggregates' },
      { color: 'bg-amber-500',  label: 'Row-level Diffing' },
      { color: 'bg-green-500',  label: 'Passed / Finished' },
      { color: 'bg-red-500',    label: 'Failed' },
    ];

    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">

        {/* ── Legend ── */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 shrink-0">Steps</span>
          {STEP_LEGEND.map(({ color, label }) => (
            <div key={label} className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-sm ${color} shrink-0`} />
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
            </div>
          ))}
        </div>

        {/* ── Column headers ── */}
        <div className="grid items-center px-5 py-2.5 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-widest text-slate-400"
          style={{ gridTemplateColumns: '240px 1fr 72px 90px 80px' }}>
          <span>Pipeline / Run</span>
          <span>Step Breakdown</span>
          <span className="text-right">Duration</span>
          <span className="text-center">Status</span>
          <span className="text-right">Issues</span>
        </div>

        {/* ── Rows ── */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {pagedJobs.map(job => {
            const pipeName = getPipelineName(job.pipeline_id);
            const jobStartMs  = new Date(job.started_at).getTime();
            const jobEnd      = job.completed_at ? new Date(job.completed_at).getTime() : Date.now();
            const actualDurationMs = Math.max(0, jobEnd - jobStartMs);

            // Only phase entries (those with a `step` field) are drawn as bars.
            // Log-message entries (`msg`-only) exist in the same array but are skipped.
            const phaseSteps = (job.step_log || []).filter(e => !!e.step);

            // Anchor bar width to the first phase entry so colored segments fill the
            // full bar — avoids a large gray gap from pre-execution queue time.
            const firstStepMs = phaseSteps.length > 0
              ? new Date(phaseSteps[0].timestamp).getTime()
              : jobStartMs;
            const totalMs = Math.max(1, jobEnd - firstStepMs);

            const durationDisplay = actualDurationMs < 1000
              ? `${actualDurationMs}ms`
              : actualDurationMs < 60000
              ? `${(actualDurationMs / 1000).toFixed(1)}s`
              : `${Math.floor(actualDurationMs / 60000)}m ${Math.round((actualDurationMs % 60000) / 1000)}s`;

            const isPassed   = job.status === 'passed';
            const isRunning  = job.status === 'running' || job.status === 'pending';
            const anomalyCount = job.results?.filter(r => r.is_anomaly).length || 0;

            const startLabel = new Date(job.started_at).toLocaleString([], {
              month: 'short', day: 'numeric',
              hour: '2-digit', minute: '2-digit',
            });

            const statusCls = isPassed
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800'
              : isRunning
              ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-800'
              : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800';

            const dotCls = isPassed ? 'bg-emerald-500' : isRunning ? 'bg-blue-500 animate-pulse' : 'bg-red-500';

            return (
              <div
                key={job.id}
                onClick={() => handleInspectJob(job)}
                className="group grid items-center px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                style={{ gridTemplateColumns: '240px 1fr 72px 90px 80px' }}
              >
                {/* Pipeline name + meta */}
                <div className="flex flex-col justify-center pr-4 min-w-0">
                  <span
                    className="font-semibold text-xs text-slate-800 dark:text-slate-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
                    title={pipeName}
                  >
                    {pipeName}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
                    <span className="text-[10px] text-slate-400 font-mono">
                      #{job.id} · {startLabel}
                    </span>
                  </div>
                </div>

                {/* Full-width step breakdown bar */}
                <div className="pr-4 flex items-center">
                  <div className="w-full h-8 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 flex shadow-inner ring-1 ring-black/5">
                    {phaseSteps.length > 0 ? (
                      phaseSteps.map((logItem, idx, arr) => {
                        const stepStart = new Date(logItem.timestamp).getTime();
                        const stepEnd   = idx + 1 < arr.length
                          ? new Date(arr[idx + 1].timestamp).getTime()
                          : jobEnd;
                        const stepMs    = Math.max(0, stepEnd - stepStart);
                        const pct       = (stepMs / totalMs) * 100;
                        const color     = getStepColorClass(logItem.step);
                        const tipText   = `${logItem.step} · ${formatStepDuration(stepMs)}`;
                        return (
                          <div
                            key={idx}
                            style={{ width: `${pct}%`, minWidth: '4px' }}
                            className={`h-full ${color} border-r border-black/10 last:border-r-0`}
                            title={tipText}
                          />
                        );
                      })
                    ) : (
                      <div
                        className={`h-full w-full ${
                          isPassed  ? 'bg-emerald-500' :
                          isRunning ? 'bg-blue-500 animate-pulse' :
                                      'bg-red-500'
                        }`}
                        title={`#${job.id} · ${durationDisplay} · ${job.status}`}
                      />
                    )}
                  </div>
                </div>

                {/* Duration */}
                <div className="flex items-center justify-end">
                  <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {durationDisplay}
                  </span>
                </div>

                {/* Status badge */}
                <div className="flex items-center justify-center">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusCls}`}>
                    {isPassed ? 'PASSED' : isRunning ? 'RUNNING' : 'FAILED'}
                  </span>
                </div>

                {/* Issues */}
                <div className="flex items-center justify-end">
                  {anomalyCount > 0 ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800">
                      {anomalyCount} issue{anomalyCount !== 1 ? 's' : ''}
                    </span>
                  ) : isPassed ? (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-500 dark:border-emerald-900/50">
                      Clean
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-300 dark:text-slate-600">—</span>
                  )}
                </div>
              </div>
            );
          })}

          {pagedJobs.length === 0 && !loading && (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="h-16 w-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
                <CheckCircle size={32} className="text-slate-300 dark:text-slate-600" />
              </div>
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">No validation runs yet</h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs">
                {searchTerm || filterStatus !== 'all' ? 'No runs match your current filters.' : 'Run a pipeline validation to see results here.'}
              </p>
            </div>
          )}
        </div>

        {/* ── Pagination ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>Rows per page:</span>
            <div className="relative">
              <select
                value={jobsPerPage}
                onChange={e => { setJobsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold focus:outline-none appearance-none cursor-pointer text-slate-700 dark:text-slate-300"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
            <span className="mx-1 text-slate-200 dark:text-slate-700">|</span>
            <span>{(currentPage - 1) * jobsPerPage + 1}–{Math.min(currentPage * jobsPerPage, filteredJobs.length)} of {filteredJobs.length} runs</span>
          </div>

          <div className="flex items-center gap-1 select-none">
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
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
                  className={`h-8 w-8 rounded-full text-xs font-semibold transition-all border flex items-center justify-center ${
                    currentPage === page
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm'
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
              className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">

      {/* ── Control Toolbar ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-5">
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
                aria-label="Clear search"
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

            {/* Privacy filter dropdown */}
            <div className="relative">
              <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={filterPrivacy}
                onChange={(e) => setFilterPrivacy(e.target.value as any)}
                className={`pl-3 pr-7 py-2 rounded-lg text-xs font-semibold appearance-none cursor-pointer shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-300 transition-all ${
                  filterPrivacy !== 'all'
                    ? 'bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <option value="all">All Visibility</option>
                <option value="public">🌐 Public</option>
                <option value="private">🔒 Private</option>
              </select>
            </div>

            {/* Comparison Type filter dropdown */}
            <div className="relative">
              <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={filterValidationMode}
                onChange={(e) => setFilterValidationMode(e.target.value)}
                className={`pl-3 pr-7 py-2 rounded-lg text-xs font-semibold appearance-none cursor-pointer shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-300 transition-all ${
                  filterValidationMode !== 'all'
                    ? 'bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <option value="all">All Modes</option>
                <option value="full">Full Validation</option>
                <option value="row_count_only">Row Count Only</option>
                <option value="aggregate_only">Aggregate Only</option>
                <option value="full_row_diff">Full Row Diff</option>
                <option value="schema_only">Schema Only</option>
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

            {/* Clear all */}
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setFilterStatus('all');
                  setFilterPrivacy('all');
                  setFilterValidationMode('all');
                  setTimeRange('all');
                }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 dark:border-red-800/50 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/40 text-xs font-semibold transition-all shrink-0"
              >
                <X size={11} className="shrink-0" />
                <span>Clear all</span>
              </button>
            )}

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
              <button
                type="button"
                onClick={() => setViewMode('timeline')}
                title="Timeline view"
                aria-pressed={viewMode === 'timeline'}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'timeline'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-800'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Clock size={13} />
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
          <div className="pointer-events-auto flex items-start gap-3.5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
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

      {/* Flagship KPI Metrics Grid */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Total Runs Executed"
          value={jobs.length}
          icon={Activity}
          variant="indigo"
          trend={{ value: 'Parity Pipelines', direction: 'neutral' }}
          sparklineData={[12, 18, 25, 32, 45, 60, jobs.length || 75]}
        />
        <StandardMetricsCard
          label="Successful Passes"
          value={jobs.filter(j => j.status === 'passed').length}
          icon={CheckCircle2}
          variant="emerald"
          trend={{ value: 'Full Parity', direction: 'up' }}
          sparklineData={[10, 15, 22, 28, 40, 52, jobs.filter(j => j.status === 'passed').length || 68]}
        />
        <StandardMetricsCard
          label="Mismatches & Drifts"
          value={jobs.filter(j => j.status === 'mismatch' || j.status === 'failed').length}
          icon={AlertOctagon}
          variant={jobs.filter(j => j.status === 'mismatch' || j.status === 'failed').length > 0 ? 'rose' : 'emerald'}
          trend={{
            value: jobs.filter(j => j.status === 'mismatch' || j.status === 'failed').length > 0 ? 'Action Needed' : 'Zero Failures',
            direction: jobs.filter(j => j.status === 'mismatch' || j.status === 'failed').length > 0 ? 'down' : 'up'
          }}
          sparklineData={[2, 3, 3, 4, 5, 8, jobs.filter(j => j.status === 'mismatch' || j.status === 'failed').length || 7]}
        />
        <StandardMetricsCard
          label="Quality Pass Rate"
          value={`${jobs.length ? Math.round((jobs.filter(j => j.status === 'passed').length / jobs.length) * 100) : 100}%`}
          icon={TrendingUp}
          variant="cyan"
          trend={{ value: 'SLA Compliant', direction: 'up' }}
          sparklineData={[85, 88, 91, 93, 95, 98, jobs.length ? Math.round((jobs.filter(j => j.status === 'passed').length / jobs.length) * 100) : 99]}
        />
      </StandardKPIGrid>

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

      ) : jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 text-center p-16 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="h-14 w-14 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
            <RotateCcw size={24} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No validation runs yet</p>
            <p className="text-xs text-slate-500 mt-1">Run a pipeline to see its history here.</p>
          </div>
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
            onClick={() => { setSearchTerm(''); setFilterStatus('all'); setTimeRange('all'); setFilterPrivacy('all'); setFilterValidationMode('all'); }}
            className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 transition-all active:scale-[0.98] shadow-sm"
          >
            Reset Filters
          </button>
        </div>

      ) : viewMode === 'card' ? (
        /* ── Card View ── */
        <div className="space-y-4">
          {pagedJobs.length === 0 && !loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="h-16 w-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
                <CheckCircle size={32} className="text-slate-300 dark:text-slate-600" />
              </div>
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">No validation runs yet</h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs">
                {searchTerm || filterStatus !== 'all' ? 'No runs match your current filters.' : 'Run a pipeline validation to see results here.'}
              </p>
            </div>
          ) : null}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pagedJobs.map(job => {
              const pipeName = getPipelineName(job.pipeline_id);
              const anomalyCount = job.results?.filter(r => r.is_anomaly).length || 0;
              const isPassed = job.status === 'passed';
              const isRunning = job.status === 'running' || job.status === 'pending';
              const isInterrupted = job.status === 'failed' && !!job.ai_root_cause_analysis?.includes('interrupted');
              const hasAnomalies = job.status === 'mismatch' || (job.status === 'failed' && !isInterrupted && anomalyCount > 0);
              const statusKey = isPassed ? 'emerald' : isRunning ? 'blue' : isInterrupted ? 'orange' : hasAnomalies ? 'amber' : 'red';
              const statusColor = STATUS_COLOR_CLASSES[statusKey];
              const statusLabel = isPassed ? 'Passed' : isRunning ? 'Running' : isInterrupted ? 'Interrupted' : hasAnomalies ? 'Mismatch' : 'Error';
              
              return (
                <div
                  key={job.id}
                  onClick={() => handleInspectJob(job)}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md cursor-pointer transition-all duration-200 relative overflow-hidden group hover:border-blue-200 dark:hover:border-blue-800"
                >
                  {/* Status accent bar */}
                  <div className={`absolute top-0 bottom-0 left-0 w-1 ${statusColor.bar}`} />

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
                        className="mt-1 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer h-4 w-4"
                      />
                    )}
                    <div className="flex-1 flex items-start justify-between gap-4 min-w-0">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${statusColor.dot}`} />
                          <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[160px]" title={pipeName}>{pipeName}</h4>
                          {pipelineById.get(job.pipeline_id)?.is_private ? (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[8px] font-bold bg-amber-50 text-amber-600 border border-amber-200/50 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50 shrink-0 select-none">
                              <Lock size={8} /> Private
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[8px] font-bold bg-blue-50 text-blue-700 border border-blue-200/50 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50 shrink-0 select-none">
                              <Globe size={8} /> Public
                            </span>
                          )}
                          {(() => {
                            const pipe = pipelineById.get(job.pipeline_id);
                            const mode = (pipe?.format_config as any)?.validation_mode || 'full';
                            let color = 'slate';
                            let label = 'Full Validation';
                            if (mode === 'row_count_only') { color = 'cyan'; label = 'Row Count Only'; }
                            else if (mode === 'aggregate_only') { color = 'purple'; label = 'Aggregate Only'; }
                            else if (mode === 'full_row_diff') { color = 'indigo'; label = 'Full Row Diff'; }
                            else if (mode === 'schema_only') { color = 'orange'; label = 'Schema Only'; }

                            return (
                              <span className={`inline-flex items-center px-1 py-0.5 rounded text-[8px] font-bold ${VALIDATION_MODE_CHIP[color]} shrink-0 select-none`}>
                                {label}
                              </span>
                            );
                          })()}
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
                            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                              <div 
                                className="bg-blue-500 h-1.5 rounded-full transition-all duration-500 ease-out" 
                                style={{ width: `${job.progress_percent ?? 0}%` }}
                              />
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            {job.results?.length || 0} checks
                          </span>
                          {job.results && job.results.length > 0 && (() => {
                            const groups = [
                              { label: 'Schema',    test: (n: string) => n.startsWith('schema_') },
                              { label: 'Row Count', test: (n: string) => n === 'row_count' },
                              { label: 'Row Recon', test: (n: string) => n.startsWith('missing_in_target_') || n.startsWith('orphan_in_target_') || n.startsWith('value_mismatch_') },
                              { label: 'Key',       test: (n: string) => /_key_/.test(n) },
                              { label: 'Agg',       test: (n: string) => n.startsWith('agg_') },
                              { label: 'Quality',   test: (n: string) => /_col_/.test(n) },
                            ];
                            return groups.map(g => {
                              const matching = (job.results as any[]).filter(r => g.test(r.metric_name));
                              if (matching.length === 0) return null;
                              const hasAnomaly = matching.some(r => r.is_anomaly);
                              return (
                                <span key={g.label} className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                  hasAnomaly
                                    ? 'bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50'
                                    : 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50'
                                }`}>
                                  {hasAnomaly ? '✗' : '✓'} {g.label}
                                </span>
                              );
                            });
                          })()}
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
                            aria-label="Delete validation run"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                        {!isViewer && !isRunning && job.status !== 'passed' && (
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
                        {!isViewer && job.status === 'failed' && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleCreateIncident(job); }}
                            disabled={creatingIncidentId === job.id}
                            className="h-6 w-6 flex items-center justify-center rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-amber-50 dark:hover:bg-amber-950/20 hover:text-amber-600 hover:border-amber-200 transition-all shadow-sm"
                            title="Create incident from this run"
                            aria-label={`Create incident from run #${job.id}`}
                          >
                            <ShieldAlert size={11} className={creatingIncidentId === job.id ? 'animate-pulse' : ''} />
                          </button>
                        )}
                        <span className={`text-[10px] font-bold uppercase tracking-wide ${statusColor.label}`}>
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
          {true && (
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
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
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

      ) : viewMode === 'timeline' ? (
        renderTimelineView()
      ) : (
        /* ── Table View ── */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto min-h-[350px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider select-none bg-slate-50/80 dark:bg-slate-950/80">
                  {isAdmin && (
                    <th className="px-5 py-4 w-12 text-center whitespace-nowrap select-none">
                      <input
                        type="checkbox"
                        checked={pagedJobs.length > 0 && pagedJobs.every(j => selectedIds.includes(j.id))}
                        onChange={handleToggleSelectAll}
                        className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
                        aria-label="Select all runs on this page"
                      />
                    </th>
                  )}
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('id')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Run #</span>
                      {sortField === 'id' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('pipeline')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Pipeline</span>
                      {sortField === 'pipeline' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('privacy')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Privacy</span>
                      {sortField === 'privacy' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('validation_mode')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Comparison Type</span>
                      {sortField === 'validation_mode' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Status</span>
                      {sortField === 'status' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('results')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Assertions</span>
                      {sortField === 'results' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('drift')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Drift Assertions</span>
                      {sortField === 'drift' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('started_at')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Started At</span>
                      {sortField === 'started_at' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('completed_at')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Completed At</span>
                      {sortField === 'completed_at' ? (
                        sortDirection === 'asc' ? <ArrowUp size={11} className="text-blue-600 shrink-0" /> : <ArrowDown size={11} className="text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-4 text-right text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-xs whitespace-nowrap">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {pagedJobs.length === 0 && !loading && (
                  <tr>
                    <td colSpan={isAdmin ? 11 : 10}>
                      <div className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="h-16 w-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
                          <CheckCircle size={32} className="text-slate-300 dark:text-slate-600" />
                        </div>
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">No validation runs yet</h3>
                        <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs">
                          {searchTerm || filterStatus !== 'all' || filterPrivacy !== 'all' || filterValidationMode !== 'all' ? 'No runs match your current filters.' : 'Run a pipeline validation to see results here.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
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
                            className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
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
                      <td className="px-5 py-3.5 whitespace-nowrap select-none" onClick={(e) => e.stopPropagation()}>
                        {pipelineById.get(job.pipeline_id)?.is_private ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 border border-amber-200 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50">
                            <Lock size={10} /> Private
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 border border-blue-200 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50">
                            <Globe size={10} /> Public
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap select-none" onClick={(e) => e.stopPropagation()}>
                        {(() => {
                          const pipe = pipelineById.get(job.pipeline_id);
                          const mode = (pipe?.format_config as any)?.validation_mode || 'full';
                          let color = 'slate';
                          let label = 'Full Validation';
                          if (mode === 'row_count_only') { color = 'cyan'; label = 'Row Count Only'; }
                          else if (mode === 'aggregate_only') { color = 'purple'; label = 'Aggregate Only'; }
                          else if (mode === 'full_row_diff') { color = 'indigo'; label = 'Full Row Diff'; }
                          else if (mode === 'schema_only') { color = 'orange'; label = 'Schema Only'; }

                          return (
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${VALIDATION_MODE_CHIP[color]}`}>
                              {label}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {(() => {
                          const hasAnomalies = job.status === 'mismatch' || (job.status === 'failed' && anomalyCount > 0);
                          const isInterrupted = job.status === 'failed' && !!job.ai_root_cause_analysis?.includes('interrupted');
                          if (isRunning) {
                            return (
                              <div className="flex flex-col gap-1.5 min-w-[130px] max-w-[180px]">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50 animate-pulse w-fit">
                                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                                  Running
                                </span>
                                <div className="space-y-0.5">
                                  <div className="flex justify-between text-[9px] text-slate-400 dark:text-slate-400">
                                    <span className="truncate max-w-[100px]">{job.current_step || 'Processing...'}</span>
                                    <span>{job.progress_percent ?? 0}%</span>
                                  </div>
                                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1 overflow-hidden">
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
                              {isPassed ? 'Passed' : hasAnomalies ? 'Mismatch' : 'Error'}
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
                          {!isViewer && !isRunning && job.status !== 'passed' && (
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
                          {!isViewer && job.status === 'failed' && (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleCreateIncident(job); }}
                              disabled={creatingIncidentId === job.id}
                              className="h-7 w-7 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:bg-amber-50 dark:hover:bg-amber-950/20 hover:text-amber-600 dark:hover:text-amber-400 hover:border-amber-200 dark:hover:border-amber-800 transition-all shadow-sm"
                              title="Create incident from this run"
                              aria-label={`Create incident from run #${job.id}`}
                            >
                              <ShieldAlert size={12} className={creatingIncidentId === job.id ? 'animate-pulse' : ''} />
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
          {true && (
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
                    className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold focus:outline-none appearance-none cursor-pointer text-slate-700 dark:text-slate-300"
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

      {/* ── Rerun Confirm Modal ── */}
      <ConfirmModal
        isOpen={rerunConfirmOpen}
        title="Rerun this validation?"
        message="This will re-run the pipeline with the same configuration."
        confirmText="Rerun"
        cancelText="Cancel"
        variant="warning"
        onConfirm={() => {
          setRerunConfirmOpen(false);
          if (pendingRerunJob) {
            executeRerun(pendingRerunJob);
            setPendingRerunJob(null);
          }
        }}
        onCancel={() => {
          setRerunConfirmOpen(false);
          setPendingRerunJob(null);
        }}
      />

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

      {/* ── Row Diff Modal (DEQ-104) ── */}
      <TabularDataDiffModal
        isOpen={diffModalJobId !== null}
        onClose={() => setDiffModalJobId(null)}
        jobId={diffModalJobId}
        pipelineName={diffModalPipeline}
      />

      {/* ── 4. AI Diagnostics slide-out drawer ── */}
      <AIDiagnosticsDrawer
        job={selectedJob}
        pipelineName={selectedPipelineName}
        onClose={() => setSelectedJob(null)}
        onRerun={handleRerun}
        liveLog={selectedJob ? (jobLogs[selectedJob.id] || []) : []}
      />
    </div>
  );
};
