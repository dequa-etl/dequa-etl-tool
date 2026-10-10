import React, { useState, useEffect, useCallback } from 'react';
import {
  GitCompare, ArrowRight, Download, Search, RefreshCw, CheckCircle, PlusCircle, MinusCircle,
  Columns} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface DiffSummary {
  total_source_rows: number;
  total_target_rows: number;
  matched_identical_rows: number;
  modified_rows_count: number;
  added_rows_count: number;
  deleted_rows_count: number;
  overall_match_rate_pct: number;
  key_columns: string[];
  compared_columns: string[];
  timestamp: string;
}

interface ModifiedRow {
  row_key: string;
  key_values: Record<string, unknown>;
  diff_type: 'MODIFIED';
  source_record: Record<string, unknown>;
  target_record: Record<string, unknown>;
  changed_cells: Record<string, {
    source_value: unknown;
    target_value: unknown;
    delta_pct?: number | null;
    type_mismatch?: boolean;
  }>;
  changes_count: number;
}

interface SimpleDiffRow {
  row_key: string;
  key_values: Record<string, unknown>;
  diff_type: 'ADDED' | 'DELETED';
  source_record?: Record<string, unknown> | null;
  target_record?: Record<string, unknown> | null;
  changed_cells: Record<string, unknown>;
  changes_count: number;
}

interface ColumnDriftStat {
  mutations_count: number;
  mutation_rate_pct: number;
  is_drifting: boolean;
}

const cellText = (v: unknown): string => (v === null || v === undefined ? '' : String(v));

export const TabularDataDiff: React.FC<{ initialJobId?: string | null }> = () => {
  const [summary, setSummary] = useState<DiffSummary | null>(null);
  const [columnDrift, setColumnDrift] = useState<Record<string, ColumnDriftStat>>({});
  const [modifiedRows, setModifiedRows] = useState<ModifiedRow[]>([]);
  const [addedRows, setAddedRows] = useState<SimpleDiffRow[]>([]);
  const [deletedRows, setDeletedRows] = useState<SimpleDiffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<'all' | 'modified' | 'added' | 'deleted'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTable, setSelectedTable] = useState('raw_orders');
  const [tablesList, setTablesList] = useState<string[]>(['raw_orders', 'staging_orders', 'dim_customers', 'bronze_sales']);

  const fetchTablesList = useCallback(async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/data-diff/tables`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setTablesList(data.map((t: { table_name: string; [k: string]: unknown }) => t.table_name || String(t)));
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchDiffData = useCallback(async (tableName: string) => {
    try {
      setLoading(true);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/data-diff/demo-diff?table_name=${encodeURIComponent(tableName)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary);
        setColumnDrift(data.column_drift_stats || {});
        setModifiedRows(data.modified_rows || []);
        setAddedRows(data.added_rows || []);
        setDeletedRows(data.deleted_rows || []);
      }
    } catch (err) {
      console.error('Error fetching data diff:', err);
      toast.error('Failed to load dataset diff');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTablesList();
  }, [fetchTablesList]);

  useEffect(() => {
    fetchDiffData(selectedTable);
  }, [fetchDiffData, selectedTable]);

  const exportCSV = () => {
    if (!summary) return;
    const allCols = [...summary.key_columns, ...summary.compared_columns];
    const rows = [
      ['diff_type', ...allCols.map(c => `${c}_source`), ...allCols.map(c => `${c}_target`)].join(','),
      ...modifiedRows.map(r => [
        'MODIFIED',
        ...allCols.map(c => JSON.stringify(r.source_record?.[c] ?? '')),
        ...allCols.map(c => JSON.stringify(r.target_record?.[c] ?? ''))
      ].join(',')),
      ...addedRows.map(r => [
        'ADDED',
        ...allCols.map(() => '""'),
        ...allCols.map(c => JSON.stringify(r.target_record?.[c] ?? ''))
      ].join(',')),
      ...deletedRows.map(r => [
        'DELETED',
        ...allCols.map(c => JSON.stringify(r.source_record?.[c] ?? '')),
        ...allCols.map(() => '""')
      ].join(','))
    ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data_diff_${selectedTable}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Discrepancy CSV exported successfully');
  };

  const keyCols = summary?.key_columns || ['order_id'];
  const cmpCols = summary?.compared_columns || [];

  // Combine rows according to active filter
  type DiffDisplayRow =
    | { type: 'MODIFIED'; row: ModifiedRow }
    | { type: 'ADDED' | 'DELETED'; row: SimpleDiffRow };
  let displayRows: DiffDisplayRow[] = [];
  if (filterMode === 'all' || filterMode === 'modified') {
    displayRows.push(...modifiedRows.map(r => ({ type: 'MODIFIED' as const, row: r })));
  }
  if (filterMode === 'all' || filterMode === 'added') {
    displayRows.push(...addedRows.map(r => ({ type: 'ADDED' as const, row: r })));
  }
  if (filterMode === 'all' || filterMode === 'deleted') {
    displayRows.push(...deletedRows.map(r => ({ type: 'DELETED' as const, row: r })));
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    displayRows = displayRows.filter(({ row }) => {
      const srcStr = JSON.stringify(row.source_record || {}).toLowerCase();
      const tgtStr = JSON.stringify(row.target_record || {}).toLowerCase();
      return srcStr.includes(q) || tgtStr.includes(q) || row.row_key.toLowerCase().includes(q);
    });
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-600 text-white shadow-md shadow-indigo-500/20 shrink-0">
            <GitCompare size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Interactive Tabular Data Diff Explorer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Visual Git-like cell-level comparison between Source and Target datasets with mutation tracking.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => fetchDiffData(selectedTable)}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-xs transition whitespace-nowrap shrink-0"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-blue-500' : ''} />
            Re-run Diff
          </button>
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 shadow-md shadow-indigo-500/20 transition whitespace-nowrap shrink-0"
          >
            <Download size={15} />
            Export Discrepancies CSV
          </button>
        </div>
      </div>

      {/* Live Dataset Context Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Live Active Comparison:</span>
          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-mono font-bold text-indigo-700 dark:text-indigo-300">
            PostgreSQL: raw_orders
          </span>
          <ArrowRight size={14} className="text-slate-400" />
          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-mono font-bold text-indigo-700 dark:text-indigo-300">
            PostgreSQL: staging_orders
          </span>
          <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold text-[10px]">
            Composite Key: [order_id]
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-500 text-[11px]">Compare Table:</span>
          <select
            value={selectedTable}
            onChange={e => setSelectedTable(e.target.value)}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            {tablesList.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Source Rows</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
            {summary?.total_source_rows ?? 0}
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Target Rows</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
            {summary?.total_target_rows ?? 0}
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Match Rate</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {summary?.overall_match_rate_pct ?? 0}%
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-amber-200/60 dark:border-amber-900/40 rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1">
            <span>🟡 Modified</span>
          </div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {summary?.modified_rows_count ?? 0}
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-emerald-200/60 dark:border-emerald-900/40 rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
            <span>🟢 Added Target</span>
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {summary?.added_rows_count ?? 0}
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-rose-200/60 dark:border-rose-900/40 rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center gap-1">
            <span>🔴 Missing Target</span>
          </div>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">
            {summary?.deleted_rows_count ?? 0}
          </div>
        </div>
      </div>

      {/* Column Drift Pills */}
      {Object.keys(columnDrift).length > 0 && (
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center gap-2 mb-3">
            <Columns size={16} className="text-indigo-500" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              Column Mutation & Drift Rates
            </span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {Object.entries(columnDrift).map(([col, stat]) => (
              <div
                key={col}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-2 ${
                  stat.is_drifting
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    : 'bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <span className="font-semibold">{col}:</span>
                <span>{stat.mutations_count} changed ({stat.mutation_rate_pct}%)</span>
                {stat.is_drifting && (
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100">
                    Drifting
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Controls & Filter Tabs */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
                filterMode === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              All Differences ({modifiedRows.length + addedRows.length + deletedRows.length})
            </button>
            <button
              onClick={() => setFilterMode('modified')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
                filterMode === 'modified'
                  ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Modified ({modifiedRows.length})
            </button>
            <button
              onClick={() => setFilterMode('added')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
                filterMode === 'added'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Added ({addedRows.length})
            </button>
            <button
              onClick={() => setFilterMode('deleted')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
                filterMode === 'deleted'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Missing ({deletedRows.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search keys or values..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Tabular Side-by-Side Diff Table */}
        <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4 w-28">Diff Type</th>
                {keyCols.map(kc => (
                  <th key={kc} className="py-3 px-4 bg-slate-100/70 dark:bg-slate-800/90 font-bold text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-700">
                    🔑 {kc}
                  </th>
                ))}
                {cmpCols.map(col => (
                  <th key={col} className="py-3 px-4 border-r border-slate-200/60 dark:border-slate-800">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
              {displayRows.length > 0 ? (
                displayRows.map(({ type, row }) => {
                  if (type === 'MODIFIED') {
                    const mod = row;
                    return (
                      <tr key={mod.row_key} className="bg-amber-50/30 dark:bg-amber-950/10 hover:bg-amber-50/60 dark:hover:bg-amber-950/20 transition">
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                            MODIFIED
                          </span>
                        </td>
                        {keyCols.map(kc => (
                          <td key={kc} className="py-3 px-4 font-bold text-slate-900 dark:text-white bg-slate-50/50 dark:bg-slate-800/40 border-r border-slate-200 dark:border-slate-700">
                            {cellText(mod.key_values[kc])}
                          </td>
                        ))}
                        {cmpCols.map(col => {
                          const diff = mod.changed_cells[col];
                          if (diff) {
                            return (
                              <td key={col} className="py-3 px-4 bg-amber-100/50 dark:bg-amber-900/30 border-r border-slate-200/60 dark:border-slate-800">
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-[11px] text-rose-600 dark:text-rose-400 line-through opacity-80">
                                    {String(diff.source_value ?? 'NULL')}
                                  </span>
                                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                                    <ArrowRight size={10} />
                                    {String(diff.target_value ?? 'NULL')}
                                    {diff.delta_pct !== null && diff.delta_pct !== undefined && (
                                      <span className="text-[9px] px-1 rounded bg-amber-200/70 dark:bg-amber-800 text-amber-900 dark:text-amber-100">
                                        {diff.delta_pct > 0 ? `+${diff.delta_pct}%` : `${diff.delta_pct}%`}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </td>
                            );
                          }
                          return (
                            <td key={col} className="py-3 px-4 text-slate-600 dark:text-slate-300 border-r border-slate-200/60 dark:border-slate-800">
                              {String(mod.source_record?.[col] ?? '—')}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  }

                  if (type === 'ADDED') {
                    const add = row;
                    return (
                      <tr key={add.row_key} className="bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition">
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                            <PlusCircle size={10} /> ADDED
                          </span>
                        </td>
                        {keyCols.map(kc => (
                          <td key={kc} className="py-3 px-4 font-bold text-emerald-700 dark:text-emerald-300 bg-slate-50/50 dark:bg-slate-800/40 border-r border-slate-200 dark:border-slate-700">
                            {cellText(add.key_values[kc])}
                          </td>
                        ))}
                        {cmpCols.map(col => (
                          <td key={col} className="py-3 px-4 text-emerald-700 dark:text-emerald-300 font-medium border-r border-slate-200/60 dark:border-slate-800">
                            +{String(add.target_record?.[col] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    );
                  }

                  // DELETED
                  const del = row;
                  return (
                    <tr key={del.row_key} className="bg-rose-50/40 dark:bg-rose-950/20 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition">
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-300">
                          <MinusCircle size={10} /> MISSING
                        </span>
                      </td>
                      {keyCols.map(kc => (
                        <td key={kc} className="py-3 px-4 font-bold text-rose-700 dark:text-rose-300 line-through bg-slate-50/50 dark:bg-slate-800/40 border-r border-slate-200 dark:border-slate-700">
                          {cellText(del.key_values[kc])}
                        </td>
                      ))}
                      {cmpCols.map(col => (
                        <td key={col} className="py-3 px-4 text-rose-700 dark:text-rose-300 line-through opacity-75 border-r border-slate-200/60 dark:border-slate-800">
                          {String(del.source_record?.[col] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={1 + keyCols.length + cmpCols.length} className="py-12 text-center text-slate-400 font-sans">
                    <CheckCircle size={28} className="mx-auto text-emerald-500 mb-2" />
                    No discrepancies found for this filter. All records are identical!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
