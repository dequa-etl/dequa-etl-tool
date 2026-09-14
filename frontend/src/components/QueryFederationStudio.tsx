import React, { useState, useEffect } from 'react';
import { Database, Zap, Play, Search, Download, Copy, Check, Terminal, Sparkles, Filter, Activity, ArrowRight } from 'lucide-react';

interface Engine {
  id: string;
  name: string;
  type: string;
  status: string;
  version: string;
  supported_sources: string[];
  memory_usage_mb: number;
  avg_latency_ms: number;
}

interface PlanStage {
  stage_id: string;
  name: string;
  source: string;
  pushdown_filters: string[];
  projected_columns: string[];
  estimated_rows_scanned: number;
  bytes_transferred_kb: number;
  duration_ms: number;
}

interface ExplainPlan {
  query: string;
  engine: string;
  optimization_strategy: string;
  total_estimated_duration_ms: number;
  total_bytes_transferred_kb: number;
  stages: PlanStage[];
  is_pushdown_optimal: boolean;
}

interface QueryResult {
  query: string;
  status: string;
  rows_returned: number;
  execution_time_ms: number;
  columns: string[];
  data: Record<string, any>[];
  engine_used: string;
  error_message?: string;
}

export const QueryFederationStudio: React.FC = () => {
  const [engines, setEngines] = useState<Engine[]>([]);
  const [querySql, setQuerySql] = useState<string>(
    `SELECT \n  r.order_id, \n  r.customer_id, \n  r.total_amount AS raw_amount, \n  s.total_amount AS staging_amount, \n  ROUND(r.total_amount - s.total_amount, 2) AS reconciliation_variance,\n  r.order_status AS raw_status,\n  s.order_status AS staging_status\nFROM raw_orders r\nJOIN staging_orders s ON r.order_id = s.order_id\nORDER BY r.order_id ASC;`
  );
  const [explainPlan, setExplainPlan] = useState<ExplainPlan | null>(null);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeSubTab, setActiveSubTab] = useState<'results' | 'plan'>('results');
  const [copiedQuery, setCopiedQuery] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>('');

  useEffect(() => {
    loadEngines();
    // Auto-run default query on mount to populate live data immediately
    runQuery();
  }, []);

  const loadEngines = async () => {
    try {
      const res = await fetch('/api/v1/query-federation/engines', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` }
      });
      if (res.ok) {
        setEngines(await res.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  const runExplain = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/query-federation/explain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ query_sql: querySql })
      });
      if (res.ok) {
        setExplainPlan(await res.json());
        setActiveSubTab('plan');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runQuery = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/query-federation/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ query_sql: querySql })
      });
      if (res.ok) {
        const data = await res.json();
        setQueryResult(data);
        setActiveSubTab('results');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const copySql = () => {
    navigator.clipboard.writeText(querySql);
    setCopiedQuery(true);
    setTimeout(() => setCopiedQuery(false), 2000);
  };

  const exportCSV = () => {
    if (!queryResult || !queryResult.data || queryResult.data.length === 0) return;
    const headers = queryResult.columns.join(',');
    const rows = queryResult.data.map(row => 
      queryResult.columns.map(c => JSON.stringify(row[c] ?? '')).join(',')
    );
    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `federated_query_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filter rows based on client-side search query
  const filteredRows = (queryResult?.data || []).filter(row => {
    if (!searchFilter.trim()) return true;
    const query = searchFilter.toLowerCase();
    return Object.values(row).some(val => String(val).toLowerCase().includes(query));
  });

  return (
    <div className="p-6 max-w-auto mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-md shadow-amber-500/20">
              <Zap className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                  Multi-Engine Query Federation & Virtual Warehouse
                </h1>
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  DuckDB In-Memory Accelerated
                </span>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Execute live zero-copy cross-source SQL queries across PostgreSQL, Virtual Lakehouses, and Streaming pipelines.
              </p>
            </div>
          </div>
        </div>

        {/* Live Engine Cluster Badges */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 shrink-0">
          {engines.slice(0, 3).map(eng => (
            <div key={eng.id} className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-xs shadow-sm flex items-center gap-2.5 min-w-[150px] shrink-0">
              <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
              <div>
                <div className="font-bold text-gray-900 dark:text-white truncate max-w-[130px]">{eng.name.replace('Live Connector: ', '')}</div>
                <div className="text-[10px] text-gray-400 font-mono">{eng.avg_latency_ms}ms avg • {eng.version.split(' ')[0]}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SQL Workbench */}
      <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-amber-500 shrink-0" />
            <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap">
              Cross-Source SQL Query Editor
            </span>
          </div>

          {/* Quick-Pick Templates */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-gray-400 mr-1 whitespace-nowrap">Live Presets:</span>
            <button
              onClick={() => setQuerySql(`SELECT \n  r.order_id, \n  r.customer_id, \n  r.total_amount AS raw_amount, \n  s.total_amount AS staging_amount, \n  ROUND(r.total_amount - s.total_amount, 2) AS reconciliation_variance,\n  r.order_status AS raw_status,\n  s.order_status AS staging_status\nFROM raw_orders r\nJOIN staging_orders s ON r.order_id = s.order_id\nORDER BY r.order_id ASC;`)}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/40 dark:hover:text-amber-300 transition-colors border border-gray-200 dark:border-gray-700 font-medium whitespace-nowrap shrink-0"
            >
              Order Parity (raw vs staging)
            </button>
            <button
              onClick={() => setQuerySql(`SELECT \n  c.customer_id, \n  c.full_name, \n  c.email, \n  c.country, \n  COUNT(r.order_id) AS total_orders, \n  COALESCE(SUM(r.total_amount), 0.0) AS total_spent_usd\nFROM dim_customers c\nLEFT JOIN raw_orders r ON c.customer_id = r.customer_id\nGROUP BY c.customer_id, c.full_name, c.email, c.country\nORDER BY total_spent_usd DESC;`)}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/40 dark:hover:text-amber-300 transition-colors border border-gray-200 dark:border-gray-700 font-medium whitespace-nowrap shrink-0"
            >
              Customer 360 Aggregation
            </button>
            <button
              onClick={() => setQuerySql(`SELECT * FROM bronze_sales LIMIT 25;`)}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/40 dark:hover:text-amber-300 transition-colors border border-gray-200 dark:border-gray-700 font-medium whitespace-nowrap shrink-0"
            >
              Bronze Sales
            </button>
          </div>
        </div>

        {/* Live Tables Quick Insert Chips */}
        <div className="flex items-center gap-1.5 flex-wrap text-xs text-gray-400">
          <span>Active Tables:</span>
          {["raw_orders", "staging_orders", "dim_customers", "bronze_sales", "shopfast_customers"].map(tbl => (
            <button
              key={tbl}
              onClick={() => setQuerySql(prev => prev + `\n-- Inspect table\nSELECT * FROM ${tbl} LIMIT 10;`)}
              className="px-2 py-0.5 rounded bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 font-mono text-[11px] text-gray-600 dark:text-gray-400 hover:text-amber-600 dark:hover:text-amber-400"
            >
              +{tbl}
            </button>
          ))}
        </div>

        {/* Query Editor Container */}
        <div className="relative rounded-xl overflow-hidden border border-gray-800 bg-gray-950 shadow-inner">
          <textarea
            value={querySql}
            onChange={e => setQuerySql(e.target.value)}
            rows={7}
            className="w-full text-xs p-4 bg-transparent text-emerald-400 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500 leading-relaxed resize-y"
            spellCheck={false}
          />
          <button
            onClick={copySql}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-gray-800 text-gray-400 hover:text-white transition-colors"
            title="Copy SQL"
          >
            {copiedQuery ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        {/* Workbench Footer Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-700">
            <button
              onClick={() => setActiveSubTab('results')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${activeSubTab === 'results'
                  ? 'bg-white dark:bg-gray-900 text-amber-600 dark:text-amber-400 shadow-sm'
                  : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
                }`}
            >
              Query Results {queryResult ? `(${queryResult.rows_returned})` : ''}
            </button>
            <button
              onClick={() => setActiveSubTab('plan')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${activeSubTab === 'plan'
                  ? 'bg-white dark:bg-gray-900 text-amber-600 dark:text-amber-400 shadow-sm'
                  : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
                }`}
            >
              Execution Plan (DAG)
            </button>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
            <button
              onClick={runExplain}
              disabled={loading}
              className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 text-xs font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              {loading ? 'Analyzing...' : 'Explain Plan'}
            </button>
            <button
              onClick={runQuery}
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 flex items-center gap-2 disabled:opacity-50 transition-all whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {loading ? 'Executing DuckDB...' : 'Execute Federated Query'}
            </button>
          </div>
        </div>
      </div>

      {/* Results View */}
      {activeSubTab === 'results' && (
        <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          {queryResult ? (
            <div className="space-y-4">
              {/* Telemetry Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-xs">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-300">
                    <Database className="h-4 w-4 text-emerald-500" />
                    Engine: <strong className="text-gray-900 dark:text-white font-mono">{queryResult.engine_used}</strong>
                  </span>
                  <span className="text-gray-300 dark:text-gray-700">•</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    ⚡ {queryResult.execution_time_ms} ms
                  </span>
                  <span className="text-gray-300 dark:text-gray-700">•</span>
                  <span className="text-gray-600 dark:text-gray-400">
                    {queryResult.rows_returned} live records returned
                  </span>
                </div>

                {/* Filter and Export */}
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Filter results..."
                      value={searchFilter}
                      onChange={e => setSearchFilter(e.target.value)}
                      className="pl-8 pr-3 py-1 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                  <button
                    onClick={exportCSV}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 text-xs font-semibold flex items-center gap-1"
                    title="Export CSV"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              {/* Data Table */}
              {queryResult.error_message ? (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  <strong>Query Error:</strong> {queryResult.error_message}
                </div>
              ) : (
                <div className="border border-gray-200 dark:border-gray-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 dark:bg-gray-800/80 text-gray-500 font-semibold border-b border-gray-200 dark:border-gray-700">
                      <tr>
                        {queryResult.columns.map(col => (
                          <th key={col} className="p-3 font-mono text-[11px] uppercase tracking-wider text-gray-600 dark:text-gray-400">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800 font-mono text-[11px]">
                      {filteredRows.length > 0 ? (
                        filteredRows.map((row, i) => (
                          <tr key={i} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/50 transition-colors">
                            {queryResult.columns.map((col, cIdx) => {
                              const val = row[col];
                              const isVariance = col.toLowerCase().includes('variance');
                              const isNum = typeof val === 'number';
                              const formatted = isNum ? val.toFixed(2) : String(val ?? '');

                              return (
                                <td key={cIdx} className="p-3 text-gray-800 dark:text-gray-200 whitespace-nowrap">
                                  {isVariance && isNum ? (
                                    val !== 0 ? (
                                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-bold">
                                        {formatted}
                                      </span>
                                    ) : (
                                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">0.00</span>
                                    )
                                  ) : (
                                    formatted
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={queryResult.columns.length} className="p-8 text-center text-gray-400">
                            No rows matching &quot;{searchFilter}&quot;
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-12 space-y-2">
              <Zap className="h-8 w-8 text-gray-300 dark:text-gray-700 mx-auto" />
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Ready to execute query</p>
              <p className="text-xs text-gray-400">Click <strong>Execute Federated Query</strong> to query live tables with in-memory DuckDB acceleration.</p>
            </div>
          )}
        </div>
      )}

      {/* Execution Plan View */}
      {activeSubTab === 'plan' && explainPlan && (
        <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">Distributed Execution Plan (DAG)</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-mono mt-0.5">{explainPlan.engine} • {explainPlan.optimization_strategy}</p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              ✓ Zero-Copy Pushdown Optimal ({explainPlan.total_estimated_duration_ms} ms)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {explainPlan.stages.map(stg => (
              <div key={stg.stage_id} className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                    {stg.stage_id}
                  </span>
                  <span className="font-bold text-gray-700 dark:text-gray-300">{stg.duration_ms} ms</span>
                </div>
                <h4 className="font-semibold text-gray-900 dark:text-white">{stg.name}</h4>
                <p className="text-[11px] text-gray-500 font-mono">{stg.source}</p>
                <div className="pt-2 border-t border-gray-200 dark:border-gray-700 text-[11px] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Rows Scanned:</span>
                    <strong className="text-gray-800 dark:text-gray-200">{stg.estimated_rows_scanned}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Network Transfer:</span>
                    <strong className="text-gray-800 dark:text-gray-200">{stg.bytes_transferred_kb} KB</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default QueryFederationStudio;
