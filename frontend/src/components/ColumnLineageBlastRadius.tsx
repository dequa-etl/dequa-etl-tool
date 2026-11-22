import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  GitFork, AlertOctagon, Database, Layers, BarChart3, RefreshCw, Send, Copy, Check,
  Search, Filter, ArrowRight, ShieldAlert, Sparkles, X, ChevronRight, Info, ExternalLink,
  Download, Eye, CheckCircle2
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

interface LineageNode {
  id: string;
  label: string;
  table: string;
  tier: 'RAW' | 'STAGING' | 'MARTS' | 'BI_DASHBOARD' | 'REVERSE_ETL';
  type: string;
}

interface LineageEdge {
  from: string;
  to: string;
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
  simulated_at?: string;
}

export const ColumnLineageBlastRadius: React.FC = () => {
  const [nodes, setNodes] = useState<LineageNode[]>([]);
  const [edges, setEdges] = useState<LineageEdge[]>([]);
  const [targetTable, setTargetTable] = useState('raw_orders');
  const [targetColumn, setTargetColumn] = useState('total_amount');
  const [mutationType, setMutationType] = useState('DROP_COLUMN');
  const [blastResult, setBlastResult] = useState<BlastRadiusResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedAlert, setCopiedAlert] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyImpacted, setOnlyImpacted] = useState(false);
  const [selectedTier, setSelectedTier] = useState<string>('ALL');
  const [inspectedNode, setInspectedNode] = useState<LineageNode | null>(null);

  // ── Fetch Lineage Graph (Nodes & Edges) ──
  const fetchGraph = useCallback(async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/column-lineage/graph`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setNodes(data.nodes || []);
        setEdges(data.edges || []);
      }
    } catch (err) {
      console.error('Error fetching lineage graph:', err);
    }
  }, []);

  // ── Simulate Blast Radius ──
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
  }, [fetchGraph]);

  useEffect(() => {
    runSimulation();
  }, [runSimulation]);

  // Dynamically derive unique source tables from graph nodes
  const availableTables = useMemo(() => {
    const rawTables = Array.from(new Set(nodes.filter(n => n.tier === 'RAW' || n.tier === 'STAGING').map(n => n.table)));
    return rawTables.length > 0 ? rawTables : ['raw_orders', 'dim_customers', 'staging_orders', 'gold_sales_agg'];
  }, [nodes]);

  // Dynamically derive columns belonging to targetTable
  const availableColumns = useMemo(() => {
    const cols = nodes.filter(n => n.table === targetTable).map(n => n.label);
    return cols.length > 0 ? cols : ['total_amount', 'order_id', 'customer_id', 'order_status'];
  }, [nodes, targetTable]);

  // Ensure selected column stays in sync when table changes
  const handleTableChange = (newTable: string) => {
    setTargetTable(newTable);
    const cols = nodes.filter(n => n.table === newTable).map(n => n.label);
    if (cols.length > 0 && !cols.includes(targetColumn)) {
      setTargetColumn(cols[0]);
    }
  };

  const handleBroadcastAlert = () => {
    if (!blastResult) return;
    const msg = `🚨 *Dequa Schema Migration Warning* 🚨\nTarget Column: \`${blastResult.root_column}\`\nPlanned Mutation: ${blastResult.mutation_type}\nCriticality: ${blastResult.risk_level} (Score: ${blastResult.risk_score}/100)\nImpacted Assets: ${blastResult.impacted_marts_count} Production Marts, ${blastResult.impacted_bi_dashboards_count} BI Dashboards, ${blastResult.impacted_reverse_etl_syncs_count} Reverse ETL Syncs.\nSuggested Action: ${blastResult.suggested_action}`;
    navigator.clipboard.writeText(msg);
    setCopiedAlert(true);
    toast.success('Stakeholder broadcast notification copied to clipboard');
    setTimeout(() => setCopiedAlert(false), 2000);
  };

  const handleExportSpec = () => {
    if (!blastResult) return;
    const reportData = {
      audit_title: 'Dequa Column Blast Radius Assessment',
      simulated_at: blastResult.simulated_at || new Date().toISOString(),
      root_target: {
        table: blastResult.target_table,
        column: blastResult.target_column,
        mutation: blastResult.mutation_type
      },
      criticality_score: blastResult.risk_score,
      criticality_level: blastResult.risk_level,
      total_impacted_nodes: blastResult.total_impacted_downstream_nodes,
      impacted_assets: blastResult.impacted_nodes,
      graph_edges: edges.filter(e => e.from.startsWith(targetTable) || blastResult.impacted_nodes.some(n => n.id === e.to))
    };
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `column_blast_radius_${targetTable}_${targetColumn}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Blast radius report exported');
  };

  const impactedIds = useMemo(() => {
    return new Set(blastResult?.impacted_nodes.map(n => n.id) || []);
  }, [blastResult]);

  const tiers: Array<{ key: LineageNode['tier']; label: string; icon: any; color: string }> = [
    { key: 'RAW', label: 'Raw Ingestion', icon: Database, color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800' },
    { key: 'STAGING', label: 'Staging Models', icon: Layers, color: 'text-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' },
    { key: 'MARTS', label: 'Data Marts', icon: Layers, color: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800' },
    { key: 'BI_DASHBOARD', label: 'BI Dashboards', icon: BarChart3, color: 'text-purple-500 bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800' },
    { key: 'REVERSE_ETL', label: 'Reverse ETL Syncs', icon: Send, color: 'text-teal-500 bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800' },
  ];

  // Upstream and Downstream relationships for inspected node
  const inspectedUpstream = useMemo(() => {
    if (!inspectedNode) return [];
    return edges.filter(e => e.to === inspectedNode.id).map(e => e.from);
  }, [inspectedNode, edges]);

  const inspectedDownstream = useMemo(() => {
    if (!inspectedNode) return [];
    return edges.filter(e => e.from === inspectedNode.id).map(e => e.to);
  }, [inspectedNode, edges]);

  return (
    <div className="space-y-5 pb-12">
      {/* ── Control & Simulation Command Bar ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 flex-1">
            <div>
              <label htmlFor="col-source-table" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Source Table
              </label>
              <select
                id="col-source-table"
                name="source_table"
                value={targetTable}
                onChange={(e) => handleTableChange(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all"
              >
                {availableTables.map(tbl => (
                  <option key={tbl} value={tbl}>{tbl}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="col-target-column" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mutated Column
              </label>
              <select
                id="col-target-column"
                name="target_column"
                value={targetColumn}
                onChange={(e) => setTargetColumn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all"
              >
                {availableColumns.map(col => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="col-mutation-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Proposed Schema Mutation
              </label>
              <select
                id="col-mutation-type"
                name="mutation_type"
                value={mutationType}
                onChange={(e) => setMutationType(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all"
              >
                <option value="DROP_COLUMN">DROP_COLUMN (High Risk)</option>
                <option value="TYPE_NARROWING">TYPE_NARROWING (Float → Int)</option>
                <option value="NULL_SPIKE">NULL_SPIKE (Anomalous Nulls)</option>
                <option value="RENAME_COLUMN">RENAME_COLUMN (Breaking Ref)</option>
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
            <button
              type="button"
              id="simulate-impact-btn"
              onClick={runSimulation}
              disabled={loading}
              className="flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white shadow-sm hover:shadow-md transition active:scale-95 disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Simulate Impact</span>
            </button>

            <button
              type="button"
              id="broadcast-alert-btn"
              onClick={handleBroadcastAlert}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition active:scale-95 shadow-xs"
              title="Copy formatted alert to clipboard for Slack, PagerDuty or Teams"
            >
              {copiedAlert ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              <span>{copiedAlert ? 'Copied!' : 'Broadcast Alert'}</span>
            </button>

            <button
              type="button"
              id="export-spec-btn"
              onClick={handleExportSpec}
              className="p-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition shadow-xs"
              title="Export Blast Radius Report as JSON"
              aria-label="Export Blast Radius Report"
            >
              <Download size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Impact KPI Scorecards ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Criticality Risk"
          value={blastResult?.risk_level || 'HIGH'}
          subtext={`Score: ${blastResult?.risk_score || 55}/100 · Breaking SLA`}
          trend={{ value: 'Elevated Risk', direction: 'down', isPositive: false }}
          icon={<AlertOctagon className="w-5 h-5" />}
          variant="failure"
        />
        <StandardMetricsCard
          label="Downstream Models"
          value={`${blastResult?.total_impacted_downstream_nodes || 2} nodes`}
          subtext={`${blastResult?.impacted_marts_count || 2} production marts`}
          trend={{ value: 'Impacted Nodes', direction: 'neutral', isPositive: true }}
          icon={<Layers className="w-5 h-5" />}
          variant="default"
        />
        <StandardMetricsCard
          label="Impacted Dashboards"
          value={`${blastResult?.impacted_bi_dashboards_count || 1} boards`}
          subtext="Tableau Revenue KPI"
          trend={{ value: 'Executive BI', direction: 'neutral', isPositive: true }}
          icon={<BarChart3 className="w-5 h-5" />}
          variant="governance"
        />
        <StandardMetricsCard
          label="Operational Syncs"
          value={`${blastResult?.impacted_reverse_etl_syncs_count || 1} syncs`}
          subtext="Salesforce Customer 360"
          trend={{ value: 'Reverse ETL', direction: 'neutral', isPositive: true }}
          icon={<Send className="w-5 h-5" />}
          variant="info"
        />
      </StandardKPIGrid>

      {/* ── Multi-Tier Column Canvas & Filter Toolbar ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        {/* Canvas Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GitFork size={16} className="text-amber-500" />
              <span>Multi-Tier Column Lineage Dependency Flow</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Red highlighted nodes indicate breaking downstream schema dependencies if <strong className="font-mono text-slate-700 dark:text-slate-300">{targetTable}.{targetColumn}</strong> is mutated.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {/* Search Box */}
            <div className="relative w-full sm:w-56">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                id="search-column-flow"
                name="search_column_flow"
                placeholder="Search column or model..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Impact Filter Pill */}
            <button
              type="button"
              id="toggle-impacted-filter"
              onClick={() => setOnlyImpacted(!onlyImpacted)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                onlyImpacted
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-800 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <ShieldAlert size={13} />
              <span>{onlyImpacted ? `Impacted Only (${impactedIds.size})` : `Show All (${nodes.length})`}</span>
            </button>
          </div>
        </div>

        {/* ── Multi-Tier Columns Grid ── */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5 pt-2">
          {tiers.map((tier) => {
            const Icon = tier.icon;
            let tierNodes = nodes.filter(n => n.tier === tier.key);
            
            if (onlyImpacted) {
              tierNodes = tierNodes.filter(n => n.id === `${targetTable}.${targetColumn}` || impactedIds.has(n.id));
            }
            if (searchQuery.trim()) {
              const q = searchQuery.toLowerCase();
              tierNodes = tierNodes.filter(n => n.label.toLowerCase().includes(q) || n.table.toLowerCase().includes(q));
            }

            return (
              <div key={tier.key} className="space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800 flex flex-col">
                {/* Tier Title */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    <Icon size={14} className="text-amber-500" />
                    <span>{tier.label}</span>
                  </div>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {tierNodes.length}
                  </span>
                </div>

                {/* Nodes Stack */}
                <div className="space-y-2 flex-1 overflow-y-auto max-h-[520px] pr-1">
                  {tierNodes.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-400 dark:text-slate-500">
                      No matching columns
                    </div>
                  ) : (
                    tierNodes.map((n) => {
                      const isRoot = n.id === `${targetTable}.${targetColumn}`;
                      const isImpacted = impactedIds.has(n.id);
                      const isInspected = inspectedNode?.id === n.id;
                      
                      // Find outgoing dependencies
                      const outgoingEdges = edges.filter(e => e.from === n.id);

                      return (
                        <div
                          key={n.id}
                          onClick={() => setInspectedNode(n)}
                          className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                            isRoot
                              ? 'bg-amber-50 dark:bg-amber-950/80 border-amber-400 dark:border-amber-600 text-amber-950 dark:text-amber-100 font-bold ring-2 ring-amber-400/50 shadow-xs'
                              : isImpacted
                              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-400 dark:border-rose-800 text-rose-950 dark:text-rose-100 font-semibold shadow-xs'
                              : isInspected
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-700 text-indigo-900 dark:text-indigo-200'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:shadow-xs'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold truncate" title={n.label}>
                              {n.label}
                            </span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700/80 text-slate-500 dark:text-slate-400 shrink-0 font-mono">
                              {n.type}
                            </span>
                          </div>

                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-sans truncate" title={n.table}>
                            {n.table}
                          </div>

                          {/* Status Indicators */}
                          <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/50 text-[10px]">
                            {isRoot ? (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                                <Sparkles size={11} /> Root Mutation
                              </span>
                            ) : isImpacted ? (
                              <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400 animate-pulse">
                                <AlertOctagon size={11} /> Impacted
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">
                                Unaffected
                              </span>
                            )}

                            {outgoingEdges.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 text-[10px]">
                                <span>{outgoingEdges.length}</span>
                                <ArrowRight size={10} />
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Slide-Over Column Inspection Drawer ── */}
      {inspectedNode && (
        <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
          {/* Drawer Header */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                <Info size={16} />
              </span>
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                  {inspectedNode.table}.{inspectedNode.label}
                </h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Tier: {inspectedNode.tier} • Type: {inspectedNode.type}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInspectedNode(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Close column inspector"
            >
              <X size={16} />
            </button>
          </div>

          {/* Drawer Content */}
          <div className="p-4 space-y-4 flex-1 overflow-y-auto text-xs">
            {/* Status Callout */}
            <div className={`p-3 rounded-xl border ${
              inspectedNode.id === `${targetTable}.${targetColumn}`
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                : impactedIds.has(inspectedNode.id)
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}>
              <div className="font-bold flex items-center gap-1.5">
                {inspectedNode.id === `${targetTable}.${targetColumn}` ? (
                  <>
                    <Sparkles size={14} className="text-amber-500" />
                    <span>Root Mutation Source</span>
                  </>
                ) : impactedIds.has(inspectedNode.id) ? (
                  <>
                    <AlertOctagon size={14} className="text-rose-500" />
                    <span>Critical Blast Radius Impact</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} className="text-emerald-500" />
                    <span>Protected / Unaffected</span>
                  </>
                )}
              </div>
              <p className="text-[11px] mt-1 opacity-90">
                {inspectedNode.id === `${targetTable}.${targetColumn}`
                  ? `This column is the root target of the proposed ${mutationType} schema modification.`
                  : impactedIds.has(inspectedNode.id)
                  ? `Breaking SLA dependency detected. If ${targetTable}.${targetColumn} is mutated, this column will fail downstream queries.`
                  : 'This asset has no direct or indirect downstream dependency on the mutated column.'}
              </p>
            </div>

            {/* Upstream Lineage Sources */}
            <div>
              <h5 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[10px] mb-2 flex items-center gap-1">
                <span>Upstream Sources</span>
                <span className="text-[10px] text-slate-400">({inspectedUpstream.length})</span>
              </h5>
              {inspectedUpstream.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">No upstream column dependencies (Source of Record).</p>
              ) : (
                <ul className="space-y-1.5 font-mono">
                  {inspectedUpstream.map(up => (
                    <li key={up} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] flex items-center gap-1.5">
                      <span className="text-slate-400">←</span>
                      <span className="truncate">{up}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Downstream Consumers */}
            <div>
              <h5 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[10px] mb-2 flex items-center gap-1">
                <span>Downstream Dependents</span>
                <span className="text-[10px] text-slate-400">({inspectedDownstream.length})</span>
              </h5>
              {inspectedDownstream.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">No direct downstream dependents registered.</p>
              ) : (
                <ul className="space-y-1.5 font-mono">
                  {inspectedDownstream.map(down => (
                    <li key={down} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] flex items-center gap-1.5">
                      <span className="text-indigo-500">→</span>
                      <span className="truncate">{down}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Drawer Actions */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-2">
            <button
              type="button"
              onClick={() => {
                if (inspectedNode.tier === 'RAW' || inspectedNode.tier === 'STAGING') {
                  setTargetTable(inspectedNode.table);
                  setTargetColumn(inspectedNode.label);
                  setInspectedNode(null);
                  toast.success(`Target set to ${inspectedNode.table}.${inspectedNode.label}`);
                } else {
                  toast.error('Simulation root must be a RAW or STAGING table');
                }
              }}
              className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs transition"
            >
              Simulate Mutation for This Column
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(`${inspectedNode.table}.${inspectedNode.label}`);
                toast.success('Column FQN copied to clipboard');
              }}
              className="w-full py-1.5 px-3 text-xs font-medium rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              Copy Column FQN
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
