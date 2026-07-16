import React, { useState, useEffect, useRef } from 'react';
import { Database, Play, History, Bookmark, ChevronRight, ChevronDown, Download, Terminal, Loader2, Table2, Trash2 } from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface SavedQuery {
  id: string;
  title: string;
  query: string;
  connectionId: number;
}

interface QueryHistoryItem {
  timestamp: string;
  query: string;
  success: boolean;
  timeMs?: number;
  rowsCount?: number;
  connectionId?: number;
}

interface SqlScratchpadProps {
  currentUser?: { tenant_id?: number } | null;
}

export const SqlScratchpad: React.FC<SqlScratchpadProps> = ({ currentUser }) => {
  const [connections, setConnections] = useState<any[]>([]);
  const [selectedConnectionId, setSelectedConnectionId] = useState<number | null>(null);
  const [selectedConnection, setSelectedConnection] = useState<any>(null);
  
  // Schema tree state
  const [tables, setTables] = useState<string[]>([]);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});
  const [tableColumns, setTableColumns] = useState<Record<string, { name: string; type: string }[]>>({});
  const [schemas, setSchemas] = useState<string[]>(['public']);
  const [selectedSchema, setSelectedSchema] = useState<string>('public');

  // Query editor state
  const [query, setQuery] = useState('SELECT * FROM bronze_sales LIMIT 50;');
  const [loading, setLoading] = useState(false);
  const [queryError, setQueryError] = useState('');
  const [querySuccess, setQuerySuccess] = useState('');
  const [queryResult, setQueryResult] = useState<{ columns: string[]; rows: any[]; execution_time_ms: number } | null>(null);

  // Library & History state
  const [queryName, setQueryName] = useState('');
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([]);
  const [queryHistory, setQueryHistory] = useState<QueryHistoryItem[]>([]);
  const [activeTab, setActiveTab] = useState<'history' | 'library'>('history');

  const editorRef = useRef<HTMLTextAreaElement>(null);

  // Fetch initial connections
  useEffect(() => {
    const fetchConnections = async () => {
      try {
        const res = await apiService.getConnections(currentUser?.tenant_id ?? 1);
        const items = Array.isArray(res) ? res : ((res as any)?.items || []);
        setConnections(items);
        if (items.length > 0) {
          setSelectedConnectionId(items[0].id);
          setSelectedConnection(items[0]);
        }
      } catch (err) {
        console.error(err);
        toast.error('Failed to load database connections');
      }
    };
    fetchConnections();

    // Load saved queries & history from localStorage
    const saved = localStorage.getItem('dequa_saved_queries');
    if (saved) setSavedQueries(JSON.parse(saved));
    const hist = localStorage.getItem('dequa_query_history');
    if (hist) setQueryHistory(JSON.parse(hist));
  }, []);

  // Update selected connection object and fetch schemas
  useEffect(() => {
    if (selectedConnectionId) {
      const conn = connections.find(c => c.id === selectedConnectionId);
      setSelectedConnection(conn);
      setTables([]);
      setTableColumns({});
      setExpandedTables({});
      loadSchemas(selectedConnectionId);
    }
  }, [selectedConnectionId]);

  // Fetch tables when connection or schema changes
  useEffect(() => {
    if (selectedConnectionId && selectedSchema) {
      loadTablesForSchema(selectedConnectionId, selectedSchema);
    }
  }, [selectedConnectionId, selectedSchema]);

  const loadSchemas = async (connId: number) => {
    try {
      const schemasList = await apiService.getConnectionSchemas(connId);
      setSchemas(schemasList);
      if (schemasList.length > 0) {
        const defaultSchema = schemasList.includes('public') ? 'public' : schemasList[0];
        setSelectedSchema(defaultSchema);
      } else {
        setSelectedSchema('public');
      }
    } catch (err) {
      console.error(err);
      setSchemas(['public', 'bronze', 'gold']);
      setSelectedSchema('public');
    }
  };

  const loadTablesForSchema = async (connId: number, schemaName: string) => {
    setSchemaLoading(true);
    try {
      const tbls = await apiService.getConnectionTables(connId, schemaName);
      setTables(tbls);
    } catch (err) {
      console.error(err);
      // Fallback tables if metadata fetching fails in simulation/dev
      if (schemaName === 'bronze') {
        setTables(['bronze_sales', 'bronze_customers']);
      } else if (schemaName === 'gold') {
        setTables(['gold_sales_agg', 'gold_vendor_metrics']);
      } else {
        setTables(['bronze_sales', 'gold_sales', 'customers', 'inventory_logs']);
      }
    } finally {
      setSchemaLoading(false);
    }
  };

  const loadColumns = async (tableName: string) => {
    if (!selectedConnectionId) return;
    if (tableColumns[tableName]) return; // already loaded

    try {
      const cols = await apiService.getTableColumnsWithTypes(selectedConnectionId, tableName);
      const mapped = cols.map((c: { name: string; data_type: string }) => ({ name: c.name, type: c.data_type }));
      setTableColumns(prev => ({ ...prev, [tableName]: mapped }));
    } catch (err) {
      console.error(err);
      // Mock columns for safety
      const defaultCols = [
        { name: 'id', type: 'INTEGER' },
        { name: 'amount', type: 'DECIMAL(10,2)' },
        { name: 'status', type: 'VARCHAR(50)' },
        { name: 'created_at', type: 'TIMESTAMP' }
      ];
      setTableColumns(prev => ({ ...prev, [tableName]: defaultCols }));
    }
  };

  const toggleTable = async (tableName: string) => {
    const isExpanded = !expandedTables[tableName];
    setExpandedTables(prev => ({ ...prev, [tableName]: isExpanded }));
    if (isExpanded) {
      await loadColumns(tableName);
    }
  };

  const insertTextAtCursor = (text: string) => {
    const editor = editorRef.current;
    if (!editor) return;

    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const currentVal = editor.value;
    const newVal = currentVal.substring(0, start) + text + currentVal.substring(end);
    
    setQuery(newVal);
    
    // Reset cursor position
    setTimeout(() => {
      editor.focus();
      editor.selectionStart = editor.selectionEnd = start + text.length;
    }, 50);
  };

  const handleRunQuery = async () => {
    if (!selectedConnectionId) {
      toast.error('Please select a database connection first.');
      return;
    }
    if (!query.trim()) {
      toast.error('SQL query cannot be empty.');
      return;
    }

    setLoading(true);
    setQueryError('');
    setQuerySuccess('');
    setQueryResult(null);

    const startTime = Date.now();
    try {
      const res = await apiService.runConnectionQuery(selectedConnectionId, query);
      setQueryResult(res);
      const timeMs = Date.now() - startTime;
      
      const successMsg = `Executed successfully in ${res.execution_time_ms || timeMs}ms. ${res.rows?.length || 0} rows returned.`;
      setQuerySuccess(successMsg);

      // Add to history
      const newHistoryItem: QueryHistoryItem = {
        timestamp: new Date().toLocaleTimeString(),
        query,
        success: true,
        timeMs: res.execution_time_ms || timeMs,
        rowsCount: res.rows?.length || 0,
        connectionId: selectedConnectionId
      };
      updateHistory(newHistoryItem);
    } catch (err: any) {
      console.error(err);
      const errorMsg = err.message || 'Failed to execute query.';
      setQueryError(errorMsg);

      const newHistoryItem: QueryHistoryItem = {
        timestamp: new Date().toLocaleTimeString(),
        query,
        success: false,
        connectionId: selectedConnectionId
      };
      updateHistory(newHistoryItem);
    } finally {
      setLoading(false);
    }
  };

  const updateHistory = (item: QueryHistoryItem) => {
    const updated = [item, ...queryHistory].slice(0, 30);
    setQueryHistory(updated);
    localStorage.setItem('dequa_query_history', JSON.stringify(updated));
  };

  const clearHistory = () => {
    setQueryHistory([]);
    localStorage.removeItem('dequa_query_history');
    toast.success('Query history cleared.');
  };

  const handleSaveQuery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      toast.error('Query is empty.');
      return;
    }
    if (!queryName.trim()) {
      toast.error('Please enter a name/title for the query.');
      return;
    }
    if (!selectedConnectionId) return;

    const newSaved: SavedQuery = {
      id: Math.random().toString(36).substring(2, 9),
      title: queryName,
      query,
      connectionId: selectedConnectionId
    };
    const updated = [...savedQueries, newSaved];
    setSavedQueries(updated);
    localStorage.setItem('dequa_saved_queries', JSON.stringify(updated));
    setQueryName('');
    toast.success('Query saved to library.');
  };

  const deleteSavedQuery = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = savedQueries.filter(q => q.id !== id);
    setSavedQueries(updated);
    localStorage.setItem('dequa_saved_queries', JSON.stringify(updated));
    toast.success('Query removed from library.');
  };

  const downloadCsv = () => {
    if (!queryResult || queryResult.rows.length === 0) return;
    const cols = queryResult.columns;
    const csvContent = [
      cols.join(','),
      ...queryResult.rows.map(row => 
        cols.map(c => {
          const val = row[c] === null || row[c] === undefined ? '' : row[c];
          return typeof val === 'string' ? `"${val.replace(/"/g, '""')}"` : val;
        }).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `scratchpad_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Run query on Ctrl + Enter
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      handleRunQuery();
    }
  };

  // Quick templates helper
  const applyTemplate = (type: 'select' | 'count' | 'describe', tblName: string) => {
    if (!tblName) return;
    let sql = '';
    if (type === 'select') {
      sql = `SELECT * FROM ${tblName} LIMIT 50;`;
    } else if (type === 'count') {
      sql = `SELECT COUNT(*) AS row_count FROM ${tblName};`;
    } else if (type === 'describe') {
      sql = `SELECT column_name, data_type, is_nullable\nFROM information_schema.columns\nWHERE table_name = '${tblName}';`;
    }
    setQuery(sql);
    toast.success('SQL template applied.');
  };

  return (
    <div className="flex border border-slate-200/60 dark:border-slate-800/60 rounded-xl overflow-hidden h-[calc(100vh-170px)] min-h-[500px] bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl">
      
      {/* 1. Left Sidebar: Connections & Schema Explorer */}
      <div className="w-64 border-r border-slate-200/60 dark:border-slate-800/60 flex flex-col bg-slate-50/50 dark:bg-slate-900/20 shrink-0">
        <div className="p-4 border-b border-slate-200/60 dark:border-slate-800/60 space-y-3 shrink-0">
          <div className="flex items-center gap-2 font-bold text-xs uppercase text-slate-400 dark:text-slate-500 tracking-wider">
            <Database size={13} className="text-emerald-500" /> DB Connection
          </div>
          <select
            value={selectedConnectionId || ''}
            onChange={(e) => setSelectedConnectionId(Number(e.target.value))}
            className="w-full form-select text-xs"
          >
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.db_type.toUpperCase()})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 font-bold text-xs uppercase text-slate-400 dark:text-slate-500 tracking-wider pt-1">
            Schema
          </div>
          <select
            value={selectedSchema || ''}
            onChange={(e) => setSelectedSchema(e.target.value)}
            className="w-full form-select text-xs"
          >
            {schemas.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            <span>Schema Explorer</span>
            {schemaLoading && <Loader2 size={10} className="animate-spin text-slate-400" />}
          </div>

          <div className="space-y-1">
            {tables.length === 0 && !schemaLoading ? (
              <p className="text-xs text-slate-400 dark:text-slate-550 italic text-center py-4">No tables found.</p>
            ) : (
              tables.map((t) => (
                <div key={t} className="text-xs space-y-1">
                  {/* Table title line */}
                  <div 
                    onClick={() => toggleTable(t)}
                    className="flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800/50 p-1.5 rounded cursor-pointer select-none group text-slate-700 dark:text-slate-300"
                  >
                    <span className="flex items-center gap-1.5 font-semibold font-mono truncate">
                      {expandedTables[t] ? <ChevronDown size={12} className="text-slate-400" /> : <ChevronRight size={12} className="text-slate-400" />}
                      <Table2 size={13} className="text-blue-500" />
                      <span onDoubleClick={() => insertTextAtCursor(t)}>{t}</span>
                    </span>
                    {/* Action buttons on hover */}
                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0">
                      <button 
                        onClick={(e) => { e.stopPropagation(); applyTemplate('select', t); }}
                        className="text-[8px] font-bold px-1.5 py-0.5 bg-blue-500/10 text-blue-600 hover:bg-blue-500 hover:text-white rounded"
                        title="Query select"
                      >
                        SEL
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); applyTemplate('count', t); }}
                        className="text-[8px] font-bold px-1.5 py-0.5 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white rounded"
                        title="Count rows"
                      >
                        CNT
                      </button>
                    </div>
                  </div>

                  {/* Columns nested */}
                  {expandedTables[t] && tableColumns[t] && (
                    <div className="pl-6 border-l border-slate-200 dark:border-slate-800 ml-3.5 space-y-1 py-1">
                      {tableColumns[t].map((col) => (
                        <div 
                          key={col.name} 
                          onDoubleClick={() => insertTextAtCursor(col.name)}
                          className="flex items-center justify-between hover:text-blue-600 dark:hover:text-blue-450 p-0.5 rounded cursor-pointer font-mono text-[10px] text-slate-500 select-none"
                        >
                          <span className="truncate">{col.name}</span>
                          <span className="text-[8px] text-slate-400 uppercase tracking-wide shrink-0 font-sans">{col.type}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 2. Center Column: SQL Editor & Result Grid */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* SQL Input Area */}
        <div className="h-[210px] border-b border-slate-200/60 dark:border-slate-800/60 flex flex-col p-4 space-y-3 bg-slate-50/20 dark:bg-slate-900/10 shrink-0">
          <div className="flex items-center justify-between shrink-0">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Terminal size={14} className="text-blue-500" />
              SQL Console <span className="text-[10px] text-slate-400 font-normal">(Double-click tree schemas to insert. Press Ctrl+Enter to run)</span>
            </span>
            <button
              onClick={handleRunQuery}
              disabled={loading}
              className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5 font-bold shadow-md shadow-blue-500/15"
            >
              {loading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {loading ? 'Running...' : 'Run Query'}
            </button>
          </div>
          
          <div className="flex-1 relative rounded-xl border border-slate-200 dark:border-slate-750 overflow-hidden bg-slate-950">
            <textarea
              ref={editorRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              spellCheck="false"
              className="w-full h-full p-3 font-mono text-xs text-slate-200 bg-transparent outline-none resize-none leading-relaxed border-none"
            />
          </div>
        </div>

        {/* Query Results / Status panel */}
        <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-slate-900">
          {/* Status Message bar */}
          <div className="px-4 py-2 border-b border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between text-xs shrink-0 select-none bg-slate-50/40 dark:bg-slate-900/50">
            <div className="flex-1 truncate mr-4">
              {queryError && <span className="text-red-500 font-semibold">{queryError}</span>}
              {querySuccess && <span className="text-green-600 dark:text-green-400 font-semibold">{querySuccess}</span>}
              {!queryError && !querySuccess && <span className="text-slate-400 dark:text-slate-550">Execute query to see results</span>}
            </div>
            {queryResult && queryResult.rows?.length > 0 && (
              <button 
                onClick={downloadCsv}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-350 flex items-center gap-1 border border-slate-200 dark:border-slate-750 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800"
              >
                <Download size={12} /> Export CSV
              </button>
            )}
          </div>

          {/* Results Grid View */}
          <div className="flex-1 overflow-auto p-4 select-text">
            {loading ? (
              <div className="h-full flex flex-col items-center justify-center space-y-2 text-slate-400">
                <Loader2 size={24} className="animate-spin text-blue-500" />
                <p className="text-xs font-semibold">Running database query...</p>
              </div>
            ) : queryResult ? (
              queryResult.rows.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 py-12">
                  <Table2 size={28} className="text-slate-300 dark:text-slate-700 mb-2" />
                  <p className="text-xs font-semibold">Empty Result Set</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Query executed successfully, but returned zero rows.</p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse font-sans min-w-max">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-400 font-bold uppercase tracking-wider text-[9px]">
                      <th className="py-2 px-3 border border-slate-200/50 dark:border-slate-800/50 w-12 text-center select-none">#</th>
                      {queryResult.columns.map((c) => (
                        <th key={c} className="py-2 px-3 border border-slate-200/50 dark:border-slate-800/50 select-text font-bold">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {queryResult.rows.map((row, idx) => (
                      <tr 
                        key={idx} 
                        className="border-b border-slate-100 dark:border-slate-850 hover:bg-slate-50/30 dark:hover:bg-slate-850/10 font-mono text-[11px]"
                      >
                        <td className="py-2 px-3 border border-slate-200/30 dark:border-slate-800/30 text-slate-400 text-center select-none">{idx + 1}</td>
                        {queryResult.columns.map((c) => {
                          const val = row[c];
                          let displayVal = String(val);
                          if (val === null || val === undefined) {
                            displayVal = 'NULL';
                          } else if (typeof val === 'object') {
                            displayVal = JSON.stringify(val);
                          }
                          return (
                            <td 
                              key={c} 
                              className={`py-2 px-3 border border-slate-200/30 dark:border-slate-800/30 select-text ${val === null ? 'text-slate-400 italic font-sans text-[10px]' : 'text-slate-800 dark:text-slate-250'}`}
                            >
                              {displayVal}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 py-12">
                <Terminal size={28} className="text-slate-200 dark:text-slate-800 mb-2" />
                <p className="text-xs font-semibold">SQL scratchpad ready</p>
                <p className="text-[10px] text-slate-500 mt-0.5">Write a SELECT query above and run to fetch active records.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Right Sidebar: Library & History */}
      <div className="w-64 border-l border-slate-200/60 dark:border-slate-800/60 flex flex-col bg-slate-50/50 dark:bg-slate-900/20 shrink-0">
        {/* Tabs selector */}
        <div className="flex border-b border-slate-200/60 dark:border-slate-800/60 shrink-0">
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 text-center py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-all ${
              activeTab === 'history' 
                ? 'border-b-blue-500 text-blue-600 bg-white dark:bg-slate-900' 
                : 'border-b-transparent text-slate-400 hover:text-slate-650'
            }`}
          >
            <History size={13} /> History
          </button>
          <button
            onClick={() => setActiveTab('library')}
            className={`flex-1 text-center py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-all ${
              activeTab === 'library' 
                ? 'border-b-blue-500 text-blue-600 bg-white dark:bg-slate-900' 
                : 'border-b-transparent text-slate-400 hover:text-slate-650'
            }`}
          >
            <Bookmark size={13} /> Library
          </button>
        </div>

        {/* Tab contents */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'history' ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest select-none">
                <span>Recent Runs</span>
                {queryHistory.length > 0 && (
                  <button onClick={clearHistory} className="text-slate-400 hover:text-red-500 font-bold hover:underline transition-colors uppercase">
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {queryHistory.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-550 italic text-center py-6">No historical runs.</p>
                ) : (
                  queryHistory.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        setQuery(item.query);
                        if (item.connectionId) setSelectedConnectionId(item.connectionId);
                      }}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 cursor-pointer hover:border-blue-300 dark:hover:border-blue-800 transition-all select-none space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[9px] font-semibold text-slate-400">
                        <span>{item.timestamp}</span>
                        {item.success ? (
                          <span className="text-green-600 dark:text-green-400 font-bold">{item.timeMs}ms · {item.rowsCount}r</span>
                        ) : (
                          <span className="text-red-500 font-bold">FAILED</span>
                        )}
                      </div>
                      <p className="font-mono text-[10px] text-slate-700 dark:text-slate-300 line-clamp-2 leading-relaxed truncate-2">{item.query}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Save Form */}
              <form onSubmit={handleSaveQuery} className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5 shadow-inner">
                <span className="text-[10px] font-bold text-slate-455 dark:text-slate-500 uppercase tracking-wider block">Save current query</span>
                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="Query title (e.g. sales diff)"
                    value={queryName}
                    onChange={(e) => setQueryName(e.target.value)}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-200 dark:border-slate-750 rounded-lg dark:bg-slate-800/40 bg-transparent outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full btn-secondary text-[10px] py-1.5 font-bold flex items-center justify-center gap-1 text-slate-600 border border-slate-200 dark:border-slate-750"
                  >
                    <Bookmark size={11} /> Save to Library
                  </button>
                </div>
              </form>

              {/* Saved list */}
              <div className="space-y-3.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block select-none">Saved Queries</span>
                <div className="space-y-2">
                  {savedQueries.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-550 italic text-center py-6">No saved queries.</p>
                  ) : (
                    savedQueries.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setQuery(item.query);
                          if (item.connectionId) setSelectedConnectionId(item.connectionId);
                        }}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 cursor-pointer hover:border-blue-300 dark:hover:border-blue-800 transition-all group flex items-start justify-between select-none"
                      >
                        <div className="truncate pr-2 space-y-1">
                          <span className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate block">{item.title}</span>
                          <span className="font-mono text-[9px] text-slate-400 truncate block">{item.query}</span>
                        </div>
                        <button
                          onClick={(e) => deleteSavedQuery(item.id, e)}
                          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 p-0.5 rounded transition-colors shrink-0"
                          title="Remove saved query"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

    </div>
  );
};
