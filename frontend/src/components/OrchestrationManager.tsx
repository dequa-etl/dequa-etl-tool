import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  GitBranch, Plus, Trash2, Loader2, X, Rocket, PlayCircle,
  History, CheckCircle, AlertTriangle, Clock, CircleDot, Ban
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
  dag_state?: { nodes?: Record<string, any>; outputs?: Record<string, any> };
  started_at: string;
  completed_at?: string;
  error_message?: string;
}

const WORKFLOW_PILL: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  active: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',
  paused: 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400',
};

const NODE_ICONS: Record<string, React.ReactNode> = {
  success: <CheckCircle size={13} className="text-emerald-600 shrink-0" />,
  running: <Loader2 size={13} className="text-blue-600 animate-spin shrink-0" />,
  failed: <AlertTriangle size={13} className="text-red-600 shrink-0" />,
  pending: <CircleDot size={13} className="text-slate-300 shrink-0" />,
  skipped: <Ban size={13} className="text-slate-300 shrink-0" />,
  cancelled: <Ban size={13} className="text-slate-400 shrink-0" />,
};

const SAMPLE_YAML = `name: daily-quality-pipeline
version: 1
description: Sync CDC changes then validate and activate data
schedule_cron: "0 6 * * *"
nodes:
  - id: cdc-sync
    name: Resume CDC Connector
    type: cdc_sync
    config:
      connector_id: 1
      action: resume

  - id: validate
    name: Run Validation Pipeline
    type: validation
    config:
      pipeline_id: 1
    dependencies: [cdc-sync]

  - id: activate
    name: Push Results to Salesforce
    type: reverse_etl
    config:
      sync_id: 1
    dependencies: [validate]
`;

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

  return (
    <div className="space-y-5 animate-in fade-in duration-300">

      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-600 rounded-xl shrink-0">
              <GitBranch size={18} className="text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">Workflow Orchestration</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Declarative DAG pipelines — chain CDC syncs, validations, reverse ETL and more
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{workflows.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Total</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-emerald-600">{workflows.filter(w => w.status === 'active').length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Active</p>
              </div>
            </div>
            <button onClick={() => setShowCreate(true)}
              className="bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95">
              <Plus size={15} /> New Workflow
            </button>
          </div>
        </div>
      </div>

      {/* ── Workflow list ── */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h2 className="font-bold text-slate-700 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-teal-500" /> Workflows
          </h2>
        </div>

        {workflows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6">
            <GitBranch className="h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No workflows yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-sm text-center">
              Define multi-step pipelines as YAML — with dependencies, parallel execution and event triggers.
            </p>
            <button onClick={() => setShowCreate(true)} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 transition-all active:scale-95">
              Create First Workflow
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {workflows.map(wf => (
              <div key={wf.id} className="flex flex-col md:flex-row md:items-center gap-3 px-4 py-3.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors group">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap mb-1">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${WORKFLOW_PILL[wf.status] || WORKFLOW_PILL.draft}`}>
                      {wf.status}
                    </span>
                    <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">{wf.name}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {wf.schedule_cron && <span className="font-mono flex items-center gap-1"><Clock size={10} />{wf.schedule_cron}</span>}
                    {wf.last_run_status && (
                      <span className={`font-semibold ${
                        wf.last_run_status === 'success' ? 'text-emerald-600'
                        : wf.last_run_status === 'failed' ? 'text-red-600' : 'text-blue-600'
                      }`}>
                        Last run · {wf.last_run_status}
                      </span>
                    )}
                    {wf.last_run_at && <span>{new Date(wf.last_run_at).toLocaleString()}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => openRuns(wf)} title="Run history"
                    className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors">
                    <History size={15} />
                  </button>
                  {wf.status === 'active' && (
                    <>
                      <button onClick={() => handleAction(wf, 'pause')} disabled={actionLoading === wf.id} title="Pause"
                        className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors disabled:opacity-40">
                        <PauseIcon />
                      </button>
                      <button onClick={() => handleAction(wf, 'trigger')} disabled={actionLoading === wf.id}
                        className="ml-1 bg-blue-600 text-white px-3.5 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50">
                        {actionLoading === wf.id ? <Loader2 size={13} className="animate-spin" /> : <Rocket size={12} />}
                        Trigger
                      </button>
                    </>
                  )}
                  {(wf.status === 'draft' || wf.status === 'paused') && (
                    <button onClick={() => handleAction(wf, wf.status === 'draft' ? 'deploy' : 'resume')} disabled={actionLoading === wf.id}
                      className={`ml-1 text-white px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 ${
                        wf.status === 'draft'
                          ? 'bg-emerald-600 hover:bg-emerald-700 shadow-sm shadow-emerald-500/20'
                          : 'bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-500/20'
                      }`}>
                      {actionLoading === wf.id ? <Loader2 size={13} className="animate-spin" /> : <PlayCircle size={13} />}
                      {wf.status === 'draft' ? 'Deploy' : 'Resume'}
                    </button>
                  )}
                  <button onClick={() => handleDelete(wf.id)} title="Delete"
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Create Drawer ── */}
      {showCreate && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setShowCreate(false)} />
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
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Workflow Name *</label>
                <input required value={workflowName} onChange={e => setWorkflowName(e.target.value)} placeholder="Daily Data Quality Pipeline"
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Definition (YAML) *</label>
                <textarea required rows={22} value={yamlText} spellCheck={false}
                  onChange={e => setYamlText(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 leading-relaxed focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {['validation', 'cdc_sync', 'reverse_etl', 'dbt_run', 'sql_script', 'python_script', 'http_request', 'condition', 'wait'].map(t => (
                    <span key={t} className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[10px] font-mono text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/50">{t}</span>
                  ))}
                </div>
              </div>
            </form>

            <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setShowCreate(false)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all">
                Cancel
              </button>
              <button type="submit" disabled={saving}
                className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                Create Draft
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Runs Drawer ── */}
      {runsFor && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setRunsFor(null)} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{runsFor.name}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Run history &amp; DAG state</p>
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
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">
                    No runs yet{runsFor.status === 'active' ? ' — hit "Trigger" to start one.' : '. Deploy the workflow first.'}
                  </p>
                </div>
              ) : runs.map(run => {
                const runPill =
                  run.status === 'success' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400'
                  : run.status === 'failed' ? 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                  : run.status === 'running' ? 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
                return (
                  <div key={run.id} className="rounded-xl border border-slate-200/60 dark:border-slate-700/50 bg-slate-50/60 dark:bg-slate-950/40 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Run #{run.id}</span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${runPill}`}>{run.status}</span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                      <span>by · {run.triggered_by || 'manual'}</span>
                      <span>{new Date(run.started_at).toLocaleString()}</span>
                      {run.completed_at && <span>→ {new Date(run.completed_at).toLocaleTimeString()}</span>}
                    </div>
                    {run.dag_state?.nodes && Object.keys(run.dag_state.nodes).length > 0 && (
                      <ul className="space-y-1">
                        {Object.entries(run.dag_state.nodes).map(([nodeId, nodeState]: [string, any]) => (
                          <li key={nodeId} className="flex items-center gap-2 text-[11px] bg-white dark:bg-slate-900 rounded-lg px-3 py-1.5 border border-slate-200/60 dark:border-slate-700/50">
                            {NODE_ICONS[nodeState.status] || NODE_ICONS.pending}
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 truncate">{nodeId}</span>
                            <span className={`ml-auto text-[9px] uppercase tracking-wide font-bold ${
                              nodeState.status === 'success' ? 'text-emerald-600'
                              : nodeState.status === 'failed' ? 'text-red-600'
                              : nodeState.status === 'running' ? 'text-blue-600' : 'text-slate-400'
                            }`}>{nodeState.status}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {run.error_message && (
                      <pre className="mt-2 text-[10px] font-mono bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 rounded-lg p-2.5 whitespace-pre-wrap max-h-28 overflow-y-auto border border-red-200/60 dark:border-red-900/40">{run.error_message}</pre>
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

// small inline pause icon helper to avoid extra import churn
function PauseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="14" y="4" width="4" height="16" rx="1" /><rect x="6" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}

export default OrchestrationManager;