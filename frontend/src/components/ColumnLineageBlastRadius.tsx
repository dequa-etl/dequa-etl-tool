import React, { useState, useEffect, useCallback } from 'react';
import {
  GitFork, AlertOctagon,
  Database, Layers, BarChart3, RefreshCw, Send, Copy, Check
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface LineageNode {
  id: string;
  label: string;
  table: string;
  tier: 'RAW' | 'STAGING' | 'MARTS' | 'BI_DASHBOARD' | 'REVERSE_ETL';
  type: string;
}

interface BlastRadiusResult {
  root_column: string;
  target_table: string;
  target_column: string;
  mutation_type: string;
  total_impacted_downstream_nodes: number;
  impacted_nodes: LineageNode[];
  impacted_bi_dashboards_count: number;
  impacted_reverse_etl_syncs_count: number;
  impacted_marts_count: number;
  risk_score: number;
  risk_level: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW';
  suggested_action: string;
}

export const ColumnLineageBlastRadius: React.FC = () => {
  const [nodes, setNodes] = useState<LineageNode[]>([]);
  const [targetTable, setTargetTable] = useState('raw_orders');
  const [targetColumn, setTargetColumn] = useState('total_amount');
  const [mutationType, setMutationType] = useState('DROP_COLUMN');
  const [blastResult, setBlastResult] = useState<BlastRadiusResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedAlert, setCopiedAlert] = useState(false);

  const fetchGraph = useCallback(async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/column-lineage/graph`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setNodes(data.nodes || []);
      }
    } catch (err) {
      console.error('Error fetching lineage graph:', err);
    }
  }, []);

  const runSimulation = useCallback(async () => {
    try {
      setLoading(true);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/column-lineage/simulate-blast-radius`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          target_table: targetTable,
          target_column: targetColumn,
          mutation_type: mutationType
        })
      });
      if (res.ok) {
        const data = await res.json();
        setBlastResult(data);
        toast.success(`Blast radius analyzed: ${data.risk_level} Risk`);
      }
    } catch (err) {
      toast.error('Simulation failed');
    } finally {
      setLoading(false);
    }
  }, [targetTable, targetColumn, mutationType]);

  useEffect(() => {
    fetchGraph();
    runSimulation();
  }, [fetchGraph, runSimulation]);

  const handleBroadcastAlert = () => {
    if (!blastResult) return;
    const msg = `🚨 *Dequa Schema Migration Notice* 🚨\nColumn \`${blastResult.root_column}\` is scheduled for ${blastResult.mutation_type}.\nImpact: ${blastResult.impacted_bi_dashboards_count} BI Dashboards & ${blastResult.impacted_reverse_etl_syncs_count} Operational Syncs. Risk: ${blastResult.risk_level}.`;
    navigator.clipboard.writeText(msg);
    setCopiedAlert(true);
    toast.success('Stakeholder broadcast notification copied to clipboard');
    setTimeout(() => setCopiedAlert(false), 2000);
  };

  const impactedIds = new Set(blastResult?.impacted_nodes.map(n => n.id) || []);

  const tiers: Array<{ key: LineageNode['tier']; label: string; icon: any }> = [
    { key: 'RAW', label: 'Raw Ingestion', icon: Database },
    { key: 'STAGING', label: 'Staging Models', icon: Layers },
    { key: 'MARTS', label: 'Data Marts', icon: Layers },
    { key: 'BI_DASHBOARD', label: 'BI Dashboards', icon: BarChart3 },
    { key: 'REVERSE_ETL', label: 'Reverse ETL Syncs', icon: Send },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-gradient-to-tr from-amber-600 to-rose-600 text-white shadow-lg shadow-amber-500/20 shrink-0">
              <GitFork size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Column Lineage & Blast Radius Simulator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Trace column-to-column provenance and calculate downstream operational blast radius before modifying schemas.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={handleBroadcastAlert}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 shadow-sm transition whitespace-nowrap active:scale-95"
            >
              {copiedAlert ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
              Broadcast Consumer Alert
            </button>
          </div>
        </div>
      </div>

      {/* Simulator Control Bar */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Source Table
            </label>
            <select
              value={targetTable}
              onChange={(e) => setTargetTable(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
            >
              <option value="raw_orders">raw_orders</option>
              <option value="stg_orders">stg_orders</option>
              <option value="mart_finance">mart_finance</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mutated Column
            </label>
            <select
              value={targetColumn}
              onChange={(e) => setTargetColumn(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
            >
              <option value="total_amount">total_amount</option>
              <option value="tax_rate">tax_rate</option>
              <option value="customer_id">customer_id</option>
              <option value="order_id">order_id</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Proposed Schema Mutation
            </label>
            <select
              value={mutationType}
              onChange={(e) => setMutationType(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="DROP_COLUMN">DROP_COLUMN (High Risk)</option>
              <option value="TYPE_NARROWING">TYPE_NARROWING (Float -&gt; Int)</option>
              <option value="NULL_SPIKE">NULL_SPIKE (Anomalous Nulls)</option>
            </select>
          </div>

          <div>
            <button
              onClick={runSimulation}
              disabled={loading}
              className="w-full py-2 px-4 rounded-lg text-xs font-bold bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white shadow-md shadow-amber-500/20 transition flex items-center justify-center gap-2"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Simulate Impact
            </button>
          </div>
        </div>
      </div>

      {/* Impact Score KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-red hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Criticality Risk</p>
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 leading-none">{blastResult?.risk_level || 'HIGH'}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-rose-600 font-bold">Score: {blastResult?.risk_score || 75}/100</span>
                <span>•</span>
                <span>Breaking SLA</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center icon-glow-red">
              <AlertOctagon size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Downstream Models</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">{blastResult?.total_impacted_downstream_nodes || 4} nodes</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <Layers size={12} />
                <span>{blastResult?.impacted_marts_count || 2} production marts</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <Layers size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Impacted Dashboards</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">{blastResult?.impacted_bi_dashboards_count || 1} boards</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-purple-600 dark:text-purple-400 font-semibold">
                <BarChart3 size={12} />
                <span>Executive ARR Analytics</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <BarChart3 size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Operational Syncs</p>
              <p className="text-2xl font-black text-teal-600 dark:text-teal-400 mt-1 leading-none">{blastResult?.impacted_reverse_etl_syncs_count || 1} syncs</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-teal-600 dark:text-teal-400 font-semibold">
                <Send size={12} />
                <span>Salesforce CRM active</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <Send size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* Visual Multi-Tier Lineage Canvas */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <GitFork size={18} className="text-amber-500" />
          Multi-Tier Column Lineage Dependency Flow
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Red highlighted nodes represent columns with breaking downstream dependencies if <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{targetTable}.{targetColumn}</span> is mutated.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 pt-4">
          {tiers.map((tier) => {
            const tierNodes = nodes.filter(n => n.tier === tier.key);
            const Icon = tier.icon;
            return (
              <div key={tier.key} className="space-y-3 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  <Icon size={14} className="text-amber-500" />
                  {tier.label}
                </div>

                <div className="space-y-2">
                  {tierNodes.map((n) => {
                    const isRoot = n.id === `${targetTable}.${targetColumn}`;
                    const isImpacted = impactedIds.has(n.id);
                    return (
                      <div
                        key={n.id}
                        className={`p-3 rounded-lg border text-xs font-mono transition-all ${
                          isRoot
                            ? 'bg-amber-100 dark:bg-amber-950/80 border-amber-500 text-amber-900 dark:text-amber-100 font-bold ring-2 ring-amber-400'
                            : isImpacted
                            ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-400 text-rose-900 dark:text-rose-200 font-semibold shadow-xs'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold">{n.label}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{n.type}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-sans">
                          {n.table}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
