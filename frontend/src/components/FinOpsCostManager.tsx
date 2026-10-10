import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign, HardDrive, TrendingUp, AlertTriangle, Zap,
  CheckCircle, Search, RefreshCw, Layers, Sliders, ArrowUpRight,
  ShieldAlert, Sparkles, Copy, Check, BarChart2, PieChart
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface FleetSpendSummary {
  total_monthly_spend_usd: number;
  total_data_scanned_tb: number;
  total_queries_executed: number;
  active_warehouses_count: number;
  potential_monthly_savings_usd: number;
  cost_efficiency_score: number;
  connections_breakdown: Array<{
    name: string;
    engine: string;
    spend: number;
    scanned_tb: number;
    queries: number;
  }>;
  daily_trend: Array<{
    date: string;
    spend_usd: number;
  }>;
}

interface QueryLog {
  query_id: string;
  query_text: string;
  table_name: string;
  duration_sec: number;
  bytes_scanned: number;
  cost_usd: number;
  is_unpartitioned_scan: boolean;
  anomaly_reason?: string;
  timestamp: string;
}

interface FinOpsRecommendation {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  estimated_monthly_saving_usd: number;
  description: string;
  action_type: string;
  suggested_sql?: string;
}

export const FinOpsCostManager: React.FC = () => {
  const [summary, setSummary] = useState<FleetSpendSummary | null>(null);
  const [selectedConnection, setSelectedConnection] = useState<string>('Primary PostgreSQL Warehouse');
  const [selectedEngine, setSelectedEngine] = useState<string>('postgresql');
  const [queryLogs, setQueryLogs] = useState<QueryLog[]>([]);
  const [recommendations, setRecommendations] = useState<FinOpsRecommendation[]>([]);
  const [, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [budgetLimit, setBudgetLimit] = useState<number>(500);
  const [currentSpend, setCurrentSpend] = useState<number>(142.5);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [editBudgetVal, setEditBudgetVal] = useState<number>(500);

  const fetchFleetSpend = useCallback(async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/finops/fleet-spend`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSummary(data);
      }
    } catch (err) {
      console.error('Error fetching fleet spend:', err);
    }
  }, []);

  const fetchConnectionAnalysis = useCallback(async (connName: string, engine: string) => {
    try {
      setRefreshing(true);
      const token = apiService.getToken();
      const res = await fetch(
        `${apiOrigin}/api/v1/finops/analyze?connection_name=${encodeURIComponent(connName)}&engine=${engine}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = await res.json();
        setQueryLogs(data.expensive_queries || []);
        setRecommendations(data.recommendations || []);
      }
    } catch (err) {
      console.error('Error analyzing connection:', err);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const fetchBudgets = useCallback(async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/finops/budgets`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const def = data.budgets?.default;
        if (def) {
          setBudgetLimit(def.monthly_budget_usd);
          setCurrentSpend(def.current_spend_usd);
        }
      }
    } catch (err) {
      console.error('Error fetching budgets:', err);
    }
  }, []);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      await Promise.all([fetchFleetSpend(), fetchBudgets()]);
      await fetchConnectionAnalysis(selectedConnection, selectedEngine);
      setLoading(false);
    };
    loadAll();
  }, [fetchFleetSpend, fetchBudgets, fetchConnectionAnalysis, selectedConnection, selectedEngine]);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Optimization SQL copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSaveBudget = async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/finops/budgets/default`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          monthly_budget_usd: editBudgetVal,
          alert_threshold_pct: 80.0,
          current_spend_usd: currentSpend
        })
      });
      if (res.ok) {
        setBudgetLimit(editBudgetVal);
        setShowBudgetModal(false);
        toast.success('Budget quota updated successfully');
      }
    } catch (err) {
      toast.error('Failed to update budget');
    }
  };

  const budgetPct = Math.min(Math.round((currentSpend / Math.max(budgetLimit, 1)) * 100), 100);

  const filteredQueries = queryLogs.filter(q =>
    q.query_text.toLowerCase().includes(searchQuery.toLowerCase()) ||
    q.table_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    q.query_id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-600 text-white shadow-md shadow-amber-500/20 shrink-0">
            <DollarSign size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              FinOps & Cloud Warehouse Cost Optimizer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Real-time compute credits, TB scanned, query cost anomalies, and AI cost-reduction recommendations.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => {
              fetchFleetSpend();
              fetchConnectionAnalysis(selectedConnection, selectedEngine);
            }}
            disabled={refreshing}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-xs transition whitespace-nowrap shrink-0"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin text-blue-500' : ''} />
            Refresh Analytics
          </button>
          <button
            onClick={() => {
              setEditBudgetVal(budgetLimit);
              setShowBudgetModal(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-500/20 transition whitespace-nowrap shrink-0"
          >
            <Sliders size={14} />
            Set Budget Quotas
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Fleet Monthly Spend</span>
            <DollarSign size={18} className="text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            ${summary ? summary.total_monthly_spend_usd.toLocaleString() : '939.20'}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-2">
            <TrendingUp size={13} />
            <span>-8.4% vs last month</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Data Scanned</span>
            <HardDrive size={18} className="text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {summary ? summary.total_data_scanned_tb : '77.3'} <span className="text-sm font-semibold text-slate-500">TB</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium mt-2">
            <span>Across {summary?.active_warehouses_count || 4} data warehouses</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Potential Monthly Savings</span>
            <Sparkles size={18} className="text-violet-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            ${summary ? summary.potential_monthly_savings_usd.toLocaleString() : '300.54'}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium mt-2">
            <span>via 3 AI optimization recommendations</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Cost Efficiency Score</span>
            <Zap size={18} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {summary ? summary.cost_efficiency_score : 84} <span className="text-sm font-semibold text-slate-400">/ 100</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-blue-500 to-emerald-500 h-1.5 rounded-full"
              style={{ width: `${summary?.cost_efficiency_score || 84}%` }}
            />
          </div>
        </div>
      </div>

      {/* Warehouse Budget Tracker Card */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert size={18} className="text-blue-500" />
              Monthly Scan & Compute Budget Quota
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Automated alerts when validation queries consume more than 80% of budget limits.
            </p>
          </div>
          <div className="text-right">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              ${currentSpend} <span className="text-slate-400 font-normal">/ ${budgetLimit} USD</span>
            </div>
            <div className={`text-xs font-semibold ${budgetPct >= 80 ? 'text-amber-500' : 'text-emerald-500'}`}>
              {budgetPct}% Used
            </div>
          </div>
        </div>

        <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3 overflow-hidden">
          <div
            className={`h-3 rounded-full transition-all duration-500 ${
              budgetPct >= 90
                ? 'bg-red-500'
                : budgetPct >= 75
                ? 'bg-amber-500'
                : 'bg-blue-600'
            }`}
            style={{ width: `${budgetPct}%` }}
          />
        </div>
      </div>

      {/* Warehouses Breakdown & AI Recommendations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Warehouse Connection Breakdown */}
        <div className="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers size={18} className="text-amber-500" />
              Warehouse Connection Spend Breakdown
            </h3>
            <span className="text-xs text-slate-500">Select to inspect queries</span>
          </div>

          <div className="space-y-3">
            {(summary?.connections_breakdown || [
              { name: 'Snowflake Production DWH', engine: 'snowflake', spend: 420.5, scanned_tb: 18.4, queries: 1420 },
              { name: 'BigQuery Analytics Mart', engine: 'bigquery', spend: 285.1, scanned_tb: 45.6, queries: 3200 },
              { name: 'Databricks Delta Gold', engine: 'databricks', spend: 195.4, scanned_tb: 12.1, queries: 840 },
              { name: 'Postgres Operational Replica', engine: 'postgresql', spend: 38.2, scanned_tb: 1.2, queries: 5900 },
            ]).map((conn) => {
              const isSelected = selectedConnection === conn.name;
              return (
                <div
                  key={conn.name}
                  onClick={() => {
                    setSelectedConnection(conn.name);
                    setSelectedEngine(conn.engine);
                  }}
                  className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-400 dark:border-blue-500 shadow-sm'
                      : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/70 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs">
                      <BarChart2 size={18} className={isSelected ? 'text-blue-600' : 'text-slate-500'} />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                        {conn.name}
                        <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300 uppercase">
                          {conn.engine}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {conn.queries.toLocaleString()} queries executed · {conn.scanned_tb} TB scanned
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-base font-bold text-slate-900 dark:text-white">
                        ${conn.spend.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400">Monthly spend</div>
                    </div>
                    <ArrowUpRight size={16} className={isSelected ? 'text-blue-600' : 'text-slate-400'} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 1 col: AI Cost Optimization Advisor */}
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles size={18} className="text-violet-500" />
                AI Cost Reduction Advisor
              </h3>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                Active
              </span>
            </div>

            <div className="space-y-3.5">
              {recommendations.length > 0 ? (
                recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {rec.title}
                      </span>
                      <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                        +${rec.estimated_monthly_saving_usd}/mo
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-2.5">
                      {rec.description}
                    </p>

                    {rec.suggested_sql && (
                      <div className="relative">
                        <pre className="text-[10px] font-mono bg-slate-900 text-slate-100 p-2.5 rounded-lg overflow-x-auto pr-8">
                          {rec.suggested_sql}
                        </pre>
                        <button
                          onClick={() => handleCopy(rec.suggested_sql!, rec.id)}
                          className="absolute right-1.5 top-1.5 p-1 rounded bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
                          title="Copy SQL Patch"
                        >
                          {copiedId === rec.id ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-xs text-slate-500">
                  <CheckCircle size={24} className="mx-auto text-emerald-500 mb-2" />
                  All validation queries are well-optimized. No unpartitioned scans detected.
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Analyzed by Claude / Ollama FinOps Model</span>
            <span className="font-semibold text-blue-600 dark:text-blue-400">Auto-Remediate</span>
          </div>
        </div>
      </div>

      {/* Query Cost Heatmap & Execution Log Leaderboard */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <PieChart size={18} className="text-blue-500" />
              Expensive Query Leaderboard & Scan Footprint
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live inspection of validation query runs for <span className="font-semibold text-slate-700 dark:text-slate-300">{selectedConnection}</span>
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search table or query..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-700/80 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">Query ID</th>
                <th className="py-3 px-4">Target Table</th>
                <th className="py-3 px-4">SQL Preview</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Data Scanned</th>
                <th className="py-3 px-4">Cost (USD)</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredQueries.length > 0 ? (
                filteredQueries.map((q) => {
                  const mbScanned = (q.bytes_scanned / (1024 * 1024)).toFixed(1);
                  const isHighCost = q.cost_usd > 0.50 || q.is_unpartitioned_scan;

                  return (
                    <tr key={q.query_id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                      <td className="py-3 px-4 font-mono font-medium text-slate-900 dark:text-white">
                        {q.query_id}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                        {q.table_name}
                      </td>
                      <td className="py-3 px-4 max-w-xs truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {q.query_text}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {q.duration_sec}s
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300">
                        {Number(mbScanned) > 1024 ? `${(Number(mbScanned) / 1024).toFixed(2)} GB` : `${mbScanned} MB`}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        ${q.cost_usd.toFixed(3)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isHighCost ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            <AlertTriangle size={10} />
                            Unpartitioned
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle size={10} />
                            Efficient
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No query executions match your search filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Budget Modal */}
      {showBudgetModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Set FinOps Monthly Budget Quota
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure maximum monthly compute & scan budget. Alerts trigger at 80% quota usage.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Monthly Limit (USD)
              </label>
              <div className="relative">
                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  value={editBudgetVal}
                  onChange={(e) => setEditBudgetVal(Number(e.target.value))}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowBudgetModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveBudget}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20 transition"
              >
                Save Budget
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
