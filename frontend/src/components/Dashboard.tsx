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
const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, string> = {
    passed: 'badge-success',
    failed: 'badge-danger',
    running: 'badge-info',
    pending: 'badge-warning',
  };
  return (
    <span className={map[status] || 'badge-neutral'}>
      <span className={`h-1.5 w-1.5 rounded-full ${status === 'passed' ? 'bg-green-500' : status === 'failed' ? 'bg-red-500' : status === 'running' ? 'bg-blue-500' : 'bg-amber-400'}`} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
};

/* ── Main Component ──────────────────────────────────────────────────────── */
export const Dashboard: React.FC<DashboardProps> = ({ onCreatePipelineClick, onViewHistoryClick, currentUser }) => {
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState('');
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('7d');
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
        apiService.getJobs(),
      ]);
      setPipelines(pipesData);
      setJobs(jobsData);
    } catch (e: any) {
      setError(e?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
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
      ['Job ID', 'Pipeline', 'Status', 'Source Rows', 'Target Rows', 'Match %', 'Started At', 'Duration'],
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
    const maxVal = Math.max(...data.map(d => d.total), 1);
    const H = 120, VW = data.length * 14;
    const barW = 8;
    const gap = VW / data.length;
    return (
      <div className="relative w-full">
        <svg viewBox={`0 0 ${VW} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: 120 }}>
          <defs>
            <linearGradient id="pass-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="100%" stopColor="#16a34a" />
            </linearGradient>
            <linearGradient id="fail-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fca5a5" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          {/* Y-axis grid */}
          {[0.25, 0.5, 0.75].map((v, i) => (
            <line key={i} x1="0" y1={H * v} x2={VW} y2={H * v} stroke="#e2e8f0" strokeWidth="0.6" strokeDasharray="4 3" />
          ))}
          <line x1="0" y1={H} x2={VW} y2={H} stroke="#cbd5e1" strokeWidth="1" />
          {data.map((d, i) => {
            const x = i * gap + (gap - barW) / 2;
            const passH = (d.passed / maxVal) * H * 0.88;
            const failH = (d.failed / maxVal) * H * 0.88;
            const totalH = passH + failH;
            const hasData = d.total > 0;
            return (
              <g key={i}>
                {/* Empty bar placeholder */}
                {!hasData && (
                  <rect x={x} y={H - H * 0.12} width={barW} height={H * 0.12} fill="#f1f5f9" rx="2" />
                )}
                {/* Pass segment — bottom */}
                {passH > 0 && (
                  <rect x={x} y={H - passH} width={barW} height={passH}
                    fill="url(#pass-grad)" rx="2"
                    style={{ filter: 'drop-shadow(0 1px 3px rgba(34,197,94,0.3))' }} />
                )}
                {/* Fail segment — stacked on top */}
                {failH > 0 && (
                  <rect x={x} y={H - totalH} width={barW} height={failH}
                    fill="url(#fail-grad)" rx="2"
                    style={{ filter: 'drop-shadow(0 1px 3px rgba(239,68,68,0.25))' }} />
                )}
                {/* Total count label on tall bars */}
                {d.total > 0 && totalH > 18 && (
                  <text x={x + barW / 2} y={H - totalH - 3} textAnchor="middle"
                    fontSize="4.5" fill="#64748b" fontWeight="600">{d.total}</text>
                )}
              </g>
            );
          })}
        </svg>
        <div className="flex justify-between mt-2 text-[10px] font-medium text-slate-400 px-1 select-none">
          <span>{data[0]?.label}</span>
          <span>{data[Math.floor(data.length / 2)]?.label}</span>
          <span>{data[data.length - 1]?.label}</span>
        </div>
      </div>
    );
  };

  /* ── Smooth Bézier Line Chart — dynamic Y floor, null = no-data day ── */
  const LineChart: React.FC<{ data: (number | null)[]; avgRate: number }> = ({ data, avgRate }) => {
    const H = 120, W = 200;

    // Non-null points with full-range X positions
    const activePts = data
      .map((v, i) => v !== null ? { x: (i / Math.max(data.length - 1, 1)) * W, v } : null)
      .filter((p): p is { x: number; v: number } => p !== null);

    if (activePts.length === 0) return (
      <div className="h-28 flex flex-col items-center justify-center text-xs text-slate-400 gap-2">
        <TrendingUp size={24} className="text-slate-200" />
        No accuracy data yet
      </div>
    );

    // Dynamic Y floor — hug the data so the chart isn't mostly empty
    const minV = Math.min(...activePts.map(p => p.v));
    const yFloor = Math.max(0, minV - 18);           // 18 pts below min, floored at 0
    const yRange = 100 - yFloor;
    const yScale  = (v: number) => H - ((v - yFloor) / yRange) * H * 0.86 - H * 0.07;

    const pts = activePts.map(p => ({ ...p, y: yScale(p.v) }));
    const lastPt = pts[pts.length - 1];

    // Color from avgRate (not last data point)
    const lineColor = avgRate >= 95 ? '#22c55e' : avgRate >= 80 ? '#f59e0b' : '#ef4444';

    // Threshold Y — only render if they fall within the visible Y range
    const y95raw = yScale(95), y80raw = yScale(80);
    const show95 = 95 >= yFloor && y95raw >= 0 && y95raw <= H;
    const show80 = 80 >= yFloor && y80raw >= 0 && y80raw <= H;

    // Single-point: draw full-width horizontal reference line
    if (pts.length === 1) {
      const py = pts[0].y;
      return (
        <div className="relative w-full">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: H }}>
            <defs>
              <linearGradient id="acc-area-2" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={lineColor} stopOpacity="0.18" />
                <stop offset="100%" stopColor={lineColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <rect x="0" y={py} width={W} height={H - py} fill={`url(#acc-area-2)`} />
            {show95 && <><line x1="0" y1={y95raw} x2={W} y2={y95raw} stroke="#22c55e" strokeWidth="0.8" strokeDasharray="4 3" opacity="0.5"/>
              <text x={W-2} y={y95raw-2} textAnchor="end" fontSize="4.5" fill="#22c55e" fontWeight="700" opacity="0.8">95%</text></>}
            {show80 && <><line x1="0" y1={y80raw} x2={W} y2={y80raw} stroke="#f59e0b" strokeWidth="0.8" strokeDasharray="4 3" opacity="0.5"/>
              <text x={W-2} y={y80raw-2} textAnchor="end" fontSize="4.5" fill="#f59e0b" fontWeight="700" opacity="0.8">80%</text></>}
            <line x1="0" y1={H} x2={W} y2={H} stroke="#cbd5e1" strokeWidth="1"/>
            {/* Reference line spanning full chart */}
            <line x1="0" y1={py} x2={W} y2={py} stroke={lineColor} strokeWidth="2"
              strokeDasharray="6 4" strokeLinecap="round"
              style={{ filter: `drop-shadow(0 1px 4px ${lineColor}55)` }} />
            <circle cx={pts[0].x} cy={py} r="4" fill={lineColor} stroke="#fff" strokeWidth="1.5"/>
            <rect x={pts[0].x - 13} y={py - 14} width={26} height={11} rx="3" fill={lineColor} opacity="0.9"/>
            <text x={pts[0].x} y={py - 6} textAnchor="middle" fontSize="5.5" fill="#fff" fontWeight="800">{pts[0].v}%</text>
            <text x={W / 2} y={H - 3} textAnchor="middle" fontSize="5" fill="#94a3b8">1 data point — more runs needed for trend</text>
          </svg>
          <div className="flex justify-between mt-1 text-[10px] font-medium text-slate-400 px-1 select-none">
            <span>{trendData[0]?.label}</span>
            <span>{trendData[trendData.length - 1]?.label}</span>
          </div>
        </div>
      );
    }

    // Multi-point: smooth Catmull-Rom → Bézier
    let smooth = `M${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1], curr = pts[i];
      const prev2 = pts[Math.max(0, i - 2)];
      const next  = pts[Math.min(pts.length - 1, i + 1)];
      const cp1x = prev.x + (curr.x - prev2.x) / 6;
      const cp1y = prev.y + (curr.y - prev2.y) / 6;
      const cp2x = curr.x - (next.x - prev.x) / 6;
      const cp2y = curr.y - (next.y - prev.y) / 6;
      smooth += ` C${cp1x},${cp1y} ${cp2x},${cp2y} ${curr.x},${curr.y}`;
    }
    const area = `${smooth} L${lastPt.x},${H} L${pts[0].x},${H} Z`;

    return (
      <div className="relative w-full">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: H }}>
          <defs>
            <linearGradient id="acc-area-2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={lineColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines spaced within visible range */}
          {[0.25, 0.5, 0.75].map((f, i) => (
            <line key={i} x1="0" y1={H * f} x2={W} y2={H * f}
              stroke="#e2e8f0" strokeWidth="0.5" strokeDasharray="4 3" />
          ))}
          <line x1="0" y1={H} x2={W} y2={H} stroke="#cbd5e1" strokeWidth="1" />

          {/* Threshold lines — only if in visible range */}
          {show95 && (
            <>
              <line x1="0" y1={y95raw} x2={W} y2={y95raw} stroke="#22c55e" strokeWidth="0.9" strokeDasharray="5 3" opacity="0.65"/>
              <text x={W-2} y={y95raw-2} textAnchor="end" fontSize="4.5" fill="#22c55e" fontWeight="700" opacity="0.85">95%</text>
            </>
          )}
          {show80 && (
            <>
              <line x1="0" y1={y80raw} x2={W} y2={y80raw} stroke="#f59e0b" strokeWidth="0.9" strokeDasharray="5 3" opacity="0.65"/>
              <text x={W-2} y={y80raw-2} textAnchor="end" fontSize="4.5" fill="#f59e0b" fontWeight="700" opacity="0.85">80%</text>
            </>
          )}

          {/* Y-floor label */}
          {yFloor > 0 && (
            <text x="1" y={H - 2} fontSize="4" fill="#94a3b8" opacity="0.7">{yFloor}%</text>
          )}

          {/* Area fill + curve */}
          <path d={area} fill="url(#acc-area-2)" />
          <path d={smooth} fill="none" stroke={lineColor} strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round"
            style={{ filter: `drop-shadow(0 2px 5px ${lineColor}55)` }} />

          {/* Dots */}
          {pts.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y}
              r={i === pts.length - 1 ? 4 : 2.5}
              fill={lineColor} stroke="#fff"
              strokeWidth={i === pts.length - 1 ? 1.5 : 1} />
          ))}

          {/* Callout on last point */}
          <rect x={lastPt.x - 13} y={lastPt.y - 14} width={26} height={11} rx="3"
            fill={lineColor} opacity="0.92" />
          <text x={lastPt.x} y={lastPt.y - 6} textAnchor="middle"
            fontSize="5.5" fill="#fff" fontWeight="800">{lastPt.v}%</text>
        </svg>
        <div className="flex justify-between mt-1 text-[10px] font-medium text-slate-400 px-1 select-none">
          <span>{trendData[0]?.label}</span>
          <span>{trendData[Math.floor(trendData.length / 2)]?.label}</span>
          <span>{trendData[trendData.length - 1]?.label}</span>
        </div>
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
      <div className="flex items-center justify-between gap-3 flex-wrap">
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 transition-all duration-200">
        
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
                          {job.status === 'passed' ? (
                            <span className="bg-green-50 text-green-700 border border-green-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
                              <CheckCircle size={10} className="text-green-500 shrink-0" /> Passed
                            </span>
                          ) : job.status === 'failed' ? (
                            <span className="bg-red-50 text-red-700 border border-red-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
                              <AlertTriangle size={10} className="text-red-500 shrink-0" /> Failed
                            </span>
                          ) : (
                            <span className="bg-amber-50 text-amber-700 border border-amber-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit animate-pulse">
                              <RefreshCw size={10} className="text-amber-500 shrink-0 animate-spin" /> Pending
                            </span>
                          )}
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:border-blue-200 rounded-xl text-[10px] font-bold uppercase text-slate-700 hover:text-blue-600 bg-white hover:bg-slate-50 transition-all shadow-sm focus:outline-none shrink-0"
                            >
                              <Play size={8} fill="currentColor" />
                              <span>Run Now</span>
                            </button>

                            {/* Circular Eye Detail Button */}
                            <button
                              onClick={() => { setSelectedJob(job); setSelectedPipelineName(getPipelineName(job.pipeline_id)); }}
                              className="h-7 w-7 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-400 hover:text-blue-600 transition-colors flex items-center justify-center shrink-0 shadow-sm"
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
                    className="pl-2 pr-6 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none appearance-none"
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Execution Trends — Stacked Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 transition-all duration-200"
          style={{ boxShadow: '0 2px 8px rgba(15,23,42,0.06),0 1px 3px rgba(15,23,42,0.04)' }}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-blue-50 flex items-center justify-center icon-glow-blue">
                <BarChart3 size={15} className="text-blue-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Execution Trends</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Stacked pass / fail per day</p>
              </div>
            </div>
            <div className="flex gap-0.5 p-0.5 bg-slate-100 rounded-lg">
              {(['7d', '30d', '90d'] as const).map(r => (
                <button key={r} onClick={() => setTimeRange(r)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${timeRange === r ? 'bg-white text-blue-600 shadow-btn' : 'text-slate-500 hover:text-slate-700'}`}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          {jobs.length === 0 ? (
            <div className="h-36 flex flex-col items-center justify-center text-xs text-slate-400 gap-2">
              <BarChart3 size={28} className="text-slate-200" />
              No execution data yet
            </div>
          ) : (
            <>
              <BarChart data={trendData} />
              <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-5 rounded-sm" style={{ background: 'linear-gradient(90deg,#4ade80,#16a34a)' }} />
                  Passed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-5 rounded-sm" style={{ background: 'linear-gradient(90deg,#fca5a5,#dc2626)' }} />
                  Failed
                </span>
                <span className="ml-auto text-slate-400 font-medium tabular-nums">
                  {trendData.reduce((a, d) => a + d.total, 0)} total
                </span>
              </div>
            </>
          )}
        </div>

        {/* Data Accuracy — Smooth Bézier with thresholds */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 transition-all duration-200"
          style={{ boxShadow: '0 2px 8px rgba(15,23,42,0.06),0 1px 3px rgba(15,23,42,0.04)' }}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-blue-50 flex items-center justify-center icon-glow-blue">
                <TrendingUp size={15} className="text-blue-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Data Accuracy</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Smooth trend · 95% &amp; 80% thresholds</p>
              </div>
            </div>
            <div className="text-right">
              <p className={`text-3xl font-bold leading-none tracking-tight ${parseFloat(avgMatchRate) >= 95 ? 'text-emerald-600' : parseFloat(avgMatchRate) >= 80 ? 'text-amber-500' : 'text-red-500'}`}>
                {avgMatchRate}%
              </p>
              <p className="text-[10px] text-slate-400 mt-1">avg match rate</p>
            </div>
          </div>
          <LineChart data={accuracyData} avgRate={parseFloat(avgMatchRate)} />
        </div>
      </div>

      {/* ── Pipeline Health — Horizontal Stacked Progress Bars ── */}
      {heatmapData.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 transition-all duration-200"
          style={{ boxShadow: '0 2px 8px rgba(15,23,42,0.06),0 1px 3px rgba(15,23,42,0.04)' }}>

          {/* Header */}
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-amber-50 flex items-center justify-center icon-glow-amber">
                <Zap size={15} className="text-amber-500" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Pipeline Health</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Pass / fail breakdown per pipeline</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 select-none">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Passed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-red-400" /> Failed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" /> No runs
              </span>
            </div>
          </div>

          {/* Rows */}
          <div className="space-y-3">
            {heatmapData.map(({ pipeline, recentJobs }) => {
              const total = recentJobs.length;
              const passed = recentJobs.filter(j => j.status === 'passed').length;
              const failed = recentJobs.filter(j => j.status === 'failed').length;
              const running = recentJobs.filter(j => j.status === 'running').length;
              const passRate = total > 0 ? Math.round((passed / total) * 100) : null;
              const passW = total > 0 ? (passed / total) * 100 : 0;
              const failW = total > 0 ? (failed / total) * 100 : 0;
              const runW  = total > 0 ? (running / total) * 100 : 0;
              const rateColor = passRate === null ? 'text-slate-400'
                : passRate >= 90 ? 'text-emerald-600'
                : passRate >= 70 ? 'text-amber-600'
                : 'text-red-500';

              return (
                <div key={pipeline.id} className="group">
                  {/* Name row */}
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-700 truncate max-w-[200px]">{pipeline.name}</span>
                      {pipeline.is_scheduled && (
                        <span className="text-[9px] px-1.5 py-0.5 bg-blue-50 text-blue-600 border border-blue-100 rounded font-semibold uppercase tracking-wide">Scheduled</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[10px] text-slate-400">{total} run{total !== 1 ? 's' : ''}</span>
                      {passRate !== null ? (
                        <span className={`text-xs font-bold tabular-nums ${rateColor}`}>{passRate}%</span>
                      ) : (
                        <span className="text-[10px] text-slate-400">No data</span>
                      )}
                      <StatusBadge status={recentJobs[0]?.status || 'pending'} />
                    </div>
                  </div>

                  {/* Stacked progress bar */}
                  <div className="h-3 w-full rounded-full overflow-hidden bg-slate-100 flex">
                    {total === 0 ? (
                      <div className="flex-1 bg-slate-100" />
                    ) : (
                      <>
                        {passW > 0 && (
                          <div
                            title={`${passed} passed`}
                            className="h-full transition-all duration-700"
                            style={{
                              width: `${passW}%`,
                              background: 'linear-gradient(90deg, #4ade80, #16a34a)',
                              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)',
                            }}
                          />
                        )}
                        {runW > 0 && (
                          <div
                            title={`${running} running`}
                            className="h-full animate-pulse"
                            style={{ width: `${runW}%`, background: 'linear-gradient(90deg, #60a5fa, #2563eb)' }}
                          />
                        )}
                        {failW > 0 && (
                          <div
                            title={`${failed} failed`}
                            className="h-full transition-all duration-700"
                            style={{
                              width: `${failW}%`,
                              background: 'linear-gradient(90deg, #fca5a5, #dc2626)',
                              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.15)',
                            }}
                          />
                        )}
                      </>
                    )}
                  </div>

                  {/* Segment counts */}
                  {total > 0 && (
                    <div className="flex items-center gap-4 mt-1.5">
                      {passed > 0 && <span className="text-[10px] text-emerald-600 font-medium">{passed} passed</span>}
                      {failed > 0 && <span className="text-[10px] text-red-500 font-medium">{failed} failed</span>}
                      {running > 0 && <span className="text-[10px] text-blue-500 font-medium animate-pulse">{running} running</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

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
