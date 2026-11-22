import React, { useId } from 'react';
import { 
  TrendingUp, TrendingDown, Minus,
  Activity, BarChart2, CheckCircle2, AlertTriangle, Zap, Shield
} from 'lucide-react';

export type MetricVariant =
  | 'default' | 'neutral' | 'success' | 'warning' | 'failure' | 'info' | 'governance'
  | 'indigo' | 'blue' | 'emerald' | 'green' | 'amber' | 'yellow' | 'rose' | 'red' | 'cyan' | 'teal' | 'purple' | 'violet' | 'slate';

export interface StandardMetricsCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  trend?: {
    value: string | number;
    direction: 'up' | 'down' | 'neutral';
    isPositive?: boolean;
    label?: string;
  };
  icon?: React.ReactNode | React.ComponentType<{ size?: number; className?: string }> | any;
  variant?: MetricVariant | string;
  sparkData?: number[];
  sparklineData?: number[];
  sparkColor?: string;
  onClick?: () => void;
  className?: string;
}

const BASE_CONFIG: Record<string, {
  glow: string;
  iconBg: string;
  sparkColor: string;
  defaultData: number[];
  defaultIcon: React.ElementType;
}> = {
  default: {
    glow: 'icon-glow-blue',
    iconBg: 'bg-blue-50 dark:bg-blue-950/50 border-blue-200/60 dark:border-blue-800/60 text-blue-600 dark:text-blue-400',
    sparkColor: '#3b82f6',
    defaultData: [45, 52, 58, 62, 70, 78, 88],
    defaultIcon: Activity,
  },
  neutral: {
    glow: 'icon-glow-blue',
    iconBg: 'bg-slate-100 dark:bg-slate-800/60 border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300',
    sparkColor: '#64748b',
    defaultData: [50, 52, 51, 53, 52, 54, 55],
    defaultIcon: BarChart2,
  },
  success: {
    glow: 'icon-glow-green',
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400',
    sparkColor: '#22c55e',
    defaultData: [97.8, 98.1, 98.0, 98.3, 98.5, 98.4, 98.6],
    defaultIcon: CheckCircle2,
  },
  warning: {
    glow: 'icon-glow-amber',
    iconBg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/60 dark:border-amber-800/60 text-amber-600 dark:text-amber-400',
    sparkColor: '#f59e0b',
    defaultData: [1, 1, 0, 1, 2, 1, 2],
    defaultIcon: AlertTriangle,
  },
  failure: {
    glow: 'icon-glow-red',
    iconBg: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200/60 dark:border-rose-800/60 text-rose-600 dark:text-rose-400',
    sparkColor: '#ef4444',
    defaultData: [4, 6, 8, 12, 15, 20, 36],
    defaultIcon: AlertTriangle,
  },
  info: {
    glow: 'icon-glow-teal',
    iconBg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/60 dark:border-teal-800/60 text-teal-600 dark:text-teal-400',
    sparkColor: '#14b8a6',
    defaultData: [98.5, 98.9, 99.2, 99.4, 99.6, 99.7, 99.7],
    defaultIcon: Zap,
  },
  governance: {
    glow: 'icon-glow-purple',
    iconBg: 'bg-purple-50 dark:bg-purple-950/50 border-purple-200/60 dark:border-purple-800/60 text-purple-600 dark:text-purple-400',
    sparkColor: '#a855f7',
    defaultData: [82, 84, 85, 88, 90, 92, 94],
    defaultIcon: Shield,
  },
};

const VARIANT_MAP: Record<string, string> = {
  indigo: 'default',
  blue: 'default',
  emerald: 'success',
  green: 'success',
  amber: 'warning',
  yellow: 'warning',
  rose: 'failure',
  red: 'failure',
  cyan: 'info',
  teal: 'info',
  purple: 'governance',
  violet: 'governance',
  slate: 'neutral',
};

export const StandardMetricsCard: React.FC<StandardMetricsCardProps> = ({
  label,
  value,
  subtext,
  trend,
  icon,
  variant = 'default',
  sparkData,
  sparklineData,
  sparkColor,
  onClick,
  className = '',
}) => {
  const normalizedVariant = VARIANT_MAP[variant] || variant;
  const cfg = BASE_CONFIG[normalizedVariant] || BASE_CONFIG.default;
  const isClickable = Boolean(onClick);
  const rawId = useId();
  const gradId = `spark-grad-${rawId.replace(/:/g, '')}-${label.replace(/\s/g, '')}`;
  const effectiveSparkColor = sparkColor || cfg.sparkColor;

  const sparkPath = React.useMemo(() => {
    const data = sparkData || sparklineData || cfg.defaultData;
    if (!data || data.length < 2) return null;
    const W = 200;
    const H = 40;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const pts = data.map((v, i) => ({
      x: (i / (data.length - 1)) * W,
      y: H - ((v - min) / range) * (H - 6) - 3,
    }));
    // Catmull-Rom cubic bezier smoothing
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
  }, [sparkData, sparklineData, cfg.defaultData]);

  const targetIcon = icon || cfg.defaultIcon;
  const renderedIcon = React.useMemo(() => {
    if (!targetIcon) return null;
    if (React.isValidElement(targetIcon)) {
      return targetIcon;
    }
    if (typeof targetIcon === 'function' || (typeof targetIcon === 'object' && targetIcon !== null)) {
      const IconComponent = targetIcon as React.ElementType;
      return <IconComponent size={18} className="w-[18px] h-[18px] shrink-0" />;
    }
    return null;
  }, [targetIcon]);

  return (
    <div
      onClick={onClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      className={`card relative overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 pt-5 px-5 sm:pt-6 sm:px-6 pb-0 transition-all duration-200 hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 flex flex-col justify-between min-h-[175px] group ${
        isClickable ? 'cursor-pointer' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <span className="text-xs font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 truncate block">
            {label}
          </span>
          <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-slate-900 dark:text-white leading-none mt-2">
            {value}
          </div>
          {trend && (
            <div className={`inline-flex items-center gap-1.5 mt-2.5 px-2.5 py-1 rounded-full text-xs font-bold border shadow-xs shrink-0 ${
              trend.isPositive !== undefined
                ? (trend.isPositive
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60')
                : (trend.direction === 'down'
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60'
                    : trend.direction === 'neutral'
                    ? 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60')
            }`}>
              {trend.direction === 'up' && <TrendingUp className="w-3.5 h-3.5" />}
              {trend.direction === 'down' && <TrendingDown className="w-3.5 h-3.5" />}
              {trend.direction === 'neutral' && <Minus className="w-3.5 h-3.5 text-slate-400" />}
              <span>{trend.value}</span>
              {trend.label && <span className="text-slate-400 font-normal ml-0.5">{trend.label}</span>}
            </div>
          )}
          {subtext && !trend && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 font-medium truncate leading-relaxed">
              {subtext}
            </p>
          )}
        </div>

        {renderedIcon && (
          <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${cfg.iconBg} ${cfg.glow}`}>
            {renderedIcon}
          </div>
        )}
      </div>

      {subtext && trend && (
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-2 font-medium truncate">
          {subtext}
        </p>
      )}

      {/* Catmull-Rom Flowing Sparkline Wave */}
      {sparkPath && (
        <div className="mt-3 -mx-5 sm:-mx-6 overflow-hidden" style={{ height: 44 }}>
          <svg viewBox={`0 0 ${sparkPath.W} ${sparkPath.H}`} preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={effectiveSparkColor} stopOpacity="0.25" />
                <stop offset="100%" stopColor={effectiveSparkColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={sparkPath.area} fill={`url(#${gradId})`} />
            <path d={sparkPath.line} fill="none" stroke={effectiveSparkColor} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </div>
  );
};
