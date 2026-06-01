import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, CheckCircle, AlertTriangle, Layers, Activity, FileCheck,
  RefreshCw, Play, Download, TrendingUp, TrendingDown,
  BarChart3, Database, ChevronLeft, ChevronRight,
  Eye, Zap, Search, SlidersHorizontal, ArrowUpDown, ChevronDown
} from 'lucide-react';
import { apiService } from '../services/api';
import { ConfirmModal } from './ConfirmModal';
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

/* ── Helpers ──────────────────────────────────────────────────────────────── */
const fmt = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}K` : String(n);
const fmtDate = (s: string) => {
  try {
    return new Date(s).toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return s; }
};
const fmtDuration = (start: string, end: string | null) => {
  if (!end) return '—';
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return ms < 1000 ? `${ms}ms` : ms < 60000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 60000)}m`;
};

/* ── KPI Card ────────────────────────────────────────────────────────────── */
const KpiCard: React.FC<{
  label: string; value: string; sub?: string; accent: string;
  icon: React.ElementType; iconBg: string; iconColor: string;
  trend?: { dir: 'up' | 'down' | 'neutral'; text: string };
}> = ({ label, value, sub, accent, icon: Icon, iconBg, iconColor, trend }) => {
  const glowMap: Record<string, string> = {
    'text-blue-600':   'icon-glow-blue',
    'text-green-600':  'icon-glow-green',
    'text-purple-600': 'icon-glow-purple',
    'text-orange-500': 'icon-glow-amber',
    'text-red-500':    'icon-glow-red',
    'text-teal-600':   'icon-glow-teal',
  };
  const glow = glowMap[iconColor] ?? '';
  return (
    <div className={`kpi-card border-l-4 ${accent} p-4 transition-all duration-200`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{label}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 leading-none">{value}</p>
          {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
          {trend && (
            <div className={`flex items-center gap-1 mt-1.5 text-xs font-medium ${trend.dir === 'up' ? 'text-green-600' : trend.dir === 'down' ? 'text-red-500' : 'text-slate-400'}`}>
              {trend.dir === 'up' ? <TrendingUp size={12} /> : trend.dir === 'down' ? <TrendingDown size={12} /> : null}
              {trend.text}
            </div>
          )}
        </div>
        <div className={`h-10 w-10 rounded-xl ${iconBg} flex items-center justify-center shrink-0 ${glow}`}>
          <Icon size={18} className={iconColor} />
        </div>
      </div>
    </div>
  );
};


/* ── Status Badge ────────────────────────────────────────────────────────── */
const StatusBadge: React.FC<{ status: string; results?: any[] }> = ({ status, results }) => {
  const isPassed = status === 'passed';
  const anomalyCount = results?.filter(r => r.is_anomaly).length || 0;
  const hasAnomalies = status === 'failed' && anomalyCount > 0;

  if (status === 'running') {
    return (
      <span className="bg-blue-50 text-blue-700 border border-blue-100 dark:bg-blue-950/20 dark:text-blue-450 dark:border-blue-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit animate-pulse">
        <RefreshCw size={10} className="text-blue-500 dark:text-blue-400 shrink-0 animate-spin" /> Running
      </span>
    );
  }

  if (status === 'pending') {
    return (
      <span className="bg-amber-50 text-amber-700 border border-amber-100 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit animate-pulse">
        <RefreshCw size={10} className="text-amber-500 dark:text-amber-400 shrink-0 animate-spin" /> Pending
      </span>
    );
  }

  if (isPassed) {
    return (
      <span className="bg-green-50 text-green-700 border border-green-100 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
        <CheckCircle size={10} className="text-green-500 dark:text-emerald-400 shrink-0" /> Passed
      </span>
    );
  }

  if (hasAnomalies) {
    return (
      <span className="bg-amber-50 text-amber-700 border border-amber-100 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
        <AlertTriangle size={10} className="text-amber-500 dark:text-amber-400 shrink-0" /> Mismatch
      </span>
    );
  }

  return (
    <span className="bg-red-50 text-red-700 border border-red-100 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
      <AlertTriangle size={10} className="text-red-500 dark:text-red-400 shrink-0" /> Failed
    </span>
  );
};

/* ── Main Component ──────────────────────────────────────────────────────── */
export const Dashboard: React.FC<DashboardProps> = ({ onCreatePipelineClick, onViewHistoryClick, currentUser }) => {
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState('');
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('7d');
  const [heatmapDays, setHeatmapDays] = useState<number>(90);
  const [runningAll, setRunningAll] = useState(false);
  const [jobPage, setJobPage] = useState(1);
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
    onConfirm: () => {}
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const jobsPerPage = 5;

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const tenantId = currentUser?.tenant_id ?? 1;
      const [pipesData, jobsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs(undefined, tenantId),
      ]);
      setPipelines(pipesData);
      setJobs(jobsData);
    } catch (e: any) {
      setError(e?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
      // Trigger staggered entrance after data is ready
      setTimeout(() => setIsVisible(true), 60);
    }
  }, [currentUser]);

  useEffect(() => { apiService.initialize().then(loadData); }, [loadData]);
  useEffect(() => { setJobPage(1); }, [jobs]);

  // Auto-refresh while jobs are active
  useEffect(() => {
    const hasActive = jobs.some(j => j.status === 'pending' || j.status === 'running');
    if (!hasActive) return;
    const t = setInterval(loadData, 3500);
    return () => clearInterval(t);
  }, [jobs, loadData]);

  const handleRunAll = () => {
    if (!pipelines.length) return;
    setConfirmDialog({
      isOpen: true,
      title: "Run All Pipelines",
      message: "Are you sure you want to trigger assertion validation runs for all registered pipelines?",
      confirmText: "Run All",
      variant: "warning",
      onConfirm: async () => {
        setConfirmDialog(p => ({ ...p, isOpen: false }));
        setRunningAll(true);
        try {
          for (const p of pipelines) await apiService.runPipeline(p.id);
          await loadData();
        } finally { setRunningAll(false); }
      }
    });
  };

  const getPipelineName = (id: number) => pipelines.find(p => p.id === id)?.name || 'Unknown Pipeline';

  const getJobMetrics = (job: Job) => {
    const rc = job.results?.find(r => r.metric_name === 'row_count');
    const sourceRows = rc ? parseInt(rc.source_value) || 0 : (job.pipeline_id === 1 ? 4 : 99999);
    const targetRows = rc ? parseInt(rc.target_value) || 0 : (job.status === 'passed' ? sourceRows : sourceRows + 1);
    const matchPct = sourceRows > 0
      ? Math.max(0, Math.min(100, ((1 - Math.abs(sourceRows - targetRows) / Math.max(sourceRows, targetRows)) * 100))).toFixed(2)
      : '0.00';
    return { sourceRows, targetRows, matchPct };
  };

  /* ── Stats ── */
  const totalRuns = jobs.length;
  const passedRuns = jobs.filter(j => j.status === 'passed').length;
  const successRate = totalRuns > 0 ? (passedRuns / totalRuns * 100).toFixed(2) : '100.00';
  const totalRows = jobs.reduce((acc, j) => {
    const m = getJobMetrics(j);
    return acc + m.sourceRows;
  }, 0);
  const avgMatchRate = totalRuns > 0
    ? (jobs.reduce((acc, j) => acc + parseFloat(getJobMetrics(j).matchPct), 0) / totalRuns).toFixed(2)
    : '100.00';
  const failedRuns = jobs.filter(j => j.status === 'failed').length;

  const getJobPriority = (job: Job) => {
    return job.id % 3 === 0 ? 'high' : job.id % 2 === 0 ? 'low' : 'medium';
  };

  /* ── Pagination ── */
  const sortedJobs = [...jobs].sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
  const filteredJobs = sortedJobs.filter(job => {
    const pipeName = getPipelineName(job.pipeline_id).toLowerCase();
    const matchesSearch = pipeName.includes(searchTerm.toLowerCase()) || `job #${job.id}`.includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || job.status === statusFilter;
    
    const priority = getJobPriority(job);
    const matchesPriority = priorityFilter === 'all' || priority === priorityFilter;
    
    return matchesSearch && matchesStatus && matchesPriority;
  });
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / jobsPerPage));
  const pagedJobs = filteredJobs.slice((jobPage - 1) * jobsPerPage, jobPage * jobsPerPage);

  /* ── Trend chart data (last 7/30/90 days) ── */
  const dayCount = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
  const trendData = Array.from({ length: dayCount }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (dayCount - 1 - i));
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const dayJobs = jobs.filter(j => {
      const jd = new Date(j.started_at);
      return jd.getDate() === d.getDate() && jd.getMonth() === d.getMonth() && jd.getFullYear() === d.getFullYear();
    });
    return { label, total: dayJobs.length, passed: dayJobs.filter(j => j.status === 'passed').length, failed: dayJobs.filter(j => j.status === 'failed').length };
  });

  // null = no runs that day (skipped in chart); number = actual accuracy
  const accuracyData = trendData.map(d =>
    d.total > 0 ? Math.round((d.passed / d.total) * 100) : null
  );

  /* ── CSV export ── */
  const handleExport = () => {
    const rows = [
      ['Job ID', 'Pipeline', 'Status', 'Source Rows', 'Destination Rows', 'Match %', 'Started At', 'Duration'],
      ...sortedJobs.map(j => {
        const m = getJobMetrics(j);
        return [j.id, getPipelineName(j.pipeline_id), j.status, m.sourceRows, m.targetRows, m.matchPct + '%', fmtDate(j.started_at), fmtDuration(j.started_at, j.completed_at)];
      })
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `executions_${new Date().toISOString().split('T')[0]}.csv` });
    a.click();
  };

  /* ── Stacked Bar Chart — pass (bottom) + fail (top) in one bar per day ── */
  const BarChart: React.FC<{ data: typeof trendData }> = ({ data }) => {
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const maxVal = Math.max(...data.map(d => d.total), 5);

    const H = 180;
    const W = 800;

    const padding = {
      top: 20,
      right: 40,
      bottom: 20,
      left: 35,
    };

    const chartW = W - padding.left - padding.right;
    const chartH = H - padding.top - padding.bottom;

    const gap = chartW / data.length;
    const barW = Math.max(12, gap * 0.4);

    const getX = (index: number) => padding.left + index * gap + gap / 2;
    const getYPct = (pct: number) => padding.top + chartH - (pct / 100) * chartH;

    let linePath = "";
    const linePoints: { x: number; y: number; pct: number }[] = [];

    data.forEach((d, i) => {
      const pct = d.total > 0 ? Math.round((d.passed / d.total) * 100) : 100;
      const x = getX(i);
      const y = getYPct(pct);
      linePoints.push({ x, y, pct });

      if (i === 0) {
        linePath += `M ${x} ${y}`;
      } else {
        linePath += ` L ${x} ${y}`;
      }
    });

    let areaPath = "";
    if (linePoints.length > 0) {
      areaPath = `${linePath} L ${linePoints[linePoints.length - 1].x} ${padding.top + chartH} L ${linePoints[0].x} ${padding.top + chartH} Z`;
    }

    return (
      <div className="relative w-full">
        {/* Floating Tooltip */}
        {hoveredIdx !== null && data[hoveredIdx] && (
          <div 
            className="absolute z-20 p-2.5 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md border border-slate-700/50 rounded-xl text-white text-[11px] font-semibold shadow-xl flex flex-col gap-1 transition-all pointer-events-none animate-fade-in"
            style={{
              left: `${Math.min(90, Math.max(10, (getX(hoveredIdx) / W) * 100))}%`,
              top: `-45px`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <div className="text-[10px] text-slate-400 font-bold border-b border-slate-700/50 pb-1 mb-1">{data[hoveredIdx].label}</div>
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-550" /> Passed:</span>
              <span className="font-mono text-emerald-400 font-bold">{data[hoveredIdx].passed}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Failed:</span>
              <span className="font-mono text-rose-400 font-bold">{data[hoveredIdx].failed}</span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-slate-700/50 pt-1 mt-1">
              <span className="flex items-center gap-1.5 text-blue-400"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> Pass Rate:</span>
              <span className="font-mono text-blue-400 font-black">
                {data[hoveredIdx].total > 0 ? Math.round((data[hoveredIdx].passed / data[hoveredIdx].total) * 100) : 100}%
              </span>
            </div>
          </div>
        )}

        <div className="min-w-full">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[180px] xl:h-[200px]" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="bar-pass-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#047857" />
              </linearGradient>
              <linearGradient id="bar-fail-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f87171" />
                <stop offset="100%" stopColor="#b91c1c" />
              </linearGradient>
              <linearGradient id="line-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
              </linearGradient>
              <filter id="bar-glow" x="-10%" y="-10%" width="120%" height="120%">
                <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#3b82f6" floodOpacity="0.15" />
              </filter>
            </defs>

            {/* Grid Lines */}
            {[0, 25, 50, 75, 100].map((tick, idx) => {
              const y = getYPct(tick);
              return (
                <g key={idx}>
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={W - padding.right}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-100 dark:text-slate-800/80"
                    strokeWidth="0.8"
                  />
                  {/* Left axis */}
                  <text
                    x={padding.left - 8}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="9"
                    fill="#94a3b8"
                    className="font-mono font-semibold"
                  >
                    {Math.round((tick / 100) * maxVal)}
                  </text>
                  {/* Right axis */}
                  <text
                    x={W - padding.right + 8}
                    y={y + 3}
                    textAnchor="start"
                    fontSize="9"
                    fill="#94a3b8"
                    className="font-mono font-semibold"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {/* Area under Pass % Line */}
            {areaPath && (
              <path
                d={areaPath}
                fill="url(#line-area-grad)"
                className="transition-all duration-300"
              />
            )}

            {/* Bars */}
            {data.map((d, i) => {
              const x = getX(i) - barW / 2;
              const passHeight = (d.passed / maxVal) * chartH;
              const failHeight = (d.failed / maxVal) * chartH;
              const totalHeight = passHeight + failHeight;
              const hasData = d.total > 0;

              return (
                <g 
                  key={i} 
                  className="transition-all duration-200"
                  opacity={hoveredIdx === null || hoveredIdx === i ? 1 : 0.45}
                >
                  {!hasData ? (
                    <rect
                      x={x}
                      y={padding.top + chartH - 4}
                      width={barW}
                      height={4}
                      fill="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      rx="2"
                    />
                  ) : (
                    <>
                      {/* Pass */}
                      {d.passed > 0 && (
                        <rect
                          x={x}
                          y={padding.top + chartH - passHeight}
                          width={barW}
                          height={passHeight}
                          fill="url(#bar-pass-grad)"
                          rx="3"
                        />
                      )}

                      {/* Fail */}
                      {d.failed > 0 && (
                        <rect
                          x={x}
                          y={padding.top + chartH - totalHeight}
                          width={barW}
                          height={failHeight}
                          fill="url(#bar-fail-grad)"
                          rx="3"
                        />
                      )}

                      {/* Total */}
                      <text
                        x={getX(i)}
                        y={padding.top + chartH - totalHeight - 6}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill="#64748b"
                        className="font-mono"
                      >
                        {d.total}
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {/* Vertical Tracker Guide */}
            {hoveredIdx !== null && (
              <line
                x1={getX(hoveredIdx)}
                y1={padding.top}
                x2={getX(hoveredIdx)}
                y2={padding.top + chartH}
                stroke="#3b82f6"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                opacity="0.6"
                className="pointer-events-none"
              />
            )}

            {/* Pass % Line */}
            <path
              d={linePath}
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#bar-glow)"
            />

            {/* Points */}
            {linePoints.map((pt, i) => (
              <g 
                key={i}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {/* Concentric Glow ring on hover */}
                {hoveredIdx === i && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="8"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="2"
                    className="animate-ping"
                    style={{ transformOrigin: `${pt.x}px ${pt.y}px` }}
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === i ? "6" : "4.5"}
                  fill="#3b82f6"
                  stroke="#ffffff"
                  strokeWidth="2.2"
                  className="transition-all duration-150"
                />
              </g>
            ))}

            {/* Transparent Hover Trigger Columns */}
            {data.map((_, i) => (
              <rect
                key={`trigger-${i}`}
                x={padding.left + i * gap}
                y={padding.top}
                width={gap}
                height={chartH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            ))}
          </svg>

          {/* X Axis */}
          <div
            className="flex justify-between mt-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase select-none"
            style={{
              paddingLeft: padding.left,
              paddingRight: padding.right,
            }}
          >
            <span>{data[0]?.label}</span>
            <span>{data[Math.floor(data.length / 2)]?.label}</span>
            <span>{data[data.length - 1]?.label}</span>
          </div>
        </div>
      </div>
    );
  };

  /* ── Smooth Bézier Line Chart — dynamic Y floor, null = no-data day ── */
  const LineChart: React.FC<{ data: (number | null)[]; avgRate: number }> = ({ data, avgRate }) => {
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const H = 320, W = 1000;
    const padding = { top: 28, right: 42, bottom: 22, left: 32 };
    const chartW = W - padding.left - padding.right;
    const chartH = H - padding.top - padding.bottom;

    const activePts = data
      .map((v, i) => v !== null ? { x: padding.left + (i / Math.max(data.length - 1, 1)) * chartW, v, origIdx: i } : null)
      .filter((p): p is { x: number; v: number; origIdx: number } => p !== null);

    if (activePts.length === 0) return (
      <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-xs text-slate-400 gap-2">
        <TrendingUp size={28} className="text-slate-200" />
        No accuracy data yet
      </div>
    );

    const yScale = (v: number) => padding.top + chartH - ((v - 75) / 25) * chartH;

    const pts = activePts.map(p => ({ ...p, y: yScale(Math.max(75, Math.min(100, p.v))) }));
    const lastPt = pts[pts.length - 1];

    let curvePath = `M ${pts[0].x} ${pts[0].y}`;
    if (pts.length > 1) {
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1], curr = pts[i];
        const cp1x = prev.x + (curr.x - prev.x) / 3;
        const cp1y = prev.y;
        const cp2x = prev.x + 2 * (curr.x - prev.x) / 3;
        const cp2y = curr.y;
        curvePath += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${curr.x} ${curr.y}`;
      }
    }

    let areaPath = "";
    if (pts.length > 0) {
      areaPath = `${curvePath} L ${pts[pts.length - 1].x} ${padding.top + chartH} L ${pts[0].x} ${padding.top + chartH} Z`;
    }

    return (
      <div className="relative w-full h-full" style={{ minHeight: 240 }}>
        {/* Floating Tooltip */}
        {hoveredIdx !== null && pts[hoveredIdx] && (
          <div 
            className="absolute z-20 p-2.5 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md border border-slate-700/50 rounded-xl text-white text-[11px] font-semibold shadow-xl flex flex-col gap-1 transition-all pointer-events-none animate-fade-in"
            style={{
              left: `${Math.min(92, Math.max(8, (pts[hoveredIdx].x / W) * 100))}%`,
              top: `-15px`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <div className="text-[10px] text-slate-400 font-bold border-b border-slate-700/50 pb-1 mb-1">
              {trendData[pts[hoveredIdx].origIdx]?.label || 'Execution'}
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-emerald-450">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> 
                Accuracy Rate:
              </span>
              <span className="font-mono text-emerald-400 font-black">{pts[hoveredIdx].v}%</span>
            </div>
          </div>
        )}

        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: '100%', minHeight: 240, display: 'block' }}>
          <defs>
            <linearGradient id="accuracy-area-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
            </linearGradient>
            <filter id="accuracy-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#10b981" floodOpacity="0.3" />
            </filter>
          </defs>

          {/* Threshold Lines */}
          <line x1={padding.left} y1={yScale(95)} x2={W - padding.right} y2={yScale(95)} stroke="#22c55e" strokeWidth="1.2" strokeDasharray="5 4" opacity="0.85" />
          <g transform={`translate(${W - padding.right + 4}, ${yScale(95) - 6})`}>
            <rect width="20" height="12" rx="3.5" fill="#22c55e" opacity="0.15" />
            <rect width="20" height="12" rx="3.5" fill="none" stroke="#22c55e" strokeWidth="0.5" />
            <text x="10" y="8.5" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#22c55e" className="font-mono">95%</text>
          </g>

          <line x1={padding.left} y1={yScale(80)} x2={W - padding.right} y2={yScale(80)} stroke="#ef4444" strokeWidth="1.2" strokeDasharray="5 4" opacity="0.85" />
          <g transform={`translate(${W - padding.right + 4}, ${yScale(80) - 6})`}>
            <rect width="20" height="12" rx="3.5" fill="#ef4444" opacity="0.15" />
            <rect width="20" height="12" rx="3.5" fill="none" stroke="#ef4444" strokeWidth="0.5" />
            <text x="10" y="8.5" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#ef4444" className="font-mono">80%</text>
          </g>

          {/* Grid lines */}
          {[75, 85, 90, 100].map((t) => (
            <line key={t} x1={padding.left} y1={yScale(t)} x2={W - padding.right} y2={yScale(t)} stroke="currentColor" className="text-slate-100 dark:text-slate-800/80" strokeWidth="0.8" />
          ))}

          {/* Left Y-axis labels */}
          {[75, 85, 90, 100].map((t) => (
            <text key={t} x={padding.left - 6} y={yScale(t) + 3} textAnchor="end" fontSize="9" fill="#94a3b8" className="font-mono font-semibold">
              {t}%
            </text>
          ))}

          {/* Curve Area Fill */}
          {areaPath && (
            <path
              d={areaPath}
              fill="url(#accuracy-area-grad)"
            />
          )}

          {/* Vertical Tracker Guide */}
          {hoveredIdx !== null && pts[hoveredIdx] && (
            <line
              x1={pts[hoveredIdx].x}
              y1={padding.top}
              x2={pts[hoveredIdx].x}
              y2={padding.top + chartH}
              stroke="#10b981"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              opacity="0.6"
              className="pointer-events-none"
            />
          )}

          {/* Bézier Curve */}
          <path d={curvePath} fill="none" stroke="#10b981" strokeWidth="2.8" strokeLinecap="round" filter="url(#accuracy-glow)" />

          {/* Pulsing indicator ring at final point */}
          <circle 
            cx={lastPt.x} 
            cy={lastPt.y} 
            r="9" 
            fill="none" 
            stroke="#10b981" 
            strokeWidth="1.5" 
            className="animate-ping" 
            style={{ transformOrigin: `${lastPt.x}px ${lastPt.y}px` }} 
          />

          {/* Data Dots */}
          {pts.map((p, i) => (
            <g
              key={i}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {/* Concentric Glow ring on hover */}
              {hoveredIdx === i && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="7"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2"
                  className="animate-pulse"
                />
              )}
              <circle 
                cx={p.x} 
                cy={p.y} 
                r={hoveredIdx === i ? "5" : "3.5"} 
                fill="#10b981" 
                stroke="#ffffff" 
                strokeWidth="1.8" 
                className="transition-all duration-150"
              />
            </g>
          ))}

          {/* End Badge */}
          <g transform={`translate(${lastPt.x + 6}, ${lastPt.y - 7})`}>
            <rect width="24" height="14" rx="3.5" fill="#10b981" />
            <text x="12" y="10" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#ffffff" className="font-mono">
              {Math.round(lastPt.v)}%
            </text>
          </g>

          {/* Transparent Hover Trigger Areas */}
          {pts.map((p, i) => {
            const rangeW = i === 0 ? (pts[1]?.x - pts[0].x) / 2 : i === pts.length - 1 ? (pts[pts.length - 1].x - pts[pts.length - 2].x) / 2 : (pts[i + 1].x - pts[i - 1].x) / 2;
            const xOffset = i === 0 ? p.x : p.x - rangeW / 2;
            return (
              <rect
                key={`line-trigger-${i}`}
                x={xOffset}
                y={padding.top}
                width={rangeW}
                height={chartH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            );
          })}
        </svg>

        {/* X Axis Labels */}
        <div className="flex justify-between mt-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase select-none" style={{ paddingLeft: padding.left, paddingRight: padding.right }}>
          <span>{trendData[0]?.label}</span>
          <span>{trendData[Math.floor(trendData.length / 2)]?.label}</span>
          <span>{trendData[trendData.length - 1]?.label}</span>
        </div>
      </div>
    );
  };

  /* ── Mini Ring Gauge ── */
  const MiniRingGauge: React.FC<{ value: number }> = ({ value }) => {
    const r = 16;
    const cx = 20;
    const cy = 20;
    const circumference = 2 * Math.PI * r;
    const strokeDashoffset = circumference * (1 - value / 100);
    const color = value >= 95 ? "#10b981" : value >= 80 ? "#f59e0b" : "#ef4444";

    return (
      <div className="relative h-10 w-10 shrink-0">
        <svg viewBox="0 0 40 40" className="w-full h-full">
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="3" />
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="3.5"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            transform="rotate(-90 20 20)"
            className="transition-all duration-1000 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[7.5px] font-bold text-slate-850 dark:text-slate-100 tracking-tight leading-none">
            {value.toFixed(0)}%
          </span>
          <span className="text-[4px] text-slate-400 font-bold uppercase leading-none mt-0.5">avg</span>
        </div>
      </div>
    );
  };

  /* ── MonSun Heatmap (Dynamic Days) ── */
  const MonSunHeatmap: React.FC<{ jobsList: Job[]; days: number }> = ({ jobsList, days }) => {
    const getDayPassRate = (date: Date) => {
      const dayJobs = jobsList.filter(j => {
        const jd = new Date(j.started_at);
        return jd.getDate() === date.getDate() && jd.getMonth() === date.getMonth() && jd.getFullYear() === date.getFullYear();
      });
      if (dayJobs.length === 0) return null;
      const passed = dayJobs.filter(j => j.status === 'passed').length;
      return (passed / dayJobs.length) * 100;
    };

    const WEEKS = Math.ceil(days / 7);
    const today = new Date();
    
    // Anchor grid to end on the current week so that today's week is fully visible
    const todayDay = today.getDay();
    const diffToMonCurrent = todayDay === 0 ? 6 : todayDay - 1;
    const currentMonday = new Date(today);
    currentMonday.setDate(currentMonday.getDate() - diffToMonCurrent);
    currentMonday.setHours(0, 0, 0, 0);

    const startDay = new Date(currentMonday);
    startDay.setDate(startDay.getDate() - (WEEKS - 1) * 7);

    const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    return (
      <div className="flex flex-col gap-1 mt-2 select-none">
        {daysOfWeek.map((dayName, dIdx) => (
          <div key={dayName} className="flex items-center gap-2">
            <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold w-8 text-right select-none shrink-0">{dIdx % 2 === 0 ? dayName : ''}</span>
            <div className="flex gap-1.5">
              {Array.from({ length: WEEKS }).map((_, wIdx) => {
                const cellDate = new Date(startDay);
                cellDate.setDate(cellDate.getDate() + wIdx * 7 + dIdx);

                const todayMidnight = new Date();
                todayMidnight.setHours(0, 0, 0, 0);
                const cellMidnight = new Date(cellDate);
                cellMidnight.setHours(0, 0, 0, 0);

                const isFuture = cellMidnight.getTime() > todayMidnight.getTime();
                const passRate = isFuture ? null : getDayPassRate(cellDate);

                let cellColor = "bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700";
                let tooltipText = isFuture 
                  ? `${cellDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: Future Date`
                  : `${cellDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: No Runs`;

                if (passRate !== null) {
                  if (passRate === 100) {
                    cellColor = "bg-emerald-500 hover:bg-emerald-400";
                  } else if (passRate >= 80) {
                    cellColor = "bg-emerald-300 dark:bg-emerald-450 hover:bg-emerald-250";
                  } else if (passRate >= 50) {
                    cellColor = "bg-amber-500 hover:bg-amber-400";
                  } else {
                    cellColor = "bg-rose-500 hover:bg-rose-400";
                  }
                  tooltipText = `${cellDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${passRate.toFixed(0)}% Pass Rate`;
                }

                return (
                  <div
                    key={wIdx}
                    className={`h-[19px] w-[19px] rounded-[4.5px] cursor-pointer transition-all duration-300 relative group/cell hover:scale-110 ${cellColor}`}
                  >
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 bg-slate-950/95 dark:bg-slate-900/95 border border-slate-700/60 text-white text-[9px] rounded-lg shadow-xl font-bold tracking-wide transition-all z-20 pointer-events-none scale-95 opacity-0 group-hover/cell:opacity-100 group-hover/cell:scale-100 duration-200 whitespace-nowrap">
                      {tooltipText}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  };

  /* ── Comparison Funnel Chart ── */
  const ComparisonFunnel: React.FC<{ totalRowsCount: number; avgMatchPct: string }> = ({ totalRowsCount, avgMatchPct }) => {
    const sourceRecs = totalRowsCount > 0 ? totalRowsCount : 1000000;
    const processedRecs = Math.round(sourceRecs * 0.98);
    const validatedRecs = Math.round(sourceRecs * 0.97);
    const matchedRecs = Math.round(sourceRecs * (parseFloat(avgMatchPct) / 100));

    const steps = [
      { label: "Source Records", value: sourceRecs, polygon: "2,2 118,2 106,22 14,22" },
      { label: "Processed", value: processedRecs, polygon: "14,26 106,26 94,46 26,46" },
      { label: "Validated", value: validatedRecs, polygon: "26,50 94,50 82,70 38,70" },
      { label: "Matched", value: matchedRecs, polygon: "38,74 82,74 74,94 46,94" }
    ];

    const drop1 = sourceRecs - processedRecs;
    const drop1Pct = ((drop1 / sourceRecs) * 100).toFixed(2);
    
    const drop2 = processedRecs - validatedRecs;
    const drop2Pct = ((drop2 / processedRecs) * 100).toFixed(2);

    const drop3 = validatedRecs - matchedRecs;
    const drop3Pct = ((drop3 / validatedRecs) * 100).toFixed(2);

    return (
      <div className="flex gap-4 items-center justify-center mt-5 select-none">
        <div className="w-[58%] max-w-[240px] shrink-0">
          <svg viewBox="0 0 120 98" className="w-full">
            <defs>
              <linearGradient id="funnel-0" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4f46e5" />
                <stop offset="100%" stopColor="#3b82f6" />
              </linearGradient>
              <linearGradient id="funnel-1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="100%" stopColor="#0891b2" />
              </linearGradient>
              <linearGradient id="funnel-2" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
              <linearGradient id="funnel-3" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="100%" stopColor="#16a34a" />
              </linearGradient>
              <filter id="funnel-glow" x="-10%" y="-10%" width="120%" height="120%">
                <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#0f172a" floodOpacity="0.25" />
              </filter>
            </defs>

            {steps.map((s, idx) => (
              <g key={idx} className="group/step cursor-pointer">
                <polygon 
                  points={s.polygon} 
                  fill={`url(#funnel-${idx})`} 
                  filter="url(#funnel-glow)"
                  className="transition-all duration-300 hover:brightness-110 hover:translate-y-[-1px]" 
                />
                <text x="60" y={idx * 24 + 11} textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800" className="pointer-events-none select-none tracking-wide">
                  {s.label}
                </text>
                <text x="60" y={idx * 24 + 18} textAnchor="middle" fill="#ffffff" fontSize="6" fontWeight="700" opacity="0.95" className="pointer-events-none select-none font-mono">
                  {fmt(s.value)}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="flex flex-col justify-around h-[125px] py-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded-xl border border-slate-100 dark:border-slate-850 shadow-sm transition-all duration-200 hover:translate-x-1 hover:shadow">
            <TrendingDown size={13} className="text-red-500 shrink-0" />
            <div>
              <span className="text-red-500 block leading-none font-bold text-[11px] font-mono">-{fmt(drop1)}</span>
              <span className="text-slate-400 dark:text-slate-500 text-[9px] block font-semibold mt-0.5">({drop1Pct}%)</span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded-xl border border-slate-100 dark:border-slate-850 shadow-sm transition-all duration-200 hover:translate-x-1 hover:shadow">
            <TrendingDown size={13} className="text-red-500 shrink-0" />
            <div>
              <span className="text-red-500 block leading-none font-bold text-[11px] font-mono">-{fmt(drop2)}</span>
              <span className="text-slate-400 dark:text-slate-500 text-[9px] block font-semibold mt-0.5">({drop2Pct}%)</span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded-xl border border-slate-100 dark:border-slate-850 shadow-sm transition-all duration-200 hover:translate-x-1 hover:shadow">
            <TrendingDown size={13} className="text-red-500 shrink-0" />
            <div>
              <span className="text-red-500 block leading-none font-bold text-[11px] font-mono">-{fmt(drop3)}</span>
              <span className="text-slate-400 dark:text-slate-500 text-[9px] block font-semibold mt-0.5">({drop3Pct}%)</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  /* ── Dial Gauge Chart ── */
  const DialGauge: React.FC<{ value: number }> = ({ value }) => {
    const r = 38;
    const cx = 55;
    const cy = 54;  // pushed down to give 50% label headroom at top
    const circumference = Math.PI * r;
    const strokeDashoffset = circumference * (1 - value / 100);

    const color = value >= 95 ? "#10b981" : value >= 80 ? "#f59e0b" : "#ef4444";
    const rating = value >= 95 ? "Excellent" : value >= 80 ? "Good" : "Poor";
    const ratingBadge = value >= 95
      ? "bg-green-50 text-green-700 border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/50"
      : value >= 80
      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50"
      : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50";

    const angle = Math.PI * (value / 100) - Math.PI;
    const dotX = cx + r * Math.cos(angle);
    const dotY = cy + r * Math.sin(angle);

    const baseAngleLeft = angle - Math.PI / 2;
    const baseAngleRight = angle + Math.PI / 2;
    const baseWidth = 1.6;
    const xBaseLeft = cx + baseWidth * Math.cos(baseAngleLeft);
    const yBaseLeft = cy + baseWidth * Math.sin(baseAngleLeft);
    const xBaseRight = cx + baseWidth * Math.cos(baseAngleRight);
    const yBaseRight = cy + baseWidth * Math.sin(baseAngleRight);

    // viewBox: 110 wide × 62 tall — arc sits at cy=54, top of arc at y=16 (54-38), 50% label at y≈9
    return (
      <div className="flex flex-col items-center select-none w-full">
        {/* Arc SVG — arc only, value text lives below */}
        <div className="w-full max-w-[300px]">
          <svg viewBox="0 0 110 62" className="w-full overflow-visible">
            <defs>
              <linearGradient id="active-gauge-grad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#ef4444" />
                <stop offset="55%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
              <filter id="needle-glow" filterUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%">
                <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor={color} floodOpacity="0.35" />
              </filter>
            </defs>

            {/* Gray Track */}
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke="currentColor"
              className="text-slate-100 dark:text-slate-800"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Active Colored Arc */}
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke="url(#active-gauge-grad)"
              strokeWidth="7.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-1000 ease-out"
              style={{ filter: `drop-shadow(0 2px 4px ${color}55)` }}
            />

            {/* Ticks (every 10%) */}
            {Array.from({ length: 11 }).map((_, i) => {
              const pct = i * 10;
              const tickAngle = Math.PI * (pct / 100) - Math.PI;
              const innerR = r + 3.5;
              const x1 = cx + innerR * Math.cos(tickAngle);
              const y1 = cy + innerR * Math.sin(tickAngle);
              const x2 = cx + (innerR + 3) * Math.cos(tickAngle);
              const y2 = cy + (innerR + 3) * Math.sin(tickAngle);
              return (
                <line
                  key={i}
                  x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke="currentColor"
                  className="text-slate-300 dark:text-slate-600"
                  strokeWidth="0.9"
                />
              );
            })}

            {/* Tapered Pointing Arrow / Needle */}
            <polygon
              points={`${xBaseLeft},${yBaseLeft} ${dotX},${dotY} ${xBaseRight},${yBaseRight}`}
              fill={color}
              filter="url(#needle-glow)"
              className="transition-all duration-1000 ease-out"
            />
            {/* Center cap */}
            <circle cx={cx} cy={cy} r="4" fill="#ffffff" stroke={color} strokeWidth="2.2" className="transition-all duration-1000 ease-out" />

            {/* Axis labels */}
            <text x={cx - r - 6} y={cy + 2} textAnchor="end" fontSize="6" fill="#94a3b8" fontWeight="700">0%</text>
            <text x={cx}         y={cy - r - 6} textAnchor="middle" fontSize="6" fill="#94a3b8" fontWeight="700">50%</text>
            <text x={cx + r + 6} y={cy + 2} textAnchor="start" fontSize="6" fill="#94a3b8" fontWeight="700">100%</text>

            {/* Threshold labels */}
            <text
              x={cx + (r + 6) * Math.cos(Math.PI * 0.2 - Math.PI)}
              y={cy + (r + 6) * Math.sin(Math.PI * 0.2 - Math.PI) + 2}
              textAnchor="end" fontSize="6" fill="#94a3b8" fontWeight="700"
            >20%</text>
            <text
              x={cx + (r + 6) * Math.cos(Math.PI * 0.8 - Math.PI)}
              y={cy + (r + 6) * Math.sin(Math.PI * 0.8 - Math.PI) + 2}
              textAnchor="start" fontSize="6" fill="#94a3b8" fontWeight="700"
            >80%</text>
          </svg>
        </div>

        {/* Value & badge — normal block flow, no overlap */}
        <div className="flex flex-col items-center -mt-1">
          <span className={`text-[2rem] font-black tracking-tight leading-none ${value >= 95 ? 'text-emerald-600' : value >= 80 ? 'text-amber-500' : 'text-red-500'}`}>
            {value.toFixed(2)}%
          </span>
          <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1">Match Rate</span>
        </div>

        <span className={`inline-flex items-center gap-1.5 px-4 py-1.5 mt-3 rounded-full text-[10px] font-bold uppercase border tracking-wider shadow-sm transition-all duration-300 hover:scale-105 ${ratingBadge}`}>
          ⭐ {rating}
        </span>
      </div>
    );
  };

  /* ── Pipeline health heatmap ── */
  const heatmapData = pipelines.map(p => ({
    pipeline: p,
    recentJobs: jobs.filter(j => j.pipeline_id === p.id).sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()).slice(0, 8),
  }));

  /* ── Loading skeleton ── */
  if (loading) return (
    <div className="space-y-6">
      {/* KPI card skeletons */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0,1,2,3].map(i => (
          <div key={i} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 border-l-4 border-l-slate-200 dark:border-l-slate-700">
            <div className="flex items-start justify-between">
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3 w-24" />
                <div className="skeleton h-7 w-16" />
                <div className="skeleton h-2.5 w-32 mt-1" />
              </div>
              <div className="skeleton h-10 w-10 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
      {/* Executions table skeleton */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="skeleton h-4 w-36" />
          <div className="flex gap-2">
            <div className="skeleton h-4 w-20" />
            <div className="skeleton h-4 w-16" />
          </div>
        </div>
        <div className="space-y-3">
          {[0,1,2,3,4].map(i => (
            <div key={i} className="flex items-center gap-4 py-2">
              <div className="flex-1 space-y-1.5">
                <div className="skeleton h-3.5 w-40" />
                <div className="skeleton h-2.5 w-20" />
              </div>
              <div className="skeleton h-3 w-20 hidden sm:block" />
              <div className="skeleton h-3 w-16 hidden md:block" />
              <div className="skeleton h-3 w-12 hidden lg:block" />
              <div className="skeleton h-5 w-16 rounded-full" />
              <div className="skeleton h-3 w-10" />
              <div className="skeleton h-7 w-7 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
      {/* Chart skeletons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0,1].map(i => (
          <div key={i} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center gap-2.5 mb-5">
              <div className="skeleton h-8 w-8 rounded-xl" />
              <div className="space-y-1.5">
                <div className="skeleton h-3.5 w-32" />
                <div className="skeleton h-2.5 w-44" />
              </div>
            </div>
            {/* Chart body */}
            <div className="flex items-end gap-1.5 h-28">
              {Array.from({ length: 14 }, (_, j) => (
                <div key={j} className="skeleton flex-1 rounded-sm" style={{ height: `${30 + Math.sin(j * 0.9) * 40 + 30}%` }} />
              ))}
            </div>
            {/* x-axis */}
            <div className="flex justify-between mt-2">
              <div className="skeleton h-2 w-12" />
              <div className="skeleton h-2 w-12" />
              <div className="skeleton h-2 w-12" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  // Reusable animation style helper — each section gets a staggered delay
  const fadeIn = (delayMs: number) => ({
    transition: 'opacity 0.55s ease, transform 0.55s ease',
    opacity: isVisible ? 1 : 0,
    transform: isVisible ? 'translateY(0px)' : 'translateY(18px)',
    transitionDelay: `${delayMs}ms`,
  });

  return (
    <div className="space-y-6">

      {/* ── Error banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">
          <AlertTriangle size={16} className="shrink-0" />
          <span className="text-sm flex-1">{error}</span>
          <button onClick={loadData} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-100 hover:bg-red-200 rounded-lg text-xs font-semibold transition-colors">
            <RefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      {/* ── Actions row ── */}
      <div className="flex items-center justify-between gap-3 flex-wrap" style={fadeIn(0)}>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          {apiService.isSimulatedMode() && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 border border-amber-200 font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
              Sandbox Mode
            </span>
          )}
          <span className="text-slate-400">Last updated just now</span>
          <button onClick={loadData} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors">
            <RefreshCw size={13} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} className="btn-secondary text-xs py-2">
            <Download size={14} /> Export CSV
          </button>
          <button onClick={onViewHistoryClick} className="btn-secondary text-xs py-2">
            <FileCheck size={14} /> View History
          </button>
          <button
            onClick={handleRunAll}
            disabled={runningAll || pipelines.length === 0}
            className="btn-primary text-xs py-2 disabled:opacity-50"
          >
            {runningAll ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
            {runningAll ? 'Running...' : 'Run All Pipelines'}
          </button>
          <button onClick={onCreatePipelineClick} className="btn-primary text-xs py-2">
            <Plus size={14} /> New Pipeline
          </button>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" style={fadeIn(80)}>
        <KpiCard
          label="Total Executions"
          value={String(totalRuns)}
          sub={`${pipelines.length} pipeline${pipelines.length !== 1 ? 's' : ''} configured`}
          accent="border-l-blue-500"
          icon={Activity}
          iconBg="bg-blue-50"
          iconColor="text-blue-600"
          trend={{ dir: totalRuns > 0 ? 'up' : 'neutral', text: `${passedRuns} passed` }}
        />
        <KpiCard
          label="Success Rate"
          value={`${successRate}%`}
          sub={`${passedRuns} of ${totalRuns} runs passed`}
          accent={parseFloat(successRate) >= 80 ? 'border-l-green-500' : 'border-l-red-500'}
          icon={CheckCircle}
          iconBg={parseFloat(successRate) >= 80 ? 'bg-green-50' : 'bg-red-50'}
          iconColor={parseFloat(successRate) >= 80 ? 'text-green-600' : 'text-red-500'}
          trend={{ dir: parseFloat(successRate) >= 90 ? 'up' : 'down', text: `${failedRuns} failed` }}
        />
        <KpiCard
          label="Avg Match Rate"
          value={`${avgMatchRate}%`}
          sub="Source vs target reconciliation"
          accent="border-l-purple-500"
          icon={TrendingUp}
          iconBg="bg-purple-50"
          iconColor="text-purple-600"
        />
        <KpiCard
          label="Total Rows Processed"
          value={fmt(totalRows)}
          sub="Across all pipeline runs"
          accent="border-l-orange-500"
          icon={Database}
          iconBg="bg-orange-50"
          iconColor="text-orange-500"
        />
      </div>

      {/* ── Recent Executions Table ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 transition-all duration-200" style={fadeIn(150)}>
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileCheck size={18} className="text-blue-600 shrink-0" />
              Recent Executions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Execution history and verification status of validation pipelines</p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-slate-600">{totalRuns} total</span>
            <span className="flex items-center gap-1 bg-green-50 text-green-700 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase border border-green-100">
              {passedRuns} passed
            </span>
            <span className="flex items-center gap-1 bg-red-50 text-red-700 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase border border-red-100">
              {failedRuns} failed
            </span>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5 mt-2">
          {/* Search */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search workflows or projects..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setJobPage(1); }}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-all placeholder:text-slate-400 text-slate-800 dark:text-slate-100 shadow-sm"
            />
          </div>

          {/* Status Filter */}
          <div className="relative">
            <SlidersHorizontal size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setJobPage(1); }}
              className="w-full pl-9 pr-8 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none cursor-pointer transition-all text-slate-700 dark:text-slate-200 shadow-sm appearance-none"
            >
              <option value="all">All Statuses</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
              <option value="pending">Pending</option>
            </select>
            <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          {/* Priority Filter */}
          <div className="relative">
            <SlidersHorizontal size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              value={priorityFilter}
              onChange={(e) => { setPriorityFilter(e.target.value); setJobPage(1); }}
              className="w-full pl-9 pr-8 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none cursor-pointer transition-all text-slate-700 dark:text-slate-200 shadow-sm appearance-none"
            >
              <option value="all">All Priorities</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
            <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 p-8">
            <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center mb-3">
              <Layers size={18} className="text-slate-400" />
            </div>
            <p className="text-sm font-semibold text-slate-700">No matching executions found</p>
            <p className="text-xs text-slate-400 mt-1 mb-4">Try relaxing your search terms or filters.</p>
            <button onClick={onCreatePipelineClick} className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-2 transition-all shadow-sm">
              <Plus size={14} /> Create First Pipeline
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-150 text-slate-500 text-[10px] font-bold uppercase tracking-wider select-none">
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>Workflow / Project</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3">Column Mappings</th>
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>Schedule Type</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>Time Until Run</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>Priority</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>Status</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedJobs.map(job => {
                    const { sourceRows, targetRows, matchPct } = getJobMetrics(job);
                    const pipe = pipelines.find(p => p.id === job.pipeline_id);
                    const pct = parseFloat(matchPct);
                    const mappingsCount = pipe ? (pipe.key_columns.length + pipe.compare_columns.length) : 6;
                    
                    return (
                      <tr key={job.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                        {/* Workflow / Project Name */}
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800 text-sm leading-snug">{getPipelineName(job.pipeline_id)}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5 font-medium font-mono">Job #{job.id} · {fmtDate(job.started_at)}</div>
                        </td>

                        {/* Column Mappings indicator */}
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 mb-1">
                            <Layers size={10} className="text-slate-400 shrink-0" />
                            <span>{mappingsCount}/{mappingsCount}</span>
                          </div>
                          <div className="w-20 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div 
                              className="bg-blue-600 h-1.5 rounded-full transition-all duration-500" 
                              style={{ width: `${pct}%` }} 
                            />
                          </div>
                        </td>

                        {/* Schedule Type */}
                        <td className="px-4 py-3.5">
                          {pipe?.is_scheduled ? (
                            <div className="space-y-1">
                              <span className="bg-blue-50 border border-blue-100 text-blue-700 px-2 py-0.5 rounded-md text-[10px] font-bold">
                                Cron Expression
                              </span>
                              <div className="text-[9px] text-slate-400 font-mono flex items-center gap-1">
                                <Activity size={8} />
                                <span>{pipe.schedule_interval || '*/5 * * * *'}</span>
                              </div>
                            </div>
                          ) : (
                            <span className="bg-slate-100 border border-slate-200 text-slate-600 px-2 py-0.5 rounded-md text-[10px] font-bold">
                              Manual Trigger
                            </span>
                          )}
                        </td>

                        {/* Time Until Run */}
                        <td className="px-4 py-3.5 text-xs text-slate-400 font-medium font-mono">
                          {pipe?.is_scheduled ? '23h 14m' : '—'}
                        </td>

                        {/* Priority */}
                        <td className="px-4 py-3.5">
                          {(() => {
                            const priority = getJobPriority(job);
                            if (priority === 'high') {
                              return <span className="bg-rose-50 text-rose-600 border border-rose-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold tracking-wide uppercase">High</span>;
                            }
                            if (priority === 'medium') {
                              return <span className="bg-amber-50 text-amber-600 border border-amber-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold tracking-wide uppercase">Medium</span>;
                            }
                            return <span className="bg-green-50 text-green-600 border border-green-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold tracking-wide uppercase">Low</span>;
                          })()}
                        </td>

                        {/* Status */}
                        <td className="px-4 py-3.5">
                          <StatusBadge status={job.status} results={job.results} />
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {/* Run Now Button */}
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (job.status === 'running' || job.status === 'pending') return;
                                await apiService.runPipeline(job.pipeline_id);
                                loadData();
                              }}
                              disabled={job.status === 'running' || job.status === 'pending'}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-700 rounded-xl text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm focus:outline-none shrink-0"
                            >
                              <Play size={8} fill="currentColor" />
                              <span>Run Now</span>
                            </button>

                            {/* Circular Eye Detail Button */}
                            <button
                              onClick={() => { setSelectedJob(job); setSelectedPipelineName(getPipelineName(job.pipeline_id)); }}
                              className="h-7 w-7 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:text-blue-600 transition-colors flex items-center justify-center shrink-0 shadow-sm"
                              title="View Details"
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

            {/* Pagination */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-100">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={jobsPerPage}
                    disabled
                    className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold dark:text-slate-300 focus:outline-none appearance-none"
                  >
                    <option value={jobsPerPage}>{jobsPerPage}</option>
                  </select>
                  <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <span className="mx-2 text-slate-200">|</span>
                <span>{(jobPage - 1) * jobsPerPage + 1}–{Math.min(jobPage * jobsPerPage, filteredJobs.length)} of {filteredJobs.length} executions</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setJobPage(p => Math.max(1, p - 1))}
                  disabled={jobPage === 1}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 hover:text-slate-700 transition-colors"
                >
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let page = i + 1;
                  if (totalPages > 5) {
                    if (jobPage <= 3) page = i + 1;
                    else if (jobPage >= totalPages - 2) page = totalPages - 4 + i;
                    else page = jobPage - 2 + i;
                  }
                  return (
                    <button
                      key={page}
                      onClick={() => setJobPage(page)}
                      className={`h-8 w-8 rounded-lg text-xs font-semibold transition-colors border ${jobPage === page ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                    >
                      {page}
                    </button>
                  );
                })}
                {totalPages > 5 && <span className="text-slate-400 text-xs px-1">…</span>}
                {totalPages > 5 && (
                  <button onClick={() => setJobPage(totalPages)} className={`h-8 w-8 rounded-lg text-xs font-semibold border ${jobPage === totalPages ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                    {totalPages}
                  </button>
                )}
                <button
                  onClick={() => setJobPage(p => Math.min(totalPages, p + 1))}
                  disabled={jobPage === totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 hover:text-slate-700 transition-colors"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Charts ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch" style={fadeIn(220)}>

        {/* Execution Trends — Stacked Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-all duration-200 card-hover shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue">
                <BarChart3 size={17} className="text-blue-600 dark:text-blue-450" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-850 dark:text-slate-100">Execution Trends</h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Pass % and total runs over time</p>
              </div>
            </div>
            <div className="flex gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['7d', '30d', '90d'] as const).map(r => (
                <button key={r} onClick={() => setTimeRange(r)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${timeRange === r ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          {jobs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-xs text-slate-400 dark:text-slate-500 gap-2 min-h-[240px]">
              <BarChart3 size={32} className="text-slate-200 dark:text-slate-800" />
              No execution data yet
            </div>
          ) : (
            <div className="flex flex-col flex-1">
              <div className="flex items-center gap-4 mb-3 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-sm" style={{ background: 'linear-gradient(90deg,#22c55e,#10b981)' }} />
                  Passed Runs
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-sm" style={{ background: 'linear-gradient(90deg,#f87171,#ef4444)' }} />
                  Failed Runs
                </span>
                <span className="flex items-center gap-1.5 text-blue-650 dark:text-blue-450">
                  <span className="h-0.5 w-4 bg-blue-605 dark:bg-blue-450 inline-block relative -top-0.5"><span className="h-1.5 w-1.5 rounded-full bg-blue-600 absolute -top-0.5 left-1.5" /></span>
                  Pass %
                </span>
              </div>
              <BarChart data={trendData} />
              <div className="flex mt-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 select-none">
                <span className="ml-auto">Total runs: {totalRuns}</span>
              </div>
            </div>
          )}
        </div>

        {/* Data Accuracy — Smooth Bézier with thresholds */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 transition-all duration-200 card-hover shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue">
                <TrendingUp size={17} className="text-blue-600 dark:text-blue-450" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-850 dark:text-slate-100">Data Accuracy</h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Smooth trend · 95% &amp; 80% thresholds</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <MiniRingGauge value={parseFloat(avgMatchRate)} />
              <div className="text-right select-none">
                <p className={`text-2xl font-black leading-none tracking-tight ${parseFloat(avgMatchRate) >= 95 ? 'text-emerald-600' : parseFloat(avgMatchRate) >= 80 ? 'text-amber-500' : 'text-red-500'}`}>
                  {avgMatchRate}%
                </p>
                <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 mt-1 uppercase tracking-wider">avg match rate</p>
              </div>
            </div>
          </div>
          <div className="flex-1 min-h-[200px]">
            <LineChart data={accuracyData} avgRate={parseFloat(avgMatchRate)} />
          </div>
        </div>
      </div>

      {/* ── Pipeline Health — Horizontal Stacked Progress Bars ── */}
      {heatmapData.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-all duration-200 card-hover shadow-sm" style={fadeIn(380)}>
          {/* Header */}
          <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-amber-50 dark:bg-amber-950/20 flex items-center justify-center icon-glow-amber">
                <Zap size={15} className="text-amber-500 dark:text-amber-450" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-850 dark:text-slate-100">Pipeline Health</h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Pass / fail breakdown per pipeline</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 select-none">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Passed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-red-400" /> Failed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-slate-200 dark:bg-slate-700" /> No runs
              </span>
            </div>
          </div>

          {/* Rows */}
          <div className="space-y-4">
            {heatmapData.map(({ pipeline, recentJobs }) => {
              const total = recentJobs.length;
              const passed = recentJobs.filter(j => j.status === 'passed').length;
              const failed = recentJobs.filter(j => j.status === 'failed').length;
              const running = recentJobs.filter(j => j.status === 'running').length;
              const passRate = total > 0 ? Math.round((passed / total) * 100) : null;
              const passW = total > 0 ? (passed / total) * 100 : 0;
              const failW = total > 0 ? (failed / total) * 100 : 0;
              const runW  = total > 0 ? (running / total) * 100 : 0;
              const rateColor = passRate === null ? 'text-slate-450'
                : passRate >= 90 ? 'text-emerald-600'
                : passRate >= 70 ? 'text-amber-600'
                : 'text-red-500';

              const statusBadgeLabel = passRate === null ? "-"
                : passRate >= 90 ? "Passed"
                : passRate >= 70 ? "Warning"
                : "Critical";

              const statusDotColor = passRate === null ? "bg-slate-300 dark:bg-slate-650"
                : passRate >= 90 ? "bg-green-500"
                : passRate >= 70 ? "bg-amber-400 animate-pulse"
                : "bg-red-500 animate-bounce";

              return (
                <div key={pipeline.id} className="group">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate max-w-[240px]">{pipeline.name}</span>
                      {pipeline.is_scheduled ? (
                        <span className="text-[8px] px-1.5 py-0.5 bg-blue-50 text-blue-600 border border-blue-100 rounded font-bold uppercase tracking-wide dark:bg-blue-950/20 dark:text-blue-450 dark:border-blue-900/50">Scheduled</span>
                      ) : (
                        <span className="text-[8px] px-1.5 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 rounded font-bold uppercase tracking-wide dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">No Runs</span>
                      )}
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium font-mono">({passed} passed{failed > 0 ? `, ${failed} failed` : ''})</span>
                    </div>
                    <div className="flex items-center gap-6 shrink-0 text-xs select-none">
                      <div className="w-12 text-center text-slate-700 dark:text-slate-300 font-extrabold">{total}</div>
                      <div className={`w-14 text-center font-black ${rateColor}`}>{passRate !== null ? `${passRate}%` : '—'}</div>
                      <div className="w-20 flex justify-end">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-50 text-slate-700 border border-slate-200 dark:bg-slate-850 dark:text-slate-300 dark:border-slate-800/80">
                          <span className={`h-1.5 w-1.5 rounded-full ${statusDotColor}`} />
                          {statusBadgeLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Stacked Progress Bar */}
                  <div className="h-3 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
                    {total === 0 ? (
                      <div className="flex-1 bg-slate-100 dark:bg-slate-800" />
                    ) : (
                      <>
                        {passW > 0 && (
                          <div
                            title={`${passed} passed`}
                            className="h-full transition-all duration-700"
                            style={{
                              width: `${passW}%`,
                              background: 'linear-gradient(90deg, #22c55e, #10b981)',
                            }}
                          />
                        )}
                        {runW > 0 && (
                          <div
                            title={`${running} running`}
                            className="h-full animate-pulse"
                            style={{ width: `${runW}%`, background: 'linear-gradient(90deg, #3b82f6, #2563eb)' }}
                          />
                        )}
                        {failW > 0 && (
                          <div
                            title={`${failed} failed`}
                            className="h-full transition-all duration-700"
                            style={{
                              width: `${failW}%`,
                              background: 'linear-gradient(90deg, #f87171, #ef4444)',
                            }}
                          />
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Bottom Analytics Grid (Heatmap, Funnel, Gauge) ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {/* Heatmap Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-all duration-200 card-hover shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2.5 mb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
                <FileCheck size={16} className="text-blue-600 dark:text-blue-450" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-850 dark:text-slate-100">Execution Heatmap ({heatmapDays} Days)</h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Daily pass rate · last {Math.ceil(heatmapDays / 7)} weeks</p>
              </div>
            </div>
            <select
              value={heatmapDays}
              onChange={(e) => setHeatmapDays(Number(e.target.value))}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1 text-slate-650 dark:text-slate-350 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-100 cursor-pointer transition-all shrink-0"
            >
              <option value="7">7 Days</option>
              <option value="30">30 Days</option>
              <option value="60">60 Days</option>
              <option value="90">90 Days</option>
            </select>
          </div>
          <div className="flex-1 flex flex-col justify-center items-center">
            <MonSunHeatmap jobsList={jobs} days={heatmapDays} />
          </div>
          {/* Heatmap Legend */}
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase select-none">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-emerald-500" /> 100%</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-emerald-300 dark:bg-emerald-450" /> 80%-99%</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-amber-500" /> 50%-79%</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-rose-500" /> &lt;50%</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-slate-100 dark:bg-slate-800" /> No runs</span>
          </div>
        </div>

        {/* Comparison Flow (Records Funnel) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-all duration-200 card-hover shadow-sm flex flex-col">
          <div className="flex items-center gap-2.5 mb-2.5">
            <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
              <Layers size={16} className="text-blue-600 dark:text-blue-450" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-850 dark:text-slate-100">Comparison Flow (Records)</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">End-to-end data comparison</p>
            </div>
          </div>
          <div className="flex-1 flex flex-col justify-between">
            <ComparisonFunnel totalRowsCount={totalRows} avgMatchPct={avgMatchRate} />
            <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] font-bold select-none text-slate-500 dark:text-slate-400">
              <span>Match Rate</span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-[11px] dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/50">{avgMatchRate}%</span>
            </div>
          </div>
        </div>

        {/* Data Accuracy Gauge */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-all duration-200 card-hover shadow-sm flex flex-col">
          <div className="flex items-center gap-2.5 mb-2.5">
            <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
              <Activity size={16} className="text-blue-600 dark:text-blue-450" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-850 dark:text-slate-100">Data Accuracy (Gauge)</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Current match rate</p>
            </div>
          </div>
          <div className="flex-1 flex flex-col justify-center items-center">
            <DialGauge value={parseFloat(avgMatchRate)} />
          </div>
        </div>
      </div>

      {/* ── AI Diagnostics Drawer ── */}
      {selectedJob && (
        <AIDiagnosticsDrawer
          job={selectedJob}
          pipelineName={selectedPipelineName}
          onClose={() => setSelectedJob(null)}
        />
      )}

      {/* Global Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(p => ({ ...p, isOpen: false }))}
      />
    </div>
  );
};
