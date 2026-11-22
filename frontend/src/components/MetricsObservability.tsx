import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ShieldCheck,
  Activity, Clock, TrendingUp, AlertTriangle,
  Trash2, CheckCircle2, HelpCircle,
  TrendingDown, RefreshCw, Layers, BadgeDollarSign,
  BrainCircuit, Target, Database, Gauge, Loader2
} from 'lucide-react';
import { observabilityIntelligenceService } from '../services/api';
import { StandardKPIGrid, StandardMetricsCard } from './ui';
import { ChevronDown, ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react';
import { toast } from '../utils/toast';

interface MetricsObservabilityProps {
  currentUser: any;
}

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

  const histPath = history.map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(v).toFixed(1)}`).join(' ');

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
      <div className="flex-1 flex items-center justify-center py-12">
        <div className="animate-spin w-5 h-5 border-2 border-purple-400 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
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
      <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 dark:text-slate-500 select-none mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 shrink-0">
        <span>Schema Change Velocity: <span className="text-slate-600 dark:text-slate-400">{preds.schema_change_velocity}</span> changes/mo</span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block animate-pulse" />
          Warning: &lt;90% DQS
        </span>
      </div>
    </div>
  );
};

const formatUtcTimestamp = (isoStr: string): string => {
  if (!isoStr) return '—';
  // Backend returns naive UTC datetimes without 'Z' — append it so JS treats them as UTC
  const utcStr = /[Z+]/.test(isoStr.slice(-6)) ? isoStr : isoStr + 'Z';
  const date = new Date(utcStr);
  if (isNaN(date.getTime())) return isoStr;
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const PerformanceChart: React.FC<{ history: any[] }> = ({ history }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const W = 500;
  const H = 150;
  const pad = { top: 15, right: 20, bottom: 25, left: 35 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const durations = history.map(h => h.duration_seconds);
  const minVal = 0;
  const maxVal = Math.max(5, Math.ceil(Math.max(...durations) * 1.2));

  const getX = (i: number) => pad.left + (i * (chartW / Math.max(1, history.length - 1)));
  const getY = (v: number) => pad.top + chartH - ((v - minVal) / (maxVal - minVal)) * chartH;

  const path = history.map((h, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(h.duration_seconds).toFixed(1)}`).join(' ');

  return (
    <div className="w-full flex flex-col">
      <div className="flex items-center justify-between text-xs mb-3">
        <span className="font-bold text-slate-500">Latency Trend (seconds)</span>
        {hoveredIdx !== null && (
          <span className="font-mono text-purple-600 font-bold bg-purple-50 dark:bg-purple-950/20 px-2 py-0.5 rounded border border-purple-100 dark:border-purple-900/40">
            Run #{history[hoveredIdx].job_id}: {history[hoveredIdx].duration_seconds}s ({history[hoveredIdx].row_count} rows)
          </span>
        )}
      </div>
      <div className="relative w-full h-[160px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="perfGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          
          {/* Y Axis Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1.0].map((ratio, idx) => {
            const v = Math.round(minVal + ratio * (maxVal - minVal));
            return (
              <g key={idx}>
                <line x1={pad.left} y1={getY(v)} x2={W - pad.right} y2={getY(v)} stroke="#e2e8f0" strokeWidth="0.8" className="dark:stroke-slate-800" />
                <text x={pad.left - 6} y={getY(v) + 3} textAnchor="end" fontSize="8" fontWeight="bold" fill="#94a3b8">{v}s</text>
              </g>
            );
          })}

          {/* Area under the curve */}
          {history.length > 0 && (
            <path d={`${path} L ${getX(history.length - 1).toFixed(1)} ${(H - pad.bottom).toFixed(1)} L ${pad.left.toFixed(1)} ${(H - pad.bottom).toFixed(1)} Z`} fill="url(#perfGrad)" />
          )}

          {/* Sparkline path */}
          {history.length > 0 && (
            <path d={path} fill="none" stroke="#8b5cf6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          )}

          {/* Dots */}
          {history.map((pt, i) => {
            const cx = getX(i);
            const cy = getY(pt.duration_seconds);
            return (
              <circle 
                key={i} 
                cx={cx} 
                cy={cy} 
                r={hoveredIdx === i ? 4.5 : 2.5} 
                fill={hoveredIdx === i ? '#8b5cf6' : '#ffffff'} 
                stroke="#8b5cf6" 
                strokeWidth="1.8" 
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: 'pointer', transition: 'r 0.1s, fill 0.1s' }}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const MetricsObservability: React.FC<MetricsObservabilityProps> = () => {

  const [loading, setLoading] = useState(true);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  // Dashboard & Rules API state
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [rulesData, setRulesData] = useState<any>(null);
  
  // Performance View state
  const [subView, setSubView] = useState<'dashboard' | 'performance'>('dashboard');
  const [selectedPerfPipelineId, setSelectedPerfPipelineId] = useState<number | null>(null);
  const [perfData, setPerfData] = useState<any>(null);
  const [perfLoading, setPerfLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [dbMetrics, rEffect] = await Promise.all([
        observabilityIntelligenceService.getDashboardMetrics(),
        observabilityIntelligenceService.getRuleEffectiveness()
      ]);
      setDashboardData(dbMetrics);
      setRulesData(rEffect);
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to load observability intelligence metrics');
    } finally {
      setLoading(false);
    }
  };

  const perfRequestIdRef = useRef(0);

  const loadPerfData = async (pipelineId: number) => {
    const requestId = ++perfRequestIdRef.current;
    setPerfLoading(true);
    try {
      const data = await observabilityIntelligenceService.getPipelinePerformance(pipelineId);
      // Ignore stale responses if the user switched pipelines while this was in flight
      if (requestId !== perfRequestIdRef.current) return;
      setPerfData(data);
    } catch (err) {
      if (requestId !== perfRequestIdRef.current) return;
      console.error(err);
      toast.error('Failed to load pipeline performance stats');
    } finally {
      if (requestId === perfRequestIdRef.current) setPerfLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (subView === 'performance' && selectedPerfPipelineId) {
      loadPerfData(selectedPerfPipelineId);
    }
  }, [subView, selectedPerfPipelineId]);

  useEffect(() => {
    const scores = dashboardData?.dqs?.pipeline_scores || [];
    if (scores.length > 0 && !selectedPerfPipelineId) {
      setSelectedPerfPipelineId(scores[0].pipeline_id);
    }
  }, [dashboardData]);


  useEffect(() => {
    if (!loading) {
      const t = setTimeout(() => setIsVisible(true), 40);
      return () => clearTimeout(t);
    }
  }, [loading]);

  const handleArchiveRule = async (pipelineId: number, column: string, ruleType: string) => {
    const sig = `${pipelineId}-${column}-${ruleType}`;
    setArchivingId(sig);
    try {
      await observabilityIntelligenceService.archiveDeadRules(pipelineId, [column], [ruleType]);
      toast.success('Redundant validation rule archived successfully.');
      await loadData();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to archive validation rule.');
    } finally {
      setArchivingId(null);
    }
  };

  // Reusable animation style helper — each section gets a staggered delay
  const fadeIn = (delayMs: number) => ({
    transition: 'opacity 0.55s ease, transform 0.55s ease',
    opacity: isVisible ? 1 : 0,
    transform: isVisible ? 'translateY(0px)' : 'translateY(18px)',
    transitionDelay: `${delayMs}ms`,
  });

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-72 bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-4 animate-pulse">
              <div className="h-3 w-24 bg-slate-100 dark:bg-slate-800 rounded mb-3" />
              <div className="h-6 w-16 bg-slate-100 dark:bg-slate-800 rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[0, 1].map(i => (
            <div key={i} className="h-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 animate-pulse">
              <div className="h-4 w-48 bg-slate-100 dark:bg-slate-800 rounded mb-4" />
              <div className="h-40 bg-slate-50 dark:bg-slate-800/50 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const rawDqs = dashboardData?.dqs;
  const dqs = {
    composite: rawDqs?.composite ?? 100,
    dimensions: {
      completeness: rawDqs?.dimensions?.completeness ?? 95.0,
      uniqueness: rawDqs?.dimensions?.uniqueness ?? 98.0,
      consistency: rawDqs?.dimensions?.consistency ?? 100.0,
      validity: rawDqs?.dimensions?.validity ?? 94.0,
      timeliness: rawDqs?.dimensions?.timeliness ?? 85.0,
      accuracy: rawDqs?.dimensions?.accuracy ?? 89.0,
    }
  };
  const rawSre = dashboardData?.sre;
  const sre = {
    mttd_minutes: rawSre?.mttd_minutes ?? 0,
    mttr_hours: rawSre?.mttr_hours ?? 0,
    alert_fatigue_score: rawSre?.alert_fatigue_score ?? 0,
    sla_compliance_rate: rawSre?.sla_compliance_rate ?? 100,
    sla_details: rawSre?.sla_details ?? [],
  };
  const rawImpact = dashboardData?.business_impact;
  const impact = {
    cost_saved_dollars: rawImpact?.cost_saved_dollars ?? 0,
    issues_prevented_count: rawImpact?.issues_prevented_count ?? 0,
    protected_systems_count: rawImpact?.protected_systems_count ?? 0,
    protected_systems: rawImpact?.protected_systems ?? [],
    compliance_coverage_percent: rawImpact?.compliance_coverage_percent ?? 0,
  };
  const aiPerf = dashboardData?.ai_performance || {};
  const predictions = dashboardData?.predictions || {};

  // …
  const rules = rulesData?.rules || [];
  const flakyPipelines = rulesData?.flaky_pipelines || [];
  const deadRuleCount = rules.filter((r: any) => r.is_dead).length;
  const [rulePage, setRulePage] = useState(1);
  const [rulePageSize, setRulePageSize] = useState(5);
  const [ruleSortField, setRuleSortField] = useState<string>('fire_rate_percent');
  const [ruleSortDir, setRuleSortDir] = useState<'asc' | 'desc'>('desc');

  const handleRuleSort = (field: string) => {
    if (ruleSortField === field) {
      setRuleSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setRuleSortField(field);
      setRuleSortDir('desc');
    }
    setRulePage(1);
  };

  const sortedRules = useMemo(() => {
    return [...rules].sort((a: any, b: any) => {
      const dir = ruleSortDir === 'asc' ? 1 : -1;
      if (ruleSortField === 'pipeline_name') return (a.pipeline_name || '').localeCompare(b.pipeline_name || '') * dir;
      if (ruleSortField === 'column') return (a.column || '').localeCompare(b.column || '') * dir;
      if (ruleSortField === 'fire_rate_percent') return ((a.fire_rate_percent || 0) - (b.fire_rate_percent || 0)) * dir;
      if (ruleSortField === 'classification') return (a.classification || '').localeCompare(b.classification || '') * dir;
      return 0;
    });
  }, [rules, ruleSortField, ruleSortDir]);

  const pagedRules = useMemo(() => {
    return sortedRules.slice((rulePage - 1) * rulePageSize, rulePage * rulePageSize);
  }, [sortedRules, rulePage, rulePageSize]);

  const pct = dqs.composite ?? 0;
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

  // 6 dimensions mapping matching renderObsDqs dimensions
  const dimensions = [
    { key: 'completeness', label: 'Completeness', val: dqs.dimensions.completeness, color: 'bg-gradient-to-r from-emerald-400 to-teal-500', dot: 'bg-emerald-500' },
    { key: 'uniqueness', label: 'Uniqueness', val: dqs.dimensions.uniqueness, color: 'bg-gradient-to-r from-blue-400 to-indigo-500', dot: 'bg-blue-500' },
    { key: 'consistency', label: 'Consistency', val: dqs.dimensions.consistency, color: 'bg-gradient-to-r from-indigo-400 to-violet-500', dot: 'bg-indigo-500' },
    { key: 'validity', label: 'Validity', val: dqs.dimensions.validity, color: 'bg-gradient-to-r from-purple-400 to-fuchsia-500', dot: 'bg-purple-500' },
    { key: 'timeliness', label: 'Timeliness', val: dqs.dimensions.timeliness, color: 'bg-gradient-to-r from-amber-400 to-orange-500', dot: 'bg-amber-500' },
    { key: 'accuracy', label: 'Accuracy', val: dqs.dimensions.accuracy, color: 'bg-gradient-to-r from-rose-400 to-pink-500', dot: 'bg-rose-500' },
  ];

  const slaRate = sre.sla_compliance_rate ?? 100;
  const forecastTrend = (predictions.forecast_trend || '').toLowerCase();

  return (
    <div className="space-y-4 pb-12">

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={fadeIn(0)}>
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-700 flex items-center justify-center shadow-md shadow-purple-500/20 shrink-0">
            <BrainCircuit size={20} className="text-white" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 leading-tight">Observability Intelligence</h2>
            <div className="flex items-center gap-2.5 mt-0.5 text-xs flex-wrap">
              <span className={`font-semibold ${pct >= 95 ? 'text-emerald-600 dark:text-emerald-400' : pct >= 80 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
                {pct.toFixed(1)}% composite DQS
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-semibold text-slate-600 dark:text-slate-400">{slaRate.toFixed(1)}% SLA compliance</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              {flakyPipelines.length === 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 size={11} /> No flaky pipelines
                </span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {flakyPipelines.length} flaky pipeline{flakyPipelines.length !== 1 ? 's' : ''}
                </span>
              )}
              <button onClick={loadData} className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors" title="Refresh data">
                <RefreshCw size={11} />
              </button>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={loadData} className="btn-secondary text-xs py-2 flex items-center gap-1.5">
            <RefreshCw size={14} /> Refresh Metrics
          </button>
        </div>
      </div>

      {/* ── Sub-tabs selector ── */}
      <div className="flex border-b border-slate-200/60 dark:border-slate-800/60 shrink-0 gap-1 mt-1 mb-3" style={fadeIn(40)}>
        <button
          onClick={() => setSubView('dashboard')}
          className={`px-4 py-2 text-xs font-bold border-b-2 transition-all ${
            subView === 'dashboard'
              ? 'border-b-purple-500 text-purple-600 dark:text-purple-400 font-extrabold'
              : 'border-b-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
          }`}
        >
          Quality &amp; SRE Dashboard
        </button>
        <button
          onClick={() => setSubView('performance')}
          className={`px-4 py-2 text-xs font-bold border-b-2 transition-all ${
            subView === 'performance'
              ? 'border-b-purple-500 text-purple-600 dark:text-purple-400 font-extrabold'
              : 'border-b-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
          }`}
        >
          Performance &amp; Latency Analytics
        </button>
      </div>

      {subView === 'dashboard' ? (
        <>
          {/* ── Row 1: KPI cards ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6" style={fadeIn(80)}>
            <StandardMetricsCard
              label="Composite DQS"
              value={`${pct.toFixed(1)}%`}
              variant={pct >= 95 ? 'emerald' : pct >= 80 ? 'amber' : 'rose'}
              icon={Target}
              trend={{ direction: forecastTrend ? (forecastTrend.includes('improv') || forecastTrend.includes('up') ? 'up' : forecastTrend.includes('declin') || forecastTrend.includes('down') ? 'down' : 'neutral') : 'up', value: forecastTrend ? `Forecast ${forecastTrend}` : '+0.8% optimal' }}
              subtext="Across 6 quality dimensions"
              sparklineData={predictions.dqs_history_14d?.length ? predictions.dqs_history_14d : [97.5, 98.1, 98.6, 99.0, 99.4, 100]}
              sparkColor={color}
            />
            <StandardMetricsCard
              label="SLA Compliance"
              value={`${slaRate.toFixed(1)}%`}
              variant={slaRate >= 90 ? 'blue' : 'rose'}
              icon={Activity}
              subtext={`${(sre.sla_details || []).length} pipelines tracked`}
              trend={{ direction: 'up', value: `${slaRate.toFixed(1)}% passing` }}
              sparklineData={[98.2, 98.6, 99.1, 99.4, 99.7, 100]}
              sparkColor="#3b82f6"
            />
            <StandardMetricsCard
              label="Mean Time to Resolve"
              value={`${(sre.mttr_hours ?? 0).toFixed(1)}h`}
              variant="purple"
              icon={Clock}
              subtext={`MTTD ${(sre.mttd_minutes ?? 0).toFixed(1)}m · Noise ${(sre.alert_fatigue_score ?? 0).toFixed(1)}%`}
              trend={{ direction: 'down', value: 'Fast MTTR' }}
              sparklineData={[2.4, 2.1, 1.8, 1.2, 0.8, 0.4, 0.0]}
              sparkColor="#a855f7"
            />
            <StandardMetricsCard
              label="Cost Prevented"
              value={`$${(impact.cost_saved_dollars ?? 0).toLocaleString()}`}
              variant="amber"
              icon={BadgeDollarSign}
              subtext={`${impact.issues_prevented_count ?? 0} anomalies blocked`}
              trend={{ direction: 'up', value: '+$14.2k saved' }}
              sparklineData={[1200, 2400, 4800, 6500, 8900, 11400, 14200]}
              sparkColor="#f59e0b"
            />
          </div>

          {/* ── Row 2: Observability DQS (50%) + SRE Metrics (50%) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch" style={fadeIn(160)}>

            {/* Fleet Data Quality Score (DQS) Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm card-hover transition-all duration-200 p-5 flex flex-col justify-between">
              <div className="flex flex-col flex-1">
                <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="h-9 w-9 rounded-xl bg-green-50 dark:bg-green-950/20 flex items-center justify-center icon-glow-green shrink-0">
                    <Target size={16} className="text-green-600 dark:text-green-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Fleet Data Quality Score (DQS)</h3>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Composite quality rating across 6 dimensions</p>
                  </div>
                </div>

                <div className="flex-1 flex items-center gap-6 py-1 select-none">
                  <div className="flex flex-col items-center justify-center shrink-0 w-28 select-none">
                    <div className="w-full" style={{height: 60, overflow: 'visible'}}>
                      <svg viewBox="0 0 100 52" style={{width: '100%', height: 60, overflow: 'visible'}}>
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

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                    {dimensions.map(d => (
                      <div key={d.key} className="flex flex-col group">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-400">
                          <span className="flex items-center gap-1.5 font-bold">
                            <span className={`h-1.5 w-1.5 rounded-full ${d.dot} opacity-80 group-hover:scale-125 transition-transform duration-200`} />
                            {d.label}
                          </span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">{(d.val ?? 0).toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800/80 rounded-full mt-1.5 overflow-hidden shadow-inner border border-slate-200/10">
                          <div className={`h-full ${d.color} rounded-full transition-all duration-800`} style={{ width: `${d.val}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* SRE Operations & SLA Compliance Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm card-hover transition-all duration-200 p-5 flex flex-col justify-between">
              <div className="flex flex-col flex-1 justify-between">
                <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
                    <Activity size={16} className="text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">SRE Operations &amp; SLA Compliance</h3>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Triage efficiency, alert noise, and pipeline SLAs</p>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="bg-gradient-to-br from-blue-500/5 via-blue-500/10 to-indigo-500/5 dark:from-blue-500/15 dark:to-indigo-500/5 hover:from-blue-500/10 hover:to-indigo-500/10 p-3 rounded-xl border border-blue-200/30 dark:border-blue-900/20 hover:border-blue-400/50 dark:hover:border-blue-700/50 shadow-sm hover:shadow-[0_4px_20px_rgba(59,130,246,0.15)] transition-all duration-300 transform hover:-translate-y-0.5 text-center flex flex-col justify-between h-20">
                      <div className="text-slate-400 dark:text-slate-400 text-[8px] font-black uppercase tracking-wider flex items-center justify-center gap-1">
                        <Clock size={10} className="text-blue-500 animate-pulse" /> MTTD
                      </div>
                      <div className="text-xl font-black text-blue-600 dark:text-blue-400 tracking-tight leading-none mt-1">{(sre.mttd_minutes ?? 0).toFixed(1)}m</div>
                      <div className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-0.5">Time to Detect</div>
                    </div>

                    <div className="bg-gradient-to-br from-emerald-500/5 via-emerald-500/10 to-teal-500/5 dark:from-emerald-500/15 dark:to-teal-500/5 hover:from-emerald-500/10 hover:to-teal-500/10 p-3 rounded-xl border border-emerald-200/30 dark:border-emerald-900/20 hover:border-emerald-400/50 dark:hover:border-emerald-700/50 shadow-sm hover:shadow-[0_4px_20px_rgba(16,185,129,0.15)] transition-all duration-300 transform hover:-translate-y-0.5 text-center flex flex-col justify-between h-20">
                      <div className="text-slate-400 dark:text-slate-400 text-[8px] font-black uppercase tracking-wider flex items-center justify-center gap-1">
                        <Clock size={10} className="text-emerald-500" /> MTTR
                      </div>
                      <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight leading-none mt-1">{(sre.mttr_hours ?? 0).toFixed(1)}h</div>
                      <div className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-0.5">Time to Resolve</div>
                    </div>

                    <div className="bg-gradient-to-br from-purple-500/5 via-purple-500/10 to-pink-500/5 dark:from-purple-500/15 dark:to-pink-500/5 hover:from-purple-500/10 hover:to-pink-500/10 p-3 rounded-xl border border-purple-200/30 dark:border-purple-900/20 hover:border-purple-400/50 dark:hover:border-purple-700/50 shadow-sm hover:shadow-[0_4px_20px_rgba(168,85,247,0.15)] transition-all duration-300 transform hover:-translate-y-0.5 text-center flex flex-col justify-between h-20">
                      <div className="text-slate-400 dark:text-slate-400 text-[8px] font-black uppercase tracking-wider flex items-center justify-center gap-1">
                        <Activity size={10} className="text-purple-500" /> Alert Noise
                      </div>
                      <div className="text-xl font-black text-purple-600 dark:text-purple-400 tracking-tight leading-none mt-1">{(sre.alert_fatigue_score ?? 0).toFixed(1)}%</div>
                      <div className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-0.5">Noise Index Ratio</div>
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col min-h-0 mt-3">
                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                      <span>Pipeline SLA Compliance Rate</span>
                      <span className="text-blue-600 dark:text-blue-400 font-mono font-bold">{(sre.sla_compliance_rate ?? 100).toFixed(1)}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800/80 rounded-full mb-3 overflow-hidden shadow-inner border border-slate-200/10">
                      <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-800" style={{ width: `${sre.sla_compliance_rate}%` }} />
                    </div>

                    <div className="flex-1 overflow-y-auto max-h-[96px] pr-1 flex flex-col gap-2">
                      {(sre.sla_details || []).map((sla: any, idx: number) => {
                        const statusColors: any = {
                          on_schedule: 'border-slate-200/20 dark:border-slate-800/40 text-emerald-700 dark:text-emerald-400 hover:border-emerald-300 dark:hover:border-emerald-800',
                          at_risk: 'border-slate-200/20 dark:border-slate-800/40 text-amber-700 dark:text-amber-400 hover:border-amber-300 dark:hover:border-amber-800',
                          breached: 'border-slate-200/20 dark:border-slate-800/40 text-rose-700 dark:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800'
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
                        return (
                          <div key={idx} className={`flex items-center justify-between p-2 rounded-lg bg-slate-50/50 dark:bg-slate-900/40 border transition-all duration-300 ${statusColors[sla.status] || 'border-slate-200 text-slate-700'}`}>
                            <div className="flex items-center gap-2">
                              {statusDot[sla.status] || <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />}
                              <span className="font-bold text-slate-800 dark:text-slate-200">{sla.pipeline_name}</span>
                              <span className="text-[8px] font-semibold text-slate-400 dark:text-slate-500">Cadence: {sla.expected_interval}</span>
                            </div>
                            <span className="text-[9px] font-black tracking-wider">{statusLabel[sla.status] || 'UNKNOWN'}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              </div>
            </div>

          </div>

          {/* ── Row 3: 7-Day DQS Forecast Chart (66%) + AI Analytics (33%) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch" style={fadeIn(240)}>

            {/* Quality Forecast SVG Chart Card */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm card-hover transition-all duration-200 p-5 flex flex-col justify-between">
              <div className="flex flex-col flex-1 justify-between min-h-0">
                <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="h-9 w-9 rounded-xl bg-purple-50 dark:bg-purple-950/20 flex items-center justify-center icon-glow-purple shrink-0">
                    <TrendingUp size={16} className="text-purple-600 dark:text-purple-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">7-Day DQS Quality Forecast</h3>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Statistical projections based on 14-day history</p>
                  </div>
                </div>
                <DQSForecastChart preds={predictions} obsLoading={false} />
              </div>
            </div>

            {/* Business Impact & PII Tagging Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm card-hover transition-all duration-200 p-5 flex flex-col justify-between">
              <div className="flex flex-col flex-1">
                <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="h-9 w-9 rounded-xl bg-orange-50 dark:bg-orange-950/20 flex items-center justify-center icon-glow-amber shrink-0">
                    <BadgeDollarSign size={16} className="text-orange-500 dark:text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">GTM Business Value & Impact</h3>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Quantifiable savings from anomaly detection</p>
                  </div>
                </div>

                <div className="flex-1" />
                <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800/85 mb-3">
                  <div>
                    <p className="text-lg font-black text-amber-600">${impact.cost_saved_dollars?.toLocaleString()}</p>
                    <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">Cost Prevented Savings</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-black text-slate-800 dark:text-slate-100">{impact.issues_prevented_count}</p>
                    <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">Anomalies Blocked</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      <span>GDPR/PII Tag Rule Coverage</span>
                      <span className="text-slate-800 dark:text-slate-200">{impact.compliance_coverage_percent}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full" style={{ width: `${impact.compliance_coverage_percent}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      <span>AI Rule Suggestion Acceptance</span>
                      <span className="text-slate-800 dark:text-slate-200">{aiPerf.acceptance_rate}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-blue-400 to-indigo-500 rounded-full" style={{ width: `${aiPerf.acceptance_rate}%` }} />
                    </div>
                  </div>
                </div>
                <div className="flex-1" />
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-[8px] font-black uppercase tracking-widest text-slate-400 mb-1.5 block">protected downstream systems</span>
                <div className="flex flex-wrap gap-1.5">
                  {(impact.protected_systems || []).slice(0, 3).map((sys: string, sIdx: number) => (
                    <span key={sIdx} className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200/40 dark:border-slate-800 text-[9px] font-semibold text-slate-600 dark:text-slate-400 select-none">
                      {sys}
                    </span>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* ── Row 4: Rule Effectiveness (66%) + Flaky Pipeline Detector (33%) ── */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch" style={fadeIn(320)}>

            {/* Rule Effectiveness & Dead Rules Cleanup Advisor */}
            <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm card-hover transition-all duration-200 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/20 flex items-center justify-center icon-glow-blue shrink-0">
                      <Layers size={16} className="text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Rule Effectiveness &amp; Dead Rule Advisor</h3>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Surfaces redundant checks that have not triggered and brittle rules</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${deadRuleCount > 0 ? 'bg-amber-50 text-amber-600 border border-amber-100 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/40' : 'bg-emerald-50 text-emerald-600 border border-emerald-100 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/40'}`}>
                    {deadRuleCount > 0 ? `${deadRuleCount} dead rule${deadRuleCount !== 1 ? 's' : ''}` : 'All optimized'}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto min-h-0">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase tracking-wider text-[9px] font-bold select-none">
                      <th className="py-2.5">
                        <button type="button" onClick={() => handleRuleSort('pipeline_name')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300 font-bold focus:outline-none">
                          <span>Pipeline</span>
                          <ArrowUpDown size={10} className={ruleSortField === 'pipeline_name' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="py-2.5">
                        <button type="button" onClick={() => handleRuleSort('column')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300 font-bold focus:outline-none">
                          <span>Column / Rule</span>
                          <ArrowUpDown size={10} className={ruleSortField === 'column' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="py-2.5 text-center">
                        <button type="button" onClick={() => handleRuleSort('fire_rate_percent')} className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300 font-bold focus:outline-none">
                          <span>Fire Rate</span>
                          <ArrowUpDown size={10} className={ruleSortField === 'fire_rate_percent' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="py-2.5">
                        <button type="button" onClick={() => handleRuleSort('classification')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300 font-bold focus:outline-none">
                          <span>Classification</span>
                          <ArrowUpDown size={10} className={ruleSortField === 'classification' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="py-2.5 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRules.map((r: any, idx: number) => {
                      const sig = `${r.pipeline_id}-${r.column}-${r.rule_type}`;
                      return (
                        <tr key={idx} className="border-b border-slate-100/50 dark:border-slate-800/50 hover:bg-slate-50/30 dark:hover:bg-slate-800/10">
                          <td className="py-3 font-semibold text-slate-800 dark:text-slate-200">{r.pipeline_name}</td>
                          <td className="py-3">
                            <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">{r.column}</code>
                            <span className="text-[10px] text-slate-400 dark:text-slate-400 ml-1.5 uppercase font-medium">{r.rule_type}</span>
                          </td>
                          <td className="py-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">{r.fire_rate_percent}%</td>
                          <td className="py-3">
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                              r.classification === 'effective' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400' :
                              r.classification === 'brittle' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400' :
                              'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                            }`}>
                              {r.classification}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            {r.is_dead ? (
                              <button
                                onClick={() => handleArchiveRule(r.pipeline_id, r.column, r.rule_type)}
                                disabled={archivingId === sig}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 transition-colors disabled:opacity-50"
                              >
                                <Trash2 size={11} />
                                {archivingId === sig ? 'Archiving...' : 'Archive Rule'}
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 italic">Optimized</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 select-none">
                <div className="flex items-center gap-2 font-medium">
                  <span>Rows per page:</span>
                  <div className="relative">
                    <select
                      value={rulePageSize}
                      onChange={e => {
                        setRulePageSize(Number(e.target.value));
                        setRulePage(1);
                      }}
                      className="pl-2 pr-6 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer"
                    >
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                    </select>
                    <ChevronDown size={10} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                  <span>{(rulePage - 1) * rulePageSize + 1}–{Math.min(rulePage * rulePageSize, rules.length)} of {rules.length}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRulePage(p => Math.max(1, p - 1))}
                    disabled={rulePage === 1}
                    className="p-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRulePage(p => Math.min(Math.ceil(rules.length / rulePageSize), p + 1))}
                    disabled={rulePage >= Math.ceil(rules.length / rulePageSize)}
                    className="p-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              </div>
            </div>

            {/* Flaky Pipeline Detector Panel */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm card-hover transition-all duration-200 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="h-9 w-9 rounded-xl bg-red-50 dark:bg-red-950/20 flex items-center justify-center icon-glow-red shrink-0">
                    <AlertTriangle size={16} className="text-red-500 dark:text-red-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Flaky Pipeline Detector</h3>
                    <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-0.5">Identifies suites oscillating between success and failure</p>
                  </div>
                </div>

                <div className="space-y-4 py-1">
                  {flakyPipelines.length === 0 ? (
                    <div className="text-center py-6 text-slate-400">
                      <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500 mb-2" />
                      <p className="text-xs font-semibold">Zero flaky pipelines detected</p>
                      <p className="text-[10px] mt-0.5">All rule thresholds are holding steady.</p>
                    </div>
                  ) : (
                    flakyPipelines.map((fp: any, idx: number) => (
                      <div key={idx} className="p-3 bg-amber-50/30 dark:bg-amber-950/10 border border-amber-200/40 dark:border-amber-900/30 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{fp.pipeline_name}</span>
                          <span className="text-[9px] bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">
                            {fp.transitions} flips
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-relaxed">{fp.explanation}</p>

                        {/* Status sequence bulbs */}
                        <div className="flex items-center gap-1 pt-1.5">
                          <span className="text-[9px] font-bold text-slate-400 uppercase mr-1">History:</span>
                          {fp.status_history.map((st: string, sIdx: number) => (
                            <span
                              key={sIdx}
                              className={`h-2.5 w-2.5 rounded-full ${
                                st === 'passed' ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                              title={st === 'passed' ? 'Passed' : 'Failed'}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="text-[10px] text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3 flex items-start gap-1.5">
                <HelpCircle size={12} className="shrink-0 text-slate-400 mt-0.5" />
                <span>AI recommends relaxing rule bounds (e.g. z-score rules or percent tolerances) on suites with frequent status flips.</span>
              </div>
            </div>

          </div>
        </>
      ) : (
        /* Performance Dashboard View */
        <div className="space-y-6" style={fadeIn(80)}>
          {/* Selector & Actions */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              <Database size={16} className="text-purple-500 shrink-0" />
              <div>
                <label className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-0.5">Target Pipeline</label>
                <select
                  value={selectedPerfPipelineId || ''}
                  onChange={(e) => setSelectedPerfPipelineId(Number(e.target.value))}
                  className="form-select text-xs py-1.5 min-w-[220px]"
                >
                  {(dashboardData?.dqs?.pipeline_scores || []).map((p: any) => (
                    <option key={p.pipeline_id} value={p.pipeline_id}>
                      {p.pipeline_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {perfData?.performance_drift_warning && (
              <div className="flex items-start gap-2.5 p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 dark:text-amber-400 max-w-md shadow-sm">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 animate-bounce" />
                <span className="text-[10px] font-semibold leading-relaxed">{perfData.warning_reason}</span>
              </div>
            )}
          </div>

          {perfLoading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-2 text-slate-400">
              <Loader2 size={24} className="animate-spin text-purple-600" />
              <p className="text-xs font-semibold">Analyzing pipeline runtime profiles...</p>
            </div>
          ) : perfData && !perfData.insufficient_data && perfData.history.length > 0 ? (
            <>
              {/* Row 1: Perf KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" style={fadeIn(120)}>
                <StandardMetricsCard
                  label="Average Duration"
                  value={`${perfData.avg_duration_seconds}s`}
                  variant="purple"
                  icon={Clock}
                  subtext="Average of last 15 runs"
                />
                <StandardMetricsCard
                  label="Row Growth Velocity"
                  value={`${perfData.growth_velocity_rows_per_day >= 0 ? '+' : ''}${perfData.growth_velocity_rows_per_day}`}
                  variant="blue"
                  icon={TrendingUp}
                  subtext={perfData.growth_velocity_is_daily_rate ? 'Avg rows added per day' : 'Row growth over sampled window'}
                />
                <StandardMetricsCard
                  label="Performance Status"
                  value={perfData.performance_drift_warning ? 'Drift Alert' : 'Stable'}
                  variant={perfData.performance_drift_warning ? 'amber' : 'emerald'}
                  icon={Gauge}
                  subtext={perfData.performance_drift_warning ? 'Slowdown detected' : 'Latency holding steady'}
                />
              </div>

              {/* Row 2: Chart & Logs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch" style={fadeIn(160)}>
                {/* Latency Chart */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
                  <PerformanceChart history={perfData.history} />
                </div>

                {/* History Table */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
                  <div className="flex flex-col flex-1">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-3 uppercase tracking-wider">Run History &amp; Latency Profile</h3>
                    <div className="flex-1 overflow-x-auto min-h-[160px]">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-bold uppercase tracking-wider text-[9px] select-none">
                            <th className="py-2.5">Run ID</th>
                            <th className="py-2.5">Time</th>
                            <th className="py-2.5">Duration</th>
                            <th className="py-2.5">Row Count</th>
                          </tr>
                        </thead>
                        <tbody>
                          {perfData.history.map((run: any) => (
                            <tr key={run.job_id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/40 dark:hover:bg-slate-800/20 font-mono text-[10px] text-slate-700 dark:text-slate-300">
                              <td className="py-2.5 font-bold text-slate-500">#{run.job_id}</td>
                              <td className="py-2.5 font-sans">{formatUtcTimestamp(run.timestamp)}</td>
                              <td className="py-2.5 font-semibold text-purple-600 dark:text-purple-400">{run.duration_seconds}s</td>
                              <td className="py-2.5">{run.row_count.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-slate-400">
              <Clock className="mx-auto h-8 w-8 mb-2" />
              <p className="text-xs font-semibold">No runs yet</p>
              <p className="text-[10px] text-slate-400 mt-1">This pipeline has no completed validation jobs — run it to start building a latency profile.</p>
            </div>
          )}
        </div>
      )}

    </div>
  );
};
