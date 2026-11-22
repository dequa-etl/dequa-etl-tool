import os

# 1. Clean Dashboard.tsx
dash_path = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components\Dashboard.tsx"
with open(dash_path, "r", encoding="utf-8") as f:
    dash = f.read()

old_dash_kpicard = """/* ── KPI Card ───────────────────────────────────────────────────────────── */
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
    <div className="card p-5 sm:p-6 transition-all duration-200 hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 flex flex-col justify-between rounded-2xl min-h-[156px]">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.08em] dark:text-slate-400">{label}</p>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 leading-none dark:text-white tabular-nums tracking-tight">{value}</p>
          {sub && !trend && <p className="text-xs text-slate-500 mt-2.5 dark:text-slate-400 font-medium">{sub}</p>}
          {trend && (
            <div className={`inline-flex items-center gap-1.5 mt-2.5 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
              trend.dir === 'up'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                : trend.dir === 'down'
                ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            }`}>
              {trend.dir === 'up' ? <TrendingUp size={12} /> : trend.dir === 'down' ? <TrendingDown size={12} /> : null}
              <span>{trend.text}</span>
            </div>
          )}
        </div>
        <div className={`h-10 w-10 rounded-xl ${iconBg} flex items-center justify-center shrink-0 border border-slate-200/50 dark:border-slate-700/50 dark:bg-slate-800/80 ${glow}`}>
          <Icon size={18} className={iconColor} />
        </div>
      </div>
      {sparkPath ? (
        <div className="mt-3 -mx-5 sm:-mx-6 overflow-hidden" style={{ height: 44 }}>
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
};"""

if old_dash_kpicard in dash:
    dash = dash.replace(old_dash_kpicard, "")
    with open(dash_path, "w", encoding="utf-8") as f:
        f.write(dash)
    print("Removed unused KpiCard from Dashboard.tsx")
else:
    print("Dashboard.tsx KpiCard not found exactly")

# 2. Clean MetricsObservability.tsx
obs_path = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components\MetricsObservability.tsx"
with open(obs_path, "r", encoding="utf-8") as f:
    obs = f.read()

old_obs_kpicard = """/* ── KPI card (matches Dashboard KpiCard) ─────────────────────────────────── */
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
    'text-emerald-600': 'icon-glow-green',
    'text-purple-600': 'icon-glow-purple',
    'text-orange-500': 'icon-glow-amber',
    'text-amber-600': 'icon-glow-amber',
    'text-red-500': 'icon-glow-red',
    'text-teal-600': 'icon-glow-teal',
  };
  const glow = glowMap[iconColor] ?? '';

  const sparkPath = React.useMemo(() => {
    const data = (sparkData && sparkData.length >= 2) ? sparkData : [40, 48, 55, 62, 70, 78, 85];
    const W = 200; const H = 40;
    const min = Math.min(...data); const max = Math.max(...data);
    const range = max - min || 1;
    const pts = data.map((v, i) => ({
      x: (i / (data.length - 1)) * W,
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
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 pt-5 px-5 sm:pt-6 sm:px-6 pb-0 transition-all duration-200 group hover:shadow-md flex flex-col justify-between min-h-[156px]">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.08em] dark:text-slate-400">{label}</p>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 leading-none dark:text-white tabular-nums tracking-tight">{value}</p>
          {sub && !trend && <p className="text-xs text-slate-500 mt-2.5 dark:text-slate-400 font-medium">{sub}</p>}
          {trend && (
            <div className={`inline-flex items-center gap-1.5 mt-2.5 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
              trend.dir === 'up'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                : trend.dir === 'down'
                ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            }`}>
              {trend.dir === 'up' ? <TrendingUp size={12} /> : trend.dir === 'down' ? <TrendingDown size={12} /> : null}
              <span>{trend.text}</span>
            </div>
          )}
        </div>
        <div className={`h-10 w-10 rounded-xl ${iconBg} flex items-center justify-center shrink-0 border border-slate-200/50 dark:border-slate-700/50 dark:bg-slate-800/80 ${glow}`}>
          <Icon size={18} className={iconColor} />
        </div>
      </div>
      {sparkPath ? (
        <div className="mt-3 -mx-5 sm:-mx-6 overflow-hidden" style={{ height: 44 }}>
          <svg viewBox={`0 0 ${sparkPath.W} ${sparkPath.H}`} preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
            <defs>
              <linearGradient id={`obs-sg-${label.replace(/\s/g, '')}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={sparkColor} stopOpacity="0.25" />
                <stop offset="100%" stopColor={sparkColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={sparkPath.area} fill={`url(#obs-sg-${label.replace(/\s/g, '')})`} />
            <path d={sparkPath.line} fill="none" stroke={sparkColor} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      ) : <div className="h-4" />}
    </div>
  );
};"""

if old_obs_kpicard in obs:
    obs = obs.replace(old_obs_kpicard, "")
    with open(obs_path, "w", encoding="utf-8") as f:
        f.write(obs)
    print("Removed unused KpiCard from MetricsObservability.tsx")
else:
    print("MetricsObservability.tsx KpiCard not found exactly")
