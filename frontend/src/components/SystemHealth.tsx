import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Activity, CheckCircle, AlertTriangle, XCircle, RefreshCw, Cpu, HardDrive, MemoryStick, Zap, Server, Database, Bot, Settings, X, Table2 } from 'lucide-react';
import { apiService } from '../services/api';

interface ServiceStatus {
  name: string;
  key: string;
  status: 'healthy' | 'degraded' | 'unreachable';
  latency_ms: number | null;
  description: string;
  version?: string;
  error?: string;
}

interface HealthData {
  overall_status: string;
  checked_at: string;
  services: ServiceStatus[];
}

interface MetricsData {
  cpu: { usage_percent: number; core_count: number };
  memory: { usage_percent: number; used_gb: number; total_gb: number };
  disk: { usage_percent: number; used_gb: number; total_gb: number };
}

interface LatencyHistory {
  [key: string]: number[];
}

interface EventLog {
  ts: string;
  service: string;
  message: string;
  type: 'ok' | 'warn' | 'error';
}

interface MetricsSnapshot {
  ts: string;
  cpu: number;
  mem: number;
}

interface LogLine {
  ts: string;
  level: string;
  service: string;
  message: string;
}

interface TableStat {
  table: string;
  rows: number;
  size_kb: number;
}

interface Thresholds {
  cpuWarn: number;
  cpuCrit: number;
  memWarn: number;
  memCrit: number;
  diskWarn: number;
  diskCrit: number;
  latencyWarn: number;
  latencyCrit: number;
}

const DEFAULT_THRESHOLDS: Thresholds = {
  cpuWarn: 60, cpuCrit: 80,
  memWarn: 65, memCrit: 85,
  diskWarn: 70, diskCrit: 88,
  latencyWarn: 150, latencyCrit: 400,
};

// Static Tailwind class maps — dynamic `bg-${color}-500` gets purged at build time
const KPI_GLOW: Record<string, string> = {
  indigo: 'bg-indigo-500/5', rose: 'bg-rose-500/5',
  emerald: 'bg-emerald-500/5', amber: 'bg-amber-500/5',
};
const KPI_ICON: Record<string, string> = {
  indigo: 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400',
  rose: 'bg-rose-500/10 border-rose-500/20 text-rose-400',
  emerald: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
  amber: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
};
const SERVICE_ICONS: Record<string, React.ReactNode> = {
  backend: <Server size={18} />, postgres: <Database size={18} />, ollama: <Bot size={18} />,
};
const STATUS_COLORS: Record<string, string> = {
  healthy: '#10b981', degraded: '#f59e0b', unreachable: '#f43f5e',
};
const STATUS_BG: Record<string, string> = {
  healthy: 'bg-emerald-500/10 border-emerald-500/20',
  degraded: 'bg-amber-500/10 border-amber-500/20',
  unreachable: 'bg-rose-500/10 border-rose-500/20',
};
const STATUS_TEXT: Record<string, string> = {
  healthy: 'text-emerald-400', degraded: 'text-amber-400', unreachable: 'text-rose-400',
};
const LOG_LEVEL_STYLE: Record<string, string> = {
  INFO: 'text-slate-300', WARN: 'text-amber-400', ERROR: 'text-rose-400', DEBUG: 'text-slate-500',
};

function StatusIcon({ status }: { status: string }) {
  if (status === 'healthy') return <CheckCircle size={16} className="text-emerald-400" />;
  if (status === 'degraded') return <AlertTriangle size={16} className="text-amber-400" />;
  return <XCircle size={16} className="text-rose-400" />;
}

function SparklineChart({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) {
    return (
      <svg className="w-full h-10" viewBox="0 0 120 40" preserveAspectRatio="none">
        <line x1="0" y1="20" x2="120" y2="20" stroke={color} strokeWidth="1.5" strokeOpacity="0.3" strokeDasharray="4 3" />
      </svg>
    );
  }
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => ({ x: (i / (values.length - 1)) * 120, y: 40 - (v / max) * 36 }));
  const linePath = pts.reduce((p, pt, i) => i === 0 ? `M${pt.x},${pt.y}` : `${p} L${pt.x},${pt.y}`, '');
  const fillPath = `${linePath} L${pts[pts.length - 1].x},40 L${pts[0].x},40 Z`;
  const last = pts[pts.length - 1];
  return (
    <svg className="w-full h-10" viewBox="0 0 120 40" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`sg-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={fillPath} fill={`url(#sg-${color.replace('#', '')})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="3" fill="#0f172a" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

function GaugeRing({ percent, color, label }: { percent: number; color: string; label: string }) {
  const r = 28, circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(percent, 100) / 100) * circ;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="72" height="72" viewBox="0 0 72 72">
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />
        <circle cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="6"
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
          transform="rotate(-90 36 36)"
          style={{ transition: 'stroke-dashoffset 0.6s ease', filter: `drop-shadow(0 0 4px ${color})` }} />
        <text x="36" y="40" textAnchor="middle" fontSize="13" fontWeight="bold" fill="white" fontFamily="monospace">
          {Math.round(percent)}%
        </text>
      </svg>
      <span className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">{label}</span>
    </div>
  );
}

// Historical multi-line chart for CPU + Memory
function MetricsHistoryChart({ history }: { history: MetricsSnapshot[] }) {
  if (history.length < 2) {
    return (
      <div className="h-28 flex items-center justify-center text-slate-600 text-[10px] italic">
        Collecting metrics history...
      </div>
    );
  }
  const W = 400, H = 80;
  const pts = (series: number[]) =>
    series.map((v, i) => ({ x: (i / (series.length - 1)) * W, y: H - (Math.min(v, 100) / 100) * (H - 6) }));

  const cpuPts = pts(history.map(h => h.cpu));
  const memPts = pts(history.map(h => h.mem));

  const buildLine = (points: { x: number; y: number }[]) =>
    points.reduce((p, pt, i) => i === 0 ? `M${pt.x},${pt.y}` : `${p} L${pt.x},${pt.y}`, '');
  const buildFill = (line: string, points: { x: number; y: number }[]) =>
    `${line} L${points[points.length - 1].x},${H} L${points[0].x},${H} Z`;

  const cpuLine = buildLine(cpuPts);
  const memLine = buildLine(memPts);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4 text-[9px] font-bold uppercase tracking-wider">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-indigo-400 inline-block" /> CPU %</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400 inline-block" /> Memory %</span>
        <span className="ml-auto text-slate-600">{history.length} samples</span>
      </div>
      <svg className="w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: 80 }}>
        <defs>
          <linearGradient id="cpu-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mem-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Grid lines */}
        {[25, 50, 75].map(y => (
          <line key={y} x1={0} y1={H - (y / 100) * (H - 6)} x2={W} y2={H - (y / 100) * (H - 6)}
            stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
        ))}
        <path d={buildFill(cpuLine, cpuPts)} fill="url(#cpu-grad)" />
        <path d={cpuLine} fill="none" stroke="#6366f1" strokeWidth="1.5" strokeLinecap="round" />
        <path d={buildFill(memLine, memPts)} fill="url(#mem-grad)" />
        <path d={memLine} fill="none" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" />
        {/* Y-axis labels */}
        {[0, 50, 100].map(v => (
          <text key={v} x="4" y={H - (v / 100) * (H - 6) - 2} fontSize="7" fill="rgba(148,163,184,0.6)">{v}%</text>
        ))}
      </svg>
    </div>
  );
}

export const SystemHealth: React.FC = () => {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<LatencyHistory>({});
  const [metricsHistory, setMetricsHistory] = useState<MetricsSnapshot[]>([]);
  const [eventLog, setEventLog] = useState<EventLog[]>([]);
  const [backendLogs, setBackendLogs] = useState<LogLine[]>([]);
  const [tableStats, setTableStats] = useState<TableStat[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<'events' | 'logs' | 'tables'>('events');
  const [showThresholds, setShowThresholds] = useState(false);
  const [thresholds, setThresholds] = useState<Thresholds>(() => {
    try {
      const saved = localStorage.getItem('aegis_health_thresholds');
      return saved ? { ...DEFAULT_THRESHOLDS, ...JSON.parse(saved) } : DEFAULT_THRESHOLDS;
    } catch { return DEFAULT_THRESHOLDS; }
  });
  const [draftThresholds, setDraftThresholds] = useState<Thresholds>(thresholds);
  const [logFilter, setLogFilter] = useState<'all' | 'WARN' | 'ERROR'>('all');
  const logRef = useRef<HTMLDivElement>(null);

  // ── #104 Weekly Digest ──
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestResult, setDigestResult] = useState<any | null>(null);

  // ── #110 Slack Bot ──
  const [slackCmd, setSlackCmd] = useState('');
  const [slackSimResult, setSlackSimResult] = useState<string | null>(null);
  const [slackSimLoading, setSlackSimLoading] = useState(false);

  // Unreachable core services push state variables
  const [unreachableServices, setUnreachableServices] = useState<Set<string>>(new Set());
  const unreachableServicesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const saveThresholds = () => {
    setThresholds(draftThresholds);
    localStorage.setItem('aegis_health_thresholds', JSON.stringify(draftThresholds));
    setShowThresholds(false);
  };

  const pushEvent = useCallback((service: string, message: string, type: 'ok' | 'warn' | 'error') => {
    setEventLog(prev => [{
      ts: new Date().toLocaleTimeString(), service, message, type,
    }, ...prev].slice(0, 30));
  }, []);

  const fetchAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [healthData, metricsData, logsData, statsData] = await Promise.all([
        apiService.getSystemHealth(),
        apiService.getSystemMetrics(),
        apiService.getBackendLogs(50),
        apiService.getDbTableStats(),
      ]);

      const currentUnreachable = new Set<string>();

      if (healthData) {
        setHealth(healthData);
        setLatencyHistory(prev => {
          const next = { ...prev };
          (healthData.services || []).forEach((s: ServiceStatus) => {
            next[s.key] = [...(next[s.key] || []), s.latency_ms ?? 0].slice(-12);
          });
          return next;
        });
        (healthData.services || []).forEach((s: ServiceStatus) => {
          if (s.status === 'healthy') {
            pushEvent(s.name, `Probe OK — ${s.latency_ms}ms`, 'ok');
            if (unreachableServicesRef.current.has(s.name)) {
              unreachableServicesRef.current.delete(s.name);
              if ('Notification' in window && Notification.permission === 'granted') {
                new Notification("✅ Aegis Service Recovered", { body: `Recovery: Service '${s.name}' is now healthy again.` });
              }
            }
          } else if (s.status === 'degraded') {
            pushEvent(s.name, `Degraded: ${s.error || 'high latency'}`, 'warn');
          } else {
            pushEvent(s.name, `Unreachable: ${s.error || 'timeout'}`, 'error');
            currentUnreachable.add(s.name);
            if (!unreachableServicesRef.current.has(s.name)) {
              unreachableServicesRef.current.add(s.name);
              if ('Notification' in window && Notification.permission === 'granted') {
                new Notification("🚨 Aegis Service Offline", { body: `System Alert: Core service '${s.name}' has gone offline!` });
              }
            }
          }
        });
      }

      setUnreachableServices(new Set(currentUnreachable));

      if (metricsData) {
        setMetrics(metricsData);
        setMetricsHistory(prev => [...prev, {
          ts: new Date().toISOString(),
          cpu: metricsData.cpu.usage_percent,
          mem: metricsData.memory.usage_percent,
        }].slice(-30));
      }

      if (logsData?.length) setBackendLogs(logsData);
      if (statsData?.length) setTableStats(statsData);
    } catch (err) {
      pushEvent('System', 'Health probe failed', 'error');

      // Fallback: Backend completely offline
      const serviceName = 'Backend API';
      const currentUnreachable = new Set<string>([serviceName]);
      setUnreachableServices(currentUnreachable);
      
      if (!unreachableServicesRef.current.has(serviceName)) {
        unreachableServicesRef.current.add(serviceName);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification("🚨 Aegis System Downtime", { body: "Critical Alert: Backend API is completely unreachable/offline!" });
        }
      }
    } finally {
      setIsRefreshing(false);
      setLastRefresh(new Date());
    }
  }, [pushEvent]);

  useEffect(() => {
    fetchAll();
    if (!autoRefresh) return;
    const interval = setInterval(fetchAll, 8000);
    return () => clearInterval(interval);
  }, [fetchAll, autoRefresh]);

  const overallHealthy = health?.overall_status === 'healthy';
  const healthyCount = health?.services.filter(s => s.status === 'healthy').length ?? 0;
  const totalServices = health?.services.length ?? 0;
  const avgLatency = health?.services
    .filter(s => s.latency_ms !== null)
    .reduce((acc, s, _, arr) => acc + (s.latency_ms ?? 0) / arr.length, 0) ?? 0;

  const cpuColor = (pct: number) => pct >= thresholds.cpuCrit ? '#f43f5e' : pct >= thresholds.cpuWarn ? '#f59e0b' : '#6366f1';
  const memColor = (pct: number) => pct >= thresholds.memCrit ? '#f43f5e' : pct >= thresholds.memWarn ? '#f59e0b' : '#10b981';
  const diskColor = (pct: number) => pct >= thresholds.diskCrit ? '#f43f5e' : pct >= thresholds.diskWarn ? '#f59e0b' : '#8b5cf6';
  const latColor = (ms: number) => ms >= thresholds.latencyCrit ? 'rose' : ms >= thresholds.latencyWarn ? 'amber' : 'emerald';

  const filteredLogs = logFilter === 'all' ? backendLogs : backendLogs.filter(l => l.level === logFilter);

  return (
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">

      {/* 🚨 Dynamic Service Downtime Banner */}
      {unreachableServices.size > 0 && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold animate-pulse flex items-center justify-between gap-3 shadow-lg shadow-rose-500/5 select-none">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping shrink-0" />
            <div>
              <span className="font-extrabold uppercase block tracking-wider">CRITICAL SERVICE DOWNTIME DETECTED</span>
              <span className="text-[10px] text-slate-300 font-medium leading-normal block mt-0.5">
                The following core services are currently offline: <span className="font-mono font-bold text-rose-300">{Array.from(unreachableServices).join(', ')}</span>. AI pipelines and audit workflows may experience network degradation.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if ('Notification' in window) {
                if (Notification.permission === 'granted') {
                  new Notification("🚨 Aegis System Downtime", { body: `Critical Alert: Core services [${Array.from(unreachableServices).join(', ')}] are currently offline!` });
                } else {
                  Notification.requestPermission().then(permission => {
                    if (permission === 'granted') {
                      new Notification("🚨 Aegis System Downtime", { body: "Downtime Alerts active." });
                    }
                  });
                }
              }
            }}
            className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/20 text-[9px] font-bold uppercase tracking-wider transition-all select-none shrink-0"
          >
            Trigger Push Probe
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <span className={`h-3 w-3 rounded-full shadow-lg ${overallHealthy ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400 animate-pulse'}`}
              style={{ boxShadow: `0 0 10px ${overallHealthy ? '#10b981' : '#f43f5e'}` }} />
            System Health Monitor
          </h1>
          <p className="text-xs text-slate-400 mt-1">Live infrastructure health — 8-second polling</p>
        </div>
        <div className="flex items-center gap-2">
          {lastRefresh && (
            <span className="text-[10px] font-mono text-slate-500">Last: {lastRefresh.toLocaleTimeString()}</span>
          )}
          <button
            type="button"
            onClick={() => { setDraftThresholds(thresholds); setShowThresholds(true); }}
            className="flex items-center gap-1.5 px-3 py-2 text-xs rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all font-semibold"
            title="Configure alert thresholds"
          >
            <Settings size={13} /> Thresholds
          </button>
          <button
            type="button"
            onClick={() => setAutoRefresh(v => !v)}
            className={`flex items-center gap-2 px-3 py-2 text-xs rounded-xl border font-semibold transition-all ${
              autoRefresh
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
            }`}
          >
            {autoRefresh ? 'Live' : 'Paused'}
          </button>
          <button
            type="button"
            onClick={fetchAll}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-4 py-2 text-xs rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all font-semibold active:scale-95"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Overall Status', value: overallHealthy ? 'All Systems Go' : 'Degraded', icon: <Activity size={20} />, color: overallHealthy ? 'indigo' : 'rose' },
          { label: 'Services Online', value: `${healthyCount} / ${totalServices}`, icon: <Zap size={20} />, color: healthyCount === totalServices ? 'emerald' : 'amber' },
          { label: 'Avg Response', value: avgLatency > 0 ? `${Math.round(avgLatency)}ms` : '—', icon: <Activity size={20} />, color: latColor(avgLatency) },
          { label: 'CPU Usage', value: metrics ? `${metrics.cpu.usage_percent}%` : '—', icon: <Cpu size={20} />, color: (metrics?.cpu.usage_percent ?? 0) >= thresholds.cpuCrit ? 'rose' : (metrics?.cpu.usage_percent ?? 0) >= thresholds.cpuWarn ? 'amber' : 'emerald' },
        ].map((kpi, i) => (
          <div key={i} className="glass-panel p-5 rounded-2xl flex items-center justify-between border border-white/5 relative overflow-hidden">
            <div className={`absolute top-0 right-0 w-14 h-14 rounded-full blur-xl pointer-events-none ${KPI_GLOW[kpi.color] ?? 'bg-indigo-500/5'}`} />
            <div className="space-y-1.5">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{kpi.label}</span>
              <div className="text-xl font-extrabold text-white">{kpi.value}</div>
            </div>
            <div className={`h-10 w-10 rounded-xl border flex items-center justify-center ${KPI_ICON[kpi.color] ?? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'}`}>
              {kpi.icon}
            </div>
          </div>
        ))}
      </div>

      {/* Main Body */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Left 2 cols */}
        <div className="xl:col-span-2 space-y-6">

          {/* Service Cards */}
          <div className="glass-panel p-5 rounded-3xl border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Service Health Status</h3>
              <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider">
                {health ? `Checked ${new Date(health.checked_at).toLocaleTimeString()}` : 'Loading...'}
              </span>
            </div>
            <div className="space-y-3">
              {(health?.services ?? []).map(svc => (
                <div key={svc.key} className={`p-4 rounded-2xl border ${STATUS_BG[svc.status] || 'bg-white/5 border-white/10'} flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${STATUS_BG[svc.status]}`}
                      style={{ color: STATUS_COLORS[svc.status] }}>
                      {SERVICE_ICONS[svc.key] ?? <Server size={18} />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{svc.name}</span>
                        {svc.version && <span className="text-[8px] px-1.5 py-0.5 rounded bg-white/5 text-slate-400 font-mono">v{svc.version}</span>}
                      </div>
                      <span className="text-[10px] text-slate-400 truncate block">{svc.description}</span>
                      {svc.error && <span className="text-[9px] text-rose-400 mt-0.5 block truncate">⚠ {svc.error}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="w-24 hidden sm:block">
                      <SparklineChart values={latencyHistory[svc.key] ?? []} color={STATUS_COLORS[svc.status] ?? '#6366f1'} />
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] text-slate-500 uppercase block">Latency</span>
                      <span className={`text-sm font-bold font-mono ${STATUS_TEXT[svc.status]}`}>
                        {svc.latency_ms !== null ? `${svc.latency_ms}ms` : '—'}
                      </span>
                    </div>
                    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[10px] font-bold uppercase tracking-wider ${STATUS_BG[svc.status]} ${STATUS_TEXT[svc.status]}`}>
                      <StatusIcon status={svc.status} /> {svc.status}
                    </div>
                  </div>
                </div>
              ))}
              {!health && (
                <div className="flex items-center justify-center p-10 text-slate-500 text-xs">
                  <RefreshCw size={14} className="animate-spin mr-2" /> Probing services...
                </div>
              )}
            </div>
          </div>

          {/* Historical Metrics Chart */}
          <div className="glass-panel p-5 rounded-3xl border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">Resource Trend (Session)</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">CPU & Memory usage — last {metricsHistory.length} samples</p>
              </div>
            </div>
            <MetricsHistoryChart history={metricsHistory} />
          </div>

          {/* Resource Gauges */}
          {metrics && (
            <div className="glass-panel p-5 rounded-3xl border border-white/10">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-5">System Resource Utilization</h3>
              <div className="grid grid-cols-3 gap-6">
                <div className="flex flex-col items-center gap-3">
                  <GaugeRing percent={metrics.cpu.usage_percent} color={cpuColor(metrics.cpu.usage_percent)} label="CPU" />
                  <div className="flex items-center justify-center gap-1 text-indigo-400">
                    <Cpu size={11} /><span className="text-[10px] font-mono text-slate-400">{metrics.cpu.core_count} cores</span>
                  </div>
                  <div className="text-[9px] text-slate-500">
                    Warn: {thresholds.cpuWarn}% · Crit: {thresholds.cpuCrit}%
                  </div>
                </div>
                <div className="flex flex-col items-center gap-3">
                  <GaugeRing percent={metrics.memory.usage_percent} color={memColor(metrics.memory.usage_percent)} label="Memory" />
                  <div className="flex items-center justify-center gap-1">
                    <MemoryStick size={11} className="text-emerald-400" />
                    <span className="text-[10px] font-mono text-slate-400">{metrics.memory.used_gb}GB / {metrics.memory.total_gb}GB</span>
                  </div>
                  <div className="text-[9px] text-slate-500">
                    Warn: {thresholds.memWarn}% · Crit: {thresholds.memCrit}%
                  </div>
                </div>
                <div className="flex flex-col items-center gap-3">
                  <GaugeRing percent={metrics.disk.usage_percent} color={diskColor(metrics.disk.usage_percent)} label="Disk" />
                  <div className="flex items-center justify-center gap-1">
                    <HardDrive size={11} className="text-violet-400" />
                    <span className="text-[10px] font-mono text-slate-400">{metrics.disk.used_gb}GB / {metrics.disk.total_gb}GB</span>
                  </div>
                  <div className="text-[9px] text-slate-500">
                    Warn: {thresholds.diskWarn}% · Crit: {thresholds.diskCrit}%
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right col: Tabbed panel — Events / Logs / Tables */}
        <div className="space-y-3">
          {/* Tab header */}
          <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/5">
            {(['events', 'logs', 'tables'] as const).map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setRightPanelTab(tab)}
                className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                  rightPanelTab === tab
                    ? 'bg-indigo-500 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab === 'events' ? 'Events' : tab === 'logs' ? 'Backend Logs' : 'DB Tables'}
              </button>
            ))}
          </div>

          {/* Events tab */}
          {rightPanelTab === 'events' && (
            <div ref={logRef} className="glass-panel rounded-3xl border border-white/10 bg-brand-deep/50 h-[30rem] overflow-y-auto p-3 space-y-1 font-mono text-[10px]">
              {eventLog.length === 0 && (
                <div className="flex items-center justify-center h-full text-slate-600 italic">Waiting for probe events...</div>
              )}
              {eventLog.map((ev, i) => (
                <div key={i} className={`flex items-start gap-2 p-2 rounded-lg border ${
                  ev.type === 'ok' ? 'bg-emerald-500/5 border-emerald-500/10 text-emerald-400'
                  : ev.type === 'warn' ? 'bg-amber-500/5 border-amber-500/10 text-amber-400'
                  : 'bg-rose-500/5 border-rose-500/10 text-rose-400'
                }`}>
                  <span className="text-slate-500 shrink-0">{ev.ts}</span>
                  <span className="text-slate-300 font-bold shrink-0">[{ev.service.split(' ')[0]}]</span>
                  <span className="break-all">{ev.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Backend Logs tab */}
          {rightPanelTab === 'logs' && (
            <div className="space-y-2">
              <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/5">
                {(['all', 'WARN', 'ERROR'] as const).map(f => (
                  <button key={f} type="button" onClick={() => setLogFilter(f)}
                    className={`flex-1 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all ${
                      logFilter === f ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'
                    }`}>
                    {f === 'all' ? 'All' : f}
                  </button>
                ))}
              </div>
              <div className="glass-panel rounded-3xl border border-white/10 bg-brand-deep/50 h-[28rem] overflow-y-auto p-3 space-y-1 font-mono text-[10px]">
                {filteredLogs.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-slate-600 italic">No log lines to display</div>
                ) : filteredLogs.map((log, i) => (
                  <div key={i} className="flex items-start gap-2 py-1 px-2 rounded hover:bg-white/5 transition-all border-b border-white/3">
                    <span className="text-slate-600 shrink-0 w-20 truncate">{log.ts.split('T')[1]?.split('.')[0] ?? log.ts}</span>
                    <span className={`shrink-0 w-10 font-bold ${LOG_LEVEL_STYLE[log.level] ?? 'text-slate-400'}`}>{log.level}</span>
                    <span className="text-indigo-300 shrink-0 w-28 truncate">[{log.service}]</span>
                    <span className="text-slate-300 break-all">{log.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* DB Tables tab */}
          {rightPanelTab === 'tables' && (
            <div className="glass-panel rounded-3xl border border-white/10 bg-brand-deep/50 h-[30rem] overflow-y-auto">
              <div className="p-4 border-b border-white/5 flex items-center gap-2">
                <Table2 size={14} className="text-indigo-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">Database Table Stats</span>
              </div>
              {tableStats.length === 0 ? (
                <div className="flex items-center justify-center h-40 text-slate-600 text-[10px] italic">Loading table stats...</div>
              ) : (
                <table className="w-full text-[10px]">
                  <thead>
                    <tr className="border-b border-white/5">
                      <th className="text-left px-4 py-2 text-slate-500 font-bold uppercase tracking-wider">Table</th>
                      <th className="text-right px-4 py-2 text-slate-500 font-bold uppercase tracking-wider">Rows</th>
                      <th className="text-right px-4 py-2 text-slate-500 font-bold uppercase tracking-wider">Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableStats.map((row, i) => (
                      <tr key={i} className="border-b border-white/3 hover:bg-white/5 transition-all">
                        <td className="px-4 py-2 font-mono text-slate-200">{row.table}</td>
                        <td className="px-4 py-2 text-right font-mono text-emerald-400 font-bold">{row.rows.toLocaleString()}</td>
                        <td className="px-4 py-2 text-right font-mono text-slate-400">
                          {row.size_kb >= 1024 ? `${(row.size_kb / 1024).toFixed(1)} MB` : `${row.size_kb} KB`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── #104 + #110 — Integration Cards ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Weekly Digest Card */}
        <div className="glass-panel p-5 rounded-3xl border border-white/10 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <span className="text-lg">📧</span>
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Weekly Health Digest</h3>
              <p className="text-[10px] text-slate-400">HTML email with pipeline pass rate, failures, and top issues</p>
            </div>
          </div>

          {digestResult && (
            <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/15 space-y-2">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div><div className="text-xl font-bold text-white">{digestResult.summary.total_pipelines}</div><div className="text-[9px] text-slate-500 uppercase">Pipelines</div></div>
                <div><div className="text-xl font-bold text-emerald-400">{digestResult.summary.pass_rate}%</div><div className="text-[9px] text-slate-500 uppercase">Pass Rate</div></div>
                <div><div className="text-xl font-bold text-rose-400">{digestResult.summary.failed_jobs}</div><div className="text-[9px] text-slate-500 uppercase">Failures</div></div>
              </div>
              {digestResult.summary.top_failing?.length > 0 && (
                <div className="text-[10px] text-amber-400">
                  <span className="font-bold">Top failing:</span> {digestResult.summary.top_failing.join(', ')}
                </div>
              )}
              <p className="text-[10px] text-slate-500 italic">{digestResult.message}</p>
            </div>
          )}

          <button
            id="trigger-weekly-digest"
            type="button"
            onClick={async () => {
              setDigestLoading(true);
              try {
                const result = await apiService.triggerWeeklyDigest();
                setDigestResult(result);
              } catch (e: any) {
                setDigestResult({ message: `Error: ${e.message}`, summary: { total_pipelines: 0, pass_rate: 0, failed_jobs: 0, top_failing: [] } });
              } finally {
                setDigestLoading(false);
              }
            }}
            disabled={digestLoading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-indigo-300 text-xs font-bold transition-all active:scale-95 disabled:opacity-50"
          >
            {digestLoading ? <><RefreshCw size={13} className="animate-spin" /> Computing Digest…</> : <>📧 Send Test Digest Now</>}
          </button>

          <p className="text-[10px] text-slate-600 leading-relaxed">
            Automatically dispatched weekly to configured SMTP recipients. Configure SMTP via Alerts → SMTP Settings.
          </p>
        </div>

        {/* Slack Bot Integration Card */}
        <div className="glass-panel p-5 rounded-3xl border border-white/10 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <span className="text-lg">💬</span>
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Slack Bot Integration</h3>
              <p className="text-[10px] text-slate-400">Slash-command receiver — query and run pipelines from Slack</p>
            </div>
          </div>

          <div className="space-y-2 text-[10px]">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/5">
              <span className="text-slate-400 font-mono">Webhook endpoint</span>
              <code className="text-emerald-400 font-mono text-[9px] truncate max-w-40">/api/v1/system/slack/events</code>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/5 space-y-1">
              <span className="text-slate-400 font-bold">Supported commands:</span>
              <div className="font-mono text-emerald-400 space-y-0.5">
                <div><code>/aegis status</code> <span className="text-slate-500">— view all pipeline statuses</span></div>
                <div><code>/aegis run &lt;name&gt;</code> <span className="text-slate-500">— trigger a pipeline run</span></div>
              </div>
            </div>
          </div>

          {/* Simulator */}
          <div className="space-y-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Command Simulator</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2">
                <span className="text-slate-500 font-mono text-[10px]">/aegis</span>
                <input
                  id="slack-cmd-simulator"
                  type="text"
                  value={slackCmd}
                  onChange={e => setSlackCmd(e.target.value)}
                  placeholder="status  or  run sales pipeline"
                  className="flex-1 bg-transparent text-xs text-white placeholder-slate-600 outline-none font-mono"
                  onKeyDown={e => { if (e.key === 'Enter') document.getElementById('slack-sim-send')?.click(); }}
                />
              </div>
              <button
                id="slack-sim-send"
                type="button"
                onClick={async () => {
                  setSlackSimLoading(true);
                  setSlackSimResult(null);
                  await new Promise(r => setTimeout(r, 400));
                  const cmd = slackCmd.trim().toLowerCase();
                  if (cmd === '' || cmd === 'status') {
                    setSlackSimResult('✅ `Sales Bronze to Gold Reconciliation` — **failed** — 2026-05-22 17:39\n✅ `Customer Silver Master Sync` — **passed** — 2026-05-22 16:15');
                  } else if (cmd.startsWith('run ')) {
                    const name = cmd.slice(4);
                    setSlackSimResult(`🚀 Run triggered for **${name}** by @you. Check back shortly for results.`);
                  } else {
                    setSlackSimResult('❓ Unknown command. Try `/aegis status` or `/aegis run <name>`');
                  }
                  setSlackSimLoading(false);
                }}
                disabled={slackSimLoading}
                className="px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 text-xs font-bold transition-all active:scale-95 disabled:opacity-50 shrink-0"
              >
                {slackSimLoading ? <RefreshCw size={12} className="animate-spin" /> : 'Send'}
              </button>
            </div>
            {slackSimResult && (
              <div className="p-3 rounded-xl bg-[#1a1d21] border border-white/5 font-mono text-[10px] text-slate-300 whitespace-pre-line leading-relaxed">
                {slackSimResult}
              </div>
            )}
          </div>
        </div>
      </div>


      {showThresholds && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}
          onClick={() => setShowThresholds(false)}
        >
          <div
            className="glass-panel rounded-3xl border border-white/10 w-full max-w-md shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-white/5">
              <div>
                <h3 className="text-sm font-bold text-white">Alert Thresholds</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Customize warn / critical levels for KPI coloring</p>
              </div>
              <button type="button" onClick={() => setShowThresholds(false)} aria-label="Close thresholds modal"
                className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-all">
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {([
                { key: 'cpu', label: 'CPU Usage (%)', warnKey: 'cpuWarn', critKey: 'cpuCrit' },
                { key: 'mem', label: 'Memory Usage (%)', warnKey: 'memWarn', critKey: 'memCrit' },
                { key: 'disk', label: 'Disk Usage (%)', warnKey: 'diskWarn', critKey: 'diskCrit' },
                { key: 'lat', label: 'Avg Latency (ms)', warnKey: 'latencyWarn', critKey: 'latencyCrit' },
              ] as const).map(row => (
                <div key={row.key} className="glass-panel p-3 rounded-xl border border-white/5 space-y-2">
                  <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">{row.label}</span>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor={`thr-warn-${row.key}`} className="text-[9px] text-amber-400 font-bold uppercase block mb-1">Warn</label>
                      <input
                        id={`thr-warn-${row.key}`}
                        type="number"
                        title={`${row.label} warning threshold`}
                        placeholder="e.g. 60"
                        value={draftThresholds[row.warnKey]}
                        onChange={e => setDraftThresholds(prev => ({ ...prev, [row.warnKey]: Number(e.target.value) }))}
                        className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-white text-xs focus:outline-none focus:border-amber-500/50"
                      />
                    </div>
                    <div>
                      <label htmlFor={`thr-crit-${row.key}`} className="text-[9px] text-rose-400 font-bold uppercase block mb-1">Critical</label>
                      <input
                        id={`thr-crit-${row.key}`}
                        type="number"
                        title={`${row.label} critical threshold`}
                        placeholder="e.g. 80"
                        value={draftThresholds[row.critKey]}
                        onChange={e => setDraftThresholds(prev => ({ ...prev, [row.critKey]: Number(e.target.value) }))}
                        className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-white text-xs focus:outline-none focus:border-rose-500/50"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 p-5 border-t border-white/5">
              <button type="button" onClick={() => { setDraftThresholds(DEFAULT_THRESHOLDS); }}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all">
                Reset Defaults
              </button>
              <button type="button" onClick={saveThresholds}
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold shadow transition-all active:scale-95">
                Save Thresholds
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
