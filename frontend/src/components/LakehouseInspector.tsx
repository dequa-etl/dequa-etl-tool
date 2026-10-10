import React, { useState, useEffect, useCallback } from 'react';
import {
  Layers, HardDrive, History, RefreshCw, Sparkles, CheckCircle, Copy, Check, GitCommit, Play, Database
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface LakehouseTable {
  name: string;
  format: string;
  warehouse: string;
  total_size_gb: number;
  data_files_count: number;
  partition_keys: string[];
  compaction_status: string;
  orphaned_files: number;
  reclaimable_gb: number;
}

interface TableInspection {
  table_name: string;
  format: string;
  snapshots_count: number;
  latest_snapshot_id: string;
  total_data_files: number;
  total_size_mb: number;
  avg_file_size_mb: number;
  compaction_status: string;
  orphaned_files_estimate: number;
  reclaimable_storage_mb: number;
  snapshots_timeline: Array<{
    snapshot_id: string;
    timestamp: string;
    operation: string;
    records_added: number;
    records_deleted: number;
    author: string;
  }>;
  maintenance_ddl: string[];
  recommendation: string;
}

export const LakehouseInspector: React.FC = () => {
  const [tables, setTables] = useState<LakehouseTable[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('raw_orders');
  const [inspection, setInspection] = useState<TableInspection | null>(null);
  const [, setLoading] = useState(true);
  const [inspecting, setInspecting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Time-Travel Diff State
  const [snapshotA, setSnapshotA] = useState<string>('snap-9801');
  const [snapshotB, setSnapshotB] = useState<string>('snap-9803');
  const [diffResult, setDiffResult] = useState<any | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);

  const fetchTables = useCallback(async () => {
    try {
      setLoading(true);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/lakehouse/tables`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables || []);
      }
    } catch (err) {
      console.error('Error fetching lakehouse tables:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const inspectTable = useCallback(async (tableName: string) => {
    try {
      setInspecting(true);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/lakehouse/inspect/${tableName}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setInspection(data);
      }
    } catch (err) {
      console.error('Error inspecting table:', err);
    } finally {
      setInspecting(false);
    }
  }, []);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  useEffect(() => {
    if (selectedTable) {
      inspectTable(selectedTable);
    }
  }, [selectedTable, inspectTable]);

  const handleRunTimeTravel = async () => {
    try {
      setDiffLoading(true);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/lakehouse/time-travel-diff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          table_name: selectedTable,
          snapshot_a: snapshotA,
          snapshot_b: snapshotB
        })
      });
      if (res.ok) {
        const data = await res.json();
        setDiffResult(data);
        toast.success('Time-travel reconciliation completed');
      }
    } catch (err) {
      toast.error('Failed to compute time-travel diff');
    } finally {
      setDiffLoading(false);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Maintenance DDL copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const totalStorageGb = tables.reduce((acc, t) => acc + t.total_size_gb, 0);
  const totalOrphaned = tables.reduce((acc, t) => acc + t.orphaned_files, 0);
  const totalReclaimable = tables.reduce((acc, t) => acc + t.reclaimable_gb, 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-500/20 shrink-0">
            <HardDrive size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Lakehouse Table & Metadata Inspector
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Monitor Apache Iceberg and Delta Lake tables, track snapshot commits, time-travel diffs, and small-file compaction.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => {
              fetchTables();
              inspectTable(selectedTable);
            }}
            disabled={inspecting}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-xs transition whitespace-nowrap shrink-0"
          >
            <RefreshCw size={14} className={inspecting ? 'animate-spin text-cyan-500' : ''} />
            Refresh Metadata
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Managed Lakehouse Tables</span>
            <Layers size={18} className="text-cyan-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {tables.length} <span className="text-xs font-semibold text-slate-400">tables (Iceberg/Delta)</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Total Lakehouse Footprint</span>
            <HardDrive size={18} className="text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {totalStorageGb.toFixed(1)} <span className="text-sm font-semibold text-slate-400">GB</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Reclaimable (VACUUM)</span>
            <Sparkles size={18} className="text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
            {totalReclaimable.toFixed(1)} <span className="text-sm font-semibold text-slate-400">GB</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {totalOrphaned} orphaned data files
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Compaction Health</span>
            <CheckCircle size={18} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            78% <span className="text-xs font-semibold text-slate-400">well-compacted</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-3 overflow-hidden">
            <div className="bg-gradient-to-r from-amber-500 to-emerald-500 h-1.5 rounded-full" style={{ width: '78%' }} />
          </div>
        </div>
      </div>

      {/* Lakehouse Table Selector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 1 col: Table Selector List */}
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
            <Database size={18} className="text-cyan-500" />
            Detected Lakehouse Tables
          </h3>

          {tables.map(t => {
            const isSelected = selectedTable === t.name;
            return (
              <div
                key={t.name}
                onClick={() => setSelectedTable(t.name)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-cyan-50/80 dark:bg-cyan-950/40 border-cyan-500 text-cyan-950 dark:text-cyan-100 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60 hover:bg-slate-100/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-xs">{t.name}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 uppercase">
                    {t.format}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t.data_files_count} files · {t.total_size_gb} GB
                </div>
              </div>
            );
          })}
        </div>

        {/* Right 2 cols: Selected Table Metadata & Snapshots */}
        <div className="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                  {inspection?.table_name || selectedTable}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 uppercase">
                  {inspection?.format}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {inspection?.recommendation}
              </p>
            </div>

            <div className="text-right">
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                inspection?.compaction_status === 'HEALTHY'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
              }`}>
                {inspection?.compaction_status}
              </span>
            </div>
          </div>

          {/* Snapshot Commit Timeline */}
          <div>
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <History size={14} className="text-cyan-500" />
              Commit Snapshot Timeline Lineage
            </h4>

            <div className="space-y-2.5">
              {inspection?.snapshots_timeline.map((snap) => (
                <div
                  key={snap.snapshot_id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <GitCommit size={15} className="text-cyan-600 dark:text-cyan-400" />
                    </div>
                    <div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        {snap.snapshot_id}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {snap.timestamp} · Author: <span className="font-semibold text-slate-700 dark:text-slate-300">{snap.author}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 uppercase">
                      {snap.operation}
                    </span>
                    {snap.records_added > 0 && (
                      <span className="text-[11px] font-bold text-emerald-600">+{snap.records_added.toLocaleString()}</span>
                    )}
                    {snap.records_deleted > 0 && (
                      <span className="text-[11px] font-bold text-rose-600">-{snap.records_deleted.toLocaleString()}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Maintenance Actions DDL */}
          {inspection?.maintenance_ddl && inspection.maintenance_ddl.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles size={14} className="text-cyan-500" />
                Recommended Storage Compaction & Vacuum DDL
              </h4>

              {inspection.maintenance_ddl.map((ddl, idx) => (
                <div key={idx} className="relative">
                  <pre className="text-[11px] font-mono bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto pr-8">
                    {ddl}
                  </pre>
                  <button
                    onClick={() => handleCopy(ddl, `ddl-${idx}`)}
                    className="absolute right-2 top-2 p-1 rounded bg-slate-800 text-slate-300 hover:text-white transition"
                    title="Copy DDL"
                  >
                    {copiedId === `ddl-${idx}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Time-Travel Reconciliation Sandbox */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <History size={18} className="text-cyan-500" />
          Time-Travel Snapshot Reconciliation
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Compare table states across two historical snapshots to verify data retention and detect unexpected mass deletions.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Base Snapshot (A)
            </label>
            <input
              type="text"
              value={snapshotA}
              onChange={(e) => setSnapshotA(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Target Snapshot (B)
            </label>
            <input
              type="text"
              value={snapshotB}
              onChange={(e) => setSnapshotB(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={handleRunTimeTravel}
              disabled={diffLoading}
              className="w-full py-2 px-4 rounded-lg text-xs font-bold bg-cyan-600 hover:bg-cyan-700 text-white shadow-md shadow-cyan-500/20 transition flex items-center justify-center gap-2"
            >
              <Play size={13} />
              {diffLoading ? 'Reconciling...' : 'Run Time-Travel Diff'}
            </button>
          </div>
        </div>

        {diffResult && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 mt-3 text-xs space-y-2">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle size={15} className="text-emerald-500" />
              Reconciliation Summary: {diffResult.reconciliation_summary}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
              <div>Net Change: <span className="font-bold text-emerald-600">+{diffResult.net_rows_change.toLocaleString()}</span></div>
              <div>Inserted: <span className="font-bold">{diffResult.records_inserted.toLocaleString()}</span></div>
              <div>Deleted: <span className="font-bold">{diffResult.records_deleted.toLocaleString()}</span></div>
              <div>Schema Drift: <span className="font-bold text-emerald-600">None</span></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
