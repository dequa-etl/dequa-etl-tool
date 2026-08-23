import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus, Check, CheckCircle, AlertTriangle, Layers, Activity, FileCheck,
  RefreshCw, Play, Download, TrendingUp, TrendingDown,
  BarChart3, Database, ChevronLeft, ChevronRight,
  Eye, Zap, Search, SlidersHorizontal, ArrowUpDown, ChevronDown,
  Bell, Clock, Droplets, ShieldAlert, Loader2, LayoutGrid,
  Target, DollarSign, Flame, Shield, Info,
  Copy, FileOutput, Upload, Square, CheckSquare, GitCompare, X,
  Lock, Globe
} from 'lucide-react';
import { apiService, observabilityIntelligenceService, apiOrigin } from '../services/api';
import { deepLink } from '../utils/deepLink';
import { toast } from '../utils/toast';
import { ConfirmModal } from './ConfirmModal';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';
import { Responsive, WidthProvider } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';

const ResponsiveGridLayout = WidthProvider(Responsive);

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
  is_private?: boolean;
  owner_user_id?: number | null;
  created_by?: string | null;
  environment_id?: number;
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
  step_log?: Array<{ type?: 'warning' | 'engine' | 'info'; step?: string; msg?: string; timestamp?: string }> | null;
}

interface DashboardProps {
  onCreatePipelineClick: () => void;
  onViewHistoryClick: () => void;
  currentUser: any;
  environment: string;
  environmentLabel?: string;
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
const getRelativeTime = (dateStr: string) => {
  try {
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now.getTime() - date.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  } catch {
    return 'Unknown';
  }
};

/* ── KPI Card ────────────────────────────────────────────────────────────── */
const KpiCard: React.FC<{
  label: string; value: string; sub?: string; accent: string;
  icon: React.ElementType; iconBg: string; iconColor: string;
  trend?: { dir: 'up' | 'down' | 'neutral'; text: string };
  sparkData?: number[];
  sparkColor?: string;
}> = ({ label, value, sub, accent, icon: Icon, iconBg, iconColor, trend, sparkData, sparkColor = '#22c55e' }) => {
  const glowMap: Record<string, string> = {
    'text-blue-600': 'icon-glow-blue',
    'text-green-600': 'icon-glow-green',
    'text-purple-600': 'icon-glow-purple',
    'text-orange-500': 'icon-glow-amber',
    'text-red-500': 'icon-glow-red',
    'text-teal-600': 'icon-glow-teal',
  };
  const glow = glowMap[iconColor] ?? '';

  const sparkPath = React.useMemo(() => {
    if (!sparkData || sparkData.length < 2) return null;
    const W = 200; const H = 40;
    const min = Math.min(...sparkData); const max = Math.max(...sparkData);
    const range = max - min || 1;
    const pts = sparkData.map((v, i) => ({
      x: (i / (sparkData.length - 1)) * W,
      y: H - ((v - min) / range) * (H - 6) - 3,
    }));
    // Catmull-Rom → cubic bezier for a smooth flowing curve
    let line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(i - 1, 0)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(i + 2, pts.length - 1)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      line += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)} ${cp2x.toFixed(1)} ${cp2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    const area = `${line} L ${W} ${H} L 0 ${H} Z`;
    return { line, area, W, H };
  }, [sparkData]);

  return (
    <div className={`kpi-card border-l-4 ${accent} pt-4 px-4 pb-0 transition-all duration-200 group hover:shadow-md dark:bg-slate-800 flex flex-col`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{label}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 leading-none dark:text-slate-100">{value}</p>
          {sub && !trend && <p className="text-xs text-slate-400 mt-1 dark:text-slate-500">{sub}</p>}
          {trend && (
            <div className={`flex items-center gap-1 mt-1.5 text-xs font-semibold ${trend.dir === 'up' ? 'text-green-600 dark:text-green-400' : trend.dir === 'down' ? 'text-red-500 dark:text-red-400' : 'text-slate-400 dark:text-slate-500'}`}>
              {trend.dir === 'up' ? <TrendingUp size={11} /> : trend.dir === 'down' ? <TrendingDown size={11} /> : null}
              <span>{trend.text}</span>
              <span className="text-slate-400 dark:text-slate-500 font-normal">vs yesterday</span>
            </div>
          )}
        </div>
        <div className={`h-10 w-10 rounded-xl ${iconBg} flex items-center justify-center shrink-0 ${glow} dark:bg-slate-900/50`}>
          <Icon size={18} className={iconColor} />
        </div>
      </div>
      {sparkPath ? (
        <div className="mt-3 -mx-0 overflow-hidden" style={{ height: 44 }}>
          <svg viewBox={`0 0 ${sparkPath.W} ${sparkPath.H}`} preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
            <defs>
              <linearGradient id={`sg-${label.replace(/\s/g, '')}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={sparkColor} stopOpacity="0.25" />
                <stop offset="100%" stopColor={sparkColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={sparkPath.area} fill={`url(#sg-${label.replace(/\s/g, '')})`} />
            <path d={sparkPath.line} fill="none" stroke={sparkColor} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      ) : <div className="h-4" />}
    </div>
  );
};


/* ── Quality Sparkline ───────────────────────────────────────────────────── */
const QualitySparkline: React.FC<{ pipelineId: number; jobs: Job[] }> = ({ pipelineId, jobs }) => {
  const recent = React.useMemo(() => {
    return jobs
      .filter(j => j.pipeline_id === pipelineId && j.status !== 'running' && j.status !== 'pending')
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .slice(0, 15)
      .reverse();
  }, [pipelineId, jobs]);

  if (recent.length < 2) return <div className="h-6" />;

  const scores: number[] = recent.map(j => j.status === 'passed' ? 100 : 0);
  const avgScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const W = 64; const H = 20;
  const pts = scores.map((v, i) => ({
    x: (i / (scores.length - 1)) * W,
    y: H - (v / 100) * (H - 4) - 2,
  }));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const cp = pts[i - 1];
    const np = pts[i];
    const mx = (cp.x + np.x) / 2;
    d += ` C ${mx.toFixed(1)} ${cp.y.toFixed(1)}, ${mx.toFixed(1)} ${np.y.toFixed(1)}, ${np.x.toFixed(1)} ${np.y.toFixed(1)}`;
  }
  const color = avgScore >= 80 ? '#22c55e' : avgScore >= 50 ? '#f59e0b' : '#ef4444';
  const lastPt = pts[pts.length - 1];

  return (
    <div className="flex items-center gap-1.5 mt-0.5" title={`${recent.length} recent runs — ${avgScore}% avg pass rate`}>
      <svg width={W} height={H} className="overflow-visible flex-shrink-0">
        <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
        <circle cx={lastPt.x} cy={lastPt.y} r="2.5" fill={color} />
      </svg>
      <span className="text-[9px] font-bold font-mono" style={{ color }}>{avgScore}%</span>
    </div>
  );
};

/* ── Status Badge ────────────────────────────────────────────────────────── */
const StatusBadge: React.FC<{ job: Job }> = ({ job }) => {
  const { status, results, progress_percent, current_step, estimated_duration_seconds, started_at, step_log } = job;
  const isPassed = status === 'passed';
  const anomalyCount = results?.filter(r => r.is_anomaly).length || 0;
  const hasAnomalies = status === 'mismatch' || (status === 'failed' && anomalyCount > 0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [showRunInfo, setShowRunInfo] = useState(false);

  const warnings = (step_log || []).filter(e => e.type === 'warning');
  const engineEntries = (step_log || []).filter(e => e.type === 'engine');
  const hasRunInfo = warnings.length > 0 || engineEntries.length > 0;

  useEffect(() => {
    if (status !== 'running' || !estimated_duration_seconds || !started_at) {
      setSecondsLeft(null);
      return;
    }
    const calculateSecs = () => {
      const elapsedMs = new Date().getTime() - new Date(started_at).getTime();
      const elapsedSecs = Math.floor(elapsedMs / 1000);
      const left = estimated_duration_seconds - elapsedSecs;
      return left > 0 ? left : 0;
    };
    setSecondsLeft(calculateSecs());
    const interval = setInterval(() => {
      const left = calculateSecs();
      setSecondsLeft(left);
      if (left <= 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [status, estimated_duration_seconds, started_at]);

  const RunInfoPanel = () => (
    <div className="mt-1 space-y-0.5 max-w-[220px]">
      {engineEntries.map((e, i) => (
        <div key={`eng-${i}`} className="flex items-start gap-1 px-1.5 py-1 rounded bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50">
          <span className="text-[7px] font-bold text-blue-500 dark:text-blue-400 shrink-0 mt-0.5 uppercase tracking-wider leading-tight">ENG</span>
          <span className="text-[8px] text-blue-700 dark:text-blue-300 leading-tight">{e.msg}</span>
        </div>
      ))}
      {warnings.map((w, i) => (
        <div key={`warn-${i}`} className="flex items-start gap-1 px-1.5 py-1 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50">
          <AlertTriangle size={9} className="text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
          <span className="text-[8px] text-amber-700 dark:text-amber-400 leading-tight">{w.msg?.replace(/^Warning:\s*/i, '')}</span>
        </div>
      ))}
    </div>
  );

  if (status === 'running') {
    let remainingText = '';
    if (secondsLeft !== null) {
      remainingText = secondsLeft > 0 ? `~${secondsLeft}s left` : 'Finishing soon...';
    }
    return (
      <div className="flex flex-col gap-1 min-w-[130px] max-w-[220px]">
        <span className="bg-blue-50 text-blue-700 border border-blue-100 dark:bg-blue-950/20 dark:text-blue-450 dark:border-blue-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit animate-pulse">
          <RefreshCw size={10} className="text-blue-500 dark:text-blue-400 shrink-0 animate-spin" /> Running
        </span>
        <div className="space-y-0.5">
          <div className="flex justify-between text-[9px] text-slate-500 dark:text-slate-400 font-medium">
            <span className="truncate max-w-[120px]">{current_step || 'Processing...'}</span>
            <span>{progress_percent ?? 0}%</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1 overflow-hidden">
            <div className="bg-blue-500 h-1 rounded-full transition-all duration-500 ease-out" style={{ width: `${progress_percent ?? 0}%` }} />
          </div>
          {remainingText && <div className="text-[8px] text-slate-450 dark:text-slate-400 font-mono text-right">{remainingText}</div>}
        </div>
        {hasRunInfo && <RunInfoPanel />}
      </div>
    );
  }

  if (status === 'pending') {
    return (
      <span className="bg-amber-50 text-amber-700 border border-amber-100 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit animate-pulse">
        <RefreshCw size={10} className="text-amber-500 dark:text-amber-400 shrink-0 animate-spin" /> Pending
      </span>
    );
  }

  const badge = isPassed ? (
    <span className="bg-green-50 text-green-700 border border-green-100 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5">
      <CheckCircle size={10} className="text-green-500 dark:text-emerald-400 shrink-0" /> Passed
    </span>
  ) : hasAnomalies ? (
    <span className="bg-amber-50 text-amber-700 border border-amber-100 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5">
      <AlertTriangle size={10} className="text-amber-500 dark:text-amber-400 shrink-0" /> Mismatch
    </span>
  ) : (
    <span className="bg-red-50 text-red-700 border border-red-100 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5">
      <AlertTriangle size={10} className="text-red-500 dark:text-red-400 shrink-0" /> Failed
    </span>
  );

  if (!hasRunInfo) return badge;

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1 flex-wrap">
        {badge}
        <button
          type="button"
          onClick={() => setShowRunInfo(v => !v)}
          className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[8px] font-semibold border transition-colors cursor-pointer ${
            warnings.length > 0
              ? 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-800/40 hover:bg-amber-100 dark:hover:bg-amber-950/40'
              : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          {warnings.length > 0
            ? <><AlertTriangle size={7} /> {warnings.length} warn</>
            : <><Info size={7} /> info</>}
          <ChevronDown size={7} className={`ml-0.5 transition-transform duration-150 ${showRunInfo ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {showRunInfo && <RunInfoPanel />}
    </div>
  );
};

/* ── Interactive DQS Forecast Chart ─────────────────────────────────────── */
interface DQSPreds {
  dqs_history_14d: number[];
  dqs_forecast_7d: number[];
  forecast_trend: string;
  schema_change_velocity: number;
}

const DQSForecastChart: React.FC<{ preds: DQSPreds; obsLoading: boolean }> = ({ preds, obsLoading }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(true);
  const [showForecast, setShowForecast] = useState(true);
  const svgRef = useRef<SVGSVGElement>(null);

  const history: number[] = preds.dqs_history_14d || [];
  const forecast: number[] = preds.dqs_forecast_7d || [];
  const totalPoints = history.length + forecast.length;

  const W = 340;
  const H = 110;
  const pad = { top: 14, right: 14, bottom: 24, left: 30 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const allVals = [...history, ...forecast];
  const minVal = allVals.length ? Math.max(0, Math.min(75, Math.floor(Math.min(...allVals) - 2))) : 75;
  const maxVal = allVals.length ? Math.min(101, Math.ceil(Math.max(...allVals) + 1)) : 101;

  const getX = (i: number) => pad.left + (i * (chartW / Math.max(1, totalPoints - 1)));
  const getY = (v: number) => pad.top + chartH - ((v - minVal) / (maxVal - minVal)) * chartH;

  const allPoints = [
    ...history.map((val, i) => ({ val, x: getX(i), y: getY(val), isHistory: true, globalIdx: i })),
    ...forecast.map((val, i) => ({ val, x: getX(history.length + i), y: getY(val), isHistory: false, globalIdx: history.length + i })),
  ];

  let histPath = history.map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(v).toFixed(1)}`).join(' ');

  const lastHistX = history.length > 0 ? getX(history.length - 1) : pad.left;
  const lastHistY = history.length > 0 ? getY(history[history.length - 1]) : pad.top;
  let forePath = history.length > 0 ? `M ${lastHistX.toFixed(1)} ${lastHistY.toFixed(1)}` : '';
  forecast.forEach((v, i) => { forePath += ` L ${getX(history.length + i).toFixed(1)} ${getY(v).toFixed(1)}`; });

  const dqsColor = (v: number) => v >= 95 ? '#10b981' : v >= 90 ? '#f59e0b' : '#ef4444';
  const dayLabel = (gIdx: number) => gIdx < history.length ? `Day -${history.length - gIdx}` : `Day +${gIdx - history.length + 1}`;

  const hoveredPt = hoveredIdx !== null ? allPoints[hoveredIdx] : null;

  const gridLines = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0].filter(v => v >= minVal && v <= maxVal);

  if (obsLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin w-5 h-5 border-2 border-purple-400 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-purple-50 dark:bg-purple-950/20 flex items-center justify-center">
            <TrendingUp size={16} className="text-purple-600 dark:text-purple-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">7-Day DQS Quality Forecast</h3>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">ML projection based on 14d run history</p>
          </div>
        </div>
        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1 ${preds.forecast_trend === 'up' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400' : preds.forecast_trend === 'down' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400' : 'bg-slate-100 text-slate-500'}`}>
          {preds.forecast_trend === 'up' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
          Trend: {preds.forecast_trend}
        </span>
      </div>

      {/* Legend toggles + live value */}
      <div className="flex items-center gap-2 mb-2 shrink-0">
        <button
          onClick={() => setShowHistory(h => !h)}
          className={`flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all duration-150 ${showHistory ? 'border-blue-300 bg-blue-50 text-blue-600 dark:bg-blue-950/20 dark:border-blue-800 dark:text-blue-400' : 'border-slate-200 bg-slate-50 text-slate-400 dark:bg-slate-800 dark:border-slate-700 opacity-50'}`}
        >
          <span className="w-4 h-0.5 bg-blue-500 rounded inline-block" />
          History
        </button>
        <button
          onClick={() => setShowForecast(f => !f)}
          className={`flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all duration-150 ${showForecast ? 'border-purple-300 bg-purple-50 text-purple-600 dark:bg-purple-950/20 dark:border-purple-800 dark:text-purple-400' : 'border-slate-200 bg-slate-50 text-slate-400 dark:bg-slate-800 dark:border-slate-700 opacity-50'}`}
        >
          <span className="w-4 h-px bg-purple-500 rounded inline-block" style={{ borderTop: '2px dashed #a855f7', background: 'none' }} />
          Forecast
        </button>
        {hoveredPt && (
          <div className="ml-auto flex items-center gap-1.5 animate-pulse-once">
            <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono">{dayLabel(hoveredPt.globalIdx)}</span>
            <span className="text-[11px] font-black tabular-nums" style={{ color: dqsColor(hoveredPt.val) }}>{hoveredPt.val.toFixed(1)}%</span>
            <span className="text-[9px] px-1 rounded" style={{ background: dqsColor(hoveredPt.val) + '20', color: dqsColor(hoveredPt.val) }}>{hoveredPt.isHistory ? 'actual' : 'forecast'}</span>
          </div>
        )}
      </div>

      {/* Chart */}
      <div className="relative flex-1 min-h-0 w-full">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-full overflow-visible"
          style={{ cursor: 'crosshair' }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id="dqsHistGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="dqsForeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
            </linearGradient>
            <filter id="dqsGlowBlue" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="1" stdDeviation="2.5" floodColor="#3b82f6" floodOpacity="0.45" />
            </filter>
            <filter id="dqsGlowPurple" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="1" stdDeviation="2.5" floodColor="#a855f7" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Warning bands */}
          {90 >= minVal && 90 <= maxVal && (
            <rect x={pad.left} y={getY(90)} width={chartW} height={getY(Math.max(minVal, 80)) - getY(90)} fill="#fef3c7" fillOpacity="0.18" />
          )}
          {80 >= minVal && (
            <rect x={pad.left} y={getY(Math.min(80, maxVal))} width={chartW} height={H - pad.bottom - getY(Math.min(80, maxVal))} fill="#fee2e2" fillOpacity="0.18" />
          )}

          {/* Grid lines */}
          {gridLines.map(v => (
            <g key={v}>
              <line x1={pad.left} y1={getY(v)} x2={W - pad.right} y2={getY(v)} stroke="#e2e8f0" strokeWidth="0.8" strokeDasharray={v === 90 ? '4 3' : undefined} className="dark:stroke-slate-700/60" />
              <text x={pad.left - 4} y={getY(v) + 3.5} textAnchor="end" fontSize="7" fontWeight="700" fill="#94a3b8">{v}%</text>
            </g>
          ))}

          {/* History/Forecast divider */}
          <line x1={lastHistX} y1={pad.top} x2={lastHistX} y2={H - pad.bottom} stroke="#cbd5e1" strokeWidth="1" strokeDasharray="3 2" className="dark:stroke-slate-600" />
          <text x={lastHistX - 3} y={H - pad.bottom + 11} textAnchor="end" fontSize="6.5" fontWeight="800" fill="#64748b" letterSpacing="0.5">HISTORY</text>
          <text x={lastHistX + 3} y={H - pad.bottom + 11} textAnchor="start" fontSize="6.5" fontWeight="800" fill="#a855f7" letterSpacing="0.5">FORECAST</text>

          {/* Area fills */}
          {showHistory && history.length > 0 && (
            <path d={`${histPath} L ${lastHistX.toFixed(1)} ${(H - pad.bottom).toFixed(1)} L ${pad.left.toFixed(1)} ${(H - pad.bottom).toFixed(1)} Z`} fill="url(#dqsHistGrad)" />
          )}
          {showForecast && forecast.length > 0 && (
            <path d={`${forePath} L ${getX(totalPoints - 1).toFixed(1)} ${(H - pad.bottom).toFixed(1)} L ${lastHistX.toFixed(1)} ${(H - pad.bottom).toFixed(1)} Z`} fill="url(#dqsForeGrad)" />
          )}

          {/* Lines */}
          {showHistory && history.length > 0 && (
            <path d={histPath} fill="none" stroke="#3b82f6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" filter="url(#dqsGlowBlue)" />
          )}
          {showForecast && forecast.length > 0 && (
            <path d={forePath} fill="none" stroke="#a855f7" strokeWidth="2.2" strokeDasharray="5 3" strokeLinecap="round" strokeLinejoin="round" filter="url(#dqsGlowPurple)" />
          )}

          {/* Crosshair */}
          {hoveredPt && (
            <line x1={hoveredPt.x} y1={pad.top} x2={hoveredPt.x} y2={H - pad.bottom} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          )}

          {/* Data dots */}
          {showHistory && allPoints.filter(p => p.isHistory).map((pt, i) => {
            const isHov = hoveredIdx === pt.globalIdx;
            return (
              <circle key={`h${i}`} cx={pt.x} cy={pt.y} r={isHov ? 5 : 2.5}
                fill={isHov ? dqsColor(pt.val) : '#3b82f6'} stroke="white" strokeWidth={isHov ? 2 : 1}
                style={{ transition: 'r 0.12s ease, fill 0.12s ease' }} />
            );
          })}
          {showForecast && allPoints.filter(p => !p.isHistory).map((pt, i) => {
            const isHov = hoveredIdx === pt.globalIdx;
            return (
              <circle key={`f${i}`} cx={pt.x} cy={pt.y} r={isHov ? 5 : 2.5}
                fill={isHov ? dqsColor(pt.val) : '#a855f7'} stroke="white" strokeWidth={isHov ? 2 : 1}
                style={{ transition: 'r 0.12s ease, fill 0.12s ease' }} />
            );
          })}

          {/* Invisible hover zones */}
          {allPoints.map((pt, i) => (
            <rect key={`z${i}`}
              x={pt.x - (chartW / Math.max(1, totalPoints)) / 2}
              y={pad.top}
              width={chartW / Math.max(1, totalPoints)}
              height={chartH}
              fill="transparent"
              onMouseEnter={() => setHoveredIdx(i)}
            />
          ))}

          {/* Tooltip */}
          {hoveredPt && (() => {
            const tW = 56; const tH = 26;
            const tx = Math.max(pad.left, Math.min(W - pad.right - tW, hoveredPt.x - tW / 2));
            const ty = Math.max(pad.top, hoveredPt.y - tH - 8);
            return (
              <g>
                <rect x={tx} y={ty} width={tW} height={tH} rx="5" fill="#1e293b" opacity="0.92" />
                <rect x={tx} y={ty} width={tW} height={3} rx="2" fill={dqsColor(hoveredPt.val)} />
                <text x={tx + tW / 2} y={ty + 12} textAnchor="middle" fontSize="7" fontWeight="700" fill="#94a3b8">{dayLabel(hoveredPt.globalIdx)}</text>
                <text x={tx + tW / 2} y={ty + 22} textAnchor="middle" fontSize="9.5" fontWeight="900" fill={dqsColor(hoveredPt.val)}>{hoveredPt.val.toFixed(1)}%</text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 dark:text-slate-500 select-none mt-1 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 shrink-0">
        <span>Schema Change Velocity: <span className="text-slate-600 dark:text-slate-400">{preds.schema_change_velocity}</span> changes/mo</span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
          Warning: &lt;90% DQS
        </span>
      </div>
    </div>
  );
};

/* ── Main Component ──────────────────────────────────────────────────────── */
export const Dashboard: React.FC<DashboardProps> = ({ onCreatePipelineClick, onViewHistoryClick, currentUser, environment, environmentLabel }) => {
  const [envRole, setEnvRole] = useState<string>('viewer');

  useEffect(() => {
    if (!currentUser) return;
    const isGlobalAdmin = ['superadmin', 'tenant_admin'].includes(currentUser.role?.toLowerCase() || '');
    if (isGlobalAdmin) {
      setEnvRole('admin');
      return;
    }
    apiService.getUserEnvironmentPermissions(currentUser.id).then(perms => {
      const activePerm = perms.find((p: any) => p.environment_id === Number(environment));
      if (activePerm) {
        setEnvRole(activePerm.role);
      } else {
        setEnvRole(currentUser.role === 'viewer' ? 'viewer' : 'none');
      }
    }).catch(() => {
      setEnvRole(currentUser.role === 'viewer' ? 'viewer' : 'none');
    });
  }, [environment, currentUser]);

  const isViewer = currentUser?.role === 'viewer' || !['engineer', 'admin'].includes(envRole);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState('');
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('7d');
  const [heatmapDays, setHeatmapDays] = useState<number>(1);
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
    onConfirm: () => { }
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const jobsPerPage = 5;
  const [incidents, setIncidents] = useState<any[]>([]);
  const [obsMetrics, setObsMetrics] = useState<any>(null);
  const [obsLoading, setObsLoading] = useState<boolean>(true);
  const [hoveredHealthSegment, setHoveredHealthSegment] = useState<'healthy' | 'degraded' | 'unhealthy' | null>(null);
  const [hoveredFreshnessSegment, setHoveredFreshnessSegment] = useState<'on_time' | 'late' | 'critical' | null>(null);

  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [pipelineAction, setPipelineAction] = useState<{ type: 'clone' | 'export'; id: number } | null>(null);

  // Pipeline Sharing/Cloning States
  const [environments, setEnvironments] = useState<any[]>([]);
  const [showClonePipelineModal, setShowClonePipelineModal] = useState(false);
  const [pipelineToClone, setPipelineToClone] = useState<number | null>(null);
  const [pipelineNameToClone, setPipelineNameToClone] = useState('');
  const [pipelineSourceEnvId, setPipelineSourceEnvId] = useState<number | null>(null);
  const [selectedTargetEnvId, setSelectedTargetEnvId] = useState<number | null>(null);
  const [cloneLoading, setCloneLoading] = useState(false);

  const [selectedPipelines, setSelectedPipelines] = useState<Set<number>>(new Set());
  const [bulkRunning, setBulkRunning] = useState(false);
  const [showMineOnly, setShowMineOnly] = useState(false);
  const importFileRef = useRef<HTMLInputElement>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<Set<number>>(new Set());
  const [compareResult, setCompareResult] = useState<any>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);

  const [isGridMode, setIsGridMode] = useState<boolean>(() => {
    return localStorage.getItem('dequa_dashboard_grid_mode') === 'true';
  });

  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    return localStorage.getItem('dequa_onboarding_dismissed') === 'true';
  });
  const [onboardingOpen, setOnboardingOpen] = useState(true);

  // Callback ref: a plain ref in the effect deps never re-fires the effect when the
  // node mounts (refs attach after render), which left the heatmap spinner stuck
  // until an unrelated re-render. State-as-ref re-runs the effect the moment the
  // element exists.
  const [heatmapEl, setHeatmapEl] = useState<HTMLDivElement | null>(null);
  const [heatmapVisible, setHeatmapVisible] = useState(false);
  useEffect(() => {
    if (!heatmapEl || heatmapVisible) return;
    const obs = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setHeatmapVisible(true); obs.disconnect(); } }, { threshold: 0.1 });
    obs.observe(heatmapEl);
    return () => obs.disconnect();
  }, [heatmapEl, heatmapVisible]);

  const [taskCardsHidden, setTaskCardsHidden] = useState<boolean>(() => {
    return localStorage.getItem('dequa_task_cards_hidden') === 'true';
  });

  const defaultLayouts = {
    lg: [
      { i: 'kpis', x: 0, y: 0, w: 12, h: 3, minH: 2, maxH: 5 },
      { i: 'alerts', x: 0, y: 3, w: 5, h: 9, minH: 6 },
      { i: 'heatmap', x: 5, y: 3, w: 7, h: 9, minH: 5 },
      { i: 'obs_dqs', x: 0, y: 12, w: 6, h: 9, minH: 5 },
      { i: 'obs_sre', x: 6, y: 12, w: 6, h: 9, minH: 5 },
      { i: 'executions', x: 0, y: 21, w: 12, h: 11, minH: 6 },
      { i: 'obs_business', x: 0, y: 32, w: 6, h: 9, minH: 5 },
      { i: 'obs_forecast', x: 6, y: 32, w: 6, h: 9, minH: 5 },
      { i: 'health', x: 0, y: 41, w: 6, h: 9, minH: 5 },
      { i: 'freshness', x: 6, y: 41, w: 6, h: 9, minH: 5 },
    ]
  };

  const [layouts, setLayouts] = useState(() => {
    const saved = localStorage.getItem('dequa_dashboard_layouts');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // If saved layout has old widgets or is missing the new ones, reset to defaults
        const lgKeys = (parsed.lg ?? []).map((w: any) => w.i);
        const isOldLayout = lgKeys.some((k: string) => ['trends', 'funnel', 'gauge', 'accuracy'].includes(k));
        const isMissingNewObs = !lgKeys.includes('obs_dqs');
        if (isOldLayout || isMissingNewObs) {
          localStorage.removeItem('dequa_dashboard_layouts');
          return defaultLayouts;
        }
        return parsed;
      } catch { return defaultLayouts; }
    }
    return defaultLayouts;
  });

  const onLayoutChange = (currentLayout: any, allLayouts: any) => {
    setLayouts(allLayouts);
    localStorage.setItem('dequa_dashboard_layouts', JSON.stringify(allLayouts));
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setObsLoading(true);
      const tenantId = currentUser?.tenant_id ?? 1;
      const [pipesData, jobsData, incidentsData, obsData, envsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs(undefined, tenantId),
        apiService.getIncidents().catch(() => []),
        observabilityIntelligenceService.getDashboardMetrics().catch(err => {
          console.error("Failed to load observability metrics", err);
          return null;
        }),
        apiService.getEnvironments().catch(() => [])
      ]);
      setPipelines(pipesData);
      setEnvironments(envsData || []);
      setJobs(jobsData);
      setIncidents(incidentsData);
      setObsMetrics(obsData);
    } catch (e: any) {
      setError(e?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
      setObsLoading(false);
      setTimeout(() => setIsVisible(true), 60);
    }
  }, [currentUser, environment]);

  useEffect(() => { apiService.initialize().then(loadData); }, [loadData]);
  useEffect(() => { setJobPage(1); }, [jobs]);

  // Subscribe to WebSocket live job status updates
  useEffect(() => {
    const wsUrl = `${apiOrigin.replace(/^http/, 'ws')}/api/v1/pipelines/ws/jobs`;
    let socket: WebSocket | null = null;
    let reconnectTimeout: any = null;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        console.log("WebSocket connected to jobs stream in Dashboard");
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'job_update' && message.job) {
            const updatedJob = message.job;

            // Check if this job belongs to the current tenant
            if (currentUser?.tenant_id && updatedJob.tenant_id !== currentUser.tenant_id) {
              return;
            }

            const activeEnv = apiService.getEnvironment();
            if (updatedJob.environment_id != null && activeEnv && String(updatedJob.environment_id) !== activeEnv) {
              return;
            }

            setJobs(prev => {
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
          console.error("Error parsing job update WebSocket message:", e);
        }
      };

      socket.onclose = () => {
        console.log("WebSocket disconnected from jobs stream in Dashboard");
        if (isMounted) {
          reconnectTimeout = setTimeout(connect, 3000);
        }
      };

      socket.onerror = (err) => {
        console.error("WebSocket error on jobs stream in Dashboard:", err);
        socket?.close();
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (socket) socket.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [loadData, currentUser]);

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

  const handleClonePipeline = (pipelineId: number, pipelineName: string, envId: number) => {
    setPipelineToClone(pipelineId);
    setPipelineNameToClone(pipelineName);
    setPipelineSourceEnvId(envId);
    setSelectedTargetEnvId(null);
    setShowClonePipelineModal(true);
  };

  const handleConfirmClonePipeline = async () => {
    if (!pipelineToClone || !selectedTargetEnvId) return;
    setCloneLoading(true);
    try {
      await apiService.clonePipeline(pipelineToClone, selectedTargetEnvId);
      toast.success(`Pipeline "${pipelineNameToClone}" shared/cloned to target environment successfully.`);
      setShowClonePipelineModal(false);
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Clone failed');
    } finally {
      setCloneLoading(false);
    }
  };

  const handleExportPipeline = (pipelineId: number, pipelineName: string) => {
    setPipelineAction({ type: 'export', id: pipelineId });
    try {
      apiService.exportPipeline(pipelineId);
      toast.success(`Exporting "${pipelineName}"…`);
    } catch (err: any) {
      toast.error('Export failed', err?.message || 'Could not export pipeline.');
    } finally {
      setTimeout(() => setPipelineAction(null), 1000);
    }
  };

  const handleImportPipelineFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const config = JSON.parse(text);
      await apiService.importPipeline(
        1,
        config.source_connection_id || 0,
        config.target_connection_id || 0,
        config
      );
      toast.success('Pipeline imported successfully');
      loadData();
    } catch (err: any) {
      toast.error('Import failed', err?.message || 'Invalid pipeline export file.');
    } finally {
      if (importFileRef.current) importFileRef.current.value = '';
    }
  };

  const handleBulkRun = () => {
    if (selectedPipelines.size === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: `Run ${selectedPipelines.size} Pipeline${selectedPipelines.size !== 1 ? 's' : ''}`,
      message: `Trigger validation runs for ${selectedPipelines.size} selected pipeline${selectedPipelines.size !== 1 ? 's' : ''}?`,
      confirmText: 'Run Selected',
      variant: 'warning',
      onConfirm: async () => {
        setConfirmDialog(p => ({ ...p, isOpen: false }));
        setBulkRunning(true);
        try {
          await apiService.bulkRunPipelines(Array.from(selectedPipelines));
          toast.success(`Started ${selectedPipelines.size} pipeline run${selectedPipelines.size !== 1 ? 's' : ''}`);
          setSelectedPipelines(new Set());
          loadData();
        } catch (err: any) {
          toast.error('Bulk run failed', err?.message || 'Could not start bulk run.');
        } finally {
          setBulkRunning(false);
        }
      }
    });
  };

  const handlePublishPipeline = async (pipeline: Pipeline) => {
    try {
      await apiService.updatePipeline(pipeline.id, { is_private: false });
      setPipelines(prev => prev.map(p => p.id === pipeline.id ? { ...p, is_private: false } : p));
      toast.success('Pipeline published', `"${pipeline.name}" is now visible to your whole tenant.`);
    } catch (err: any) {
      toast.error('Publish failed', err?.message || 'Could not publish pipeline.');
    }
  };

  const togglePipelineSelection = (pipelineId: number) => {
    setSelectedPipelines(prev => {
      const next = new Set(prev);
      if (next.has(pipelineId)) next.delete(pipelineId); else next.add(pipelineId);
      return next;
    });
  };

  const toggleAllPipelines = () => {
    if (selectedPipelines.size === pipelines.length) {
      setSelectedPipelines(new Set());
    } else {
      setSelectedPipelines(new Set(pipelines.map(p => p.id)));
    }
  };

  const toggleJobSelection = (jobId: number) => {
    setSelectedJobIds(prev => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else if (next.size < 2) {
        next.add(jobId);
      } else {
        next.clear();
        next.add(jobId);
      }
      return next;
    });
  };

  const handleCompareJobs = async () => {
    const [jobA, jobB] = Array.from(selectedJobIds);
    if (!jobA || !jobB) return;
    setCompareLoading(true);
    setCompareModalOpen(true);
    try {
      const result = await apiService.compareJobs(jobA, jobB);
      setCompareResult(result);
    } catch (err: any) {
      toast.error('Compare failed', err?.message || 'Could not compare jobs.');
      setCompareModalOpen(false);
    } finally {
      setCompareLoading(false);
    }
  };

  const pipelineNameById = useMemo(() => {
    const map = new Map<number, string>();
    pipelines.forEach(p => map.set(p.id, p.name));
    return map;
  }, [pipelines]);
  const getPipelineName = (id: number) => pipelineNameById.get(id) || 'Unknown Pipeline';

  const getJobMetrics = (job: Job) => {
    const rc = job.results?.find(r => r.metric_name === 'row_count');
    const sourceRows = rc ? parseInt(rc.source_value) || 0 : (job.pipeline_id === 1 ? 4 : 99999);
    const targetRows = rc ? parseInt(rc.target_value) || 0 : (job.status === 'passed' ? sourceRows : sourceRows + 1);
    const matchPct = sourceRows > 0
      ? Math.max(0, Math.min(100, ((1 - Math.abs(sourceRows - targetRows) / Math.max(sourceRows, targetRows)) * 100))).toFixed(2)
      : '0.00';
    return { sourceRows, targetRows, matchPct };
  };

  /* ── Stats (one pass over jobs, recomputed only when jobs change) ── */
  const { totalRuns, passedRuns, failedRuns, successRate, totalRows, avgMatchRate } = useMemo(() => {
    let passed = 0, failed = 0, rows = 0, matchSum = 0;
    jobs.forEach(j => {
      if (j.status === 'passed') passed++;
      else if (j.status === 'failed') failed++;
      const m = getJobMetrics(j);
      rows += m.sourceRows;
      matchSum += parseFloat(m.matchPct);
    });
    const total = jobs.length;
    return {
      totalRuns: total,
      passedRuns: passed,
      failedRuns: failed,
      successRate: total > 0 ? (passed / total * 100).toFixed(2) : '100.00',
      totalRows: rows,
      avgMatchRate: total > 0 ? (matchSum / total).toFixed(2) : '100.00',
    };
  }, [jobs]);

  /* ── Yesterday stats + 7-day sparkline data ── */
  const { yesterdayStats, sparklines } = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
    const ydayStart = new Date(todayStart); ydayStart.setDate(ydayStart.getDate() - 1);
    const ydayEnd = new Date(todayStart);

    const ydayJobs = jobs.filter(j => {
      const t = new Date(j.started_at).getTime();
      return t >= ydayStart.getTime() && t < ydayEnd.getTime();
    });
    const todayJobs = jobs.filter(j => new Date(j.started_at).getTime() >= todayStart.getTime());

    const pct = (a: number, b: number) => b === 0 ? null : Math.round(((a - b) / b) * 100);

    const ydayPassed = ydayJobs.filter(j => j.status === 'passed').length;
    const todayPassed = todayJobs.filter(j => j.status === 'passed').length;
    const ydayFailed = ydayJobs.filter(j => j.status === 'failed').length;
    const todayFailed = todayJobs.filter(j => j.status === 'failed').length;
    const ydaySR = ydayJobs.length > 0 ? (ydayPassed / ydayJobs.length) * 100 : null;
    const todaySR = todayJobs.length > 0 ? (todayPassed / todayJobs.length) * 100 : null;

    // 7-day sparklines: one value per day, newest last
    const spark = (fn: (dayJobs: Job[]) => number) =>
      Array.from({ length: 7 }, (_, i) => {
        const ds = new Date(todayStart); ds.setDate(ds.getDate() - (6 - i));
        const de = new Date(ds); de.setDate(de.getDate() + 1);
        const dj = jobs.filter(j => { const t = new Date(j.started_at).getTime(); return t >= ds.getTime() && t < de.getTime(); });
        return fn(dj);
      });

    return {
      yesterdayStats: {
        runsDiff: pct(todayJobs.length, ydayJobs.length),
        srDiff: ydaySR !== null && todaySR !== null ? Math.round(todaySR - ydaySR) : null,
        failDiff: pct(todayFailed, ydayFailed),
      },
      sparklines: {
        runs: spark(dj => dj.length),
        sr: spark(dj => dj.length > 0 ? Math.round((dj.filter(j => j.status === 'passed').length / dj.length) * 100) : 0),
        rows: spark(dj => dj.reduce((s, j) => s + getJobMetrics(j).sourceRows, 0)),
        failed: spark(dj => dj.filter(j => j.status === 'failed').length),
      },
    };
  }, [jobs]);

  const getJobPriority = (job: Job) => {
    return job.id % 3 === 0 ? 'high' : job.id % 2 === 0 ? 'low' : 'medium';
  };

  /* ── Pagination ── */
  const sortedJobs = useMemo(
    () => [...jobs].sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()),
    [jobs]
  );
  const filteredJobs = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return sortedJobs.filter(job => {
      const pipeName = (pipelineNameById.get(job.pipeline_id) || 'Unknown Pipeline').toLowerCase();
      const matchesSearch = pipeName.includes(term) || `job #${job.id}`.includes(term);

      const matchesStatus = statusFilter === 'all' || job.status === statusFilter;

      const priority = getJobPriority(job);
      const matchesPriority = priorityFilter === 'all' || priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [sortedJobs, pipelineNameById, searchTerm, statusFilter, priorityFilter]);
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / jobsPerPage));
  const pagedJobs = filteredJobs.slice((jobPage - 1) * jobsPerPage, jobPage * jobsPerPage);

  /* ── Trend chart data (last 7/30/90 days) ──
     Jobs are bucketed by day in ONE pass instead of re-filtering the whole
     jobs array per day (was O(jobs × 90) on every render). */
  const dayCount = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
  const trendData = useMemo(() => {
    const buckets = new Map<string, { total: number; passed: number; failed: number; matchSum: number }>();
    jobs.forEach(j => {
      const jd = new Date(j.started_at);
      const key = `${jd.getFullYear()}-${jd.getMonth()}-${jd.getDate()}`;
      let b = buckets.get(key);
      if (!b) { b = { total: 0, passed: 0, failed: 0, matchSum: 0 }; buckets.set(key, b); }
      b.total++;
      if (j.status === 'passed') b.passed++;
      else if (j.status === 'failed') b.failed++;
      b.matchSum += parseFloat(getJobMetrics(j).matchPct);
    });

    return Array.from({ length: dayCount }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (dayCount - 1 - i));
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const b = buckets.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
      return {
        label,
        total: b?.total ?? 0,
        passed: b?.passed ?? 0,
        failed: b?.failed ?? 0,
        avgMatchRate: b && b.total > 0 ? Math.round(b.matchSum / b.total) : null,
      };
    });
  }, [jobs, dayCount]);

  // null = no runs that day (skipped in chart); number = actual accuracy (data quality score)
  const accuracyData = trendData.map(d => d.avgMatchRate);

  /* ── CSV export ── */
  const handleExport = async () => {
    setExporting('csv');
    try {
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
    } catch (err: any) {
      toast.error('Export failed', err?.message || 'Could not export CSV.');
    } finally {
      setExporting(null);
    }
  };

  /* Exports the FULL filtered executions list (not just the current page) as CSV */
  const handleExportExecutionsCsv = () => {
    const rows = [
      ['Job ID', 'Pipeline', 'Status', 'Started At', 'Completed At', 'Progress %'],
      ...filteredJobs.map(j => [
        j.id,
        getPipelineName(j.pipeline_id),
        j.status,
        fmtDate(j.started_at),
        j.completed_at ? fmtDate(j.completed_at) : '',
        j.progress_percent ?? '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `dequa-executions-${new Date().toISOString().split('T')[0]}.csv` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = async () => {
    setExporting('pdf');
    try {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        toast.error('Export failed', 'Please allow popups to export the PDF report.');
        setExporting(null);
        return;
      }

      const todayStr = new Date().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });

      const pdfTrendData = Array.from({ length: 30 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (29 - i));
        const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const dayJobs = jobs.filter(j => {
          const jd = new Date(j.started_at);
          return jd.getDate() === d.getDate() && jd.getMonth() === d.getMonth() && jd.getFullYear() === d.getFullYear();
        });

        const dayMatchRates = dayJobs.map(j => parseFloat(getJobMetrics(j).matchPct));
        const avgMatchRate = dayMatchRates.length > 0
          ? Math.round(dayMatchRates.reduce((acc, v) => acc + v, 0) / dayMatchRates.length)
          : null;

        return { label, avgMatchRate };
      });

      const pdfAccuracyData = pdfTrendData.map(d => d.avgMatchRate);

      const W = 800;
      const H = 200;
      const padding = { top: 20, right: 35, bottom: 30, left: 55 };
      const chartW = W - padding.left - padding.right;
      const chartH = H - padding.top - padding.bottom;

      const activePts = pdfAccuracyData
        .map((v, i) => v !== null ? { x: padding.left + (i / 29) * chartW, v } : null)
        .filter((p): p is { x: number; v: number } => p !== null);

      const yScale = (v: number) => padding.top + chartH - ((v - 70) / 30) * chartH;

      let curvePath = '';
      if (activePts.length > 0) {
        curvePath = `M ${activePts[0].x} ${yScale(activePts[0].v)}`;
        for (let i = 1; i < activePts.length; i++) {
          curvePath += ` L ${activePts[i].x} ${yScale(activePts[i].v)}`;
        }
      }

      const y95 = yScale(95);
      const y80 = yScale(80);

      const svgGridLines = [70, 80, 90, 100].map(val => {
        const y = yScale(val);
        return `
        <line x1="${padding.left}" y1="${y}" x2="${W - padding.right}" y2="${y}" stroke="#e2e8f0" stroke-width="0.8" />
        <text x="${padding.left - 10}" y="${y + 3}" text-anchor="end" font-size="8" fill="#94a3b8" font-family="monospace">${val}%</text>
      `;
      }).join('');

      const svgPoints = activePts.map(pt => `
      <circle cx="${pt.x}" cy="${yScale(pt.v)}" r="3" fill="#10b981" stroke="#ffffff" stroke-width="1" />
    `).join('');

      const chartSvg = activePts.length > 0 ? `
      <svg viewBox="0 0 ${W} ${H}" style="width: 100%; height: 160px;">
        <line x1="${padding.left}" y1="${y95}" x2="${W - padding.right}" y2="${y95}" stroke="#10b981" stroke-width="1" stroke-dasharray="4 3" />
        <text x="${W - padding.right + 5}" y="${y95 + 3}" font-size="7" fill="#10b981" font-weight="bold">95% SLA</text>

        <line x1="${padding.left}" y1="${y80}" x2="${W - padding.right}" y2="${y80}" stroke="#ef4444" stroke-width="1" stroke-dasharray="4 3" />
        <text x="${W - padding.right + 5}" y="${y80 + 3}" font-size="7" fill="#ef4444" font-weight="bold">80% WARN</text>

        ${svgGridLines}
        <path d="${curvePath}" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" />
        ${svgPoints}

        <text x="${padding.left}" y="${H - 10}" font-size="8" fill="#94a3b8">${pdfTrendData[0]?.label}</text>
        <text x="${padding.left + chartW / 2}" y="${H - 10}" text-anchor="middle" font-size="8" fill="#94a3b8">${pdfTrendData[15]?.label}</text>
        <text x="${W - padding.right}" y="${H - 10}" text-anchor="end" font-size="8" fill="#94a3b8">${pdfTrendData[29]?.label}</text>
      </svg>
    ` : `
      <div style="text-align: center; color: #94a3b8; font-size: 11px; padding: 40px 0;">No trend data available for the last 30 days</div>
    `;

      const slaRowsHtml = pipelines.map(p => {
        const isScheduled = !!p.is_scheduled;
        const intervalLabel = p.is_scheduled ? (p.schedule_interval || 'Scheduled') : 'Manual';

        const pJobs = jobs.filter(j => j.pipeline_id === p.id);
        const totalJobs = pJobs.length;
        const passedJobs = pJobs.filter(j => j.status === 'passed').length;
        const rate = totalJobs > 0 ? Math.round((passedJobs / totalJobs) * 100) : 100;

        let statusText = 'Compliant';
        let badgeClass = 'badge-success';
        if (rate < 80) {
          statusText = 'Breach';
          badgeClass = 'badge-danger';
        } else if (rate < 95) {
          statusText = 'Degraded';
          badgeClass = 'badge-warning';
        }

        return `
        <tr>
          <td style="font-weight: 600;">${p.name}</td>
          <td><span class="badge ${p.is_scheduled ? 'badge-info' : 'badge-gray'}">${intervalLabel}</span></td>
          <td style="font-family: monospace;">${p.is_scheduled ? 'Active' : 'Inactive'}</td>
          <td style="font-weight: 700; font-family: 'JetBrains Mono', monospace;">${rate}%</td>
          <td><span class="badge ${badgeClass}">${statusText}</span></td>
        </tr>
      `;
      }).join('');

      const failedJobs = jobs.filter(j => j.status === 'failed').slice(0, 5);
      let failedJobsHtml = '';
      if (failedJobs.length > 0) {
        failedJobsHtml = `
        <div class="section-title">🚨 Recent Anomalies & Failures</div>
        <table>
          <thead>
            <tr>
              <th>Workflow</th>
              <th>Job ID</th>
              <th>Executed At</th>
              <th>Match %</th>
              <th>Anomaly Details</th>
            </tr>
          </thead>
          <tbody>
            ${failedJobs.map(j => {
          const pipeName = getPipelineName(j.pipeline_id);
          const m = getJobMetrics(j);
          const dateStr = fmtDate(j.started_at);
          return `
                <tr>
                  <td style="font-weight: 600; color: #b91c1c;">${pipeName}</td>
                  <td style="font-family: monospace;">#${j.id}</td>
                  <td>${dateStr}</td>
                  <td style="font-weight: 700; color: #b91c1c; font-family: 'JetBrains Mono', monospace;">${m.matchPct}%</td>
                  <td style="color: #64748b; font-size: 10px;">Value mismatch or row count discrepancy detected.</td>
                </tr>
              `;
        }).join('')}
          </tbody>
        </table>
      `;
      } else {
        failedJobsHtml = `
        <div class="section-title">🚨 Recent Anomalies & Failures</div>
        <div style="padding: 15px; border: 1px dashed #cbd5e1; border-radius: 8px; text-align: center; color: #64748b; font-size: 11px;">
          No validation failures or anomalies detected in recent executions. All pipelines running successfully.
        </div>
      `;
      }

      const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Dequa ETL - Executive Data Quality Report</title>
        <meta charset="utf-8" />
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@700&display=swap');
          body {
            font-family: 'Inter', sans-serif;
            color: #1e293b;
            background-color: #ffffff;
            margin: 0;
            padding: 40px;
            font-size: 12px;
            line-height: 1.5;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          @media print {
            body {
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 20px;
            margin-bottom: 25px;
          }
          .brand {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          .brand-logo {
            width: 24px;
            height: 24px;
            background: linear-gradient(135deg, #4f46e5, #2563eb);
            border-radius: 6px;
          }
          .brand-name {
            font-size: 18px;
            font-weight: 800;
            color: #0f172a;
          }
          .report-title {
            font-size: 14px;
            font-weight: 700;
            color: #4f46e5;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-top: 5px;
          }
          .metadata {
            text-align: right;
            font-size: 10px;
            color: #64748b;
          }
          .kpi-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 15px;
            margin-bottom: 25px;
          }
          .kpi-card {
            border: 1px solid #e2e8f0;
            border-left: 4px solid #3b82f6;
            border-radius: 10px;
            padding: 12px 15px;
            background: #f8fafc;
          }
          .kpi-card.success {
            border-left-color: #10b981;
          }
          .kpi-card.match {
            border-left-color: #8b5cf6;
          }
          .kpi-card.rows {
            border-left-color: #f97316;
          }
          .kpi-label {
            font-size: 9px;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.05em;
          }
          .kpi-value {
            font-size: 20px;
            font-weight: 800;
            color: #0f172a;
            margin-top: 4px;
            font-family: 'JetBrains Mono', monospace;
          }
          .section-title {
            font-size: 11px;
            font-weight: 800;
            color: #0f172a;
            margin-top: 25px;
            margin-bottom: 12px;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 5px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
          }
          th {
            background-color: #f8fafc;
            color: #475569;
            font-size: 9px;
            font-weight: 700;
            text-transform: uppercase;
            padding: 8px 10px;
            text-align: left;
            border-bottom: 1.5px solid #e2e8f0;
          }
          td {
            padding: 8px 10px;
            border-bottom: 1px solid #f1f5f9;
            color: #334155;
          }
          .badge {
            display: inline-block;
            padding: 2px 6px;
            border-radius: 4px;
            font-size: 8px;
            font-weight: 700;
            text-transform: uppercase;
          }
          .badge-success { background-color: #d1fae5; color: #065f46; }
          .badge-warning { background-color: #fef3c7; color: #92400e; }
          .badge-danger { background-color: #fee2e2; color: #991b1b; }
          .badge-info { background-color: #dbeafe; color: #1e40af; }
          .badge-gray { background-color: #f1f5f9; color: #475569; }

          .chart-box {
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 15px;
            background-color: #ffffff;
            margin-bottom: 20px;
          }
          .footer {
            margin-top: 40px;
            border-top: 1px solid #e2e8f0;
            padding-top: 15px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 9px;
            color: #94a3b8;
          }
          .btn-print {
            background-color: #4f46e5;
            color: white;
            border: none;
            padding: 8px 16px;
            font-size: 11px;
            font-weight: 700;
            border-radius: 6px;
            cursor: pointer;
            box-shadow: 0 2px 4px rgba(79, 70, 229, 0.15);
            transition: all 0.2s;
          }
          .btn-print:hover {
            background-color: #4338ca;
          }
        </style>
      </head>
      <body>
        <div style="display: flex; justify-content: flex-end; margin-bottom: 15px;" class="no-print">
          <button onclick="window.print()" class="btn-print">⎙ Print / Save as PDF</button>
        </div>

        <div class="header">
          <div>
            <div class="brand">
              <svg width="26" height="26" viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="140" height="140" rx="30" fill="#23234A"/>
                <rect x="37" y="35" width="14" height="70" rx="7" fill="#FFFFFF"/>
                <rect x="57" y="36" width="19" height="4" rx="2" fill="#AFA9EC"/>
                <rect x="57" y="44" width="34" height="4" rx="2" fill="#AFA9EC"/>
                <rect x="57" y="52" width="41" height="4" rx="2" fill="#AFA9EC"/>
                <rect x="57" y="60" width="45" height="4" rx="2" fill="#AFA9EC"/>
                <rect x="57" y="68" width="46" height="4" rx="2" fill="#FFFFFF"/>
                <rect x="57" y="76" width="45" height="4" rx="2" fill="#AFA9EC"/>
                <rect x="57" y="84" width="41" height="4" rx="2" fill="#AFA9EC"/>
                <rect x="57" y="92" width="34" height="4" rx="2" fill="#AFA9EC"/>
                <rect x="57" y="100" width="19" height="4" rx="2" fill="#AFA9EC"/>
              </svg>
              <div class="brand-name">Dequa ETL</div>
            </div>
            <div class="report-title">Data Quality Executive Summary</div>
          </div>
          <div class="metadata">
            <div><strong>Date Generated:</strong> ${todayStr}</div>
            <div><strong>Environment:</strong> ${environmentLabel || environment}</div>
            <div><strong>Operator:</strong> ${currentUser?.email || 'System'}</div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Total Executions</div>
            <div class="kpi-value">${totalRuns}</div>
          </div>
          <div class="kpi-card success">
            <div class="kpi-label">SLA Compliance</div>
            <div class="kpi-value">${successRate}%</div>
          </div>
          <div class="kpi-card match">
            <div class="kpi-label">Average Match Rate</div>
            <div class="kpi-value">${avgMatchRate}%</div>
          </div>
          <div class="kpi-card rows">
            <div class="kpi-label">Records Reconciled</div>
            <div class="kpi-value">${fmt(totalRows)}</div>
          </div>
        </div>

        <div class="section-title">📈 Data Quality Trend (Last 30 Days)</div>
        <div class="chart-box">
          ${chartSvg}
        </div>

        <div class="section-title">📋 SLA Compliance Grid</div>
        <table>
          <thead>
            <tr>
              <th>Pipeline Name</th>
              <th>Trigger Type</th>
              <th>Status</th>
              <th>Compliance Rate</th>
              <th>Overall SLA</th>
            </tr>
          </thead>
          <tbody>
            ${slaRowsHtml}
          </tbody>
        </table>

        ${failedJobsHtml}

        <div class="footer">
          <div>Dequa Data Quality Platform • Confidential • Internal Use Only</div>
          <div>Page 1 of 1</div>
        </div>

        <script>
          window.addEventListener('DOMContentLoaded', () => {
            setTimeout(() => {
              window.print();
            }, 500);
          });
        </script>
      </body>
      </html>
    `;

      printWindow.document.write(htmlContent);
      printWindow.document.close();
    } catch (err: any) {
      toast.error('Export failed', err?.message || 'Could not export PDF report.');
    } finally {
      setExporting(null);
    }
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
              top: `10px`,
              transform: 'translateX(-50%)',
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
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[300px]">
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
              top: `10px`,
              transform: 'translateX(-50%)',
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

        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[350px]">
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
          <span className="text-[7.5px] font-bold text-slate-800 dark:text-slate-100 tracking-tight leading-none">
            {value.toFixed(0)}%
          </span>
          <span className="text-[4px] text-slate-400 font-bold uppercase leading-none mt-0.5">avg</span>
        </div>
      </div>
    );
  };

  /* ── MonSun Heatmap (Dynamic Days) ── */
  /* ── Per-pipeline hourly heatmap ── */
  const PipelineHourlyHeatmap: React.FC<{ jobsList: Job[]; pipelinesList: Pipeline[]; hours: number }> = ({ jobsList, pipelinesList, hours }) => {
    const cols = hours <= 24 ? 12 : hours <= 168 ? 7 : 30;
    const colLabels: string[] = hours <= 24
      ? Array.from({ length: 12 }, (_, i) => String(i * 2).padStart(2, '0'))
      : hours <= 168
        ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
        : Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (29 - i)); return String(d.getDate()); });

    // One pass over jobs instead of re-filtering the full list for every cell
    const jobsByPipe = React.useMemo(() => {
      const map = new Map<number, { t: number; passed: boolean }[]>();
      jobsList.forEach(j => {
        const entry = { t: new Date(j.started_at).getTime(), passed: j.status === 'passed' };
        const list = map.get(j.pipeline_id);
        if (list) list.push(entry); else map.set(j.pipeline_id, [entry]);
      });
      return map;
    }, [jobsList]);

    const getCellStatus = (pipelineId: number, colIdx: number): 'success' | 'warn' | 'fail' | 'none' => {
      const now = new Date();
      let start: Date, end: Date;
      if (hours <= 24) {
        start = new Date(now); start.setHours(colIdx * 2, 0, 0, 0);
        end = new Date(start); end.setHours(start.getHours() + 2);
      } else if (hours <= 168) {
        start = new Date(now); start.setDate(start.getDate() - (6 - colIdx)); start.setHours(0, 0, 0, 0);
        end = new Date(start); end.setDate(end.getDate() + 1);
      } else {
        start = new Date(now); start.setDate(start.getDate() - (29 - colIdx)); start.setHours(0, 0, 0, 0);
        end = new Date(start); end.setDate(end.getDate() + 1);
      }
      const pipeJobs = jobsByPipe.get(pipelineId);
      if (!pipeJobs) return 'none';
      const s = start.getTime(), e = end.getTime();
      let total = 0, passed = 0;
      pipeJobs.forEach(j => { if (j.t >= s && j.t < e) { total++; if (j.passed) passed++; } });
      if (total === 0) return 'none';
      const rate = (passed / total) * 100;
      if (rate === 100) return 'success';
      if (rate >= 50) return 'warn';
      return 'fail';
    };

    const shown = pipelinesList.slice(0, 8);

    return (
      <div className="w-full flex flex-col gap-1.5 select-none">
        {/* Column labels */}
        <div className="flex pl-[110px] gap-[3px]">
          {colLabels.map((lbl, i) => (
            <div key={i} className="flex-1 text-center text-[9px] font-bold text-slate-400 dark:text-slate-500 truncate">{lbl}</div>
          ))}
        </div>
        {/* Pipeline rows */}
        {shown.length === 0 ? (
          <div className="text-center text-xs text-slate-400 py-8">No pipelines configured</div>
        ) : shown.map(p => (
          <div key={p.id} className="flex items-center gap-[3px]">
            <div className="w-[106px] text-right pr-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400 truncate shrink-0">{p.name}</div>
            {Array.from({ length: cols }, (_, ci) => {
              const status = getCellStatus(p.id, ci);
              const cls = status === 'success' ? 'bg-emerald-500'
                : status === 'warn' ? 'bg-amber-400'
                  : status === 'fail' ? 'bg-red-500'
                    : 'bg-slate-100 dark:bg-slate-800';
              return (
                <div key={ci} title={`${p.name} — col ${ci}: ${status}`}
                  className={`flex-1 rounded-[3px] cursor-pointer transition-colors hover:opacity-75 ${cls}`}
                  style={{ height: 16 }}
                />
              );
            })}
          </div>
        ))}
      </div>
    );
  };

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
    const todayDay = today.getDay();
    const diffToMonCurrent = todayDay === 0 ? 6 : todayDay - 1;
    const currentMonday = new Date(today);
    currentMonday.setDate(currentMonday.getDate() - diffToMonCurrent);
    currentMonday.setHours(0, 0, 0, 0);
    const startDay = new Date(currentMonday);
    startDay.setDate(startDay.getDate() - (WEEKS - 1) * 7);

    const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const todayMidnight = new Date(); todayMidnight.setHours(0, 0, 0, 0);

    return (
      <div className="w-full flex gap-2 select-none mt-1">
        {/* Day-name labels */}
        <div className="flex flex-col shrink-0" style={{ gap: '3px', paddingTop: '18px' }}>
          {daysOfWeek.map((dayName, dIdx) => (
            <div key={dayName} className="text-[9px] font-bold text-slate-400 dark:text-slate-500 w-7 text-right flex items-center justify-end" style={{ height: '14px' }}>
              {dIdx % 2 === 0 ? dayName : ''}
            </div>
          ))}
        </div>

        {/* Week columns — flex-1 so they stretch to fill container width */}
        <div className="flex-1 min-w-0 flex flex-col" style={{ gap: '3px' }}>
          {/* Month labels row */}
          <div className="flex" style={{ gap: '3px', height: '15px' }}>
            {Array.from({ length: WEEKS }).map((_, wIdx) => {
              const weekStart = new Date(startDay);
              weekStart.setDate(weekStart.getDate() + wIdx * 7);
              const show = weekStart.getDate() <= 7;
              return (
                <div key={wIdx} className="flex-1 min-w-0 text-[9px] font-bold text-slate-400 dark:text-slate-500 leading-none overflow-hidden">
                  {show ? weekStart.toLocaleDateString('en-US', { month: 'short' }) : ''}
                </div>
              );
            })}
          </div>

          {/* Day rows */}
          {daysOfWeek.map((_, dIdx) => (
            <div key={dIdx} className="flex" style={{ gap: '3px' }}>
              {Array.from({ length: WEEKS }).map((_, wIdx) => {
                const cellDate = new Date(startDay);
                cellDate.setDate(cellDate.getDate() + wIdx * 7 + dIdx);
                const cellMidnight = new Date(cellDate); cellMidnight.setHours(0, 0, 0, 0);
                const isFuture = cellMidnight.getTime() > todayMidnight.getTime();
                const passRate = isFuture ? null : getDayPassRate(cellDate);

                let cellColor = 'bg-slate-100 dark:bg-slate-800/80';
                let tooltipText = isFuture
                  ? `${cellDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: Future`
                  : `${cellDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: No runs`;

                if (passRate !== null) {
                  cellColor = passRate === 100
                    ? 'bg-emerald-500 hover:bg-emerald-400'
                    : passRate >= 80
                      ? 'bg-emerald-300 dark:bg-emerald-450 hover:bg-emerald-200'
                      : passRate >= 50
                        ? 'bg-amber-500 hover:bg-amber-400'
                        : 'bg-rose-500 hover:bg-rose-400';
                  tooltipText = `${cellDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${passRate.toFixed(0)}%`;
                }

                return (
                  <div
                    key={wIdx}
                    title={tooltipText}
                    className={`flex-1 min-w-0 rounded-[3px] cursor-pointer transition-colors duration-150 relative group/cell ${cellColor}`}
                    style={{ height: '14px' }}
                  >
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 bg-slate-900/95 border border-slate-700/60 text-white text-[9px] rounded-lg shadow-xl font-bold z-20 pointer-events-none opacity-0 group-hover/cell:opacity-100 transition-opacity whitespace-nowrap">
                      {tooltipText}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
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
            <text x={cx} y={cy - r - 6} textAnchor="middle" fontSize="6" fill="#94a3b8" fontWeight="700">50%</text>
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

  /* ── Anomaly Heatmap Calendar (A2) ── */
  const AnomalyCalendarHeatmap: React.FC<{ jobsList: Job[] }> = ({ jobsList }) => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const startDate = new Date(today);
    startDate.setDate(today.getDate() - 364); // last 365 days
    const startDayOfWeek = startDate.getDay(); // 0 = Sun, 1 = Mon, etc.

    const calendarStart = new Date(startDate);
    calendarStart.setDate(startDate.getDate() - startDayOfWeek);
    calendarStart.setHours(0, 0, 0, 0);

    const totalDays = Math.ceil((today.getTime() - calendarStart.getTime()) / (1000 * 60 * 60 * 24));

    // Group into weeks (columns)
    const weeksList: Date[][] = [];
    let currentWeek: Date[] = [];

    for (let i = 0; i < totalDays; i++) {
      const d = new Date(calendarStart);
      d.setDate(calendarStart.getDate() + i);
      currentWeek.push(d);
      if (currentWeek.length === 7) {
        weeksList.push(currentWeek);
        currentWeek = [];
      }
    }
    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        const last = currentWeek[currentWeek.length - 1];
        const next = new Date(last);
        next.setDate(last.getDate() + 1);
        currentWeek.push(next);
      }
      weeksList.push(currentWeek);
    }

    const getDayFailures = (date: Date) => {
      const dayJobs = jobsList.filter(j => {
        const jd = new Date(j.started_at);
        return jd.getDate() === date.getDate() && jd.getMonth() === date.getMonth() && jd.getFullYear() === date.getFullYear();
      });
      return dayJobs.filter(j => j.status === 'failed').length;
    };

    // Calculate month headers with spans
    const monthHeaders: { label: string; colSpan: number }[] = [];
    let currentMonth = -1;
    let colSpan = 0;

    weeksList.forEach((week) => {
      const sundayMonth = week[0].getMonth();
      if (sundayMonth !== currentMonth) {
        if (colSpan > 0) {
          monthHeaders[monthHeaders.length - 1].colSpan = colSpan;
        }
        monthHeaders.push({
          label: week[0].toLocaleDateString('en-US', { month: 'short' }),
          colSpan: 1
        });
        currentMonth = sundayMonth;
        colSpan = 1;
      } else {
        colSpan++;
      }
    });
    if (monthHeaders.length > 0 && colSpan > 0) {
      monthHeaders[monthHeaders.length - 1].colSpan = colSpan;
    }

    // Statistics
    const allFailures = jobsList.filter(j => j.status === 'failed');
    const totalAnomalies = allFailures.length;

    const failedDaysSet = new Set(allFailures.map(j => {
      const d = new Date(j.started_at);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    }));
    const activeFailedDays = failedDaysSet.size;

    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 transition-all duration-200 card-hover shadow-sm mt-6" style={fadeIn(480)}>
        {/* Header */}
        <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-red-50 to-red-100 dark:from-red-950/30 dark:to-red-900/20 flex items-center justify-center shrink-0 shadow-sm">
              <AlertTriangle size={18} className="text-red-500 dark:text-red-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Anomaly Heatmap Calendar</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Daily pipeline failure density · last 365 days</p>
            </div>
          </div>
          <div className="flex items-center gap-2 select-none">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30">
              <span className="text-[11px] font-bold text-red-600 dark:text-red-400">{totalAnomalies}</span>
              <span className="text-[10px] text-red-400 dark:text-red-500">anomalies</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">{activeFailedDays}</span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">active days</span>
            </div>
          </div>
        </div>

        {/* Heatmap Area */}
        <div className="flex flex-col select-none">
          <div className="overflow-x-auto scrollbar-thin pb-2">
            <div className="min-w-[720px] flex flex-col gap-1">

              {/* Month Headers */}
              <div className="flex pl-8 text-[9px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2">
                {monthHeaders.map((m, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${m.colSpan * 14}px` }}
                    className="truncate pr-1"
                  >
                    {m.label}
                  </div>
                ))}
              </div>

              {/* Grid with weekdays and cells */}
              <div className="flex gap-2">
                {/* Weekday Labels */}
                <div className="flex flex-col gap-[3px] text-[9px] font-semibold text-slate-400 dark:text-slate-500 w-6 shrink-0 pt-[1px]">
                  {daysOfWeek.map((day, idx) => (
                    <div key={idx} className="h-[11px] flex items-center justify-end pr-1">
                      {[1, 3, 5].includes(idx) ? day : ''}
                    </div>
                  ))}
                </div>

                {/* Calendar columns (weeks) */}
                <div className="flex gap-[3px]">
                  {weeksList.map((week, wIdx) => (
                    <div key={wIdx} className="flex flex-col gap-[3px]">
                      {week.map((date, dIdx) => {
                        const count = getDayFailures(date);
                        const isFuture = date > new Date();

                        let cellBg = isFuture
                          ? "bg-slate-50 dark:bg-slate-800/30 opacity-40"
                          : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700";
                        let levelLabel = "No anomalies";

                        if (!isFuture && count > 0) {
                          if (count === 1) {
                            cellBg = "bg-red-200 dark:bg-red-900/50 border border-red-300/40 dark:border-red-800/40";
                            levelLabel = "1 anomaly";
                          } else if (count === 2) {
                            cellBg = "bg-red-400 dark:bg-red-700/70";
                            levelLabel = "2 anomalies";
                          } else if (count === 3) {
                            cellBg = "bg-red-600 dark:bg-red-600/80";
                            levelLabel = "3 anomalies";
                          } else {
                            cellBg = "bg-red-800 dark:bg-red-500";
                            levelLabel = `${count} anomalies`;
                          }
                        }

                        const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                        const tooltipText = `${dateStr}: ${levelLabel}`;

                        return (
                          <div
                            key={dIdx}
                            className={`h-[11px] w-[11px] rounded-[2px] cursor-pointer transition-all duration-150 relative group/cell hover:scale-125 hover:z-10 ${cellBg}`}
                          >
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 bg-slate-900 dark:bg-slate-950 border border-slate-700/50 text-white text-[9px] rounded-lg shadow-2xl font-semibold transition-all z-30 pointer-events-none scale-95 opacity-0 group-hover/cell:opacity-100 group-hover/cell:scale-100 duration-150 whitespace-nowrap">
                              {tooltipText}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>

          {/* Footer Legend */}
          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-50 dark:border-slate-800/60 select-none">
            <span className="text-[10px] text-slate-300 dark:text-slate-600">Each cell = 1 day</span>
            <div className="flex items-center gap-2 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              <span>Less</span>
              <div className="flex items-center gap-1">
                <div className="h-[11px] w-[11px] rounded-[2px] bg-slate-100 dark:bg-slate-800" />
                <div className="h-[11px] w-[11px] rounded-[2px] bg-red-200 dark:bg-red-900/50" />
                <div className="h-[11px] w-[11px] rounded-[2px] bg-red-400 dark:bg-red-700/70" />
                <div className="h-[11px] w-[11px] rounded-[2px] bg-red-600" />
                <div className="h-[11px] w-[11px] rounded-[2px] bg-red-800 dark:bg-red-500" />
              </div>
              <span>More</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  /* ── Column-level Drift Report (A4) ── */
  const ColumnDriftReport: React.FC = () => {
    const [selectedPipelineId, setSelectedPipelineId] = useState<number | ''>('');
    const [selectedColIdx, setSelectedColIdx] = useState<number>(0);
    const [viewMode, setViewMode] = useState<'minmax' | 'distinct'>('minmax');
    const [hoveredRunIdx, setHoveredRunIdx] = useState<number | null>(null);

    useEffect(() => {
      if (pipelines.length > 0 && selectedPipelineId === '') {
        setSelectedPipelineId(pipelines[0].id);
      }
    }, [pipelines, selectedPipelineId]);

    const currentPipeline = pipelines.find(p => p.id === selectedPipelineId);
    const cols = currentPipeline?.compare_columns || [];

    const getColDetails = (colEntry: any) => {
      if (typeof colEntry === 'string') {
        return { source: colEntry, target: colEntry, label: colEntry };
      } else if (colEntry && typeof colEntry === 'object') {
        const src = colEntry.source || '';
        const tgt = colEntry.target || '';
        return { source: src, target: tgt, label: `${src} ➔ ${tgt}` };
      }
      return { source: '', target: '', label: 'Unknown' };
    };

    const currentColDetails = cols[selectedColIdx] ? getColDetails(cols[selectedColIdx]) : null;

    const pipelineJobs = jobs
      .filter(j => j.pipeline_id === selectedPipelineId)
      .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime());

    const parseVal = (val: any): number | null => {
      if (val === undefined || val === null || val === 'N/A') return null;
      const num = Number(val);
      return isNaN(num) ? null : num;
    };

    const trendData = pipelineJobs.map(job => {
      const results = job.results || [];
      const s = currentColDetails?.source || '';
      const t = currentColDetails?.target || '';

      const srcMinMetric = results.find(r => r.metric_name === `source_col_${s}_min`);
      const srcMaxMetric = results.find(r => r.metric_name === `source_col_${s}_max`);
      const srcDistinctMetric = results.find(r => r.metric_name === `source_col_${s}_distinct`);
      const tgtMinMetric = results.find(r => r.metric_name === `target_col_${t}_min`);
      const tgtMaxMetric = results.find(r => r.metric_name === `target_col_${t}_max`);
      const tgtDistinctMetric = results.find(r => r.metric_name === `target_col_${t}_distinct`);

      return {
        jobId: job.id,
        startedAt: job.started_at,
        sourceMin: parseVal(srcMinMetric?.source_value),
        sourceMax: parseVal(srcMaxMetric?.source_value),
        sourceDistinct: parseVal(srcDistinctMetric?.source_value),
        targetMin: parseVal(tgtMinMetric?.target_value),
        targetMax: parseVal(tgtMaxMetric?.target_value),
        targetDistinct: parseVal(tgtDistinctMetric?.target_value),
      };
    });

    const hasData = trendData.some(d => {
      if (viewMode === 'minmax') {
        return d.sourceMin !== null || d.sourceMax !== null || d.targetMin !== null || d.targetMax !== null;
      } else {
        return d.sourceDistinct !== null || d.targetDistinct !== null;
      }
    });

    useEffect(() => {
      setSelectedColIdx(0);
      setHoveredRunIdx(null);
    }, [selectedPipelineId]);

    if (pipelines.length === 0) {
      return null;
    }

    const W = 1000;
    const H = 280;
    const padding = { top: 25, right: 140, bottom: 35, left: 75 };
    const chartW = W - padding.left - padding.right;
    const chartH = H - padding.top - padding.bottom;

    let svgContent = null;
    let tooltipEl = null;

    if (hasData && trendData.length > 0) {
      const allYVals: number[] = [];
      trendData.forEach(d => {
        if (viewMode === 'minmax') {
          if (d.sourceMin !== null) allYVals.push(d.sourceMin);
          if (d.sourceMax !== null) allYVals.push(d.sourceMax);
          if (d.targetMin !== null) allYVals.push(d.targetMin);
          if (d.targetMax !== null) allYVals.push(d.targetMax);
        } else {
          if (d.sourceDistinct !== null) allYVals.push(d.sourceDistinct);
          if (d.targetDistinct !== null) allYVals.push(d.targetDistinct);
        }
      });

      const yMax = Math.max(...allYVals, 10);
      const yMin = Math.min(...allYVals, 0);
      const yRange = yMax - yMin === 0 ? 1 : yMax - yMin;

      const bufferedYMax = yMax + yRange * 0.05;
      const bufferedYMin = Math.max(0, yMin - yRange * 0.05);
      const finalYRange = bufferedYMax - bufferedYMin === 0 ? 1 : bufferedYMax - bufferedYMin;

      const yScale = (v: number) => padding.top + chartH - ((v - bufferedYMin) / finalYRange) * chartH;
      const getX = (index: number) => {
        if (trendData.length <= 1) return padding.left + chartW / 2;
        return padding.left + (index / (trendData.length - 1)) * chartW;
      };

      const srcMinPts: { x: number; y: number; val: number }[] = [];
      const srcMaxPts: { x: number; y: number; val: number }[] = [];
      const srcDistPts: { x: number; y: number; val: number }[] = [];
      const tgtMinPts: { x: number; y: number; val: number }[] = [];
      const tgtMaxPts: { x: number; y: number; val: number }[] = [];
      const tgtDistPts: { x: number; y: number; val: number }[] = [];

      trendData.forEach((d, idx) => {
        const x = getX(idx);
        if (d.sourceMin !== null) srcMinPts.push({ x, y: yScale(d.sourceMin), val: d.sourceMin });
        if (d.sourceMax !== null) srcMaxPts.push({ x, y: yScale(d.sourceMax), val: d.sourceMax });
        if (d.sourceDistinct !== null) srcDistPts.push({ x, y: yScale(d.sourceDistinct), val: d.sourceDistinct });
        if (d.targetMin !== null) tgtMinPts.push({ x, y: yScale(d.targetMin), val: d.targetMin });
        if (d.targetMax !== null) tgtMaxPts.push({ x, y: yScale(d.targetMax), val: d.targetMax });
        if (d.targetDistinct !== null) tgtDistPts.push({ x, y: yScale(d.targetDistinct), val: d.targetDistinct });
      });

      const getPathD = (pts: { x: number; y: number }[]) => {
        if (pts.length === 0) return '';
        if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y} L ${pts[0].x + 0.1} ${pts[0].y}`;
        return pts.reduce((acc, p, idx) => idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`, '');
      };

      const srcMinPath = getPathD(srcMinPts);
      const srcMaxPath = getPathD(srcMaxPts);
      const srcDistPath = getPathD(srcDistPts);
      const tgtMinPath = getPathD(tgtMinPts);
      const tgtMaxPath = getPathD(tgtMaxPts);
      const tgtDistPath = getPathD(tgtDistPts);

      const ticks = Array.from({ length: 5 }).map((_, i) => bufferedYMin + (i * finalYRange) / 4);

      if (hoveredRunIdx !== null && trendData[hoveredRunIdx]) {
        const run = trendData[hoveredRunIdx];
        const dateStr = fmtDate(run.startedAt);
        const x = getX(hoveredRunIdx);

        tooltipEl = (
          <div
            className="absolute z-20 p-3 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md border border-slate-700/50 rounded-xl text-white text-[11px] font-semibold shadow-xl flex flex-col gap-1.5 transition-all pointer-events-none"
            style={{
              left: `${Math.min(85, Math.max(15, (x / W) * 100))}%`,
              top: `20px`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="text-[10px] text-slate-400 font-bold border-b border-slate-700/50 pb-1 mb-1">
              Job #{run.jobId} · {dateStr}
            </div>
            {viewMode === 'minmax' ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[10px]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded bg-blue-500" />
                  <span className="text-slate-400">Src Min:</span>
                  <span className="text-blue-400 font-bold">{run.sourceMin !== null ? fmt(run.sourceMin) : '—'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded bg-emerald-500" />
                  <span className="text-slate-400">Tgt Min:</span>
                  <span className="text-emerald-400 font-bold">{run.targetMin !== null ? fmt(run.targetMin) : '—'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded bg-indigo-500" />
                  <span className="text-slate-400">Src Max:</span>
                  <span className="text-indigo-400 font-bold">{run.sourceMax !== null ? fmt(run.sourceMax) : '—'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded bg-teal-500" />
                  <span className="text-slate-400">Tgt Max:</span>
                  <span className="text-teal-400 font-bold">{run.targetMax !== null ? fmt(run.targetMax) : '—'}</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[10px]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded bg-blue-500" />
                  <span className="text-slate-400">Src Distinct:</span>
                  <span className="text-blue-400 font-bold">{run.sourceDistinct !== null ? fmt(run.sourceDistinct) : '—'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded bg-emerald-500" />
                  <span className="text-slate-400">Tgt Distinct:</span>
                  <span className="text-emerald-400 font-bold">{run.targetDistinct !== null ? fmt(run.targetDistinct) : '—'}</span>
                </div>
              </div>
            )}
          </div>
        );
      }

      svgContent = (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[350px]">
          <defs>
            <filter id="shadow-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.1" />
            </filter>
          </defs>

          {ticks.map((t, idx) => {
            const y = yScale(t);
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
                <text
                  x={padding.left - 10}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#94a3b8"
                  className="font-mono font-semibold"
                >
                  {fmt(Math.round(t))}
                </text>
              </g>
            );
          })}

          {hoveredRunIdx !== null && (
            <line
              x1={getX(hoveredRunIdx)}
              y1={padding.top}
              x2={getX(hoveredRunIdx)}
              y2={padding.top + chartH}
              stroke="#64748b"
              strokeWidth="1.2"
              strokeDasharray="4 3"
              className="opacity-40"
            />
          )}

          {viewMode === 'minmax' ? (
            <>
              {srcMinPath && <path d={srcMinPath} fill="none" stroke="#3b82f6" strokeWidth="2.2" strokeLinecap="round" filter="url(#shadow-glow)" />}
              {tgtMinPath && <path d={tgtMinPath} fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" filter="url(#shadow-glow)" />}
              {srcMaxPath && <path d={srcMaxPath} fill="none" stroke="#6366f1" strokeWidth="2.2" strokeDasharray="4 3" strokeLinecap="round" filter="url(#shadow-glow)" />}
              {tgtMaxPath && <path d={tgtMaxPath} fill="none" stroke="#14b8a6" strokeWidth="2.2" strokeDasharray="4 3" strokeLinecap="round" filter="url(#shadow-glow)" />}

              {srcMinPts.map((p, idx) => (
                <circle key={`srcmin-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#3b82f6" stroke="#ffffff" strokeWidth="1.2" />
              ))}
              {tgtMinPts.map((p, idx) => (
                <circle key={`tgtmin-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.2" />
              ))}
              {srcMaxPts.map((p, idx) => (
                <circle key={`srcmax-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#6366f1" stroke="#ffffff" strokeWidth="1.2" />
              ))}
              {tgtMaxPts.map((p, idx) => (
                <circle key={`tgtmax-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#14b8a6" stroke="#ffffff" strokeWidth="1.2" />
              ))}
            </>
          ) : (
            <>
              {srcDistPath && <path d={srcDistPath} fill="none" stroke="#3b82f6" strokeWidth="2.2" strokeLinecap="round" filter="url(#shadow-glow)" />}
              {tgtDistPath && <path d={tgtDistPath} fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" filter="url(#shadow-glow)" />}

              {srcDistPts.map((p, idx) => (
                <circle key={`srcdist-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#3b82f6" stroke="#ffffff" strokeWidth="1.2" />
              ))}
              {tgtDistPts.map((p, idx) => (
                <circle key={`tgtdist-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.2" />
              ))}
            </>
          )}

          {trendData.map((_, idx) => {
            const x = getX(idx);
            const w = trendData.length > 1 ? chartW / (trendData.length - 1) : chartW;
            const startX = trendData.length > 1 ? x - w / 2 : padding.left;
            return (
              <rect
                key={`trigger-${idx}`}
                x={startX}
                y={padding.top}
                width={trendData.length > 1 ? w : chartW}
                height={chartH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredRunIdx(idx)}
                onMouseLeave={() => setHoveredRunIdx(null)}
              />
            );
          })}
        </svg>
      );
    } else {
      svgContent = (
        <div className="flex flex-col items-center justify-center min-h-[180px] text-slate-400 dark:text-slate-500 py-8 bg-slate-50/40 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
          <Layers size={24} className="text-slate-350 dark:text-slate-600 mb-2" />
          <p className="text-xs font-bold">No drift statistics captured for this column</p>
          <p className="text-[10px] text-slate-400 mt-1 max-w-[280px] text-center leading-relaxed">
            Ensure this column is configured as a Compare Column and that validation runs have completed.
          </p>
        </div>
      );
    }

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-all duration-200 card-hover shadow-sm mt-6" style={fadeIn(400)}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-100 dark:border-slate-850">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/20 flex items-center justify-center icon-glow-purple shrink-0">
              <TrendingUp size={17} className="text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Column-level Drift Report</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Historical column profiling trends (Min, Max, and Distinct Values)</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">Pipeline:</span>
              <select
                value={selectedPipelineId}
                onChange={(e) => setSelectedPipelineId(Number(e.target.value))}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1 text-slate-600 dark:text-slate-300 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-100 cursor-pointer transition-all max-w-[200px]"
              >
                {pipelines.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            {cols.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">Column:</span>
                <select
                  value={selectedColIdx}
                  onChange={(e) => setSelectedColIdx(Number(e.target.value))}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1 text-slate-600 dark:text-slate-300 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-100 cursor-pointer transition-all"
                >
                  {cols.map((col, idx) => (
                    <option key={idx} value={idx}>{getColDetails(col).label}</option>
                  ))}
                </select>
              </div>
            )}

            {hasData && (
              <div className="flex gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
                <button
                  onClick={() => setViewMode('minmax')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${viewMode === 'minmax'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                >
                  Min / Max
                </button>
                <button
                  onClick={() => setViewMode('distinct')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${viewMode === 'distinct'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                >
                  Distinct
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="relative w-full">
          {tooltipEl}
          {svgContent}
        </div>

        {hasData && (
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 dark:border-slate-850 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase select-none">
            {viewMode === 'minmax' ? (
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                <span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded bg-blue-500" /> Source Min</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded bg-indigo-500" /> Source Max</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded bg-emerald-500" /> Target Min</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded bg-teal-500" /> Target Max</span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                <span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded bg-blue-500" /> Source Distinct</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded bg-emerald-500" /> Target Distinct</span>
              </div>
            )}
            <div className="font-mono">
              Runs Profiled: {trendData.length}
            </div>
          </div>
        )}
      </div>
    );
  };

  /* ── SLA Compliance Grid (A3) ── */
  const SlaComplianceGrid: React.FC = () => {
    const getExpectedRunsPerWeek = (interval: string | null | undefined): number => {
      if (!interval) return 7;
      const clean = interval.trim().toLowerCase();
      if (clean === '@hourly' || clean.includes('0 * * * *')) return 168;
      if (clean === '@daily' || clean.includes('0 0 * * *')) return 7;
      if (clean === '@weekly' || clean.includes('0 0 * * 0')) return 1;
      if (clean.startsWith('*/5')) return 2016;
      if (clean.startsWith('*/10')) return 1008;
      if (clean.startsWith('*/15')) return 672;
      if (clean.startsWith('*/30')) return 336;
      if (clean.startsWith('0 */2')) return 84;
      if (clean.startsWith('0 */4')) return 42;
      if (clean.startsWith('0 */12')) return 14;
      return 7;
    };

    const getIntervalLabel = (pipeline: Pipeline): string => {
      if (!pipeline.is_scheduled) return 'Manual';
      const clean = (pipeline.schedule_interval || '').trim().toLowerCase();
      if (clean === '@hourly' || clean.includes('0 * * * *')) return 'Hourly';
      if (clean === '@daily' || clean.includes('0 0 * * *')) return 'Daily';
      if (clean === '@weekly' || clean.includes('0 0 * * 0')) return 'Weekly';
      return 'Scheduled';
    };

    // Define 4 weeks (ending today)
    const today = new Date();
    const weeks = Array.from({ length: 4 }).map((_, idx) => {
      const end = new Date(today);
      end.setDate(today.getDate() - idx * 7);
      const start = new Date(end);
      start.setDate(end.getDate() - 7);
      return { start, end, label: idx === 0 ? 'Current Week' : `W-${idx}` };
    }).reverse(); // W-3, W-2, W-1, Current Week

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 transition-all duration-200 card-hover shadow-sm mt-6" style={fadeIn(450)}>
        {/* Header */}
        <div className="flex items-start justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-950/30 dark:to-indigo-900/20 flex items-center justify-center shrink-0 shadow-sm">
              <Activity size={18} className="text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">SLA Compliance Grid</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Weekly run compliance · SLA threshold 95%</p>
            </div>
          </div>
          {/* Legend pills + Mine/All toggle */}
          <div className="flex items-center gap-2 flex-wrap justify-end select-none">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />Compliant ≥95%
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 border border-amber-200 dark:border-amber-900/40">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />Degraded 50–94%
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400 border border-red-200 dark:border-red-900/40">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 shrink-0" />Breach &lt;50%
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />N/A
            </span>
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden ml-1">
              <button
                onClick={() => setShowMineOnly(false)}
                className={`px-2.5 py-1 text-[10px] font-bold transition-colors ${!showMineOnly ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-800' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >All</button>
              <button
                onClick={() => setShowMineOnly(true)}
                className={`px-2.5 py-1 text-[10px] font-bold transition-colors flex items-center gap-1 ${showMineOnly ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-800' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              ><Lock size={9} />Mine</button>
            </div>
          </div>
        </div>

        {pipelines.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-14 w-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
              <Activity size={24} className="text-slate-300 dark:text-slate-600" />
            </div>
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">No pipelines to track</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">Create and schedule pipelines to see SLA compliance here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider select-none">
                  <th className="px-4 py-3 pl-5 w-8">
                    <button onClick={toggleAllPipelines} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors" title="Select all">
                      {selectedPipelines.size === pipelines.length && pipelines.length > 0
                        ? <CheckSquare size={13} className="text-blue-500" />
                        : <Square size={13} />
                      }
                    </button>
                  </th>
                  <th className="px-4 py-3">Pipeline Name</th>
                  <th className="px-4 py-3">Last Run</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Runs / Wk</th>
                  {weeks.map((w, idx) => (
                    <th key={idx} className="px-4 py-3 text-center">{w.label}</th>
                  ))}
                  <th className="px-4 py-3 text-right">SLA Status</th>
                  <th className="px-4 py-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800/60">
                {pipelines.filter(p => !showMineOnly || p.owner_user_id === currentUser?.id).map(pipeline => {
                  const isScheduled = !!pipeline.is_scheduled;
                  const expected = getExpectedRunsPerWeek(pipeline.schedule_interval);
                  const intervalLabel = getIntervalLabel(pipeline);

                  const weekScores = weeks.map(w => {
                    if (!isScheduled) return { score: null, passed: 0, expected: 0 };
                    const weekJobs = jobs.filter(j => {
                      if (j.pipeline_id !== pipeline.id) return false;
                      const jd = new Date(j.started_at);
                      return jd >= w.start && jd <= w.end;
                    });
                    const passed = weekJobs.filter(j => j.status === 'passed').length;
                    const score = Math.min(100, Math.round((passed / expected) * 100));
                    return { score, passed, expected };
                  });

                  const activeScores = weekScores.filter(ws => ws.score !== null);
                  const overallScore = activeScores.length > 0
                    ? Math.round(activeScores.reduce((acc, ws) => acc + ws.score!, 0) / activeScores.length)
                    : null;

                  let overallStatus = "N/A";
                  let overallBadge = "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";
                  let overallDot = "bg-slate-300 dark:bg-slate-600";

                  if (overallScore !== null) {
                    if (overallScore >= 95) {
                      overallStatus = "Compliant";
                      overallBadge = "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/40";
                      overallDot = "bg-emerald-500";
                    } else if (overallScore >= 50) {
                      overallStatus = "Degraded";
                      overallBadge = "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/40";
                      overallDot = "bg-amber-500";
                    } else {
                      overallStatus = "Breach";
                      overallBadge = "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/40";
                      overallDot = "bg-red-500";
                    }
                  }

                  const isSelected = selectedPipelines.has(pipeline.id);
                  const isCloning = pipelineAction?.type === 'clone' && pipelineAction.id === pipeline.id;
                  const isExportingPl = pipelineAction?.type === 'export' && pipelineAction.id === pipeline.id;

                  return (
                    <tr key={pipeline.id} className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors ${isSelected ? 'bg-blue-50/40 dark:bg-blue-950/10' : ''}`}>
                      <td className="px-4 py-3.5 pl-5 w-8">
                        <button onClick={() => togglePipelineSelection(pipeline.id)} className="text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors">
                          {isSelected ? <CheckSquare size={13} className="text-blue-500" /> : <Square size={13} />}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 min-w-[160px]">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{pipeline.name}</span>
                          {pipeline.is_private && (
                            <span title="Private — visible only to you and admins" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50">
                              <Lock size={8} />Private
                            </span>
                          )}
                        </div>
                        <QualitySparkline pipelineId={pipeline.id} jobs={jobs} />
                      </td>
                      <td className="px-4 py-3.5">
                        {(() => {
                          const lastJob = jobs.filter(j => j.pipeline_id === pipeline.id).sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())[0];
                          if (!lastJob) return <span className="text-slate-300 dark:text-slate-600 text-xs">—</span>;
                          const dot = lastJob.status === 'passed' ? 'bg-emerald-500' : lastJob.status === 'failed' ? 'bg-red-500' : 'bg-amber-500';
                          return (
                            <div className="flex items-center gap-1.5" title={`${lastJob.status} · ${fmtDate(lastJob.started_at)}`}>
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dot}`} />
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">{getRelativeTime(lastJob.started_at)}</span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${isScheduled
                          ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/40'
                          : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                          }`}>
                          {intervalLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400 font-mono font-medium">
                        {isScheduled ? expected : <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                      {weekScores.map((ws, idx) => {
                        let ringColor = "ring-slate-200 dark:ring-slate-700";
                        let bgColor = "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500";
                        let tooltip = "Manual pipeline — N/A";
                        if (ws.score !== null) {
                          if (ws.score >= 95) {
                            ringColor = "ring-emerald-300 dark:ring-emerald-700";
                            bgColor = "bg-emerald-500 dark:bg-emerald-600 text-white";
                          } else if (ws.score >= 50) {
                            ringColor = "ring-amber-300 dark:ring-amber-700";
                            bgColor = "bg-amber-500 text-white";
                          } else {
                            ringColor = "ring-red-300 dark:ring-red-700";
                            bgColor = "bg-red-500 text-white";
                          }
                          tooltip = `${ws.score}% — ${ws.passed} of ${ws.expected} runs passed`;
                        }

                        const weekInfo = weeks[idx];
                        const dateRangeStr = `${weekInfo.start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekInfo.end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

                        return (
                          <td key={idx} className="px-4 py-3.5 text-center">
                            <div className="inline-flex items-center justify-center relative group/sla cursor-default">
                              <div className={`h-8 w-8 rounded-full flex items-center justify-center text-[9px] font-bold ring-2 hover:scale-110 transition-transform duration-150 shadow-sm ${bgColor} ${ringColor}`}>
                                {ws.score !== null ? `${ws.score}%` : '—'}
                              </div>
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 px-3 py-2 bg-slate-900 dark:bg-slate-950 border border-slate-700/50 text-white text-[9px] rounded-xl shadow-2xl transition-all z-30 pointer-events-none scale-95 opacity-0 group-hover/sla:opacity-100 group-hover/sla:scale-100 duration-150 whitespace-nowrap">
                                <span className="block text-slate-400 text-[8px] mb-0.5">{dateRangeStr}</span>
                                {tooltip}
                              </div>
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-4 py-3.5 text-right">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-semibold border ${overallBadge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${overallDot}`} />
                          {overallScore !== null && <span className="font-mono font-bold">{overallScore}%</span>}
                          {overallStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 pr-5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {pipeline.is_private && pipeline.owner_user_id === currentUser?.id && (
                            <button
                              onClick={() => handlePublishPipeline(pipeline)}
                              disabled={!!pipelineAction}
                              title="Publish — make visible to your whole tenant"
                              className="p-1.5 rounded-lg text-amber-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:text-emerald-400 dark:hover:bg-emerald-950/20 disabled:opacity-40 transition-colors"
                            >
                              <Globe size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => handleClonePipeline(pipeline.id, pipeline.name, pipeline.environment_id || 0)}
                            disabled={!!pipelineAction}
                            title="Clone/Share pipeline"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/20 disabled:opacity-40 transition-colors"
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            onClick={() => handleExportPipeline(pipeline.id, pipeline.name)}
                            disabled={!!pipelineAction}
                            title="Export pipeline config"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:text-emerald-400 dark:hover:bg-emerald-950/20 disabled:opacity-40 transition-colors"
                          >
                            {isExportingPl ? <Loader2 size={13} className="animate-spin" /> : <FileOutput size={13} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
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
        {[0, 1, 2, 3].map(i => (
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
          {[0, 1, 2, 3, 4].map(i => (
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
        {[0, 1].map(i => (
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


  const DragHandle = ({ title }: { title: string }) => (
    isGridMode ? (
      <div className="drag-handle cursor-move bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700/80 px-4 py-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest border-b border-slate-150 dark:border-slate-800/80 rounded-t-2xl select-none shrink-0">
        <span>{title}</span>
        <span>⋮⋮</span>
      </div>
    ) : null
  );

  /* ── Active Alerts + Recent Failures (Row 2 left) ── */
  const renderAlerts = () => {
    const openIncidents = incidents.filter((i: any) => i.status === 'open');
    const recentFailed = [...jobs]
      .filter(j => j.status === 'failed')
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .slice(0, 5);

    const severityIcon = (sev: string) => {
      if (sev === 'critical') return (
        <div className="h-7 w-7 rounded-lg bg-red-50 dark:bg-red-950/30 flex items-center justify-center shrink-0">
          <ShieldAlert size={13} className="text-red-500" />
        </div>
      );
      return (
        <div className="h-7 w-7 rounded-lg bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center shrink-0">
          <AlertTriangle size={13} className="text-amber-500" />
        </div>
      );
    };

    return (
      <div className={`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition-all duration-200 ${isGridMode ? 'overflow-hidden' : ''}`} style={fadeIn(160)}>
        <DragHandle title="Active Alerts & Failures" />
        {/* Panel header */}
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-red-50 dark:bg-red-950/20 flex items-center justify-center shrink-0">
              <Bell size={15} className="text-red-500 dark:text-red-450" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Active Alerts &amp; Failures</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Open incidents and recent pipeline failures</p>
            </div>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${openIncidents.length > 0 ? 'bg-red-50 text-red-600 border border-red-100 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/40' : 'bg-emerald-50 text-emerald-600 border border-emerald-100 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/40'}`}>
            {openIncidents.length > 0 ? `${openIncidents.length} open` : 'All clear'}
          </span>
        </div>
        {/* Two-column body */}
        <div className="flex-1 grid grid-cols-2 min-h-0 divide-x divide-slate-100 dark:divide-slate-800">

          {/* Left: Active Alerts */}
          <div className="flex flex-col p-4 min-h-0">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Active Alerts</span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[10px] font-black">{openIncidents.length}</span>
            </div>

            {openIncidents.length === 0 ? (
              <div className="flex flex-col items-center justify-center flex-1 text-center py-4">
                <CheckCircle size={20} className="text-green-400 mb-1.5" />
                <p className="text-xs font-semibold text-slate-500">All clear</p>
                <p className="text-[10px] text-slate-400 mt-0.5">No open incidents</p>
              </div>
            ) : (
              <div className="flex-1 overflow-auto space-y-2">
                {openIncidents.slice(0, 4).map((inc: any) => (
                  <div key={inc.id} className="flex items-start gap-2.5 py-1.5 border-b border-slate-50 dark:border-slate-800/60 last:border-0">
                    {severityIcon(inc.severity)}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug truncate">{inc.title || 'Incident'}</p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">{inc.pipeline_name || 'Pipeline'}</p>
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap pt-0.5">{getRelativeTime(inc.created_at)}</span>
                  </div>
                ))}
              </div>
            )}

            <button onClick={() => deepLink('tab=incidents')} className="mt-3 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline text-left flex items-center gap-1">
              View all alerts →
            </button>
          </div>

          {/* Right: Recent Failures */}
          <div className="flex flex-col p-4 min-h-0">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Recent Failures</span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 text-[10px] font-black">{recentFailed.length}</span>
            </div>

            {recentFailed.length === 0 ? (
              <div className="flex flex-col items-center justify-center flex-1 text-center py-4">
                <CheckCircle size={20} className="text-green-400 mb-1.5" />
                <p className="text-xs font-semibold text-slate-500">No failures</p>
                <p className="text-[10px] text-slate-400 mt-0.5">All runs passed</p>
              </div>
            ) : (
              <div className="flex-1 overflow-auto space-y-1.5">
                {recentFailed.map(job => (
                  <div
                    key={job.id}
                    className="flex items-center gap-2.5 py-1.5 border-b border-slate-50 dark:border-slate-800/60 last:border-0 cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/30 rounded-lg px-1 transition-colors"
                    onClick={() => deepLink(`tab=history&jobId=${job.id}`)}
                  >
                    <span className="h-2 w-2 rounded-full bg-red-500 shrink-0" />
                    <span className="flex-1 text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">{getPipelineName(job.pipeline_id)}</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap">{getRelativeTime(job.started_at)}</span>
                  </div>
                ))}
              </div>
            )}

            <button onClick={onViewHistoryClick} className="mt-3 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline text-left flex items-center gap-1">
              View all failures →
            </button>
          </div>

        </div>
      </div>
    );
  };

  /* ── Data Freshness (Row 4 right) ── */
  const renderDataFreshness = () => {
    const now = new Date();
    const pipelineRows = pipelines.map(p => {
      const pJobs = jobs.filter(j => j.pipeline_id === p.id && j.status === 'passed')
        .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
      const lastSuccess = pJobs[0] ?? null;
      const hoursSince = lastSuccess ? (now.getTime() - new Date(lastSuccess.started_at).getTime()) / 3_600_000 : null;
      return { pipeline: p, lastSuccess, hoursSince };
    });

    const onTime = pipelineRows.filter(r => r.hoursSince !== null && r.hoursSince < 24).length;
    const late = pipelineRows.filter(r => r.hoursSince !== null && r.hoursSince >= 24 && r.hoursSince < 72).length;
    const critical = pipelineRows.filter(r => r.hoursSince === null || r.hoursSince >= 72).length;
    const total = pipelines.length || 1;
    const onTimePct = Math.round((onTime / total) * 100);

    const oldest = [...pipelineRows]
      .filter(r => r.hoursSince !== null)
      .sort((a, b) => (b.hoursSince ?? 0) - (a.hoursSince ?? 0))[0] ?? null;

    const freshnessSLA = parseFloat(successRate);

    // Donut
    const R = 48; const CX = 60; const CY = 60; const circ = 2 * Math.PI * R;
    const freshnessSegmentsRaw = [
      { val: onTime, color: '#22c55e', key: 'on_time' as const, isHovered: hoveredFreshnessSegment === 'on_time' },
      { val: late, color: '#f59e0b', key: 'late' as const, isHovered: hoveredFreshnessSegment === 'late' },
      { val: critical, color: '#ef4444', key: 'critical' as const, isHovered: hoveredFreshnessSegment === 'critical' },
    ];
    const activeFreshnessSegments = freshnessSegmentsRaw.filter(s => s.val > 0);

    let freshnessSegments: { val: number; color: string; key: 'on_time' | 'late' | 'critical'; isHovered: boolean; dash: number; offset: number }[] = [];

    if (activeFreshnessSegments.length === 1) {
      const seg = activeFreshnessSegments[0];
      freshnessSegments = [{
        ...seg,
        dash: (seg.val / total) * circ,
        offset: 0,
      }];
    } else if (activeFreshnessSegments.length > 1) {
      const visibleGap = 5;
      const strokeWidth = 13;
      const gapPx = strokeWidth + visibleGap;
      const totalGaps = activeFreshnessSegments.length * gapPx;
      const remainingCirc = circ - totalGaps;
      
      let currentOffset = 0;
      freshnessSegments = activeFreshnessSegments.map(seg => {
        const dash = (seg.val / total) * remainingCirc;
        const offset = currentOffset;
        currentOffset += dash + gapPx;
        return {
          ...seg,
          dash,
          offset,
        };
      });
    }

    return (
      <div className={`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition-all duration-200 ${isGridMode ? 'overflow-hidden' : ''}`} style={fadeIn(320)}>
        <DragHandle title="Data Freshness" />
        <div className="flex-1 flex flex-col min-h-0 p-5">
          {/* Header */}
          <div className="flex items-center gap-2.5 mb-4">
            <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-950/20 flex items-center justify-center shrink-0">
              <Droplets size={16} className="text-teal-600 dark:text-teal-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Data Freshness</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Last successful run per pipeline</p>
            </div>
          </div>

          {/* Body: donut + legend + stats */}
          <div className="flex items-stretch gap-5 flex-1">
            {/* Donut — grows to fill card height */}
            <div className="relative self-stretch" style={{ aspectRatio: '1 / 1', minWidth: 120, maxWidth: 200 }}>
              <svg viewBox="0 0 120 120" className="w-full h-full">
                <circle cx={CX} cy={CY} r={R} fill="none" stroke="#f1f5f9" strokeWidth="13" className="dark:stroke-slate-800" />
                {freshnessSegments.map(seg => (
                  <circle 
                    key={seg.key} 
                    cx={CX} 
                    cy={CY} 
                    r={R} 
                    fill="none" 
                    stroke={seg.color} 
                    strokeWidth={seg.isHovered ? 16 : 13}
                    strokeDasharray={`${seg.dash} ${circ}`} 
                    strokeDashoffset={-seg.offset}
                    strokeLinecap="round" 
                    className="cursor-pointer transition-all duration-300 hover:brightness-110"
                    onMouseEnter={() => setHoveredFreshnessSegment(seg.key)}
                    onMouseLeave={() => setHoveredFreshnessSegment(null)}
                    style={{ transition: 'stroke-dasharray .8s ease, stroke-width .2s ease' }} 
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
                {hoveredFreshnessSegment === null ? (
                  <>
                    <span className="text-2xl font-black text-slate-900 dark:text-slate-100 leading-none transition-all duration-200">{onTimePct}%</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">On Time</span>
                  </>
                ) : hoveredFreshnessSegment === 'on_time' ? (
                  <>
                    <span className="text-2xl font-black text-emerald-600 dark:text-emerald-450 leading-none transition-all duration-200">{onTime}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">On Time</span>
                  </>
                ) : hoveredFreshnessSegment === 'late' ? (
                  <>
                    <span className="text-2xl font-black text-amber-505 dark:text-amber-400 leading-none transition-all duration-200">{late}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">Late</span>
                  </>
                ) : (
                  <>
                    <span className="text-2xl font-black text-red-500 leading-none transition-all duration-200">{critical}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">Critical</span>
                  </>
                )}
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-col gap-3 flex-1 justify-center">
              {[
                { label: 'On Time', count: onTime, color: 'bg-emerald-500', key: 'on_time' as const },
                { label: 'Late', count: late, color: 'bg-amber-400', key: 'late' as const },
                { label: 'Critical', count: critical, color: 'bg-red-500', key: 'critical' as const },
              ].map(({ label, count, color, key }) => (
                <div 
                  key={label} 
                  className={`flex items-center justify-between p-1 rounded-lg cursor-pointer transition-all duration-150 ${
                    hoveredFreshnessSegment === key ? 'bg-slate-50 dark:bg-slate-800 scale-[1.02]' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
                  }`}
                  onMouseEnter={() => setHoveredFreshnessSegment(key)}
                  onMouseLeave={() => setHoveredFreshnessSegment(null)}
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-[3px] ${color} shrink-0 transition-transform ${hoveredFreshnessSegment === key ? 'scale-125' : ''}`} />
                    <span className={`text-xs font-semibold ${hoveredFreshnessSegment === key ? 'text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>{label}</span>
                  </div>
                  <span className={`text-xs font-black ${hoveredFreshnessSegment === key ? 'text-slate-900 dark:text-slate-100' : 'text-slate-850 dark:text-slate-200'}`}>
                    {count} <span className="text-slate-400 font-normal">({total > 0 ? Math.round((count / total) * 100) : 0}%)</span>
                  </span>
                </div>
              ))}
            </div>

            {/* Stats */}
            <div className="flex flex-col gap-3 pl-4 border-l border-slate-100 dark:border-slate-800 shrink-0 justify-center">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Oldest Data</p>
                {oldest ? (
                  <>
                    <p className="text-xl font-black text-red-600 dark:text-red-400 leading-tight">
                      {oldest.hoursSince !== null ? `${Math.floor(oldest.hoursSince)}h ${Math.round((oldest.hoursSince % 1) * 60)}m` : '—'}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[100px]">{oldest.pipeline.name}</p>
                  </>
                ) : (
                  <p className="text-xl font-black text-slate-400">—</p>
                )}
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Freshness SLA</p>
                <p className={`text-2xl font-black leading-tight ${freshnessSLA >= 90 ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}`}>{freshnessSLA}%</p>
              </div>
              <button onClick={onViewHistoryClick} className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline text-left mt-1">
                View Freshness Report →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderKpis = () => {
    const rdiff = yesterdayStats.runsDiff;
    const sdiff = yesterdayStats.srDiff;
    const fdiff = yesterdayStats.failDiff;
    return (
      <div className={`w-full h-full flex flex-col ${isGridMode ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden' : ''}`} style={fadeIn(80)}>
        <DragHandle title="KPI Metrics" />
        <div className={`flex-1 grid grid-cols-2 lg:grid-cols-4 gap-4 ${isGridMode ? 'p-4' : ''}`}>
          <KpiCard
            label="Total Executions"
            value={String(totalRuns)}
            accent="border-l-blue-500"
            icon={Activity}
            iconBg="bg-blue-50"
            iconColor="text-blue-600"
            trend={rdiff !== null ? { dir: rdiff >= 0 ? 'up' : 'down', text: `${rdiff >= 0 ? '+' : ''}${rdiff}%` } : { dir: 'neutral', text: `${passedRuns} passed` }}
            sparkData={sparklines.runs}
            sparkColor="#3b82f6"
          />
          <KpiCard
            label="Success Rate"
            value={`${successRate}%`}
            accent={parseFloat(successRate) >= 80 ? 'border-l-green-500' : 'border-l-red-500'}
            icon={CheckCircle}
            iconBg={parseFloat(successRate) >= 80 ? 'bg-green-50' : 'bg-red-50'}
            iconColor={parseFloat(successRate) >= 80 ? 'text-green-600' : 'text-red-500'}
            trend={sdiff !== null ? { dir: sdiff >= 0 ? 'up' : 'down', text: `${sdiff >= 0 ? '+' : ''}${sdiff}%` } : { dir: parseFloat(successRate) >= 90 ? 'up' : 'down', text: `${failedRuns} failed` }}
            sparkData={sparklines.sr}
            sparkColor={parseFloat(successRate) >= 80 ? '#22c55e' : '#ef4444'}
          />
          <KpiCard
            label="Avg Match Rate"
            value={`${avgMatchRate}%`}
            accent="border-l-purple-500"
            icon={TrendingUp}
            iconBg="bg-purple-50"
            iconColor="text-purple-600"
            trend={{ dir: parseFloat(avgMatchRate) >= 90 ? 'up' : 'down', text: `${parseFloat(avgMatchRate) >= 90 ? '+' : ''}${(parseFloat(avgMatchRate) - 90).toFixed(1)}%` }}
            sparkData={sparklines.sr}
            sparkColor="#a855f7"
          />
          <KpiCard
            label="Total Rows Processed"
            value={fmt(totalRows)}
            accent="border-l-orange-500"
            icon={Database}
            iconBg="bg-orange-50"
            iconColor="text-orange-500"
            trend={fdiff !== null ? { dir: fdiff <= 0 ? 'up' : 'down', text: `${fdiff > 0 ? '+' : ''}${fdiff}% failures` } : { dir: 'neutral', text: 'Across all runs' }}
            sparkData={sparklines.rows}
            sparkColor="#f59e0b"
          />
        </div>
      </div>
    );
  };

  const renderExecutions = () => (
    <div className={`w-full h-full flex flex-col ${isGridMode ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden' : 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 transition-all duration-200'}`} style={fadeIn(150)}>
      <DragHandle title="Recent Executions" />
      <div className={`flex-1 flex flex-col min-h-0 overflow-auto ${isGridMode ? 'p-5' : ''}`}>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
              <FileCheck size={16} className="text-blue-600 dark:text-blue-450" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Recent Executions</h2>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Execution history and verification status of validation pipelines</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-400">{totalRuns} total</span>
            <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase border border-emerald-100 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/40">
              {passedRuns} passed
            </span>
            <span className="flex items-center gap-1 bg-red-50 text-red-700 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase border border-red-100 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/40">
              {failedRuns} failed
            </span>
            <button
              onClick={handleExportExecutionsCsv}
              disabled={filteredJobs.length === 0}
              title="Export filtered executions as CSV"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
              Export CSV
            </button>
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

        {jobs.length === 0 && pipelines.length === 0 ? (
          <div className="flex flex-col items-center py-20 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 dark:bg-slate-800/20 dark:border-slate-700 p-8">
            <div className="h-14 w-14 rounded-2xl bg-blue-50 dark:bg-blue-950/30 flex items-center justify-center mb-4 shadow-sm">
              <BarChart3 size={26} className="text-blue-500 dark:text-blue-400" />
            </div>
            <p className="text-base font-bold text-slate-800 dark:text-slate-100">No pipelines yet</p>
            <p className="text-sm text-slate-400 dark:text-slate-500 mt-1.5 mb-5 max-w-xs leading-relaxed">
              Create your first pipeline to start monitoring your data quality.
            </p>
            <button
              onClick={onCreatePipelineClick}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-2 transition-all shadow-sm"
            >
              <Plus size={15} /> Create Pipeline
            </button>
          </div>
        ) : filteredJobs.length === 0 ? (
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
            {selectedJobIds.size > 0 && (
              <div className="flex items-center justify-between px-4 py-2.5 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/50 rounded-xl mb-2">
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  {selectedJobIds.size === 1 ? 'Select 1 more run to compare' : `2 runs selected — ready to compare`}
                </span>
                <div className="flex items-center gap-2">
                  {selectedJobIds.size === 2 && (
                    <button
                      onClick={handleCompareJobs}
                      disabled={compareLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-60"
                    >
                      {compareLoading ? <Loader2 size={12} className="animate-spin" /> : <GitCompare size={12} />}
                      Compare Runs
                    </button>
                  )}
                  <button onClick={() => setSelectedJobIds(new Set())} className="p-1 rounded text-blue-400 hover:text-blue-600 transition-colors" title="Clear selection">
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}
            <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse min-w-[850px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider select-none">
                    <th className="px-4 py-3 w-8" />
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
                        <span>Pipeline Pass Rate</span>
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
                    const mappingsCount = pipe ? ((pipe.key_columns?.length ?? 0) + (pipe.compare_columns?.length ?? 0)) : 6;

                    return (
                      <tr key={job.id} className={`border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors ${selectedJobIds.has(job.id) ? 'bg-blue-50/40 dark:bg-blue-950/10' : ''}`}>
                        <td className="px-4 py-3.5 w-8">
                          <button
                            onClick={() => toggleJobSelection(job.id)}
                            className={`text-slate-400 hover:text-blue-500 transition-colors ${selectedJobIds.size === 2 && !selectedJobIds.has(job.id) ? 'opacity-30' : ''}`}
                            title={selectedJobIds.size === 2 && !selectedJobIds.has(job.id) ? 'Clear selection to pick a different run' : 'Select for comparison'}
                          >
                            {selectedJobIds.has(job.id) ? <CheckSquare size={13} className="text-blue-500" /> : <Square size={13} />}
                          </button>
                        </td>
                        {/* Workflow / Project Name */}
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 text-sm leading-snug">{getPipelineName(job.pipeline_id)}</div>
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

                        {/* Pipeline Pass Rate */}
                        <td className="px-4 py-3.5">
                          {(() => {
                            const pJobs = jobs.filter(j => j.pipeline_id === job.pipeline_id);
                            const rate = pJobs.length > 0 ? Math.round((pJobs.filter(j => j.status === 'passed').length / pJobs.length) * 100) : null;
                            if (rate === null) return <span className="text-xs text-slate-400 font-mono">—</span>;
                            return (
                              <div className="flex items-center gap-2">
                                <div className="w-14 bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                                  <div className={`h-1.5 rounded-full transition-all ${rate >= 90 ? 'bg-green-500' : rate >= 70 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${rate}%` }} />
                                </div>
                                <span className={`text-[11px] font-black font-mono ${rate >= 90 ? 'text-green-600 dark:text-green-400' : rate >= 70 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>{rate}%</span>
                              </div>
                            );
                          })()}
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
                          <StatusBadge job={job} />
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
                              disabled={isViewer || job.status === 'running' || job.status === 'pending'}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-700 rounded-xl text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm focus:outline-none shrink-0"
                            >
                              <Play size={10} fill="currentColor" />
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

                            {/* Deep-link to this run in Validation Runs */}
                            <button
                              onClick={() => deepLink(`tab=history&jobId=${job.id}`)}
                              className="h-7 w-7 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:text-blue-600 transition-colors flex items-center justify-center shrink-0 shadow-sm"
                              title="Open in Validation Runs"
                            >
                              <FileCheck size={12} />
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
    </div>
  );

  const renderObsDqs = () => {
    const rawDqs = obsMetrics?.dqs;
    const data = {
      composite: rawDqs?.composite ?? 93.5,
      dimensions: {
        completeness: rawDqs?.dimensions?.completeness ?? 95.0,
        uniqueness: rawDqs?.dimensions?.uniqueness ?? 98.0,
        consistency: rawDqs?.dimensions?.consistency ?? 100.0,
        validity: rawDqs?.dimensions?.validity ?? 94.0,
        timeliness: rawDqs?.dimensions?.timeliness ?? 85.0,
        accuracy: rawDqs?.dimensions?.accuracy ?? 89.0,
      }
    };

    const dimensions = [
      { key: 'completeness', label: 'Completeness', val: data.dimensions.completeness, color: 'bg-gradient-to-r from-emerald-400 to-teal-500', dot: 'bg-emerald-500' },
      { key: 'uniqueness', label: 'Uniqueness', val: data.dimensions.uniqueness, color: 'bg-gradient-to-r from-blue-400 to-indigo-500', dot: 'bg-blue-500' },
      { key: 'consistency', label: 'Consistency', val: data.dimensions.consistency, color: 'bg-gradient-to-r from-indigo-400 to-violet-500', dot: 'bg-indigo-500' },
      { key: 'validity', label: 'Validity', val: data.dimensions.validity, color: 'bg-gradient-to-r from-purple-400 to-fuchsia-500', dot: 'bg-purple-500' },
      { key: 'timeliness', label: 'Timeliness', val: data.dimensions.timeliness, color: 'bg-gradient-to-r from-amber-400 to-orange-500', dot: 'bg-amber-500' },
      { key: 'accuracy', label: 'Accuracy', val: data.dimensions.accuracy, color: 'bg-gradient-to-r from-rose-400 to-pink-500', dot: 'bg-rose-500' },
    ];

    const pct = data.composite ?? 0;
    const r = 38;
    const cx = 50;
    const cy = 46;
    const circumference = Math.PI * r;
    const strokeDashoffset = circumference * (1 - pct / 100);

    const color = pct >= 95 ? "#10b981" : pct >= 80 ? "#f59e0b" : "#ef4444";
    const angle = Math.PI * (pct / 100) - Math.PI;
    const dotX = cx + r * Math.cos(angle);
    const dotY = cy + r * Math.sin(angle);

    const baseAngleLeft = angle - Math.PI / 2;
    const baseAngleRight = angle + Math.PI / 2;
    const baseWidth = 2.0;
    const xBaseLeft = cx + baseWidth * Math.cos(baseAngleLeft);
    const yBaseLeft = cy + baseWidth * Math.sin(baseAngleLeft);
    const xBaseRight = cx + baseWidth * Math.cos(baseAngleRight);
    const yBaseRight = cy + baseWidth * Math.sin(baseAngleRight);

    return (
      <div className={`w-full h-full flex flex-col bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200/50 dark:border-slate-800/50 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-all duration-300 card-hover ${isGridMode ? 'overflow-hidden' : ''}`} style={fadeIn(200)}>
        <DragHandle title="Data Quality Score (DQS)" />
        <div className="flex-1 flex flex-col min-h-0 p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 flex items-center justify-center">
              <Target size={16} className="text-emerald-600 dark:text-emerald-450" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Fleet Data Quality Score (DQS)</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Composite quality rating across 6 dimensions</p>
            </div>
          </div>

          {obsLoading ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="animate-spin text-slate-355 dark:text-slate-655" size={24} />
            </div>
          ) : (
            <div className="flex items-center gap-6 flex-1 min-h-0">
              <div className="flex flex-col items-center justify-center shrink-0 w-28 select-none">
                <div className="w-full h-14 relative overflow-visible">
                  <svg viewBox="0 0 100 52" className="w-auto h-auto overflow-visible">
                    <defs>
                      <linearGradient id="dqsCircleGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#ef4444" />
                        <stop offset="55%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#10b981" />
                      </linearGradient>
                      <filter id="dqsNeedleGlow" filterUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%">
                        <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor={color} floodOpacity="0.35" />
                      </filter>
                    </defs>

                    {/* Gray Track */}
                    <path
                      d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
                      fill="none"
                      stroke="#f1f5f9"
                      className="dark:stroke-slate-800/80"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                    {/* Active Colored Arc */}
                    <path
                      d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
                      fill="none"
                      stroke="url(#dqsCircleGrad)"
                      strokeWidth="6.5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-1000 ease-out"
                      style={{ filter: `drop-shadow(0 2px 4px ${color}33)` }}
                    />

                    {/* Tapered Needle */}
                    <polygon
                      points={`${xBaseLeft.toFixed(2)},${yBaseLeft.toFixed(2)} ${dotX.toFixed(2)},${dotY.toFixed(2)} ${xBaseRight.toFixed(2)},${yBaseRight.toFixed(2)}`}
                      fill={color}
                      filter="url(#dqsNeedleGlow)"
                      className="transition-all duration-1000 ease-out"
                    />
                    {/* Center cap */}
                    <circle cx={cx} cy={cy} r="3" fill="#ffffff" stroke={color} strokeWidth="1.8" className="transition-all duration-1000 ease-out" />
                  </svg>
                </div>
                <div className="flex flex-col items-center mt-2">
                  <span className="text-xl font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none">{pct.toFixed(1)}%</span>
                  <span className="text-[7.5px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">composite dqs</span>
                </div>
              </div>

              <div className="flex-1 grid grid-cols-2 gap-x-5 gap-y-2.5">
                {dimensions.map(d => (
                  <div key={d.key} className="flex flex-col group">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-400 select-none">
                      <span className="flex items-center gap-1.5 font-bold">
                        <span className={`h-1.5 w-1.5 rounded-full ${d.dot} opacity-80 group-hover:scale-125 transition-transform duration-200`} />
                        {d.label}
                      </span>
                      <span className="font-mono text-slate-700 dark:text-slate-350">{d.val.toFixed(1)}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800/80 rounded-full mt-1.5 overflow-hidden shadow-inner border border-slate-200/10">
                      <div className={`h-full ${d.color} rounded-full transition-all duration-800`} style={{ width: `${d.val}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderObsSre = () => {
    const rawSre = obsMetrics?.sre;
    const sre = {
      mttd_minutes: rawSre?.mttd_minutes ?? 0.0,
      mttr_hours: rawSre?.mttr_hours ?? 0.0,
      alert_fatigue_score: rawSre?.alert_fatigue_score ?? 0.0,
      sla_compliance_rate: rawSre?.sla_compliance_rate ?? 0.0,
      sla_details: rawSre?.sla_details ?? []
    };

    return (
      <div className={`w-full h-full flex flex-col bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200/50 dark:border-slate-800/50 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-all duration-300 card-hover ${isGridMode ? 'overflow-hidden' : ''}`} style={fadeIn(240)}>
        <DragHandle title="SRE Operational Metrics" />
        <div className="flex-1 flex flex-col min-h-0 p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center">
              <Activity size={16} className="text-blue-600 dark:text-blue-450" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">SRE Operations &amp; SLA Compliance</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Triage efficiency, alert noise, and pipeline SLAs</p>
            </div>
          </div>

          {obsLoading ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="animate-spin text-slate-350 dark:text-slate-650" size={24} />
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0 justify-between gap-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-gradient-to-br from-blue-500/5 via-blue-500/10 to-indigo-500/5 dark:from-blue-950/15 dark:to-indigo-950/5 hover:from-blue-500/10 hover:to-indigo-500/10 p-3 rounded-xl border border-blue-200/30 dark:border-blue-900/20 hover:border-blue-400/50 dark:hover:border-blue-700/50 shadow-sm hover:shadow-[0_4px_20px_rgba(59,130,246,0.15)] transition-all duration-300 transform hover:-translate-y-0.5 text-center flex flex-col justify-between h-20">
                  <div className="text-slate-400 dark:text-slate-500 text-[8px] font-black uppercase tracking-wider flex items-center justify-center gap-1">
                    <Clock size={10} className="text-blue-500 animate-pulse" /> MTTD
                  </div>
                  <div className="text-xl font-black text-blue-600 dark:text-blue-400 tracking-tight leading-none mt-1">{sre.mttd_minutes.toFixed(1)}m</div>
                  <div className="text-[8px] font-bold text-slate-455 dark:text-slate-500 uppercase tracking-widest mt-0.5">Time to Detect</div>
                </div>

                <div className="bg-gradient-to-br from-emerald-500/5 via-emerald-500/10 to-teal-500/5 dark:from-emerald-950/15 dark:to-teal-950/5 hover:from-emerald-500/10 hover:to-teal-500/10 p-3 rounded-xl border border-emerald-200/30 dark:border-emerald-900/20 hover:border-emerald-400/50 dark:hover:border-emerald-700/50 shadow-sm hover:shadow-[0_4px_20px_rgba(16,185,129,0.15)] transition-all duration-300 transform hover:-translate-y-0.5 text-center flex flex-col justify-between h-20">
                  <div className="text-slate-400 dark:text-slate-500 text-[8px] font-black uppercase tracking-wider flex items-center justify-center gap-1">
                    <Clock size={10} className="text-emerald-500" /> MTTR
                  </div>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight leading-none mt-1">{sre.mttr_hours.toFixed(1)}h</div>
                  <div className="text-[8px] font-bold text-slate-455 dark:text-slate-500 uppercase tracking-widest mt-0.5">Time to Resolve</div>
                </div>

                <div className="bg-gradient-to-br from-purple-500/5 via-purple-500/10 to-pink-500/5 dark:from-purple-950/15 dark:to-pink-950/5 hover:from-purple-500/10 hover:to-pink-500/10 p-3 rounded-xl border border-purple-200/30 dark:border-purple-900/20 hover:border-purple-400/50 dark:hover:border-purple-700/50 shadow-sm hover:shadow-[0_4px_20px_rgba(168,85,247,0.15)] transition-all duration-300 transform hover:-translate-y-0.5 text-center flex flex-col justify-between h-20">
                  <div className="text-slate-400 dark:text-slate-500 text-[8px] font-black uppercase tracking-wider flex items-center justify-center gap-1">
                    <Activity size={10} className="text-purple-500" /> Alert Noise
                  </div>
                  <div className="text-xl font-black text-purple-600 dark:text-purple-400 tracking-tight leading-none mt-1">{sre.alert_fatigue_score.toFixed(1)}%</div>
                  <div className="text-[8px] font-bold text-slate-455 dark:text-slate-500 uppercase tracking-widest mt-0.5">Noise Index Ratio</div>
                </div>
              </div>

              <div className="flex-1 flex flex-col min-h-0 mt-1">
                <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>Pipeline SLA Compliance Rate</span>
                  <span className="text-blue-600 dark:text-blue-400 font-mono font-bold">{sre.sla_compliance_rate.toFixed(1)}%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800/80 rounded-full mb-3 overflow-hidden shadow-inner border border-slate-200/10">
                  <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-800" style={{ width: `${sre.sla_compliance_rate}%` }} />
                </div>

                <div className="flex-1 overflow-y-auto max-h-[100px] pr-1 flex flex-col gap-2">
                  {(sre.sla_details || []).map((sla: any, idx: number) => {
                    const statusColors: any = {
                      on_schedule: 'border-slate-200/40 dark:border-slate-800/40 text-emerald-700 dark:text-emerald-450 hover:border-emerald-350 dark:hover:border-emerald-800',
                      at_risk: 'border-slate-200/40 dark:border-slate-800/40 text-amber-700 dark:text-amber-450 hover:border-amber-350 dark:hover:border-amber-800',
                      breached: 'border-slate-200/40 dark:border-slate-800/40 text-rose-700 dark:text-rose-455 hover:border-rose-350 dark:hover:border-rose-800'
                    };
                    const statusLabel: any = {
                      on_schedule: 'ON SCHEDULE',
                      at_risk: 'AT RISK',
                      breached: 'SLA BREACH'
                    };
                    const statusDot: any = {
                      on_schedule: (
                        <span className="relative flex h-1.5 w-1.5 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                        </span>
                      ),
                      at_risk: (
                        <span className="relative flex h-1.5 w-1.5 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
                        </span>
                      ),
                      breached: (
                        <span className="relative flex h-1.5 w-1.5 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500"></span>
                        </span>
                      )
                    };
                    const badgeStyles: any = {
                      on_schedule: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
                      at_risk: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
                      breached: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                    };

                    return (
                      <div key={idx} className={`flex items-center justify-between p-2 rounded-xl text-[10px] font-semibold border backdrop-blur-sm bg-white/40 dark:bg-slate-950/40 transition-all duration-300 hover:bg-slate-50/80 dark:hover:bg-slate-900/40 ${statusColors[sla.status] || 'bg-slate-50/50 border-slate-200/40 dark:border-slate-800/40'}`}>
                        <div className="flex items-center gap-2 truncate max-w-[160px]">
                          {statusDot[sla.status] || <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />}
                          <span className="text-slate-800 dark:text-slate-200 truncate font-bold">{sla.pipeline_name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium font-mono">Cadence: {sla.expected_interval}</span>
                          <span className={`text-[7.5px] font-black tracking-wider px-2 py-0.5 rounded-md border ${badgeStyles[sla.status] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                            {statusLabel[sla.status] || sla.status.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderObsBusiness = () => {
    const rawBusiness = obsMetrics?.business_impact;
    const business = {
      issues_prevented_count: rawBusiness?.issues_prevented_count ?? 0,
      cost_saved_dollars: rawBusiness?.cost_saved_dollars ?? 0,
      protected_systems_count: rawBusiness?.protected_systems_count ?? 0,
      protected_systems: rawBusiness?.protected_systems ?? [],
      compliance_coverage_percent: rawBusiness?.compliance_coverage_percent ?? 0
    };

    return (
      <div className={`w-full h-full flex flex-col bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200/50 dark:border-slate-800/50 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-200 ${isGridMode ? 'overflow-hidden' : ''}`} style={fadeIn(280)}>
        <DragHandle title="Business Impact &amp; Compliance" />
        <div className="flex-1 flex flex-col min-h-0 p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-950/20 flex items-center justify-center">
              <DollarSign size={16} className="text-amber-600 dark:text-emerald-450" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Business Impact &amp; Compliance</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Value saved, protected downstream, and privacy rules</p>
            </div>
          </div>

          {obsLoading ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="animate-spin text-slate-350 dark:text-slate-650" size={24} />
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0 justify-between gap-4">
              <div className="flex items-stretch gap-4">
                <div className="flex-1 bg-gradient-to-br from-amber-500/5 via-amber-500/10 to-orange-500/5 dark:from-amber-950/15 dark:to-orange-950/5 p-4 rounded-2xl border border-amber-200/30 dark:border-amber-900/20 shadow-sm flex items-center gap-3.5 hover:shadow-md hover:border-amber-300 dark:hover:border-amber-700/40 transition-all duration-300">
                  <div className="h-10 w-10 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0 shadow-sm border border-amber-500/15">
                    <DollarSign size={20} className="text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Estimated Cost Saved</span>
                    <span className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight mt-0.5 block">${business.cost_saved_dollars.toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex-1 bg-gradient-to-br from-teal-500/5 via-teal-500/10 to-emerald-500/5 dark:from-teal-950/15 dark:to-emerald-950/5 p-4 rounded-2xl border border-teal-200/30 dark:border-teal-900/20 shadow-sm flex items-center gap-3.5 hover:shadow-md hover:border-teal-300 dark:hover:border-teal-700/40 transition-all duration-300">
                  <div className="h-10 w-10 rounded-xl bg-teal-500/10 flex items-center justify-center shrink-0 shadow-sm border border-teal-500/15">
                    <Shield size={20} className="text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Fail-Safe Blocks</span>
                    <span className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight mt-0.5 block">{business.issues_prevented_count} Issues</span>
                  </div>
                </div>
              </div>

              <div className="mt-1">
                <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1.5 font-bold">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                    PII / GDPR Compliance Rule Coverage
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-355">{(business.compliance_coverage_percent ?? 0).toFixed(0)}%</span>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800/80 rounded-full mt-2 overflow-hidden shadow-inner border border-slate-200/10">
                  <div className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.15)]" style={{ width: `${business.compliance_coverage_percent}%`, transition: 'width 0.8s ease' }} />
                </div>
              </div>

              <div className="flex flex-col min-h-0 mt-1">
                <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                  <Shield size={10} className="text-teal-500" /> Protected Downstream Systems ({business.protected_systems_count})
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-[50px] overflow-y-auto pr-1">
                  {(business.protected_systems || []).map((sys: string, idx: number) => (
                    <span key={idx} className="px-2 py-1 rounded-lg bg-slate-50/60 dark:bg-slate-800/50 text-slate-700 dark:text-slate-350 border border-slate-150 dark:border-slate-800/80 hover:border-teal-350 dark:hover:border-teal-700/60 transition-all select-none text-[9px] font-semibold flex items-center gap-1.5">
                      <span className="h-1 w-1 rounded-full bg-teal-500 shadow-sm" />
                      {sys}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderObsForecast = () => {
    const preds: DQSPreds = obsMetrics?.predictions ?? {
      schema_change_velocity: 2,
      dqs_history_14d: [91.2, 92.4, 91.8, 93.1, 92.7, 93.5, 94.0, 93.8, 94.2, 93.9, 94.5, 94.8, 95.1, 95.0],
      dqs_forecast_7d: [95.2, 95.4, 95.6, 95.7, 95.9, 96.1, 96.3],
      forecast_trend: 'up',
    };

    return (
      <div className={`w-full h-full flex flex-col bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200/50 dark:border-slate-800/50 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-200 ${isGridMode ? 'overflow-hidden' : ''}`} style={fadeIn(320)}>
        <DragHandle title="7-Day Quality Forecast" />
        <DQSForecastChart preds={preds} obsLoading={obsLoading} />
      </div>
    );
  };

  const renderHealth = () => {
    const pipelineHealth = pipelines.map(p => {
      const pJobs = jobs.filter(j => j.pipeline_id === p.id);
      const rate = pJobs.length > 0 ? (pJobs.filter(j => j.status === 'passed').length / pJobs.length) * 100 : null;
      return { pipeline: p, rate };
    });
    const healthy = pipelineHealth.filter(r => r.rate !== null && r.rate >= 90).length;
    const degraded = pipelineHealth.filter(r => r.rate !== null && r.rate >= 70 && r.rate < 90).length;
    const unhealthy = pipelineHealth.filter(r => r.rate === null || r.rate < 70).length;
    const total = pipelines.length || 1;
    const healthPct = Math.round((healthy / total) * 100);
    const slaCompliance = parseFloat(successRate);
    const breached = jobs.filter(j => j.status === 'failed').length;

    // SVG donut
    const R = 48; const CX = 60; const CY = 60; const circ = 2 * Math.PI * R;
    const healthSegmentsRaw = [
      { val: healthy, color: '#22c55e', key: 'healthy' as const, isHovered: hoveredHealthSegment === 'healthy' },
      { val: degraded, color: '#f59e0b', key: 'degraded' as const, isHovered: hoveredHealthSegment === 'degraded' },
      { val: unhealthy, color: '#ef4444', key: 'unhealthy' as const, isHovered: hoveredHealthSegment === 'unhealthy' },
    ];
    const activeHealthSegments = healthSegmentsRaw.filter(s => s.val > 0);

    let healthSegments: { val: number; color: string; key: 'healthy' | 'degraded' | 'unhealthy'; isHovered: boolean; dash: number; offset: number }[] = [];

    if (activeHealthSegments.length === 1) {
      const seg = activeHealthSegments[0];
      healthSegments = [{
        ...seg,
        dash: (seg.val / total) * circ,
        offset: 0,
      }];
    } else if (activeHealthSegments.length > 1) {
      const visibleGap = 5;
      const strokeWidth = 13;
      const gapPx = strokeWidth + visibleGap;
      const totalGaps = activeHealthSegments.length * gapPx;
      const remainingCirc = circ - totalGaps;
      
      let currentOffset = 0;
      healthSegments = activeHealthSegments.map(seg => {
        const dash = (seg.val / total) * remainingCirc;
        const offset = currentOffset;
        currentOffset += dash + gapPx;
        return {
          ...seg,
          dash,
          offset,
        };
      });
    }

    return (
      <div className={`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${isGridMode ? 'overflow-hidden' : ''}`} style={fadeIn(380)}>
        <DragHandle title="Pipeline Health" />
        <div className="flex-1 flex flex-col min-h-0 p-5">
          {/* Header */}
          <div className="flex items-center gap-2.5 mb-4">
            <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-950/20 flex items-center justify-center shrink-0">
              <Zap size={16} className="text-amber-500 dark:text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Pipeline Health / SLA</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Overall pipeline compliance status</p>
            </div>
          </div>

          {/* Body: donut + legend + stats */}
          <div className="flex items-stretch gap-5 flex-1">
            {/* Donut — grows to fill card height */}
            <div className="relative self-stretch" style={{ aspectRatio: '1 / 1', minWidth: 120, maxWidth: 200 }}>
              <svg viewBox="0 0 120 120" className="w-full h-full">
                <circle cx={CX} cy={CY} r={R} fill="none" stroke="#f1f5f9" strokeWidth="13" className="dark:stroke-slate-800" />
                {healthSegments.map(seg => (
                  <circle 
                    key={seg.key} 
                    cx={CX} 
                    cy={CY} 
                    r={R} 
                    fill="none" 
                    stroke={seg.color} 
                    strokeWidth={seg.isHovered ? 16 : 13}
                    strokeDasharray={`${seg.dash} ${circ}`} 
                    strokeDashoffset={-seg.offset}
                    strokeLinecap="round" 
                    className="cursor-pointer transition-all duration-300 hover:brightness-110"
                    onMouseEnter={() => setHoveredHealthSegment(seg.key)}
                    onMouseLeave={() => setHoveredHealthSegment(null)}
                    style={{ transition: 'stroke-dasharray .8s ease, stroke-width .2s ease' }} 
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
                {hoveredHealthSegment === null ? (
                  <>
                    <span className="text-2xl font-black text-slate-900 dark:text-slate-100 leading-none transition-all duration-200">{healthPct}%</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">Healthy</span>
                  </>
                ) : hoveredHealthSegment === 'healthy' ? (
                  <>
                    <span className="text-2xl font-black text-emerald-600 dark:text-emerald-450 leading-none transition-all duration-200">{healthy}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">Healthy</span>
                  </>
                ) : hoveredHealthSegment === 'degraded' ? (
                  <>
                    <span className="text-2xl font-black text-amber-500 dark:text-amber-400 leading-none transition-all duration-200">{degraded}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">Degraded</span>
                  </>
                ) : (
                  <>
                    <span className="text-2xl font-black text-red-500 leading-none transition-all duration-200">{unhealthy}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase mt-1 transition-all duration-200">Unhealthy</span>
                  </>
                )}
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-col gap-3 flex-1 justify-center">
              {[
                { label: 'Healthy', count: healthy, color: 'bg-emerald-500', key: 'healthy' as const },
                { label: 'Degraded', count: degraded, color: 'bg-amber-400', key: 'degraded' as const },
                { label: 'Unhealthy', count: unhealthy, color: 'bg-red-500', key: 'unhealthy' as const },
              ].map(({ label, count, color, key }) => (
                <div 
                  key={label} 
                  className={`flex items-center justify-between p-1 rounded-lg cursor-pointer transition-all duration-150 ${
                    hoveredHealthSegment === key ? 'bg-slate-50 dark:bg-slate-800 scale-[1.02]' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
                  }`}
                  onMouseEnter={() => setHoveredHealthSegment(key)}
                  onMouseLeave={() => setHoveredHealthSegment(null)}
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-[3px] ${color} shrink-0 transition-transform ${hoveredHealthSegment === key ? 'scale-125' : ''}`} />
                    <span className={`text-xs font-semibold ${hoveredHealthSegment === key ? 'text-slate-900 dark:text-slate-100' : 'text-slate-655 dark:text-slate-400'}`}>{label}</span>
                  </div>
                  <span className={`text-xs font-black ${hoveredHealthSegment === key ? 'text-slate-900 dark:text-slate-100' : 'text-slate-800 dark:text-slate-200'}`}>
                    {count} <span className="text-slate-400 font-normal">({total > 0 ? Math.round((count / total) * 100) : 0}%)</span>
                  </span>
                </div>
              ))}
            </div>

            {/* Stats */}
            <div className="flex flex-col gap-3 pl-4 border-l border-slate-100 dark:border-slate-800 shrink-0 justify-center">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">SLA Compliance</p>
                <p className="text-2xl font-black text-slate-900 dark:text-slate-100 leading-tight">{slaCompliance}%</p>
                <p className="text-[11px] font-semibold text-green-600 dark:text-green-400 mt-0.5">↑ vs yesterday</p>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Breached SLAs</p>
                <p className={`text-2xl font-black leading-tight ${breached > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>{breached}</p>
              </div>
              <button onClick={onViewHistoryClick} className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline text-left mt-1">
                View SLA Report →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderHeatmap = () => {
    const hmodeLabel = heatmapDays <= 1 ? 'Last 24 Hours' : heatmapDays <= 7 ? 'Last 7 Days' : 'Last 30 Days';
    const hmodeHours = heatmapDays <= 1 ? 24 : heatmapDays <= 7 ? 168 : 720;
    return (
      <div className={`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${isGridMode ? 'overflow-hidden' : ''}`}>
        <DragHandle title="Execution Heatmap" />
        <div className="flex-1 flex flex-col min-h-0 p-5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2.5 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
                <BarChart3 size={16} className="text-blue-600 dark:text-blue-450" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Execution Heatmap</h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Per-pipeline execution pass rate · {hmodeLabel}</p>
              </div>
            </div>
            <select
              value={heatmapDays}
              onChange={(e) => setHeatmapDays(Number(e.target.value))}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1 text-slate-600 dark:text-slate-300 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-100 cursor-pointer transition-all shrink-0"
            >
              <option value="1">Last 24 Hours</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
            </select>
          </div>

          {/* Pipeline heatmap fills remaining space — lazy rendered via IntersectionObserver */}
          <div className="flex-1 flex flex-col justify-center" ref={setHeatmapEl}>
            {heatmapVisible
              ? <PipelineHourlyHeatmap jobsList={jobs} pipelinesList={pipelines} hours={hmodeHours} />
              : <div className="h-40 flex items-center justify-center"><Loader2 size={20} className="animate-spin text-slate-300 dark:text-slate-600" /></div>
            }
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-center mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase select-none">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-emerald-500" /> Success</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-amber-400" /> Warning</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-red-500" /> Failure</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-slate-100 dark:bg-slate-800" /> No Runs</span>
          </div>
        </div>
      </div>
    );
  };

  const renderFunnel = () => (
    <div className={`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${isGridMode ? 'overflow-hidden' : 'p-5'}`}>
      <DragHandle title="Comparison Flow" />
      <div className={`flex-1 flex flex-col min-h-0 overflow-auto ${isGridMode ? 'p-5' : ''}`}>
        <div className="flex items-center gap-2.5 mb-2.5">
          <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
            <Layers size={16} className="text-blue-600 dark:text-blue-450" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Comparison Flow (Records)</h3>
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
    </div>
  );

  const renderGauge = () => (
    <div className={`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${isGridMode ? 'overflow-hidden' : 'p-5'}`}>
      <DragHandle title="Data Accuracy Gauge" />
      <div className={`flex-1 flex flex-col min-h-0 overflow-auto ${isGridMode ? 'p-5' : ''}`}>
        <div className="flex items-center gap-2.5 mb-2.5">
          <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
            <Activity size={16} className="text-blue-600 dark:text-blue-450" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Data Accuracy (Gauge)</h3>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Current match rate</p>
          </div>
        </div>
        <div className="flex-1 flex flex-col justify-center items-center">
          <DialGauge value={parseFloat(avgMatchRate)} />
        </div>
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
    <div className="space-y-4">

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

      {/* ── Page header ── */}
      <div className="relative z-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={fadeIn(0)}>
        {/* Left: Icon + title + live status summary */}
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
            <BarChart3 size={20} className="text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-black text-slate-900 dark:text-slate-100 leading-tight">Data Quality Dashboard</h1>
              {apiService.isSimulatedMode() && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200 text-[10px] font-bold dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/50">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Sandbox
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 mt-0.5 text-xs flex-wrap">
              <span className="font-semibold text-slate-600 dark:text-slate-400">{pipelines.length} pipeline{pipelines.length !== 1 ? 's' : ''}</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className={`font-semibold ${parseFloat(successRate) >= 90 ? 'text-emerald-600 dark:text-emerald-400' : parseFloat(successRate) >= 70 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
                {successRate}% success rate
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              {incidents.filter((i: any) => i.status === 'open').length === 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle size={11} /> All clear
                </span>
              ) : (
                <span className="text-red-600 dark:text-red-400 font-semibold">
                  {incidents.filter((i: any) => i.status === 'open').length} open alert{incidents.filter((i: any) => i.status === 'open').length !== 1 ? 's' : ''}
                </span>
              )}
              <button onClick={loadData} className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors" title="Refresh data">
                <RefreshCw size={11} />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Action buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(v => !v)}
              onBlur={() => setTimeout(() => setShowExportMenu(false), 150)}
              disabled={exporting !== null}
              className="btn-secondary text-xs py-2 disabled:opacity-60 flex items-center gap-1.5"
            >
              {exporting !== null ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              {exporting !== null ? 'Exporting…' : 'Export'}
              <svg className={`w-3 h-3 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} viewBox="0 0 12 12" fill="none"><path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full mt-1 z-40 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
                <button
                  onMouseDown={() => { setShowExportMenu(false); handleExport(); }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Download size={12} className="text-slate-400" />CSV
                </button>
                <button
                  onMouseDown={() => { setShowExportMenu(false); handleExportPDF(); }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Download size={12} className="text-slate-400" />PDF
                </button>
              </div>
            )}
          </div>
          <button onClick={onViewHistoryClick} className="btn-secondary text-xs py-2">
            <FileCheck size={14} /> View History
          </button>
          <button
            onClick={() => {
              const newMode = !isGridMode;
              setIsGridMode(newMode);
              localStorage.setItem('dequa_dashboard_grid_mode', String(newMode));
            }}
            className={`btn-secondary text-xs py-2 flex items-center gap-1.5 ${isGridMode ? 'bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50' : ''}`}
          >
            <SlidersHorizontal size={14} />
            {isGridMode ? 'Lock Layout' : 'Customize Layout'}
          </button>
          {isGridMode && (
            <button
              onClick={() => {
                localStorage.removeItem('dequa_dashboard_layouts');
                setLayouts(defaultLayouts);
              }}
              className="btn-secondary text-xs py-2 flex items-center gap-1.5"
              title="Reset grid layout to defaults"
            >
              <LayoutGrid size={14} />
              Reset Layout
            </button>
          )}
          <button
            onClick={handleRunAll}
            disabled={isViewer || runningAll || pipelines.length === 0}
            className="btn-primary text-xs py-2 disabled:opacity-50"
          >
            {runningAll ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
            {runningAll ? 'Running…' : 'Run All Pipelines'}
          </button>
          {selectedPipelines.size > 0 && (
            <button
              onClick={handleBulkRun}
              disabled={bulkRunning}
              className="btn-primary text-xs py-2 disabled:opacity-50 bg-violet-600 hover:bg-violet-700 border-violet-700"
            >
              {bulkRunning ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              {bulkRunning ? 'Running…' : `Run ${selectedPipelines.size} Selected`}
            </button>
          )}
          <button
            onClick={() => importFileRef.current?.click()}
            className="btn-secondary text-xs py-2"
            title="Import pipeline from JSON file"
          >
            <Upload size={14} /> Import Pipeline
          </button>
          <input
            ref={importFileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImportPipelineFile}
          />
          <button onClick={onCreatePipelineClick} className="btn-primary text-xs py-2">
            <Plus size={14} /> New Pipeline
          </button>
        </div>
      </div>

      {/* ── Getting Started checklist ── */}
      {!onboardingDismissed && (() => {
        const hasConnection = pipelines.length > 0;
        const hasPipeline = pipelines.length > 0;
        const hasRun = jobs.length > 0;
        const hasUsedAI = localStorage.getItem('dequa_ai_studio_used') === 'true';
        const steps = [
          { label: 'Add a data connection', done: hasConnection, hint: 'Go to Connections tab', onClick: () => deepLink('tab=connections') },
          { label: 'Create a validation pipeline', done: hasPipeline, hint: 'Use New Pipeline or AI Studio', onClick: onCreatePipelineClick },
          { label: 'Run your first validation', done: hasRun, hint: 'Hit Run on any pipeline', onClick: undefined },
          { label: 'Try AI Studio', done: hasUsedAI, hint: 'Open the AI Studio tab', onClick: () => deepLink('tab=playground') },
        ];
        const doneCount = steps.filter(s => s.done).length;
        if (doneCount === steps.length) return null;
        return (
          <div className="rounded-2xl border border-blue-200/80 dark:border-slate-800 bg-gradient-to-r from-blue-50/80 via-indigo-50/40 to-blue-50/60 dark:from-slate-900/90 dark:via-blue-950/30 dark:to-slate-900/90 shadow-sm overflow-hidden" style={fadeIn(30)}>
            <div className="flex items-center justify-between px-4 py-2.5 cursor-pointer select-none" onClick={() => setOnboardingOpen(v => !v)}>
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded-lg bg-blue-600 dark:bg-blue-500 flex items-center justify-center shadow-sm">
                  <CheckCircle size={14} className="text-white" />
                </div>
                <span className="text-sm font-bold text-blue-950 dark:text-blue-100">Getting Started</span>
                <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-white/90 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800/80 rounded-full px-2 py-0.5">{doneCount}/{steps.length}</span>
                <div className="h-1.5 w-28 rounded-full bg-blue-200/80 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-all duration-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={e => { e.stopPropagation(); setOnboardingDismissed(true); localStorage.setItem('dequa_onboarding_dismissed', 'true'); }}
                  className="text-[11px] text-blue-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-slate-200 font-medium transition-colors px-1">
                  Dismiss
                </button>
                <ChevronDown size={14} className={`text-blue-500 dark:text-slate-400 transition-transform ${onboardingOpen ? 'rotate-180' : ''}`} />
              </div>
            </div>
            {onboardingOpen && (
              <div className="px-4 pb-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {steps.map((step, idx) => (
                  <div key={idx}
                    onClick={step.done ? undefined : step.onClick}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all ${step.done ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300/60 dark:border-emerald-900/50 opacity-80' : 'bg-white dark:bg-slate-900/90 border-blue-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500/80 cursor-pointer hover:shadow-md dark:hover:bg-slate-800/80'}`}>
                    <div className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${step.done ? 'bg-emerald-500 dark:bg-emerald-600' : 'bg-white dark:bg-slate-800 border-2 border-blue-400 dark:border-blue-500'}`}>
                      {step.done && <Check size={10} className="text-white" />}
                    </div>
                    <div>
                      <p className={`text-xs font-semibold leading-tight ${step.done ? 'text-emerald-800 dark:text-emerald-300 line-through decoration-emerald-400 dark:decoration-emerald-600' : 'text-slate-900 dark:text-slate-100'}`}>{step.label}</p>
                      {!step.done && <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{step.hint}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Task cards: "what do you want to do?" (N8) ── */}
      {!taskCardsHidden && (
        <div className="relative" style={fadeIn(60)}>
          <button
            onClick={() => { setTaskCardsHidden(true); localStorage.setItem('dequa_task_cards_hidden', 'true'); }}
            title="Hide quick-start cards"
            className="absolute -top-2 -right-2 z-10 h-6 w-6 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold shadow-sm transition-colors"
          >
            ×
          </button>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: Layers,
                iconBg: 'bg-blue-100 dark:bg-blue-950/50',
                iconColor: 'text-blue-600 dark:text-blue-400',
                border: 'border-blue-200/70 dark:border-blue-900/40',
                hoverBorder: 'hover:border-blue-300 dark:hover:border-blue-800',
                gradientFrom: 'from-blue-50/80 dark:from-blue-950/30',
                dotColor: 'bg-blue-500',
                glow: 'icon-glow-blue',
                title: 'Validate two tables',
                desc: 'Compare a source and target table and find every mismatch.',
                cta: 'New Pipeline',
                onClick: onCreatePipelineClick,
                badge: null as string | null,
                label: 'Quick Action'
              },
              {
                icon: Database,
                iconBg: 'bg-teal-100 dark:bg-teal-950/50',
                iconColor: 'text-teal-600 dark:text-teal-400',
                border: 'border-teal-200/70 dark:border-teal-900/40',
                hoverBorder: 'hover:border-teal-300 dark:hover:border-teal-800',
                gradientFrom: 'from-teal-50/80 dark:from-teal-950/30',
                dotColor: 'bg-teal-500',
                glow: 'icon-glow-teal',
                title: 'Add a data source',
                desc: 'Connect a database or upload a local dataset to validate.',
                cta: 'Open Connections',
                onClick: () => deepLink('tab=connections'),
                badge: null as string | null,
                label: 'Configuration'
              },
              {
                icon: AlertTriangle,
                iconBg: 'bg-red-100 dark:bg-red-950/50',
                iconColor: 'text-red-500 dark:text-red-400',
                border: 'border-red-200/70 dark:border-red-900/40',
                hoverBorder: 'hover:border-red-300 dark:hover:border-red-800',
                gradientFrom: 'from-red-50/80 dark:from-red-950/30',
                dotColor: 'bg-red-500',
                glow: 'icon-glow-red',
                title: 'Review failed runs',
                desc: 'See which validations failed and what went wrong.',
                cta: 'View Failures',
                onClick: onViewHistoryClick,
                badge: failedRuns > 0 ? `${failedRuns} failed` : null,
                label: 'Monitoring'
              },
              {
                icon: Zap,
                iconBg: 'bg-orange-100 dark:bg-orange-950/50',
                iconColor: 'text-orange-500 dark:text-orange-400',
                border: 'border-orange-200/70 dark:border-orange-900/40',
                hoverBorder: 'hover:border-orange-300 dark:hover:border-orange-800',
                gradientFrom: 'from-orange-50/80 dark:from-orange-950/30',
                dotColor: 'bg-orange-500',
                glow: 'icon-glow-amber',
                title: 'Set up alerts',
                desc: 'Get an email or webhook the moment a validation fails.',
                cta: 'Open Notifications',
                onClick: () => deepLink('tab=alerts'),
                badge: null as string | null,
                label: 'Alerts'
              },
            ].map(card => (
              <button
                key={card.title}
                onClick={card.onClick}
                className={`group relative overflow-hidden text-left rounded-2xl border ${card.border} ${card.hoverBorder} bg-white dark:bg-slate-900 p-4 transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 w-full`}
              >
                {/* Gradient overlay */}
                <div className={`absolute inset-0 bg-gradient-to-br ${card.gradientFrom} to-transparent opacity-60 group-hover:opacity-100 transition-opacity duration-200`} />
                <div className="relative">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 mb-2">
                        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${card.dotColor}`} />
                        {card.label}
                      </span>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">{card.title}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">{card.desc}</p>
                      <div className="flex items-center gap-2 mt-3">
                        <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 group-hover:underline">{card.cta} →</span>
                        {card.badge && (
                          <span className="flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded-full border border-red-100 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/50">
                            <TrendingDown size={10} />
                            {card.badge}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={`h-10 w-10 rounded-xl ${card.iconBg} flex items-center justify-center shrink-0 ${card.glow}`}>
                      <card.icon size={18} className={card.iconColor} />
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}


      {isGridMode ? (
        <ResponsiveGridLayout
          className="layout"
          layouts={layouts}
          breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
          cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
          rowHeight={50}
          onLayoutChange={onLayoutChange}
          draggableHandle=".drag-handle"
        >
          <div key="kpis">{renderKpis()}</div>
          <div key="alerts">{renderAlerts()}</div>
          <div key="heatmap">{renderHeatmap()}</div>
          <div key="obs_dqs">{renderObsDqs()}</div>
          <div key="obs_sre">{renderObsSre()}</div>
          <div key="executions">{renderExecutions()}</div>
          <div key="obs_business">{renderObsBusiness()}</div>
          <div key="obs_forecast">{renderObsForecast()}</div>
          <div key="health">{renderHealth()}</div>
          <div key="freshness">{renderDataFreshness()}</div>
        </ResponsiveGridLayout>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Row 1: KPI cards */}
          {renderKpis()}
          {/* Row 2: Active Alerts (40%) + Execution Heatmap (60%) */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-stretch" style={fadeIn(160)}>
            <div className="lg:col-span-2">{renderAlerts()}</div>
            <div className="lg:col-span-3">{renderHeatmap()}</div>
          </div>
          {/* Row 3: Observability DQS (50%) + SRE Metrics (50%) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch" style={fadeIn(200)}>
            {renderObsDqs()}
            {renderObsSre()}
          </div>
          {/* Row 4: Executions table full width */}
          {renderExecutions()}
          {/* Row 5: Observability Business (50%) + Forecast (50%) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch" style={fadeIn(280)}>
            {renderObsBusiness()}
            {renderObsForecast()}
          </div>
          {/* Row 6: Pipeline Health (50%) + Data Freshness (50%) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch" style={fadeIn(320)}>
            {renderHealth()}
            {renderDataFreshness()}
          </div>
        </div>
      )}

      {/* ── AI Diagnostics Drawer ── */}
      {selectedJob && (
        <AIDiagnosticsDrawer
          job={selectedJob as any}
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

      {/* Clone Pipeline to Environment Modal */}
      {showClonePipelineModal && pipelineToClone && createPortal(
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Copy size={16} className="text-purple-650" />
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 font-sans">Clone/Share Pipeline</h3>
              </div>
              <button onClick={() => setShowClonePipelineModal(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-505 dark:text-slate-450 leading-relaxed font-medium">
                Duplicate pipeline <span className="font-semibold text-slate-700 dark:text-slate-350">"{pipelineNameToClone}"</span> to another environment. If target connections with the same name do not exist, they will be cloned automatically.
              </p>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 font-sans">Target Environment</label>
                <select
                  value={selectedTargetEnvId || ''}
                  onChange={(e) => setSelectedTargetEnvId(Number(e.target.value))}
                  className="w-full text-xs bg-white dark:bg-slate-950 border border-slate-250 dark:border-slate-850 rounded px-2.5 py-2 text-slate-750 focus:outline-none"
                >
                  <option value="" disabled>-- Select Environment --</option>
                  {environments
                    .filter(env => env.id !== pipelineSourceEnvId)
                    .map(env => (
                      <option key={env.id} value={env.id}>{env.label}</option>
                    ))
                  }
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => setShowClonePipelineModal(false)}
                className="px-3 py-1.5 border border-slate-250 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClonePipeline}
                disabled={cloneLoading || !selectedTargetEnvId}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
              >
                {cloneLoading && <Loader2 size={12} className="animate-spin" />}
                {cloneLoading ? 'Cloning...' : 'Confirm Clone'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Run Comparison Modal */}
      {compareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { setCompareModalOpen(false); setCompareResult(null); }} />
          <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <GitCompare size={16} className="text-blue-500" />
                <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">Run Comparison</span>
                {compareResult && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Job #{Array.from(selectedJobIds)[0]} vs Job #{Array.from(selectedJobIds)[1]}
                  </span>
                )}
              </div>
              <button onClick={() => { setCompareModalOpen(false); setCompareResult(null); }} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors">
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-5">
              {compareLoading ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <Loader2 size={24} className="animate-spin text-blue-500" />
                  <span className="text-sm text-slate-500">Loading comparison…</span>
                </div>
              ) : compareResult ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800/40 rounded-xl p-3 text-center">
                      <div className="text-2xl font-black text-red-600 dark:text-red-400">{compareResult.new_anomalies ?? 0}</div>
                      <div className="text-[10px] font-semibold text-red-500 uppercase tracking-wider mt-0.5">New Anomalies</div>
                    </div>
                    <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl p-3 text-center">
                      <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{compareResult.fixed_anomalies ?? 0}</div>
                      <div className="text-[10px] font-semibold text-emerald-500 uppercase tracking-wider mt-0.5">Fixed</div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-center">
                      <div className="text-2xl font-black text-slate-600 dark:text-slate-300">{compareResult.unchanged ?? 0}</div>
                      <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mt-0.5">Unchanged</div>
                    </div>
                  </div>
                  {compareResult.diff && compareResult.diff.length > 0 && (
                    <div className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <th className="px-3 py-2.5">Metric</th>
                            <th className="px-3 py-2.5">Job A</th>
                            <th className="px-3 py-2.5">Job B</th>
                            <th className="px-3 py-2.5">Change</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800/60">
                          {compareResult.diff.map((row: any, i: number) => (
                            <tr key={i} className={`${row.new_anomaly ? 'bg-red-50/50 dark:bg-red-950/10' : row.fixed ? 'bg-emerald-50/50 dark:bg-emerald-950/10' : ''}`}>
                              <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400 text-[10px]">{row.metric}</td>
                              <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300 text-[10px]">{row.job_a ?? '—'}</td>
                              <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300 text-[10px]">{row.job_b ?? '—'}</td>
                              <td className="px-3 py-2">
                                {row.new_anomaly ? (
                                  <span className="text-[9px] font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded-full">New anomaly</span>
                                ) : row.fixed ? (
                                  <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">Fixed</span>
                                ) : row.changed ? (
                                  <span className="text-[9px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">Changed</span>
                                ) : (
                                  <span className="text-[9px] text-slate-300">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
