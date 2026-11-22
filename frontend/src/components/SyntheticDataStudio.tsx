import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles, Flame, Download, RefreshCw, Layers, Database, AlertTriangle, CheckCircle, FileJson, FileSpreadsheet} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

interface PresetField {
  name: string;
  type: string;
  min?: number;
  max?: number;
  values?: string[];
  is_key?: boolean;
}

export const SyntheticDataStudio: React.FC = () => {
  const [presets, setPresets] = useState<Record<string, PresetField[]>>({});
  const [selectedPreset, setSelectedPreset] = useState<string>('ecommerce');
  const [rowCount, setRowCount] = useState<number>(50);
  const [generatedData, setGeneratedData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [chaosLoading, setChaosLoading] = useState(false);
  const [mutationLogs, setMutationLogs] = useState<string[]>([]);
  const [isChaosApplied, setIsChaosApplied] = useState(false);

  // Chaos Recipe State
  const [injectNulls, setInjectNulls] = useState(false);
  const [nullRate] = useState(15);
  const [injectOutliers, setInjectOutliers] = useState(false);
  const [injectMalformedDates, setInjectMalformedDates] = useState(false);
  const [injectSchemaDrift, setInjectSchemaDrift] = useState(false);

  const fetchPresets = useCallback(async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/synthetic-data/presets`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setPresets(data.presets || {});
      }
    } catch (err) {
      console.error('Error fetching presets:', err);
    }
  }, []);

  const generateData = useCallback(async (presetKey: string, count: number) => {
    try {
      setLoading(true);
      setIsChaosApplied(false);
      setMutationLogs([]);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/synthetic-data/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          preset: presetKey,
          num_rows: count
        })
      });
      if (res.ok) {
        const data = await res.json();
        setGeneratedData(data.dataset || []);
      }
    } catch (err) {
      toast.error('Failed to generate synthetic data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPresets();
    generateData(selectedPreset, rowCount);
  }, [fetchPresets, generateData, selectedPreset, rowCount]);

  const applyChaos = async () => {
    if (generatedData.length === 0) return;
    try {
      setChaosLoading(true);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/synthetic-data/inject-chaos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          dataset: generatedData,
          recipe: {
            inject_null_spikes: injectNulls,
            null_spike_rate_pct: nullRate,
            inject_outliers: injectOutliers,
            inject_malformed_dates: injectMalformedDates,
            inject_schema_drift: injectSchemaDrift
          }
        })
      });
      if (res.ok) {
        const data = await res.json();
        setGeneratedData(data.mutated_dataset || []);
        setMutationLogs(data.mutation_logs || []);
        setIsChaosApplied(true);
        toast.success('Chaos engineering recipe applied!');
      }
    } catch (err) {
      toast.error('Failed to apply chaos mutations');
    } finally {
      setChaosLoading(false);
    }
  };

  const exportCSV = () => {
    if (generatedData.length === 0) return;
    const headers = Object.keys(generatedData[0]);
    const csvContent = [
      headers.join(','),
      ...generatedData.map(row =>
        headers.map(h => JSON.stringify(row[h] ?? '')).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `synthetic_${selectedPreset}_${generatedData.length}rows.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Synthetic CSV downloaded');
  };

  const exportJSON = () => {
    if (generatedData.length === 0) return;
    const blob = new Blob([JSON.stringify(generatedData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `synthetic_${selectedPreset}_${generatedData.length}rows.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Synthetic JSON downloaded');
  };

  const columns = generatedData.length > 0 ? Object.keys(generatedData[0]) : [];

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-md shadow-indigo-500/20 shrink-0">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              AI Synthetic Test Data & Chaos Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generate referentially integral mock datasets and inject controlled anomalies to stress-test pipelines.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => generateData(selectedPreset, rowCount)}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-xs transition whitespace-nowrap shrink-0"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-purple-500' : ''} />
            Regenerate Clean
          </button>
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-purple-600 text-white hover:bg-purple-700 shadow-md shadow-purple-500/20 transition whitespace-nowrap shrink-0"
          >
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </div>

      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Domain Presets"
          value={Object.keys(presets).length || 4}
          subtext="E-Commerce, Banking & Orders"
          trend={{ direction: 'neutral', value: '4 Ready', isPositive: true }}
          icon={<Layers size={18} />}
          variant="default"
        />
        <StandardMetricsCard
          label="Synthesized Records"
          value={generatedData.length || rowCount}
          subtext="High-fidelity mock data"
          trend={{ direction: 'up', value: `${rowCount} Batch`, isPositive: true }}
          icon={<Database size={18} />}
          variant="governance"
        />
        <StandardMetricsCard
          label="Drift Resilient"
          value={isChaosApplied ? 'Chaos Mode' : 'Clean Mock'}
          subtext={isChaosApplied ? 'Mutations injected' : 'Zero schema drift'}
          trend={{ direction: isChaosApplied ? 'down' : 'up', value: isChaosApplied ? 'Injected' : 'Valid', isPositive: !isChaosApplied }}
          icon={<Sparkles size={18} />}
          variant={isChaosApplied ? 'warning' : 'success'}
        />
        <StandardMetricsCard
          label="Synthesis Velocity"
          value="< 0.2s"
          subtext="In-memory generation engine"
          trend={{ direction: 'up', value: 'Instant', isPositive: true }}
          icon={<CheckCircle size={18} />}
          variant="info"
        />
      </StandardKPIGrid>

      {/* Preset Selector & Generation Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Preset & Schema Configuration */}
        <div className="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers size={18} className="text-purple-500" />
            Domain Schema Template & Volume
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              { key: 'raw_orders', label: 'PG: raw_orders', desc: 'Synthesize schema-matched orders for PostgreSQL raw_orders table' },
              { key: 'dim_customers', label: 'PG: dim_customers', desc: 'Synthesize PII customer profiles with country, email, ssn' },
              { key: 'ecommerce', label: 'E-commerce Orders', desc: 'Orders, customers, items, amounts, statuses' },
              { key: 'banking', label: 'Banking Ledger', desc: 'Transactions, accounts, fraud flags, UUIDs' },
            ].map(p => (
              <div
                key={p.key}
                onClick={() => setSelectedPreset(p.key)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  selectedPreset === p.key
                    ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-500 text-purple-900 dark:text-purple-100 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60 hover:bg-slate-100/60'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>{p.label}</span>
                  {selectedPreset === p.key && <CheckCircle size={14} className="text-purple-600 dark:text-purple-400" />}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">{p.desc}</div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Target Rows:</span>
              {[25, 50, 100, 250, 500].map(cnt => (
                <button
                  key={cnt}
                  onClick={() => setRowCount(cnt)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    rowCount === cnt
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-400 font-mono">
              Fields: {presets[selectedPreset]?.length || 6} columns
            </div>
          </div>
        </div>

        {/* Right 1 col: Chaos Injection Panel */}
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Flame size={18} className="text-rose-500" />
                Chaos Engineering Stress Tests
              </h3>
              {isChaosApplied && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                  Mutated
                </span>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                <span className="font-medium text-slate-700 dark:text-slate-300">Inject Null Spikes</span>
                <input
                  type="checkbox"
                  checked={injectNulls}
                  onChange={(e) => setInjectNulls(e.target.checked)}
                  className="rounded text-purple-600 focus:ring-purple-500 h-4 w-4"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                <span className="font-medium text-slate-700 dark:text-slate-300">Inject Extreme Outliers</span>
                <input
                  type="checkbox"
                  checked={injectOutliers}
                  onChange={(e) => setInjectOutliers(e.target.checked)}
                  className="rounded text-purple-600 focus:ring-purple-500 h-4 w-4"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                <span className="font-medium text-slate-700 dark:text-slate-300">Corrupt Timestamps</span>
                <input
                  type="checkbox"
                  checked={injectMalformedDates}
                  onChange={(e) => setInjectMalformedDates(e.target.checked)}
                  className="rounded text-purple-600 focus:ring-purple-500 h-4 w-4"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                <span className="font-medium text-slate-700 dark:text-slate-300">Rogue Schema Drift Column</span>
                <input
                  type="checkbox"
                  checked={injectSchemaDrift}
                  onChange={(e) => setInjectSchemaDrift(e.target.checked)}
                  className="rounded text-purple-600 focus:ring-purple-500 h-4 w-4"
                />
              </label>
            </div>
          </div>

          <button
            onClick={applyChaos}
            disabled={chaosLoading}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white shadow-md shadow-rose-500/20 transition flex items-center justify-center gap-2"
          >
            <Flame size={15} className={chaosLoading ? 'animate-bounce' : ''} />
            Inject Chaos Recipe Into Dataset
          </button>
        </div>
      </div>

      {/* Mutation Logs Banner */}
      {mutationLogs.length > 0 && (
        <div className="bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl p-4 text-xs space-y-1">
          <div className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5 mb-1">
            <AlertTriangle size={15} /> Chaos Mutations Successfully Injected:
          </div>
          <ul className="list-disc pl-5 text-rose-700 dark:text-rose-400 space-y-0.5 font-mono text-[11px]">
            {mutationLogs.map((log, idx) => (
              <li key={idx}>{log}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Generated Dataset Table Grid */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Database size={18} className="text-purple-500" />
              Generated Dataset Preview ({generatedData.length} records)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live synthetic data records matching semantic types and chaos rules.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={exportJSON}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
            >
              <FileJson size={13} /> JSON
            </button>
            <button
              onClick={exportCSV}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
            >
              <FileSpreadsheet size={13} /> CSV
            </button>
          </div>
        </div>

        <StandardTable
          columns={[
            {
              key: '_row_num',
              header: '#',
              width: '60px',
              align: 'center',
              sortable: false,
              render: (_, idx) => <span className="text-slate-400 font-sans text-xs">{idx + 1}</span>
            },
            ...columns.map(col => ({
              key: col,
              header: col,
              render: (row: any) => {
                const val = row[col];
                const isNull = val === null || val === undefined;
                const isOutlier = typeof val === 'number' && (val > 100000 || val < 0);
                const isCorruptedDate = typeof val === 'string' && (val.includes('99/99') || val.includes('INVALID'));
                const isRogueCol = col.startsWith('_unexpected');

                return (
                  <span
                    className={`font-mono text-xs px-2 py-0.5 rounded ${
                      isNull
                        ? 'bg-amber-100/60 dark:bg-amber-900/40 text-amber-900 dark:text-amber-300 font-bold'
                        : isOutlier
                        ? 'bg-rose-100/60 dark:bg-rose-900/40 text-rose-900 dark:text-rose-300 font-bold'
                        : isCorruptedDate
                        ? 'bg-purple-100/60 dark:bg-purple-900/40 text-purple-900 dark:text-purple-300 font-bold'
                        : isRogueCol
                        ? 'bg-rose-50/50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isNull ? 'NULL' : String(val)}
                  </span>
                );
              }
            }))
          ]}
          data={generatedData}
          keyExtractor={(_, idx) => idx}
          searchable
          searchPlaceholder="Search generated dataset values…"
        />
      </div>
    </div>
  );
};
