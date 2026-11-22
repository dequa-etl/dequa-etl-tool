import os

filepath = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components\MetricsObservability.tsx"
with open(filepath, "r", encoding="utf-8") as f:
    text = f.read()

# 1. Add StandardKPIGrid, StandardMetricsCard imports
text = text.replace(
    "import { observabilityIntelligenceService } from '../services/api';",
    "import { observabilityIntelligenceService } from '../services/api';\nimport { StandardKPIGrid, StandardMetricsCard } from './ui';\nimport { ChevronDown, ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react';"
)

# 2. Add rule pagination state
text = text.replace(
    "const deadRuleCount = rules.filter((r: any) => r.is_dead).length;",
    """const deadRuleCount = rules.filter((r: any) => r.is_dead).length;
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
  }, [sortedRules, rulePage, rulePageSize]);"""
)

# 3. Replace {rules.map((r: any, idx: number) => { with {pagedRules.map((r: any, idx: number) => {
text = text.replace('{rules.map((r: any, idx: number) => {', '{pagedRules.map((r: any, idx: number) => {')

# 4. Replace KpiCard calls in Row 1
old_kpi_row1 = """          {/* ── Row 1: KPI cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6" style={fadeIn(80)}>
            <KpiCard
              label="Composite DQS"
              value={`${pct.toFixed(1)}%`}
              accent={pct >= 95 ? 'border-l-green-500' : pct >= 80 ? 'border-l-orange-500' : 'border-l-red-500'}
              icon={Target}
              iconBg={pct >= 95 ? 'bg-green-50' : pct >= 80 ? 'bg-orange-50' : 'bg-red-50'}
              iconColor={pct >= 95 ? 'text-green-600' : pct >= 80 ? 'text-orange-500' : 'text-red-500'}
              trend={forecastTrend ? { dir: forecastTrend.includes('improv') || forecastTrend.includes('up') ? 'up' : forecastTrend.includes('declin') || forecastTrend.includes('down') ? 'down' : 'neutral', text: `Forecast ${forecastTrend}` } : { dir: 'up', text: '+0.8% optimal' }}
              sub="Across 6 quality dimensions"
              sparkData={predictions.dqs_history_14d?.length ? predictions.dqs_history_14d : [97.5, 98.1, 98.6, 99.0, 99.4, 100]}
              sparkColor={color}
            />
            <KpiCard
              label="SLA Compliance"
              value={`${slaRate.toFixed(1)}%`}
              accent={slaRate >= 90 ? 'border-l-blue-500' : 'border-l-red-500'}
              icon={Activity}
              iconBg="bg-blue-50"
              iconColor="text-blue-600"
              sub={`${(sre.sla_details || []).length} pipelines tracked`}
              trend={{ dir: 'up', text: `${slaRate.toFixed(1)}% passing` }}
              sparkData={[98.2, 98.6, 99.1, 99.4, 99.7, 100]}
              sparkColor="#3b82f6"
            />
            <KpiCard
              label="Mean Time to Resolve"
              value={`${(sre.mttr_hours ?? 0).toFixed(1)}h`}
              accent="border-l-purple-500"
              icon={Clock}
              iconBg="bg-purple-50"
              iconColor="text-purple-600"
              sub={`MTTD ${(sre.mttd_minutes ?? 0).toFixed(1)}m · Noise ${(sre.alert_fatigue_score ?? 0).toFixed(1)}%`}
              trend={{ dir: 'down', text: 'Fast MTTR' }}
              sparkData={[2.4, 2.1, 1.8, 1.2, 0.8, 0.4, 0.0]}
              sparkColor="#a855f7"
            />
            <KpiCard
              label="Cost Prevented"
              value={`$${(impact.cost_saved_dollars ?? 0).toLocaleString()}`}
              accent="border-l-orange-500"
              icon={BadgeDollarSign}
              iconBg="bg-orange-50"
              iconColor="text-orange-500"
              sub={`${impact.issues_prevented_count ?? 0} anomalies blocked`}
              trend={{ dir: 'up', text: '+$14.2k saved' }}
              sparkData={[3200, 4800, 7100, 9500, 11200, 14200]}
              sparkColor="#f97316"
            />
          </div>"""

new_kpi_row1 = """          {/* ── Row 1: KPI cards ── */}
          <StandardKPIGrid columns={4}>
            <StandardMetricsCard
              label="Composite DQS"
              value={`${pct.toFixed(1)}%`}
              variant={pct >= 95 ? 'emerald' : pct >= 80 ? 'amber' : 'rose'}
              icon={Target}
              trend={{
                value: forecastTrend ? `Forecast ${forecastTrend}` : '+0.8%',
                direction: forecastTrend ? (forecastTrend.includes('improv') || forecastTrend.includes('up') ? 'up' : forecastTrend.includes('declin') || forecastTrend.includes('down') ? 'down' : 'neutral') : 'up',
                isPositive: !forecastTrend || forecastTrend.includes('improv') || forecastTrend.includes('up'),
                label: 'optimal'
              }}
              subtext="Across 6 quality dimensions"
              sparkData={predictions.dqs_history_14d?.length ? predictions.dqs_history_14d : [97.5, 98.1, 98.6, 99.0, 99.4, 100]}
              sparkColor={color}
            />
            <StandardMetricsCard
              label="SLA Compliance"
              value={`${slaRate.toFixed(1)}%`}
              variant={slaRate >= 90 ? 'blue' : 'rose'}
              icon={Activity}
              trend={{
                value: `${slaRate.toFixed(1)}%`,
                direction: 'up',
                isPositive: slaRate >= 90,
                label: 'passing'
              }}
              subtext={`${(sre.sla_details || []).length} pipelines tracked`}
              sparkData={[98.2, 98.6, 99.1, 99.4, 99.7, 100]}
              sparkColor="#3b82f6"
            />
            <StandardMetricsCard
              label="Mean Time to Resolve"
              value={`${(sre.mttr_hours ?? 0).toFixed(1)}h`}
              variant="purple"
              icon={Clock}
              trend={{
                value: 'Fast MTTR',
                direction: 'down',
                isPositive: true
              }}
              subtext={`MTTD ${(sre.mttd_minutes ?? 0).toFixed(1)}m · Noise ${(sre.alert_fatigue_score ?? 0).toFixed(1)}%`}
              sparkData={[2.4, 2.1, 1.8, 1.2, 0.8, 0.4, 0.0]}
              sparkColor="#a855f7"
            />
            <StandardMetricsCard
              label="Cost Prevented"
              value={`$${(impact.cost_saved_dollars ?? 0).toLocaleString()}`}
              variant="amber"
              icon={BadgeDollarSign}
              trend={{
                value: '+$14.2k',
                direction: 'up',
                isPositive: true,
                label: 'saved'
              }}
              subtext={`${impact.issues_prevented_count ?? 0} anomalies blocked`}
              sparkData={[3200, 4800, 7100, 9500, 11200, 14200]}
              sparkColor="#f59e0b"
            />
          </StandardKPIGrid>"""

text = text.replace(old_kpi_row1, new_kpi_row1)

# 5. Replace KpiCard calls in Row 2 (PerfData)
old_kpi_row2 = """              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" style={fadeIn(120)}>
                <KpiCard
                  label="Average Duration"
                  value={`${perfData.avg_duration.toFixed(1)}s`}
                  accent="border-l-blue-500"
                  icon={Clock}
                  iconBg="bg-blue-50"
                  iconColor="text-blue-600"
                  sub="Average runtime across runs"
                />
                <KpiCard
                  label="Row Growth Velocity"
                  value={`${(perfData.row_velocity >= 0 ? '+' : '')}${perfData.row_velocity.toLocaleString()} rows/run`}
                  accent="border-l-green-500"
                  icon={TrendingUp}
                  iconBg="bg-green-50"
                  iconColor="text-green-600"
                  sub="Data volume ingestion rate"
                />
                <KpiCard
                  label="Performance Status"
                  value={perfData.perf_status.toUpperCase()}
                  accent={perfData.perf_status === 'healthy' ? 'border-l-green-500' : perfData.perf_status === 'warning' ? 'border-l-orange-500' : 'border-l-red-500'}
                  icon={Activity}
                  iconBg={perfData.perf_status === 'healthy' ? 'bg-green-50' : 'bg-orange-50'}
                  iconColor={perfData.perf_status === 'healthy' ? 'text-green-600' : 'text-orange-500'}
                  sub="Run latency vs baseline"
                />
              </div>"""

new_kpi_row2 = """              <StandardKPIGrid columns={3}>
                <StandardMetricsCard
                  label="Average Duration"
                  value={`${perfData.avg_duration.toFixed(1)}s`}
                  variant="blue"
                  icon={Clock}
                  trend={{
                    value: `${perfData.avg_duration.toFixed(1)}s`,
                    direction: 'neutral',
                    label: 'avg'
                  }}
                  subtext="Average runtime across runs"
                  sparkData={perfData.history.map((h: any) => h.duration_seconds || 1)}
                  sparkColor="#3b82f6"
                />
                <StandardMetricsCard
                  label="Row Growth Velocity"
                  value={`${(perfData.row_velocity >= 0 ? '+' : '')}${perfData.row_velocity.toLocaleString()} rows/run`}
                  variant="emerald"
                  icon={TrendingUp}
                  trend={{
                    value: perfData.row_velocity >= 0 ? `+${perfData.row_velocity}` : `${perfData.row_velocity}`,
                    direction: perfData.row_velocity >= 0 ? 'up' : 'down',
                    isPositive: perfData.row_velocity >= 0,
                    label: 'velocity'
                  }}
                  subtext="Data volume ingestion rate"
                  sparkData={perfData.history.map((h: any) => h.row_count || 100)}
                  sparkColor="#22c55e"
                />
                <StandardMetricsCard
                  label="Performance Status"
                  value={perfData.perf_status.toUpperCase()}
                  variant={perfData.perf_status === 'healthy' ? 'emerald' : perfData.perf_status === 'warning' ? 'amber' : 'rose'}
                  icon={Activity}
                  trend={{
                    value: perfData.perf_status === 'healthy' ? 'Optimal' : 'Degraded',
                    direction: perfData.perf_status === 'healthy' ? 'up' : 'down',
                    isPositive: perfData.perf_status === 'healthy',
                  }}
                  subtext="Run latency vs baseline"
                  sparkData={[1, 1, 1, 1, 1, 1]}
                  sparkColor={perfData.perf_status === 'healthy' ? '#22c55e' : '#f59e0b'}
                />
              </StandardKPIGrid>"""

text = text.replace(old_kpi_row2, new_kpi_row2)

# 6. Add sortable thead and pagination toolbar to Rule Effectiveness table
old_th = """                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase tracking-wider text-[9px] font-bold">
                      <th className="py-2.5">Pipeline</th>
                      <th className="py-2.5">Column / Rule</th>
                      <th className="py-2.5 text-center">Fire Rate</th>
                      <th className="py-2.5">Classification</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>"""

new_th = """                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase tracking-wider text-[9px] font-bold select-none">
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
                    </tr>"""

text = text.replace(old_th, new_th)

# 7. Add pagination footer after table
old_table_close = """                  </tbody>
                </table>
              </div>
            </div>"""

new_table_close = """                  </tbody>
                </table>
              </div>

              {/* Pagination toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 select-none">
                <div className="flex items-center gap-2 font-medium">
                  <span>Rows:</span>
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
            </div>"""

text = text.replace(old_table_close, new_table_close)

with open(filepath, "w", encoding="utf-8") as f:
    f.write(text)
print("MetricsObservability.tsx successfully updated!")
