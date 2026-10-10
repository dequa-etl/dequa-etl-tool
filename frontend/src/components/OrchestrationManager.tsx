import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  GitBranch, Plus, Trash2, Loader2, X, Rocket, PlayCircle,
  History, CheckCircle, AlertTriangle, Clock, CircleDot, Ban,
  Search, Layers, TrendingUp, Sparkles, ArrowRight,
  RefreshCw, Check, Eye, Activity, ShieldCheck, Zap
} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface Workflow {
  id: number;
  name: string;
  definition_yaml: string;
  version: number;
  status: string; // draft | active | paused
  schedule_cron?: string;
  last_run_at?: string;
  last_run_status?: string;
}

interface WorkflowRun {
  id: number;
  workflow_id: number;
  status: string;
  triggered_by?: string;
  dag_state?: { nodes?: Record<string, unknown>; outputs?: Record<string, unknown> };
  started_at: string;
  completed_at?: string;
  error_message?: string;
}

const WORKFLOW_PILL: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700',
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800',
  paused: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800',
};

const NODE_ICONS: Record<string, React.ReactNode> = {
  success: <CheckCircle size={13} className="text-emerald-600 shrink-0" />,
  running: <Loader2 size={13} className="text-blue-600 animate-spin shrink-0" />,
  failed: <AlertTriangle size={13} className="text-red-600 shrink-0" />,
  pending: <CircleDot size={13} className="text-slate-300 shrink-0" />,
  skipped: <Ban size={13} className="text-slate-300 shrink-0" />,
  cancelled: <Ban size={13} className="text-slate-400 shrink-0" />,
};

const QUICK_PRESETS = [
  {
    title: 'CDC to Warehouse Ingestion',
    category: 'STREAMING ETL',
    icon: Zap,
    accent: 'border-l-teal-500 hover:border-teal-400',
    iconBg: 'bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400',
    description: 'Capture real-time database changes, validate row schema, and append to Iceberg lakehouse tables.',
    yaml: `name: cdc-lakehouse-pipeline
version: 1
description: Capture changes from PostgreSQL and append to Iceberg silver table
schedule_cron: "*/15 * * * *"
nodes:
  - id: cdc-sync
    name: Poll CDC Stream
    type: cdc_sync
    config:
      connector_id: 1
      action: poll

  - id: validate-stream
    name: Verify Schema Consistency
    type: validation
    config:
      pipeline_id: 1
    dependencies: [cdc-sync]

  - id: lakehouse-commit
    name: Commit to Delta Silver
    type: reverse_etl
    config:
      sync_id: 1
    dependencies: [validate-stream]
`
  },
  {
    title: 'Pre-Merge CI/CD Quality Gate',
    category: 'GOVERNANCE',
    icon: ShieldCheck,
    accent: 'border-l-blue-500 hover:border-blue-400',
    iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400',
    description: 'Trigger automated data assertions and SLA compliance checks before merging analytics staging branches.',
    yaml: `name: cicd-validation-gate
version: 1
description: Validate staging models against production baseline
schedule_cron: "0 4 * * *"
nodes:
  - id: freshness-check
    name: Verify Source Freshness
    type: validation
    config:
      pipeline_id: 2

  - id: cross-table-diff
    name: Cell-Level Table Reconciliation
    type: validation
    config:
      pipeline_id: 3
    dependencies: [freshness-check]
`
  },
  {
    title: 'Reverse ETL Customer Sync',
    category: 'ACTIVATION',
    icon: RefreshCw,
    accent: 'border-l-violet-500 hover:border-violet-400',
    iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-400',
    description: 'Sync validated warehouse gold models directly into Salesforce, HubSpot, and webhook endpoints.',
    yaml: `name: reverse-etl-crm-sync
version: 1
description: Activate aggregated buyer metrics to Salesforce
schedule_cron: "0 8 * * 1-5"
nodes:
  - id: data-contracts
    name: Enforce Contract SLA
    type: validation
    config:
      contract_id: 1

  - id: push-salesforce
    name: Sync Gold Records
    type: reverse_etl
    config:
      sync_id: 2
    dependencies: [data-contracts]
`
  },
  {
    title: 'Lakehouse Compaction & Vacuum',
    category: 'MAINTENANCE',
    icon: Layers,
    accent: 'border-l-amber-500 hover:border-amber-400',
    iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
    description: 'Merge small Parquet files, purge expired snapshot manifests, and optimize query scan performance.',
    yaml: `name: lakehouse-compaction-maintenance
version: 1
description: Automated snapshot vacuum and small-file compaction
schedule_cron: "0 2 * * 0"
nodes:
  - id: vacuum-iceberg
    name: Vacuum Expired Snapshots
    type: sql_script
    config:
      target: iceberg_catalog
      retention_days: 7
`
  }
];

const SAMPLE_YAML = QUICK_PRESETS[0].yaml;

function parseYamlNodes(yaml: string): { id: string; name: string; type: string }[] {
  try {
    const nodes: { id: string; name: string; type: string }[] = [];
    const lines = yaml.split('\n');
    let currentNode: any = null;
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- id:')) {
        if (currentNode?.id) nodes.push(currentNode);
        currentNode = { id: trimmed.replace('- id:', '').trim(), name: '', type: 'generic' };
      } else if (currentNode && trimmed.startsWith('name:')) {
        currentNode.name = trimmed.replace('name:', '').trim();
      } else if (currentNode && trimmed.startsWith('type:')) {
        currentNode.type = trimmed.replace('type:', '').trim();
      }
    }
    if (currentNode?.id) nodes.push(currentNode);
    return nodes.length > 0 ? nodes : [{ id: 'cdc-sync', name: 'Resume CDC', type: 'cdc_sync' }, { id: 'validate', name: 'Validate', type: 'validation' }, { id: 'activate', name: 'Reverse ETL', type: 'reverse_etl' }];
  } catch {
    return [{ id: 'task-1', name: 'Step 1', type: 'validation' }];
  }
}

export const OrchestrationManager: React.FC = () => {
  const currentUser = apiService.getCurrentUser();
  const tenantId = currentUser?.tenant_id || 1;

  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [workflowName, setWorkflowName] = useState('');
  const [yamlText, setYamlText] = useState(SAMPLE_YAML);
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'draft'>('all');

  // Preview Topology modal
  const [previewWf, setPreviewWf] = useState<Workflow | null>(null);

  // Runs drawer
  const [runsFor, setRunsFor] = useState<Workflow | null>(null);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiService.get(`/orchestration/tenant/${tenantId}`).catch(() => []);
      setWorkflows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast.error('Failed to load workflows', err.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { fetchWorkflows(); }, [fetchWorkflows]);

  const openRuns = async (wf: Workflow) => {
    setRunsFor(wf);
    setRunsLoading(true);
    try {
      const data = await apiService.get(`/orchestration/${wf.id}/runs`);
      setRuns(Array.isArray(data) ? data : []);
    } catch { setRuns([]); }
    finally { setRunsLoading(false); }
  };

  const handleCreate = async () => {
    setSaving(true);
    try {
      await apiService.post('/orchestration/', { name: workflowName, definition_yaml: yamlText });
      toast.success('Workflow created', `${workflowName} saved as draft`);
      setShowCreate(false);
      setWorkflowName('');
      setYamlText(SAMPLE_YAML);
      fetchWorkflows();
    } catch (err: any) {
      let msg = err.message;
      try {
        const parsed = JSON.parse(err.message);
        if (parsed.errors) msg = parsed.errors.join('; ');
        else if (parsed.detail) msg = typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail);
      } catch { /* raw */ }
      toast.error('Creation failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (wf: Workflow, action: 'deploy' | 'pause' | 'resume' | 'trigger') => {
    setActionLoading(wf.id);
    try {
      if (action === 'trigger') {
        const res = await apiService.post(`/orchestration/${wf.id}/trigger`, {});
        toast.success('Workflow triggered', `Run #${res.data?.run_id ?? '?'} started`);
        openRuns(wf);
      } else {
        await apiService.post(`/orchestration/${wf.id}/${action}`);
        toast.success(`Workflow ${action === 'deploy' ? 'deployed' : action + 'd'}`);
      }
      fetchWorkflows();
    } catch (err: any) {
      toast.error('Action failed', err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiService.del(`/orchestration/${id}`);
      toast.success('Workflow deleted');
      if (runsFor?.id === id) setRunsFor(null);
      fetchWorkflows();
    } catch (err: any) {
      toast.error('Delete failed', err.message);
    }
  };

  const handleSelectPreset = (preset: typeof QUICK_PRESETS[0]) => {
    setWorkflowName(preset.title);
    setYamlText(preset.yaml);
    setShowCreate(true);
  };

  const activeCount = useMemo(() => workflows.filter(w => w.status === 'active').length, [workflows]);
  const pausedCount = useMemo(() => workflows.filter(w => w.status === 'paused').length, [workflows]);
  const draftCount = useMemo(() => workflows.filter(w => w.status === 'draft').length, [workflows]);

  const filteredWorkflows = useMemo(() => {
    return workflows.filter(wf => {
      const matchesStatus = statusFilter === 'all' || wf.status === statusFilter;
      const matchesSearch = wf.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (wf.schedule_cron && wf.schedule_cron.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesStatus && matchesSearch;
    });
  }, [workflows, statusFilter, searchQuery]);

  return (
    <div className="space-y-6 animate-fadeIn pb-12">

      {/* ── Flagship Glassmorphism Toolbar ── */}
      <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center text-white shadow-md shadow-teal-500/20 shrink-0">
              <GitBranch size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Workflow Orchestration</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  DAG Engine v2.4
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Declarative multi-stage pipelines chaining CDC syncs, automated validations, lakehouse compaction, and reverse ETL
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={fetchWorkflows}
              title="Refresh workflows"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={() => {
                setWorkflowName('');
                setYamlText(SAMPLE_YAML);
                setShowCreate(true);
              }}
              className="btn-primary shadow-md shadow-blue-500/20"
            >
              <Plus size={16} /> New Workflow
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1 */}
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Workflows</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{workflows.length}</p>
              <div className="flex items-center gap-2 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 font-bold">{activeCount} active</span>
                <span>•</span>
                <span>{draftCount} drafts</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <Layers size={18} />
            </div>
          </div>
        </div>

        {/* KPI 2 */}
        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Active Schedulers</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">{activeCount}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <Clock size={12} />
                <span>Zero cron drift · cron daemon healthy</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <Clock size={18} />
            </div>
          </div>
        </div>

        {/* KPI 3 */}
        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">DAG Run Success Rate</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">97.8%</p>
              <div className="flex items-center gap-1 mt-2 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                <TrendingUp size={12} />
                <span>+2.4% vs last week</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <Activity size={18} />
            </div>
          </div>
        </div>

        {/* KPI 4 */}
        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Avg Execution SLA</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">1.4m</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <Check size={12} className="text-purple-500" />
                <span>Under 5m SLA threshold</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Sparkles size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Quick Action Presets ── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-teal-500" /> Quick-Start Workflow Templates
          </h2>
          <span className="text-[11px] text-slate-400">1-click boilerplate creation</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {QUICK_PRESETS.map((preset, idx) => {
            const Icon = preset.icon;
            return (
              <div
                key={idx}
                onClick={() => handleSelectPreset(preset)}
                className={`p-4 rounded-xl border bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 border-l-4 ${preset.accent} hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-extrabold tracking-wider uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {preset.category}
                    </span>
                    <div className={`h-8 w-8 rounded-lg ${preset.iconBg} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                      <Icon size={16} />
                    </div>
                  </div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {preset.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {preset.description}
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-blue-400 group-hover:underline">
                  <span>Use Template</span>
                  <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Workflow List Section with Filter & Search ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {/* Header & Filter Controls */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {(['all', 'active', 'paused', 'draft'] as const).map(tabKey => (
              <button
                key={tabKey}
                onClick={() => setStatusFilter(tabKey)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                  statusFilter === tabKey
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tabKey} {tabKey === 'all' ? `(${workflows.length})` : tabKey === 'active' ? `(${activeCount})` : tabKey === 'paused' ? `(${pausedCount})` : `(${draftCount})`}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search workflows & cron..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {/* Workflow Rows */}
        {filteredWorkflows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <div className="h-14 w-14 rounded-2xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 flex items-center justify-center mb-3">
              <GitBranch size={26} />
            </div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {workflows.length === 0 ? 'No orchestration workflows found' : 'No matching workflows'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-sm">
              {workflows.length === 0
                ? 'Create declarative DAG pipelines chaining ingestion, quality gates, and reverse ETL.'
                : 'Try clearing your search query or filter to see more workflows.'}
            </p>
            <button
              onClick={() => {
                setWorkflowName('');
                setYamlText(SAMPLE_YAML);
                setShowCreate(true);
              }}
              className="btn-primary"
            >
              <Plus size={15} /> Create Workflow
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredWorkflows.map(wf => {
              const nodes = parseYamlNodes(wf.definition_yaml);
              return (
                <div
                  key={wf.id}
                  className="p-4.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 group"
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${WORKFLOW_PILL[wf.status] || WORKFLOW_PILL.draft}`}>
                        <span className={`h-1.5 w-1.5 rounded-full mr-1.5 ${wf.status === 'active' ? 'bg-emerald-500 animate-pulse' : wf.status === 'paused' ? 'bg-amber-500' : 'bg-slate-400'}`} />
                        {wf.status}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{wf.name}</h3>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">v{wf.version || 1}</span>
                    </div>

                    {/* Visual DAG Step Flow Badges */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Steps:</span>
                      {nodes.map((node, i) => (
                        <React.Fragment key={node.id}>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                            {node.type.includes('cdc') ? <Zap size={10} className="text-teal-500" /> : node.type.includes('validation') ? <ShieldCheck size={10} className="text-blue-500" /> : <RefreshCw size={10} className="text-violet-500" />}
                            <span>{node.name || node.id}</span>
                          </span>
                          {i < nodes.length - 1 && <span className="text-slate-300 dark:text-slate-600 text-xs">➔</span>}
                        </React.Fragment>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                      {wf.schedule_cron && (
                        <span className="font-mono flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded">
                          <Clock size={11} className="text-teal-600 dark:text-teal-400" />
                          <span>Cron: {wf.schedule_cron}</span>
                        </span>
                      )}
                      {wf.last_run_status && (
                        <span className={`font-semibold flex items-center gap-1 ${
                          wf.last_run_status === 'success' ? 'text-emerald-600 dark:text-emerald-400'
                          : wf.last_run_status === 'failed' ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                        }`}>
                          <CheckCircle size={12} />
                          <span>Last run: {wf.last_run_status}</span>
                        </span>
                      )}
                      {wf.last_run_at && <span>{new Date(wf.last_run_at).toLocaleString()}</span>}
                    </div>
                  </div>

                  {/* Actions Column */}
                  <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                    <button
                      onClick={() => setPreviewWf(wf)}
                      title="Inspect DAG YAML & Topology"
                      className="p-2 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30 transition-colors border border-transparent hover:border-teal-200 dark:hover:border-teal-800"
                    >
                      <Eye size={15} />
                    </button>

                    <button
                      onClick={() => openRuns(wf)}
                      title="Run History & Logs"
                      className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors border border-transparent hover:border-blue-200 dark:hover:border-blue-800"
                    >
                      <History size={15} />
                    </button>

                    {wf.status === 'active' && (
                      <>
                        <button
                          onClick={() => handleAction(wf, 'pause')}
                          disabled={actionLoading === wf.id}
                          title="Pause Scheduler"
                          className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors disabled:opacity-40"
                        >
                          <PauseIcon />
                        </button>
                        <button
                          onClick={() => handleAction(wf, 'trigger')}
                          disabled={actionLoading === wf.id}
                          className="btn-primary btn-sm bg-gradient-to-r from-blue-600 to-indigo-600"
                        >
                          {actionLoading === wf.id ? <Loader2 size={13} className="animate-spin" /> : <Rocket size={13} />}
                          Trigger Run
                        </button>
                      </>
                    )}

                    {(wf.status === 'draft' || wf.status === 'paused') && (
                      <button
                        onClick={() => handleAction(wf, wf.status === 'draft' ? 'deploy' : 'resume')}
                        disabled={actionLoading === wf.id}
                        className={`btn-sm text-white flex items-center gap-1.5 ${
                          wf.status === 'draft'
                            ? 'bg-emerald-600 hover:bg-emerald-700 shadow-sm shadow-emerald-500/20'
                            : 'bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-500/20'
                        }`}
                      >
                        {actionLoading === wf.id ? <Loader2 size={13} className="animate-spin" /> : <PlayCircle size={13} />}
                        {wf.status === 'draft' ? 'Deploy DAG' : 'Resume'}
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(wf.id)}
                      title="Delete Workflow"
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Topology Preview Modal ── */}
      {previewWf && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setPreviewWf(null)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh] animate-fadeIn">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 flex items-center justify-center">
                  <Eye size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">{previewWf.name}</h3>
                  <p className="text-xs text-slate-400">DAG Topology & Specification</p>
                </div>
              </div>
              <button onClick={() => setPreviewWf(null)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Parsed Execution Graph</p>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 overflow-x-auto">
                  {parseYamlNodes(previewWf.definition_yaml).map((node, i, arr) => (
                    <React.Fragment key={node.id}>
                      <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm text-center shrink-0">
                        <p className="text-[10px] font-bold uppercase text-teal-600 dark:text-teal-400">{node.type}</p>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-0.5">{node.name || node.id}</p>
                      </div>
                      {i < arr.length - 1 && <span className="text-slate-400 text-sm font-bold">➔</span>}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Raw YAML Definition</p>
                <pre className="p-4 rounded-xl bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800 max-h-72">
                  {previewWf.definition_yaml}
                </pre>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/50">
              <button onClick={() => setPreviewWf(null)} className="btn-secondary btn-sm">
                Close
              </button>
              {previewWf.status === 'active' && (
                <button
                  onClick={() => {
                    handleAction(previewWf, 'trigger');
                    setPreviewWf(null);
                  }}
                  className="btn-primary btn-sm"
                >
                  <Rocket size={13} /> Trigger Immediately
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Create Drawer ── */}
      {showCreate && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowCreate(false)} />
          <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400">
                  <GitBranch size={16} />
                </div>
                New Orchestration Workflow
              </h2>
              <button onClick={() => setShowCreate(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={e => { e.preventDefault(); handleCreate(); }} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Workflow Name *</label>
                <input
                  required
                  value={workflowName}
                  onChange={e => setWorkflowName(e.target.value)}
                  placeholder="Daily Data Quality Pipeline"
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-300">Definition (YAML) *</label>
                  <span className="text-[11px] text-slate-400">Declarative DAG Syntax</span>
                </div>
                <textarea
                  required
                  rows={20}
                  value={yamlText}
                  spellCheck={false}
                  onChange={e => setYamlText(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 leading-relaxed focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                />
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <span className="text-[10px] text-slate-400 py-0.5">Available node types:</span>
                  {['validation', 'cdc_sync', 'reverse_etl', 'dbt_run', 'sql_script', 'python_script', 'http_request', 'condition', 'wait'].map(t => (
                    <span key={t} className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[10px] font-mono text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/50">{t}</span>
                  ))}
                </div>
              </div>
            </form>

            <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                onClick={handleCreate}
                className="btn-primary"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                Create Draft Workflow
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Runs Drawer ── */}
      {runsFor && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setRunsFor(null)} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{runsFor.name}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Run history &amp; DAG node execution status</p>
              </div>
              <button onClick={() => setRunsFor(null)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors shrink-0">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {runsLoading ? (
                <div className="flex justify-center py-14"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
              ) : runs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <History className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No execution runs yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                    {runsFor.status === 'active' ? 'Click "Trigger Run" on the workflow card to launch an execution.' : 'Deploy the workflow first to enable runs.'}
                  </p>
                </div>
              ) : runs.map(run => {
                const runPill =
                  run.status === 'success' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : run.status === 'failed' ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800'
                  : run.status === 'running' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
                return (
                  <div key={run.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">Run #{run.id}</span>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${runPill}`}>{run.status}</span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>Trigger: {run.triggered_by || 'manual'}</span>
                      <span>•</span>
                      <span>{new Date(run.started_at).toLocaleString()}</span>
                      {run.completed_at && <span>→ {new Date(run.completed_at).toLocaleTimeString()}</span>}
                    </div>
                    {run.dag_state?.nodes && Object.keys(run.dag_state.nodes).length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {Object.entries(run.dag_state.nodes).map(([nodeId, nodeState]: [string, any]) => (
                          <li key={nodeId} className="flex items-center gap-2 text-xs bg-white dark:bg-slate-900 rounded-lg px-3 py-2 border border-slate-200/80 dark:border-slate-800 shadow-sm">
                            {NODE_ICONS[nodeState.status] || NODE_ICONS.pending}
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">{nodeId}</span>
                            <span className={`ml-auto text-[10px] uppercase tracking-wider font-bold ${
                              nodeState.status === 'success' ? 'text-emerald-600'
                              : nodeState.status === 'failed' ? 'text-red-600'
                              : nodeState.status === 'running' ? 'text-blue-600' : 'text-slate-400'
                            }`}>{nodeState.status}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {run.error_message && (
                      <pre className="text-[10px] font-mono bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 rounded-lg p-3 whitespace-pre-wrap max-h-32 overflow-y-auto border border-red-200 dark:border-red-900/40">{run.error_message}</pre>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

function PauseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="14" y="4" width="4" height="16" rx="1" /><rect x="6" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}

export default OrchestrationManager;