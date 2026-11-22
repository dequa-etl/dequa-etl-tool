import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Database, Zap, Play, Search, Download, Copy, Check, Terminal,
  History, Bookmark, ChevronRight, ChevronDown, Table2, Trash2,
  Sparkles, Layers, RefreshCw, AlertTriangle, Cpu, ExternalLink
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { trackAnalytics } from '../utils/featureFlags';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

export type SQLEngineMode = 'direct' | 'federated';

interface SavedQuery {
  id: string;
  title: string;
  query: string;
  mode: SQLEngineMode;
  connectionId?: number;
}

interface QueryHistoryItem {
  id: string;
  timestamp: string;
  query: string;
  mode: SQLEngineMode;
  success: boolean;
  timeMs?: number;
  rowsCount?: number;
  engineUsed?: string;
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

interface SQLStudioProps {
  currentUser?: { tenant_id?: number } | null;
  initialMode?: SQLEngineMode;
  onNavigateTab?: (tab: string) => void;
}

export const SQLStudio: React.FC<SQLStudioProps> = ({
  currentUser,
  initialMode = 'direct',
  onNavigateTab
}) => {
  const [mode, setMode] = useState<SQLEngineMode>(initialMode);
  const [connections, setConnections] = useState<any[]>([]);
  const [selectedConnectionId, setSelectedConnectionId] = useState<number | null>(null);

  // Schema tree state (Direct mode)
  const [tables, setTables] = useState<string[]>([]);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemas, setSchemas] = useState<string[]>(['public']);
  const [selectedSchema, setSelectedSchema] = useState<string>('public');
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});
  const [tableColumns, setTableColumns] = useState<Record<string, { name: string; type: string }[]>>({});

  // Query editor state
  const [query, setQuery] = useState(() => {
    return initialMode === 'federated'
      ? `SELECT \n  r.order_id, \n  r.customer_id, \n  r.total_amount AS raw_amount, \n  s.total_amount AS staging_amount, \n  ROUND(r.total_amount - s.total_amount, 2) AS variance\nFROM raw_orders r\nJOIN staging_orders s ON r.order_id = s.order_id\nLIMIT 50;`
      : `SELECT * FROM bronze_sales LIMIT 50;`;
  });

  const [loading, setLoading] = useState(false);
  const [queryError, setQueryError] = useState('');
  const [queryResult, setQueryResult] = useState<{ columns: string[]; rows: any[]; execution_time_ms: number; engine_used?: string } | null>(null);
  const [explainPlan, setExplainPlan] = useState<ExplainPlan | null>(null);
  const [activeBottomTab, setActiveBottomTab] = useState<'results' | 'plan' | 'history' | 'saved'>('results');

  const sqlResultColumns: ColumnDef<any>[] = useMemo(() => {
    if (!queryResult?.columns) return [];
    return queryResult.columns.map(c => ({
      key: c,
      header: c,
      sortable: true,
      render: (row: any) => (
        <span className="font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
          {row[c] !== null && row[c] !== undefined ? String(row[c]) : <span className="opacity-40 italic">null</span>}
        </span>
      ),
    }));
  }, [queryResult]);

  // Library & History state
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>(() => {
    try {
      const saved = localStorage.getItem('dequa_sql_saved_queries');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [history, setHistory] = useState<QueryHistoryItem[]>(() => {
    try {
      const hist = localStorage.getItem('dequa_sql_query_history');
      return hist ? JSON.parse(hist) : [];
    } catch { return []; }
  });

  const [copiedQuery, setCopiedQuery] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  // Load database connections
  useEffect(() => {
    const fetchConnections = async () => {
      try {
        const res = await apiService.getConnections(currentUser?.tenant_id ?? 1);
        const items = Array.isArray(res) ? res : ((res as any)?.items || []);
        setConnections(items);
        if (items.length > 0 && !selectedConnectionId) {
          setSelectedConnectionId(items[0].id);
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchConnections();
  }, [currentUser, selectedConnectionId]);

  // Load schemas & tables when connection changes
  useEffect(() => {
    if (mode === 'direct' && selectedConnectionId) {
      loadSchemas(selectedConnectionId);
    }
  }, [selectedConnectionId, mode]);

  const loadSchemas = async (connId: number) => {
    setSchemaLoading(true);
    try {
      const token = localStorage.getItem('dequa_token');
      const res = await fetch(`${apiOrigin}/api/v1/connections/${connId}/schemas`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        const schemaList = Array.isArray(data) ? data : (data.schemas || ['public']);
        setSchemas(schemaList);
        setSelectedSchema(schemaList[0] || 'public');
        loadTables(connId, schemaList[0] || 'public');
      } else {
        setSchemas(['public']);
        loadTables(connId, 'public');
      }
    } catch {
      setSchemas(['public']);
      loadTables(connId, 'public');
    } finally {
      setSchemaLoading(false);
    }
  };

  const loadTables = async (connId: number, schema: string) => {
    setSchemaLoading(true);
    try {
      const token = localStorage.getItem('dequa_token');
      const res = await fetch(`${apiOrigin}/api/v1/connections/${connId}/tables?schema=${schema}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        setTables(Array.isArray(data) ? data : (data.tables || []));
      } else {
        setTables([]);
      }
    } catch {
      setTables([]);
    } finally {
      setSchemaLoading(false);
    }
  };

  const toggleTableColumns = async (tableName: string) => {
    if (expandedTables[tableName]) {
      setExpandedTables(prev => ({ ...prev, [tableName]: false }));
      return;
    }
    setExpandedTables(prev => ({ ...prev, [tableName]: true }));
    if (!tableColumns[tableName] && selectedConnectionId) {
      try {
        const token = localStorage.getItem('dequa_token');
        const res = await fetch(
          `${apiOrigin}/api/v1/connections/${selectedConnectionId}/tables/${tableName}/columns?schema=${selectedSchema}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        if (res.ok) {
          const data = await res.json();
          setTableColumns(prev => ({ ...prev, [tableName]: data.columns || [] }));
        }
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Run Query handler
  const executeQuery = async () => {
    if (!query.trim() || loading) return;
    setLoading(true);
    setQueryError('');
    const startTime = performance.now();

    try {
      let resultData: any = null;

      if (mode === 'direct') {
        if (!selectedConnectionId) {
          throw new Error('Please select a database connection first.');
        }
        const token = localStorage.getItem('dequa_token');
        const res = await fetch(`${apiOrigin}/api/v1/connections/${selectedConnectionId}/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ query, limit: 100 })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Query execution failed with status ${res.status}`);
        }
        resultData = await res.json();
      } else {
        // Federated Virtual Engine (DuckDB)
        const token = localStorage.getItem('dequa_token');
        const res = await fetch(`${apiOrigin}/api/v1/query-federation/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ query_sql: query })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Federation execution failed with status ${res.status}`);
        }
        const fedData = await res.json();
        resultData = {
          columns: fedData.columns || Object.keys(fedData.data?.[0] || {}),
          rows: fedData.data || [],
          execution_time_ms: fedData.execution_time_ms || Math.round(performance.now() - startTime),
          engine_used: fedData.engine_used || 'DuckDB 1.0 (Vectorized In-Memory)'
        };
      }

      const elapsed = Math.round(performance.now() - startTime);
      const formattedResult = {
        columns: resultData.columns || (resultData.rows?.[0] ? Object.keys(resultData.rows[0]) : []),
        rows: resultData.rows || [],
        execution_time_ms: resultData.execution_time_ms || elapsed,
        engine_used: mode === 'federated' ? (resultData.engine_used || 'DuckDB Vectorized') : 'Native Pushdown'
      };

      setQueryResult(formattedResult);
      setActiveBottomTab('results');

      // Record History
      const histItem: QueryHistoryItem = {
        id: `q-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        query,
        mode,
        success: true,
        timeMs: formattedResult.execution_time_ms,
        rowsCount: formattedResult.rows.length,
        engineUsed: formattedResult.engine_used
      };
      setHistory(prev => {
        const next = [histItem, ...prev.slice(0, 49)];
        localStorage.setItem('dequa_sql_query_history', JSON.stringify(next));
        return next;
      });

      trackAnalytics('sql_studio_query_executed', {
        mode,
        duration_ms: formattedResult.execution_time_ms,
        rows_count: formattedResult.rows.length
      });

    } catch (err: any) {
      setQueryError(err.message || 'Execution error');
      setActiveBottomTab('results');
    } finally {
      setLoading(false);
    }
  };

  // Run Explain Plan (Federated)
  const runExplainPlan = async () => {
    if (!query.trim() || loading) return;
    setLoading(true);
    setQueryError('');
    try {
      const token = localStorage.getItem('dequa_token');
      const res = await fetch(`${apiOrigin}/api/v1/query-federation/explain`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ query_sql: query })
      });
      if (res.ok) {
        const data = await res.json();
        setExplainPlan(data);
        setActiveBottomTab('plan');
      }
    } catch (err: any) {
      setQueryError(err.message || 'Failed to generate explain plan');
    } finally {
      setLoading(false);
    }
  };

  // Export Results
  const exportCsv = () => {
    if (!queryResult || queryResult.rows.length === 0) return;
    const cols = queryResult.columns;
    const csvLines = [cols.join(',')];
    queryResult.rows.forEach(r => {
      const line = cols.map(c => {
        const val = r[c] ?? '';
        return typeof val === 'string' && val.includes(',') ? `"${val}"` : String(val);
      }).join(',');
      csvLines.push(line);
    });
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dequa_query_export_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Export Complete', 'Exported query results to CSV.');
  };

  // Trigger AI Assistant for current query
  const askAICopilot = () => {
    window.dispatchEvent(new CustomEvent('dequa:ai-drawer-prompt', {
      detail: {
        persona: 'sql',
        prompt: `Please optimize and explain the following ${mode === 'federated' ? 'federated cross-source' : 'database'} query:\n\n\`\`\`sql\n${query}\n\`\`\``
      }
    }));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Execution Engine"
          value={mode === 'direct' ? 'DB Pushdown' : 'DuckDB Vectorized'}
          subtext={mode === 'direct' ? 'Native dialect query' : 'Cross-source SQL engine'}
          trend={{ direction: 'neutral', value: mode.toUpperCase(), isPositive: true }}
          icon={<Database size={18} />}
          variant={mode === 'direct' ? 'default' : 'governance'}
        />
        <StandardMetricsCard
          label="Query Latency"
          value={queryResult?.execution_time_ms ? `${queryResult.execution_time_ms.toFixed(1)}ms` : '< 10ms'}
          subtext="Sub-second response time"
          trend={{ direction: 'up', value: 'High Speed', isPositive: true }}
          icon={<Zap size={18} />}
          variant="success"
        />
        <StandardMetricsCard
          label="Rows Returned"
          value={queryResult?.rows?.length || 0}
          subtext="Result set cardinality"
          trend={{ direction: 'neutral', value: `${queryResult?.columns?.length || 0} cols`, isPositive: true }}
          icon={<Table2 size={18} />}
          variant="info"
        />
        <StandardMetricsCard
          label="Discovered Schemas"
          value={`${tables.length} Tables`}
          subtext="Auto-mapped database catalog"
          trend={{ direction: 'up', value: 'Live Mapped', isPositive: true }}
          icon={<Terminal size={18} />}
          variant="warning"
        />
      </StandardKPIGrid>

      <div className="flex flex-col h-[calc(100vh-280px)] min-h-[500px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden font-sans">
      
      {/* Studio Header & Mode Switcher */}
      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
        
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-sm">
            <Terminal size={16} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              SQL Studio
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 font-bold border border-blue-200 dark:border-blue-800">
                UNIFIED ENGINE
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'direct' ? 'Direct database pushdown execution' : 'Zero-copy cross-source DuckDB vectorized federation'}
            </p>
          </div>
        </div>

        {/* Engine Mode Toggle Selector */}
        <div className="flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 border border-slate-300/60 dark:border-slate-700">
          <button
            onClick={() => setMode('direct')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              mode === 'direct'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Database size={13} />
            <span>Database Pushdown</span>
          </button>
          <button
            onClick={() => setMode('federated')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              mode === 'federated'
                ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Zap size={13} />
            <span>Virtual Warehouse (DuckDB)</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {mode === 'direct' && (
            <select
              value={selectedConnectionId ?? ''}
              onChange={e => setSelectedConnectionId(Number(e.target.value))}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              {connections.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.db_type})</option>
              ))}
            </select>
          )}

          {mode === 'federated' && (
            <button
              onClick={runExplainPlan}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 transition-colors"
            >
              <Cpu size={13} />
              <span>Explain Plan</span>
            </button>
          )}

          <button
            onClick={askAICopilot}
            title="Ask Dequa AI Copilot (Cmd+J)"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 transition-colors"
          >
            <Sparkles size={13} />
            <span>AI Copilot</span>
          </button>

          <button
            onClick={executeQuery}
            disabled={loading}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white transition-all shadow-sm ${
              loading
                ? 'bg-blue-400 cursor-wait'
                : 'bg-blue-600 hover:bg-blue-700 active:scale-95'
            }`}
          >
            <Play size={13} />
            <span>{loading ? 'Running...' : 'Run Query'}</span>
          </button>
        </div>

      </div>

      {/* Main Studio Body: Sidebar Schema + Editor + Results */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        
        {/* Left Explorer (Direct Mode Only) */}
        {mode === 'direct' && (
          <div className="w-64 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 flex flex-col shrink-0">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Database Explorer</span>
              <button
                onClick={() => selectedConnectionId && loadSchemas(selectedConnectionId)}
                className="text-slate-400 hover:text-slate-600"
              >
                <RefreshCw size={12} className={schemaLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {tables.map(tbl => (
                <div key={tbl}>
                  <button
                    onClick={() => toggleTableColumns(tbl)}
                    className="flex items-center justify-between w-full px-2 py-1.5 rounded text-xs text-left hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Table2 size={12} className="text-blue-500 shrink-0" />
                      <span className="truncate">{tbl}</span>
                    </span>
                    {expandedTables[tbl] ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </button>

                  {expandedTables[tbl] && tableColumns[tbl] && (
                    <div className="ml-5 my-1 space-y-0.5 border-l border-slate-200 dark:border-slate-800 pl-2">
                      {tableColumns[tbl].map(col => (
                        <div key={col.name} className="flex items-center justify-between text-[11px] text-slate-500 py-0.5">
                          <span className="truncate">{col.name}</span>
                          <span className="text-[9px] font-mono opacity-60 uppercase">{col.type}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {tables.length === 0 && !schemaLoading && (
                <div className="text-center py-6 text-xs text-slate-400">No tables discovered</div>
              )}
            </div>
          </div>
        )}

        {/* Center Editor + Bottom Output */}
        <div className="flex-1 flex flex-col min-w-0">
          
          {/* Query Editor Bar */}
          <div className="h-44 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 flex flex-col relative shrink-0">
            <div className="px-4 py-1.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>SQL Editor ({mode.toUpperCase()}) — Press Ctrl+Enter to Run</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(query);
                  setCopiedQuery(true);
                  setTimeout(() => setCopiedQuery(false), 2000);
                }}
                className="hover:text-white flex items-center gap-1"
              >
                {copiedQuery ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                <span>{copiedQuery ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <textarea
              ref={editorRef}
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  executeQuery();
                }
              }}
              className="flex-1 p-3 bg-transparent font-mono text-xs text-slate-200 resize-none focus:outline-none leading-relaxed"
              placeholder="Enter your SQL query here..."
            />
          </div>

          {/* Bottom Tabs & Result Area */}
          <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-slate-900">
            
            {/* Sub-tab navigation */}
            <div className="px-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setActiveBottomTab('results')}
                  className={`px-3 py-2 text-xs font-bold border-b-2 transition-all ${
                    activeBottomTab === 'results'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Results {queryResult && `(${queryResult.rows.length})`}
                </button>

                {mode === 'federated' && (
                  <button
                    onClick={() => setActiveBottomTab('plan')}
                    className={`px-3 py-2 text-xs font-bold border-b-2 transition-all ${
                      activeBottomTab === 'plan'
                        ? 'border-amber-600 text-amber-600 dark:text-amber-400'
                        : 'border-transparent text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Explain Plan
                  </button>
                )}

                <button
                  onClick={() => setActiveBottomTab('history')}
                  className={`px-3 py-2 text-xs font-bold border-b-2 transition-all ${
                    activeBottomTab === 'history'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Query History ({history.length})
                </button>
              </div>

              {queryResult && queryResult.rows.length > 0 && (
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-slate-400">
                    {queryResult.execution_time_ms} ms · {queryResult.engine_used || 'Pushdown'}
                  </span>
                  <button
                    onClick={exportCsv}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    <Download size={11} /> Export CSV
                  </button>
                </div>
              )}
            </div>

            {/* Results Grid / Output Panel */}
            <div className="flex-1 overflow-auto p-4">
              {queryError && (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 text-xs font-mono space-y-1">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle size={14} /> Execution Error
                  </div>
                  <div>{queryError}</div>
                </div>
              )}

              {activeBottomTab === 'results' && !queryError && queryResult && (
                <StandardTable
                  columns={sqlResultColumns}
                  data={queryResult.rows}
                  keyExtractor={(_, idx) => idx}
                  pagination={true}
                  defaultPageSize={10}
                  pageSizeOptions={[5, 10, 25, 50]}
                  dense={true}
                />
              )}

              {/* Explain Plan View (Federated) */}
              {activeBottomTab === 'plan' && explainPlan && (
                <div className="space-y-4">
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs flex items-center justify-between">
                    <div>
                      <span className="font-bold text-amber-900 dark:text-amber-200">Optimization: </span>
                      <span className="text-amber-700 dark:text-amber-300">{explainPlan.optimization_strategy}</span>
                    </div>
                    <div className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                      Est. Duration: {explainPlan.total_estimated_duration_ms} ms · Transferred: {explainPlan.total_bytes_transferred_kb} KB
                    </div>
                  </div>

                  <div className="space-y-2">
                    {explainPlan.stages.map((st, i) => (
                      <div key={st.stage_id || i} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs">
                        <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                          <span>Stage {i + 1}: {st.name} ({st.source})</span>
                          <span className="font-mono text-[11px] text-slate-500">{st.duration_ms} ms</span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          Filters: {st.pushdown_filters?.length > 0 ? st.pushdown_filters.join(', ') : 'None (Full Scan)'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* History Tab */}
              {activeBottomTab === 'history' && (
                <div className="space-y-2">
                  {history.map(item => (
                    <div
                      key={item.id}
                      onClick={() => {
                        setQuery(item.query);
                        setMode(item.mode);
                      }}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 hover:border-blue-400 cursor-pointer transition-all text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                        <span className="uppercase font-bold text-blue-600 dark:text-blue-400">{item.mode}</span>
                        <span>{item.timestamp} · {item.timeMs} ms · {item.rowsCount} rows</span>
                      </div>
                      <pre className="font-mono text-slate-700 dark:text-slate-300 text-xs mt-1 truncate">
                        {item.query}
                      </pre>
                    </div>
                  ))}
                  {history.length === 0 && (
                    <div className="text-center py-8 text-xs text-slate-400">No query execution history yet.</div>
                  )}
                </div>
              )}

              {!queryResult && !queryError && activeBottomTab === 'results' && (
                <div className="text-center py-12 text-slate-400 text-xs">
                  Run a query to view results or explain plan.
                </div>
              )}
            </div>

          </div>

        </div>

      </div>

    </div>

  </div>
  );
};
