import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, CheckCircle, AlertTriangle, XCircle, RefreshCw,
  Cpu, HardDrive, MemoryStick, Zap, Server, Database, Bot,
  Settings, X, Table2, Workflow, ExternalLink, Clock, CalendarClock,
  Download, Mail, Wrench, Copy, ScrollText,
} from 'lucide-react';
import { apiService, platformService } from '../services/api';
import { toast } from '../utils/toast';

// ─── Interfaces ─────────────────────────────────────────────────────────────

interface ServiceStatus {
  name: string;
  key: string;
  status: 'healthy' | 'degraded' | 'unreachable';
  latency_ms: number | null;
  description: string;
  version?: string;
  error?: string;
  metadata?: Record<string, string | null>;
}

interface HealthData {
  overall_status: string;
  checked_at: string;
  services: ServiceStatus[];
  scheduler_engine?: 'airflow' | 'apscheduler';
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

interface AiUsageBucket { calls: number; tokens: number; cost: number; }
interface AiUsageDay    { date: string; calls: number; tokens: number; cost: number; }
interface AiUsageBreakdown { provider?: string; call_type?: string; calls: number; tokens: number; cost: number; }
interface AiUsageData {
  all_time:    AiUsageBucket;
  today:       AiUsageBucket;
  this_month:  AiUsageBucket;
  daily_series: AiUsageDay[];
  by_provider:  AiUsageBreakdown[];
  by_call_type: AiUsageBreakdown[];
}

interface DiagnosticsData {
  generated_at: string;
  db_size_bytes: number;
  disk: { total_bytes: number; used_bytes: number; free_bytes: number } | null;
  job_queue: { pending: number; running: number; total: number };
  table_counts: { pipelines: number; connections: number; users: number; incidents: number; audit_entries: number };
}

interface AuditLogEntry {
  id: number | string;
  entity_type: string;
  entity_id: string | number | null;
  action: string;
  actor_email: string | null;
  changes: unknown;
  created_at: string;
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

// ─── Constants ───────────────────────────────────────────────────────────────

const DEFAULT_THRESHOLDS: Thresholds = {
  cpuWarn: 60, cpuCrit: 80,
  memWarn: 65, memCrit: 85,
  diskWarn: 70, diskCrit: 88,
  latencyWarn: 150, latencyCrit: 400,
};

const SERVICE_ICONS: Record<string, React.ReactNode> = {
  backend:     <Server       size={16} />,
  postgres:    <Database     size={16} />,
  ollama:      <Bot          size={16} />,
  airflow:     <Workflow     size={16} />,
  apscheduler: <CalendarClock size={16} />,
};

// Format a raw byte count into a human-readable string (KB / MB / GB / TB)
function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

// Compact single-line stringification of an audit "changes" payload
function compactChanges(changes: unknown, maxLen = 80): string {
  if (changes == null) return '—';
  let s: string;
  try {
    s = typeof changes === 'string' ? changes : JSON.stringify(changes);
  } catch {
    s = String(changes);
  }
  if (!s) return '—';
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

// Hex colours used in SVG elements (must be literals, not Tailwind dynamic)
const STATUS_HEX: Record<string, string> = {
  healthy: '#16a34a',
  degraded: '#d97706',
  unreachable: '#dc2626',
};

// ─── Sub-components ──────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    healthy:     { bg: 'bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800',  text: 'text-green-700 dark:text-green-400',  icon: <CheckCircle size={12} /> },
    degraded:    { bg: 'bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800',  text: 'text-amber-700 dark:text-amber-400',  icon: <AlertTriangle size={12} /> },
    unreachable: { bg: 'bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800',          text: 'text-red-700 dark:text-red-400',      icon: <XCircle size={12} /> },
  };
  const s = map[status] ?? map.unreachable;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wide ${s.bg} ${s.text}`}>
      {s.icon} {status}
    </span>
  );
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
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={fillPath} fill={`url(#sg-${color.replace('#', '')})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="3" fill="white" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

function ProgressBar({ percent, colorClass }: { percent: number; colorClass: string }) {
  return (
    <div className="bg-slate-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-700 ${colorClass}`}
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </div>
  );
}

function MetricsHistoryChart({ history }: { history: MetricsSnapshot[] }) {
  if (history.length < 2) {
    return (
      <div className="h-24 flex items-center justify-center text-slate-400 text-xs italic">
        Collecting metrics history…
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
      <div className="flex items-center gap-4 text-[10px] font-semibold text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500 inline-block" /> CPU %
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-green-500 inline-block" /> Memory %
        </span>
        <span className="ml-auto text-slate-400">{history.length} samples</span>
      </div>
      <svg className="w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: 80 }}>
        <defs>
          <linearGradient id="lth-cpu-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lth-mem-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map(y => (
          <line key={y} x1={0} y1={H - (y / 100) * (H - 6)} x2={W} y2={H - (y / 100) * (H - 6)}
            stroke="#e2e8f0" strokeWidth="1" />
        ))}
        <path d={buildFill(cpuLine, cpuPts)} fill="url(#lth-cpu-grad)" />
        <path d={cpuLine} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" />
        <path d={buildFill(memLine, memPts)} fill="url(#lth-mem-grad)" />
        <path d={memLine} fill="none" stroke="#22c55e" strokeWidth="1.5" strokeLinecap="round" />
        {[0, 50, 100].map(v => (
          <text key={v} x="4" y={H - (v / 100) * (H - 6) - 2} fontSize="7" fill="#94a3b8">{v}%</text>
        ))}
      </svg>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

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
  const [rightPanelTab, setRightPanelTab] = useState<'events' | 'logs' | 'tables' | 'digest' | 'slack' | 'ai_usage' | 'admin'>('events');
  const [aiUsage, setAiUsage] = useState<AiUsageData | null>(null);
  const [showThresholds, setShowThresholds] = useState(false);
  const [thresholds, setThresholds] = useState<Thresholds>(() => {
    try {
      const saved = localStorage.getItem('dequa_health_thresholds');
      return saved ? { ...DEFAULT_THRESHOLDS, ...JSON.parse(saved) } : DEFAULT_THRESHOLDS;
    } catch { return DEFAULT_THRESHOLDS; }
  });
  const [draftThresholds, setDraftThresholds] = useState<Thresholds>(thresholds);
  const [logFilter, setLogFilter] = useState<'all' | 'WARN' | 'ERROR'>('all');
  const [refreshInterval, setRefreshInterval] = useState(8000);
  const logRef = useRef<HTMLDivElement>(null);

  // #104 Weekly Digest
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestResult, setDigestResult] = useState<any | null>(null);

  // #110 Slack Bot
  const [slackCmd, setSlackCmd] = useState('');
  const [slackSimResult, setSlackSimResult] = useState<string | null>(null);
  const [slackSimLoading, setSlackSimLoading] = useState(false);

  // Admin Diagnostics tab
  const [diagnostics, setDiagnostics] = useState<DiagnosticsData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const [smtpEmail, setSmtpEmail] = useState('');
  const [smtpSending, setSmtpSending] = useState(false);
  const adminFetchedRef = useRef(false);

  // Unreachable core services push state
  const [unreachableServices, setUnreachableServices] = useState<Set<string>>(new Set());
  const unreachableServicesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  // Load diagnostics + audit log the first time the admin tab opens
  useEffect(() => {
    if (rightPanelTab !== 'admin' || adminFetchedRef.current) return;
    adminFetchedRef.current = true;
    setAdminLoading(true);
    setAdminError(null);
    Promise.allSettled([platformService.getDiagnostics(), platformService.getAuditLogs(50)])
      .then(([diagRes, auditRes]) => {
        if (diagRes.status === 'fulfilled') setDiagnostics(diagRes.value);
        else setAdminError(diagRes.reason?.message || 'Failed to load diagnostics (admin only)');
        if (auditRes.status === 'fulfilled') setAuditLogs(auditRes.value);
      })
      .finally(() => setAdminLoading(false));
  }, [rightPanelTab]);

  const saveThresholds = () => {
    setThresholds(draftThresholds);
    localStorage.setItem('dequa_health_thresholds', JSON.stringify(draftThresholds));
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
                new Notification('Dequa Service Recovered', { body: `Recovery: Service '${s.name}' is now healthy again.` });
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
                new Notification('Dequa Service Offline', { body: `System Alert: Core service '${s.name}' has gone offline!` });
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
      try {
        const usageData = await apiService.getAiUsage();
        if (usageData) setAiUsage(usageData);
      } catch { /* non-critical */ }
    } catch (err) {
      pushEvent('System', 'Health probe failed', 'error');

      const serviceName = 'Backend API';
      const currentUnreachable = new Set<string>([serviceName]);
      setUnreachableServices(currentUnreachable);

      if (!unreachableServicesRef.current.has(serviceName)) {
        unreachableServicesRef.current.add(serviceName);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Dequa System Downtime', { body: 'Critical Alert: Backend API is completely unreachable/offline!' });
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
    // Skip refreshes while the browser tab is hidden; catch up on return
    const interval = setInterval(() => {
      if (!document.hidden) fetchAll();
    }, refreshInterval);
    const handleVisibility = () => {
      if (!document.hidden) fetchAll();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchAll, autoRefresh, refreshInterval]);

  // ── Derived values ────────────────────────────────────────────────────────
  const overallHealthy = health?.overall_status === 'healthy';
  const healthyCount = health?.services.filter(s => s.status === 'healthy').length ?? 0;
  const totalServices = health?.services.length ?? 0;
  const avgLatency = health?.services
    .filter(s => s.latency_ms !== null)
    .reduce((acc, s, _, arr) => acc + (s.latency_ms ?? 0) / arr.length, 0) ?? 0;

  const cpuPct = metrics?.cpu.usage_percent ?? 0;
  const memPct = metrics?.memory.usage_percent ?? 0;
  const diskPct = metrics?.disk.usage_percent ?? 0;

  const cpuBarColor = cpuPct >= thresholds.cpuCrit ? 'bg-red-500' : cpuPct >= thresholds.cpuWarn ? 'bg-amber-500' : 'bg-blue-500';
  const memBarColor = memPct >= thresholds.memCrit ? 'bg-red-500' : memPct >= thresholds.memWarn ? 'bg-amber-500' : 'bg-green-500';
  const diskBarColor = diskPct >= thresholds.diskCrit ? 'bg-red-500' : diskPct >= thresholds.diskWarn ? 'bg-amber-500' : 'bg-green-500';

  const filteredLogs = logFilter === 'all' ? backendLogs : backendLogs.filter(l => l.level === logFilter);

  // ── KPI cards config ──────────────────────────────────────────────────────
  const kpis = [
    {
      label: 'Overall Status',
      value: overallHealthy ? 'All Systems Go' : 'Degraded',
      icon: <Activity size={18} />,
      accent: overallHealthy ? 'border-l-green-500' : 'border-l-red-500',
      iconBg: overallHealthy ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400',
      valueColor: overallHealthy ? 'text-green-700' : 'text-red-700',
    },
    {
      label: 'Services Online',
      value: `${healthyCount} / ${totalServices}`,
      icon: <Zap size={18} />,
      accent: healthyCount === totalServices ? 'border-l-green-500' : 'border-l-amber-500',
      iconBg: healthyCount === totalServices ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400',
      valueColor: healthyCount === totalServices ? 'text-slate-800 dark:text-slate-200' : 'text-amber-700',
    },
    {
      label: 'Avg Response',
      value: avgLatency > 0 ? `${Math.round(avgLatency)}ms` : '—',
      icon: <Activity size={18} />,
      accent: avgLatency >= thresholds.latencyCrit ? 'border-l-red-500' : avgLatency >= thresholds.latencyWarn ? 'border-l-amber-500' : 'border-l-green-500',
      iconBg: avgLatency >= thresholds.latencyCrit ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400' : avgLatency >= thresholds.latencyWarn ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400' : 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400',
      valueColor: 'text-slate-800 dark:text-slate-200',
    },
    {
      label: 'CPU Usage',
      value: metrics ? `${cpuPct}%` : '—',
      icon: <Cpu size={18} />,
      accent: cpuPct >= thresholds.cpuCrit ? 'border-l-red-500' : cpuPct >= thresholds.cpuWarn ? 'border-l-amber-500' : 'border-l-blue-500',
      iconBg: cpuPct >= thresholds.cpuCrit ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400' : cpuPct >= thresholds.cpuWarn ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400',
      valueColor: 'text-slate-800 dark:text-slate-200',
    },
  ];

  // ── Service card border colour ────────────────────────────────────────────
  const svcBorderLeft: Record<string, string> = {
    healthy: 'border-l-4 border-l-green-500',
    degraded: 'border-l-4 border-l-amber-500',
    unreachable: 'border-l-4 border-l-red-500',
  };

  // ── Log level colours (inside the dark log stream) ────────────────────────
  const LOG_LEVEL_STYLE: Record<string, string> = {
    INFO: 'text-slate-300', WARN: 'text-amber-400', ERROR: 'text-rose-400', DEBUG: 'text-slate-500',
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 pr-1 animate-fade-in">

      {/* ── Critical Service Downtime Banner ──────────────────────────────── */}
      {unreachableServices.size > 0 && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-red-700 uppercase tracking-wide">Critical Service Downtime Detected</p>
              <p className="text-xs text-red-600 mt-0.5">
                Offline services:{' '}
                <span className="font-mono font-semibold">{Array.from(unreachableServices).join(', ')}</span>
                . AI pipelines and audit workflows may experience degradation.
              </p>
            </div>
          </div>
          <button
            type="button"
            title="Send a browser push notification to verify you receive alerts when services are down"
            onClick={() => {
              if ('Notification' in window) {
                if (Notification.permission === 'granted') {
                  new Notification('Dequa System Downtime', {
                    body: `Critical Alert: Core services [${Array.from(unreachableServices).join(', ')}] are currently offline!`,
                  });
                } else {
                  Notification.requestPermission().then(permission => {
                    if (permission === 'granted') {
                      new Notification('Dequa System Downtime', { body: 'Downtime Alerts active.' });
                    }
                  });
                }
              }
            }}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-900/40 hover:bg-red-200 dark:hover:bg-red-900/60 border border-red-300 dark:border-red-700 text-red-700 dark:text-red-400 text-xs font-semibold transition-colors"
          >
            Trigger Push Probe
          </button>
        </div>
      )}

      {/* ── Sub-header Actions & Status ──────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${overallHealthy ? 'bg-green-500' : 'bg-red-500'} animate-pulse`} />
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            System Status: {overallHealthy ? 'All Systems Operational' : 'Degraded Performance'}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:ml-auto">
          {lastRefresh && (
            <span className="text-xs font-mono text-slate-400">
              Last Check: {lastRefresh.toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            onClick={() => { setDraftThresholds(thresholds); setShowThresholds(true); }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 text-xs font-medium shadow-sm transition-colors"
          >
            <Settings size={13} /> Thresholds
          </button>
          <button
            type="button"
            onClick={() => setAutoRefresh(v => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium shadow-sm transition-colors ${
              autoRefresh
                ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            {autoRefresh ? 'Live Polling' : 'Polling Paused'}
          </button>
          <select
            value={refreshInterval}
            onChange={e => setRefreshInterval(Number(e.target.value))}
            title="Auto-refresh interval"
            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 text-xs font-medium shadow-sm focus:outline-none focus:border-blue-400 transition-colors"
          >
            <option value={5000}>5s</option>
            <option value={10000}>10s</option>
            <option value={30000}>30s</option>
            <option value={60000}>60s</option>
          </select>
          <button
            type="button"
            onClick={fetchAll}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors active:scale-95"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* ── KPI Row ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <div
            key={i}
            className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 border-l-4 ${kpi.accent} flex items-center justify-between`}
          >
            <div className="space-y-0.5">
              <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">{kpi.label}</p>
              <p className={`text-lg font-bold ${kpi.valueColor}`}>{kpi.value}</p>
            </div>
            <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${kpi.iconBg}`}>
              {React.cloneElement(kpi.icon, { size: 16 })}
            </div>
          </div>
        ))}
      </div>

      {/* ── Main Body ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Left column (spans 2) */}
        <div className="xl:col-span-2 space-y-6">

          {/* Service Health Cards */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <CheckCircle size={15} className="text-green-500" />
                Service Health Status
              </h2>
              <span className="text-[10px] text-slate-400 font-mono">
                {health ? `Checked ${new Date(health.checked_at).toLocaleTimeString()}` : 'Loading…'}
              </span>
            </div>

            <div className="space-y-2.5">
              {(health?.services ?? []).map(svc => (
                <div
                  key={svc.key}
                  className={`bg-white dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700 hover:border-slate-200 dark:hover:border-slate-600 shadow-sm p-3.5 ${svcBorderLeft[svc.status] ?? 'border-l-4 border-l-slate-300'} transition-all`}
                >
                  {/* Main row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 bg-slate-50 dark:bg-slate-800 border border-slate-150 dark:border-slate-700"
                        style={{ color: STATUS_HEX[svc.status] ?? '#64748b' }}
                      >
                        {SERVICE_ICONS[svc.key] ? React.cloneElement(SERVICE_ICONS[svc.key] as React.ReactElement, { size: 14 }) : <Server size={14} />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{svc.name}</span>
                          {svc.version && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono border border-slate-200 dark:border-slate-700">
                              v{svc.version}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 truncate">{svc.description}</p>
                        {svc.error && (
                          <p className="text-[10px] text-red-500 mt-0.5 truncate">{svc.error}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 justify-between sm:justify-end">
                      <div className="w-20 hidden sm:block">
                        <SparklineChart
                          values={latencyHistory[svc.key] ?? []}
                          color={STATUS_HEX[svc.status] ?? '#64748b'}
                        />
                        <p className="text-[10px] text-slate-400 text-center">
                          Last {(latencyHistory[svc.key] ?? []).length} readings
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] text-slate-400 uppercase tracking-wide">Latency</p>
                        <p className="text-xs font-bold font-mono text-slate-700 dark:text-slate-300">
                          {svc.latency_ms !== null ? `${svc.latency_ms}ms` : '—'}
                        </p>
                      </div>
                      <StatusBadge status={svc.status} />
                    </div>
                  </div>

                  {/* ── Airflow metadata strip (USE_AIRFLOW=true) ── */}
                  {svc.key === 'airflow' && svc.metadata && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div className="flex items-center gap-1.5">
                        <Database size={10} className="text-slate-400" />
                        <span className="text-[10px] text-slate-500">Metadb:</span>
                        <span className={`text-[10px] font-semibold ${svc.metadata.metadatabase === 'healthy' ? 'text-green-600' : 'text-amber-500'}`}>
                          {svc.metadata.metadatabase ?? '—'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Workflow size={10} className="text-slate-400" />
                        <span className="text-[10px] text-slate-500">Scheduler:</span>
                        <span className={`text-[10px] font-semibold ${svc.metadata.scheduler === 'healthy' ? 'text-green-600' : 'text-amber-500'}`}>
                          {svc.metadata.scheduler ?? '—'}
                        </span>
                      </div>
                      {svc.metadata.last_heartbeat && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-500">Last heartbeat:</span>
                          <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400">
                            {new Date(svc.metadata.last_heartbeat).toLocaleTimeString()}
                          </span>
                        </div>
                      )}
                      {svc.metadata.webserver_url && (
                        <a href={svc.metadata.webserver_url} target="_blank" rel="noopener noreferrer"
                          className="ml-auto flex items-center gap-1 text-[10px] font-semibold text-blue-500 hover:text-blue-600">
                          Open UI <ExternalLink size={9} />
                        </a>
                      )}
                    </div>
                  )}

                  {/* ── APScheduler metadata strip (USE_AIRFLOW=false) ── */}
                  {svc.key === 'apscheduler' && svc.metadata && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      {/* Running pill */}
                      <div className="flex items-center gap-1.5">
                        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${svc.metadata.running === 'yes' ? 'bg-green-500' : 'bg-red-500'}`} />
                        <span className={`text-[10px] font-semibold ${svc.metadata.running === 'yes' ? 'text-green-600' : 'text-red-500'}`}>
                          {svc.metadata.running === 'yes' ? 'Running' : 'Stopped'}
                        </span>
                      </div>
                      {/* Engine */}
                      <div className="flex items-center gap-1.5">
                        <CalendarClock size={10} className="text-slate-400" />
                        <span className="text-[10px] text-slate-500">Engine:</span>
                        <span className="text-[10px] font-mono font-semibold text-indigo-600">{svc.metadata.engine ?? 'APScheduler'}</span>
                      </div>
                      {/* Job count */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500">Scheduled jobs:</span>
                        <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded-full">
                          {svc.metadata.job_count ?? '0'}
                        </span>
                      </div>
                      {/* Jobstore */}
                      <div className="flex items-center gap-1.5">
                        <Database size={10} className="text-slate-400" />
                        <span className="text-[10px] text-slate-500">Jobstore:</span>
                        <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">{svc.metadata.jobstore ?? 'PostgreSQL'}</span>
                      </div>
                      {/* Next run */}
                      {svc.metadata.next_run && (
                        <div className="flex items-center gap-1.5">
                          <Clock size={10} className="text-emerald-500" />
                          <span className="text-[10px] text-slate-500">Next run:</span>
                          <span className="text-[10px] font-semibold text-emerald-600">
                            {new Date(svc.metadata.next_run).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      )}
                      {/* "No Airflow needed" badge */}
                      <div className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 text-[9px] font-bold uppercase tracking-wide">
                        <CheckCircle size={8} /> No extra container
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {!health && (
                <div className="flex items-center justify-center py-10 text-slate-400 text-sm">
                  <RefreshCw size={14} className="animate-spin mr-2" /> Probing services…
                </div>
              )}
            </div>
          </div>

          {/* Unified Resource Card */}
          {metrics && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3.5 flex items-center gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-700">
                <Cpu size={15} className="text-blue-500" />
                Infrastructure Resources
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Resource Trend Chart */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Resource Trend (Session)</p>
                    <p className="text-[9px] text-slate-400">Last {metricsHistory.length} samples</p>
                  </div>
                  <MetricsHistoryChart history={metricsHistory} />
                </div>

                {/* Resource Utilisation Bars */}
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Live Resource Utilisation</p>
                  <div className="space-y-3">
                    {/* CPU */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-slate-600">
                          <Cpu size={12} className="text-blue-500 animate-pulse" /> CPU Usage
                          <span className="text-[10px] text-slate-400 font-normal">({metrics.cpu.core_count} cores)</span>
                        </span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 text-xs">{cpuPct}%</span>
                      </div>
                      <ProgressBar percent={cpuPct} colorClass={cpuBarColor} />
                      <div className="flex justify-between text-[9px] text-slate-400 leading-none">
                        <span>Warn: {thresholds.cpuWarn}%</span>
                        <span>Crit: {thresholds.cpuCrit}%</span>
                      </div>
                    </div>

                    {/* Memory */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-slate-600">
                          <MemoryStick size={12} className="text-green-500" /> Memory Usage
                          <span className="text-[10px] text-slate-400 font-normal">({metrics.memory.used_gb}G / {metrics.memory.total_gb}G)</span>
                        </span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 text-xs">{memPct}%</span>
                      </div>
                      <ProgressBar percent={memPct} colorClass={memBarColor} />
                      <div className="flex justify-between text-[9px] text-slate-400 leading-none">
                        <span>Warn: {thresholds.memWarn}%</span>
                        <span>Crit: {thresholds.memCrit}%</span>
                      </div>
                    </div>

                    {/* Disk */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-slate-600">
                          <HardDrive size={12} className="text-purple-500" /> Disk Storage
                          <span className="text-[10px] text-slate-400 font-normal">({metrics.disk.used_gb}G / {metrics.disk.total_gb}G)</span>
                        </span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 text-xs">{diskPct}%</span>
                      </div>
                      <ProgressBar percent={diskPct} colorClass={diskBarColor} />
                      <div className="flex justify-between text-[9px] text-slate-400 leading-none">
                        <span>Warn: {thresholds.diskWarn}%</span>
                        <span>Crit: {thresholds.diskCrit}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right column: Unified Stream & Tools Hub */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col">

          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700 mb-4 shrink-0">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Activity size={15} className="text-blue-500" />
              Monitoring & Tools
            </h2>
            <span className="text-[10px] bg-slate-100 text-slate-500 font-semibold px-2 py-0.5 rounded-full uppercase">
              Live Hub
            </span>
          </div>

          {/* Tab selector */}
          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 shrink-0 mb-4">
            {([
              { key: 'events', label: 'Events' },
              { key: 'logs', label: 'Logs' },
              { key: 'tables', label: 'DB Tables' },
              { key: 'ai_usage', label: 'AI Usage' },
              { key: 'digest', label: 'Digest' },
              { key: 'slack', label: 'Slack Bot' },
              { key: 'admin', label: 'Diagnostics' }
            ] as const).map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRightPanelTab(tab.key)}
                className={`flex-1 min-w-[65px] py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                  rightPanelTab === tab.key
                    ? 'bg-white dark:bg-slate-800 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-700'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content Area */}
          <div className="flex-1">

            {/* Events tab — intentional dark log stream */}
            {rightPanelTab === 'events' && (
              <div
                ref={logRef}
                className="bg-slate-950 text-slate-200 rounded-xl p-4 font-mono text-[11px] max-h-[440px] overflow-y-auto space-y-1"
              >
                {eventLog.length === 0 && (
                  <div className="flex items-center justify-center h-full text-slate-500 italic">
                    Waiting for probe events…
                  </div>
                )}
                {eventLog.map((ev, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-2 py-0.5 px-1 rounded ${
                      ev.type === 'ok'
                        ? 'text-green-400'
                        : ev.type === 'warn'
                        ? 'text-amber-400'
                        : 'text-red-400'
                    }`}
                  >
                    <span className="text-slate-500 shrink-0">{ev.ts}</span>
                    <span className="text-slate-400 font-semibold shrink-0">[{ev.service.split(' ')[0]}]</span>
                    <span className="break-all">{ev.message}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Backend Logs tab — intentional dark log stream */}
            {rightPanelTab === 'logs' && (
              <div className="flex flex-col space-y-2">
                <div className="flex gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
                  {([
                    { key: 'all' as const, label: 'All', count: backendLogs.length },
                    { key: 'WARN' as const, label: 'Warnings', count: backendLogs.filter(l => l.level === 'WARN').length },
                    { key: 'ERROR' as const, label: 'Errors', count: backendLogs.filter(l => l.level === 'ERROR').length },
                  ]).map(f => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setLogFilter(f.key)}
                      className={`flex-1 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                        logFilter === f.key
                          ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-700'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {f.label} ({f.count})
                    </button>
                  ))}
                </div>
                <div className="max-h-[400px] bg-slate-950 text-slate-200 rounded-xl p-4 font-mono text-[11px] overflow-y-auto space-y-1">
                  {filteredLogs.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-slate-500 italic">
                      No log lines to display
                    </div>
                  ) : filteredLogs.map((log, i) => (
                    <div key={i} className="flex items-start gap-2 py-0.5 px-1 rounded hover:bg-slate-800 transition-colors">
                      <span className="text-slate-500 shrink-0 w-16 truncate">
                        {log.ts.split('T')[1]?.split('.')[0] ?? log.ts}
                      </span>
                      <span className={`shrink-0 w-8 font-semibold ${LOG_LEVEL_STYLE[log.level] ?? 'text-slate-400'}`}>
                        {log.level}
                      </span>
                      <span className="text-blue-400 shrink-0 w-20 truncate">[{log.service}]</span>
                      <span className="text-slate-300 break-all">{log.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* DB Tables tab */}
            {rightPanelTab === 'tables' && (
              <div className="border border-slate-100 dark:border-slate-800 rounded-xl max-h-[440px] overflow-hidden flex flex-col">
                <div className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 px-4 py-2 flex items-center gap-2 shrink-0">
                  <Table2 size={13} className="text-blue-500" />
                  <span className="text-xs font-semibold text-slate-700">Database Table Stats</span>
                </div>
                {tableStats.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-slate-400 text-xs italic">
                    Loading table stats…
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-slate-500 font-semibold uppercase tracking-wide">Table</th>
                          <th className="px-3 py-2 text-right text-slate-500 font-semibold uppercase tracking-wide">Rows</th>
                          <th className="px-3 py-2 text-right text-slate-500 font-semibold uppercase tracking-wide">Size</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tableStats.map((row, i) => (
                          <tr key={i} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                            <td className="px-3 py-2 font-mono text-slate-700">{row.table}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-green-600">
                              {row.rows.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-500">
                              {row.size_kb >= 1024 ? `${(row.size_kb / 1024).toFixed(1)} MB` : `${row.size_kb} KB`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Weekly Digest Tab */}
            {rightPanelTab === 'digest' && (
              <div className="max-h-[440px] overflow-y-auto space-y-4 pr-1">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-base shrink-0">
                    📧
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Weekly Health Digest</h3>
                    <p className="text-[10px] text-slate-500 font-medium leading-tight">Sends HTML email with pass rates, failures, and top pipeline issues</p>
                  </div>
                </div>

                {digestResult ? (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-white dark:bg-slate-800 p-2 rounded border border-slate-100 dark:border-slate-700">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{digestResult.summary.total_pipelines}</p>
                        <p className="text-[9px] text-slate-400 uppercase tracking-wide font-medium">Pipelines</p>
                      </div>
                      <div className="bg-white dark:bg-slate-800 p-2 rounded border border-slate-100 dark:border-slate-700">
                        <p className="text-sm font-bold text-green-600">{digestResult.summary.pass_rate}%</p>
                        <p className="text-[9px] text-slate-400 uppercase tracking-wide font-medium">Pass Rate</p>
                      </div>
                      <div className="bg-white dark:bg-slate-800 p-2 rounded border border-slate-100 dark:border-slate-700">
                        <p className="text-sm font-bold text-red-600">{digestResult.summary.failed_jobs}</p>
                        <p className="text-[9px] text-slate-400 uppercase tracking-wide font-medium">Failures</p>
                      </div>
                    </div>
                    {digestResult.summary.top_failing?.length > 0 && (
                      <p className="text-[11px] text-amber-600 bg-amber-50/50 p-2 rounded border border-amber-100/50">
                        <span className="font-semibold">Top failing:</span>{' '}
                        {digestResult.summary.top_failing.join(', ')}
                      </p>
                    )}
                    <p className="text-[10px] text-slate-400 italic bg-white dark:bg-slate-800 p-2 rounded border border-slate-100 dark:border-slate-700">{digestResult.message}</p>
                  </div>
                ) : (
                  <div className="p-3 text-center rounded-lg bg-slate-50 border border-slate-200/60 text-slate-500 text-xs italic">
                    Digest computed weekly. Press button below to generate and send a preview email immediately.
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
                      setDigestResult({
                        message: `Error: ${e.message}`,
                        summary: { total_pipelines: 0, pass_rate: 0, failed_jobs: 0, top_failing: [] },
                      });
                    } finally {
                      setDigestLoading(false);
                    }
                  }}
                  disabled={digestLoading}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors active:scale-95"
                >
                  {digestLoading
                    ? <><RefreshCw size={13} className="animate-spin" /> Computing...</>
                    : <>📧 Send Test Digest Now</>}
                </button>

                <p className="text-[10px] text-slate-400 leading-normal text-center bg-slate-50/50 p-2 rounded border border-dashed">
                  Sent to recipients configured in <strong>Alerts &rarr; SMTP Settings</strong>.
                </p>
              </div>
            )}

            {/* AI Usage Tab */}
            {rightPanelTab === 'ai_usage' && (
              <div className="max-h-[440px] overflow-y-auto space-y-4 pr-1">
                {/* Header */}
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-violet-50 border border-violet-100 flex items-center justify-center shrink-0">
                    <Bot size={17} className="text-violet-500" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">AI API Usage</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Token consumption and estimated cost per AI call type</p>
                  </div>
                </div>

                {!aiUsage ? (
                  <div className="flex items-center justify-center h-24 text-slate-400 text-xs italic">Loading usage data…</div>
                ) : (
                  <>
                    {/* KPI cards: This Month / Today / All Time */}
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { label: 'This Month',  data: aiUsage.this_month, color: 'text-violet-600 dark:text-violet-400', bg: 'bg-violet-50 dark:bg-violet-950/30' },
                        { label: 'Today',       data: aiUsage.today,      color: 'text-blue-600 dark:text-blue-400',   bg: 'bg-blue-50 dark:bg-blue-950/30' },
                        { label: 'All Time',    data: aiUsage.all_time,   color: 'text-slate-700 dark:text-slate-300', bg: 'bg-slate-50 dark:bg-slate-800/50' },
                      ]).map(card => (
                        <div key={card.label} className={`rounded-lg p-3 ${card.bg} border border-slate-200 dark:border-slate-700`}>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">{card.label}</p>
                          <p className={`text-lg font-bold ${card.color}`}>{card.data.calls.toLocaleString()}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">calls</p>
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-1">{card.data.tokens.toLocaleString()} tok</p>
                          {card.data.cost > 0 && (
                            <p className="text-[10px] text-emerald-600 dark:text-emerald-400">${card.data.cost.toFixed(4)}</p>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Daily call bar chart (last 30 days) */}
                    {aiUsage.daily_series.length > 0 && (() => {
                      const maxCalls = Math.max(...aiUsage.daily_series.map(d => d.calls), 1);
                      const W = 340, H = 60, barW = Math.max(2, Math.floor((W - 4) / aiUsage.daily_series.length) - 1);
                      return (
                        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-2">Daily API Calls — last 30 days</p>
                          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: 60 }}>
                            {aiUsage.daily_series.map((d, i) => {
                              const barH = Math.max(2, Math.round((d.calls / maxCalls) * (H - 4)));
                              const x = 2 + i * (barW + 1);
                              return (
                                <rect
                                  key={d.date}
                                  x={x} y={H - barH - 2}
                                  width={barW} height={barH}
                                  rx="1"
                                  fill="#8b5cf6"
                                  fillOpacity={d.calls > 0 ? 0.75 : 0.15}
                                />
                              );
                            })}
                          </svg>
                          <div className="flex justify-between text-[9px] text-slate-400 mt-1">
                            <span>{aiUsage.daily_series[0]?.date}</span>
                            <span>{aiUsage.daily_series[aiUsage.daily_series.length - 1]?.date}</span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* By provider */}
                    {aiUsage.by_provider.length > 0 && (
                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-2">By Provider</p>
                        <div className="space-y-1.5">
                          {aiUsage.by_provider.map(row => {
                            const maxCalls = Math.max(...aiUsage.by_provider.map(r => r.calls), 1);
                            return (
                              <div key={row.provider} className="flex items-center gap-2">
                                <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 w-20 shrink-0 capitalize">{row.provider}</span>
                                <div className="flex-1 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                                  <div className="h-full bg-violet-400 rounded-full" style={{ width: `${(row.calls / maxCalls) * 100}%` }} />
                                </div>
                                <span className="text-[10px] text-slate-500 w-8 text-right shrink-0">{row.calls}</span>
                                {row.cost > 0 && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 w-14 text-right shrink-0">${row.cost.toFixed(4)}</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* By call type */}
                    {aiUsage.by_call_type.length > 0 && (
                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-2">By Call Type</p>
                        <div className="space-y-1.5">
                          {aiUsage.by_call_type.map(row => {
                            const maxCalls = Math.max(...aiUsage.by_call_type.map(r => r.calls), 1);
                            const label = (row.call_type || '').replace(/_/g, ' ');
                            return (
                              <div key={row.call_type} className="flex items-center gap-2">
                                <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 w-24 shrink-0 capitalize">{label}</span>
                                <div className="flex-1 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                                  <div className="h-full bg-blue-400 rounded-full" style={{ width: `${(row.calls / maxCalls) * 100}%` }} />
                                </div>
                                <span className="text-[10px] text-slate-500 w-8 text-right shrink-0">{row.calls}</span>
                                <span className="text-[10px] text-slate-400 w-16 text-right shrink-0">{row.tokens.toLocaleString()} tok</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {aiUsage.all_time.calls === 0 && (
                      <p className="text-center text-xs text-slate-400 italic py-4">No AI API calls recorded yet. Run a diagnosis or chat query to start tracking.</p>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Slack Bot Tab */}
            {rightPanelTab === 'slack' && (
              <div className="max-h-[440px] overflow-y-auto space-y-4 pr-1">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-green-50 border border-green-100 flex items-center justify-center text-base shrink-0">
                    💬
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Slack Bot Integration</h3>
                    <p className="text-[10px] text-slate-500 font-medium leading-tight">Slash-command webhook receiver — trigger workflows directly from Slack</p>
                  </div>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 font-medium">Webhook Endpoint</span>
                    <code className="text-green-600 font-mono text-[10px] font-semibold">/api/v1/system/slack/events</code>
                  </div>
                  <div className="px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200 space-y-1">
                    <p className="text-slate-600 font-semibold">Supported Commands:</p>
                    <div className="font-mono text-green-600 space-y-0.5 text-[10px]">
                      <div><code>/dequa status</code> <span className="text-slate-400 font-sans">— View active pipelines</span></div>
                      <div><code>/dequa run &lt;name&gt;</code> <span className="text-slate-400 font-sans">— Trigger run</span></div>
                    </div>
                  </div>
                </div>

                {/* Command Simulator */}
                <div className="space-y-2">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Interactive Simulator
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <span className="text-slate-400 font-mono text-xs">/dequa</span>
                      <input
                        id="slack-cmd-simulator"
                        type="text"
                        value={slackCmd}
                        onChange={e => setSlackCmd(e.target.value)}
                        placeholder="status  or  run sales pipeline"
                        className="flex-1 bg-transparent text-xs text-slate-800 placeholder-slate-450 outline-none font-mono"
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
                          setSlackSimResult(
                            '✅ `Sales Bronze to Gold Reconciliation` — **failed** — 2026-05-22 17:39\n✅ `Customer Silver Master Sync` — **passed** — 2026-05-22 16:15'
                          );
                        } else if (cmd.startsWith('run ')) {
                          const name = cmd.slice(4);
                          setSlackSimResult(`🚀 Run triggered for **${name}** by @you. Check back shortly for results.`);
                        } else {
                          setSlackSimResult('❓ Unknown command. Try `/dequa status` or `/dequa run <name>`');
                        }
                        setSlackSimLoading(false);
                      }}
                      disabled={slackSimLoading}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors active:scale-95"
                    >
                      {slackSimLoading ? <RefreshCw size={12} className="animate-spin" /> : 'Send'}
                    </button>
                  </div>
                  {slackSimResult && (
                    <div className="bg-slate-950 text-slate-200 rounded-lg p-3 font-mono text-[10px] whitespace-pre-line leading-relaxed border border-slate-800">
                      {slackSimResult}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Admin Diagnostics Tab */}
            {rightPanelTab === 'admin' && (
              <div className="max-h-[440px] overflow-y-auto space-y-4 pr-1">
                {adminError && (
                  <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 text-red-700 dark:text-red-400 text-[11px] font-semibold">{adminError}</div>
                )}
                {adminLoading && !diagnostics && (
                  <div className="flex items-center justify-center py-8"><RefreshCw size={16} className="animate-spin text-slate-400" /></div>
                )}
                {diagnostics && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Database size</p>
                        <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">{formatBytes(diagnostics.db_size_bytes)}</p>
                      </div>
                      <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Job queue</p>
                        <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                          {diagnostics.job_queue.pending} pending · {diagnostics.job_queue.running} running
                        </p>
                      </div>
                    </div>
                    {diagnostics.disk && (
                      <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Disk usage</p>
                          <p className="text-[10px] font-semibold text-slate-500">
                            {formatBytes(diagnostics.disk.used_bytes)} / {formatBytes(diagnostics.disk.total_bytes)}
                          </p>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${Math.min(100, (diagnostics.disk.used_bytes / diagnostics.disk.total_bytes) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(diagnostics.table_counts).map(([k, v]) => (
                        <span key={k} className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          {k}: <span className="text-slate-900 dark:text-slate-100">{v}</span>
                        </span>
                      ))}
                    </div>
                  </>
                )}

                {/* Backup */}
                <div className="space-y-1.5">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Backup</span>
                  <button
                    type="button"
                    onClick={async () => {
                      setBackupLoading(true);
                      try { await platformService.downloadBackup(); toast.success('Backup downloaded'); }
                      catch (e: any) { toast.error(e.message || 'Backup failed'); }
                      finally { setBackupLoading(false); }
                    }}
                    disabled={backupLoading}
                    className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    {backupLoading ? <RefreshCw size={12} className="animate-spin" /> : <Download size={12} />}
                    Download Backup (JSON)
                  </button>
                  <p className="text-[10px] text-slate-400">
                    Full binary backup: <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded font-mono">docker exec dequa-postgres pg_dump -U &lt;user&gt; &lt;db&gt; &gt; backup.sql</code>
                  </p>
                </div>

                {/* SMTP test */}
                <div className="space-y-1.5">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">SMTP test</span>
                  <div className="flex gap-1.5">
                    <input
                      type="email"
                      value={smtpEmail}
                      onChange={e => setSmtpEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-400"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!smtpEmail.trim()) return;
                        setSmtpSending(true);
                        try { await platformService.sendTestEmail(smtpEmail.trim()); toast.success(`Test email sent to ${smtpEmail.trim()}`); }
                        catch (e: any) { toast.error(e.message || 'SMTP test failed'); }
                        finally { setSmtpSending(false); }
                      }}
                      disabled={smtpSending || !smtpEmail.trim()}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50 transition-colors"
                    >
                      {smtpSending ? <RefreshCw size={12} className="animate-spin" /> : <Mail size={12} />}
                      Send test
                    </button>
                  </div>
                </div>

                {/* Audit log */}
                <div className="space-y-1.5">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Audit log (destructive actions)</span>
                  {auditLogs.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic px-1">No audit entries yet.</p>
                  ) : (
                    <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                      <table className="w-full text-[10px]">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800 text-slate-400 uppercase tracking-wider">
                            <th className="px-2 py-1.5 text-left font-bold">Time</th>
                            <th className="px-2 py-1.5 text-left font-bold">Actor</th>
                            <th className="px-2 py-1.5 text-left font-bold">Action</th>
                            <th className="px-2 py-1.5 text-left font-bold">Entity</th>
                            <th className="px-2 py-1.5 text-left font-bold">Details</th>
                          </tr>
                        </thead>
                        <tbody>
                          {auditLogs.map(log => (
                            <tr key={log.id} className="border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                              <td className="px-2 py-1.5 whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                              <td className="px-2 py-1.5">{log.actor_email || '—'}</td>
                              <td className="px-2 py-1.5 font-semibold">{log.action}</td>
                              <td className="px-2 py-1.5">{log.entity_type}{log.entity_id != null ? ` #${log.entity_id}` : ''}</td>
                              <td className="px-2 py-1.5 font-mono text-[9px] text-slate-400">{compactChanges(log.changes)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      {/* ── Alert Thresholds Modal ────────────────────────────────────────── */}
      {showThresholds && createPortal(
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={() => setShowThresholds(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-md overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-700">
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Alert Thresholds</h3>
                <p className="text-xs text-slate-500 mt-0.5">Customise warn / critical levels for KPI colouring</p>
              </div>
              <button
                type="button"
                onClick={() => setShowThresholds(false)}
                aria-label="Close thresholds modal"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Threshold settings panel */}
            <div className="p-5 space-y-3">
              {([
                { key: 'cpu', label: 'CPU Usage (%)',    warnKey: 'cpuWarn',     critKey: 'cpuCrit',     currentVal: cpuPct,  unit: '%',  maxVal: 100 },
                { key: 'mem', label: 'Memory Usage (%)', warnKey: 'memWarn',     critKey: 'memCrit',     currentVal: memPct,  unit: '%',  maxVal: 100 },
                { key: 'dsk', label: 'Disk Usage (%)',   warnKey: 'diskWarn',    critKey: 'diskCrit',    currentVal: diskPct, unit: '%',  maxVal: 100 },
                { key: 'lat', label: 'Avg Latency (ms)', warnKey: 'latencyWarn', critKey: 'latencyCrit', currentVal: Math.round(avgLatency), unit: 'ms', maxVal: Math.max(draftThresholds.latencyCrit * 1.5, 600) },
              ] as const).map(row => {
                const isAboveCrit = row.currentVal >= draftThresholds[row.critKey];
                const isAboveWarn = row.currentVal >= draftThresholds[row.warnKey];
                const currentBarColor = isAboveCrit ? 'bg-red-500' : isAboveWarn ? 'bg-amber-500' : 'bg-green-500';
                const currentTextColor = isAboveCrit ? 'text-red-600' : isAboveWarn ? 'text-amber-600' : 'text-green-600';
                const barWidth = Math.min((row.currentVal / row.maxVal) * 100, 100);
                return (
                  <div
                    key={row.key}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{row.label}</p>
                      <span className={`text-[10px] font-semibold ${currentTextColor}`}>
                        currently {row.currentVal}{row.unit}
                      </span>
                    </div>
                    {/* Mini current-value bar */}
                    <div className="mb-3">
                      <div className="bg-slate-100 rounded-full h-1.5 overflow-hidden relative">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${currentBarColor}`}
                          style={{ width: `${barWidth}%` }}
                        />
                        {/* warn marker */}
                        <div
                          className="absolute top-0 h-full w-px bg-amber-400 opacity-70"
                          style={{ left: `${Math.min((draftThresholds[row.warnKey] / row.maxVal) * 100, 100)}%` }}
                        />
                        {/* crit marker */}
                        <div
                          className="absolute top-0 h-full w-px bg-red-500 opacity-70"
                          style={{ left: `${Math.min((draftThresholds[row.critKey] / row.maxVal) * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`thr-warn-${row.key}`}
                          className="block text-[10px] font-semibold text-amber-600 uppercase mb-1"
                        >
                          Warning
                        </label>
                        <input
                          id={`thr-warn-${row.key}`}
                          type="number"
                          title={`${row.label} warning threshold`}
                          placeholder="e.g. 60"
                          value={draftThresholds[row.warnKey]}
                          onChange={e =>
                            setDraftThresholds(prev => ({ ...prev, [row.warnKey]: Number(e.target.value) }))
                          }
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-800 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-200 transition-colors"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`thr-crit-${row.key}`}
                          className="block text-[10px] font-semibold text-red-600 uppercase mb-1"
                        >
                          Critical
                        </label>
                        <input
                          id={`thr-crit-${row.key}`}
                          type="number"
                          title={`${row.label} critical threshold`}
                          placeholder="e.g. 80"
                          value={draftThresholds[row.critKey]}
                          onChange={e =>
                            setDraftThresholds(prev => ({ ...prev, [row.critKey]: Number(e.target.value) }))
                          }
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-800 focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-200 transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal footer */}
            <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-slate-100 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setDraftThresholds(DEFAULT_THRESHOLDS)}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium transition-colors"
              >
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={saveThresholds}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors active:scale-95"
              >
                Save Thresholds
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
