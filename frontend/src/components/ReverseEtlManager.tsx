import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight, Plus, Trash2, Loader2, X, Play,
  CheckCircle, AlertTriangle, History, Zap, Clock
} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface ReverseEtlSync {
  id: number;
  name: string;
  source_connection_id: number;
  source_query: string;
  destination_type: string;
  sync_mode: string;
  cursor_field?: string;
  enabled: boolean;
  status: string;
  last_run_at?: string;
  last_run_status?: string;
  last_run_records: number;
  last_error?: string;
}

const DESTINATIONS = [
  { value: 'salesforce', label: 'Salesforce' }, { value: 'hubspot', label: 'HubSpot' },
  { value: 'braze', label: 'Braze' }, { value: 'segment', label: 'Segment' },
  { value: 'api', label: 'Custom API' }, { value: 'database', label: 'Database' },
  { value: 's3', label: 'Amazon S3' }, { value: 'snowflake', label: 'Snowflake' },
  { value: 'bigquery', label: 'BigQuery' }, { value: 'redshift', label: 'Redshift' },
];

const RUN_STATUS_PILL: Record<string, string> = {
  created: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  success: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',
  failed: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',
  running: 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
  paused: 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400',
};

const EMPTY_FORM = {
  name: '',
  source_connection_id: '',
  source_query: "SELECT id, email, name\nFROM users\nWHERE updated_at > '{{last_run}}'",
  destination_type: 'api',
  destination_config_text: '{\n  "url": "https://api.example.com/contacts",\n  "method": "POST",\n  "headers": { "Authorization": "Bearer <token>" }\n}',
  sync_mode: 'upsert',
  primary_keys_text: 'id',
  cursor_field: 'updated_at',
  field_mapping_text: '{\n  "id": "external_id",\n  "email": "email",\n  "name": "full_name"\n}',
};

export const ReverseEtlManager: React.FC = () => {
  const currentUser = apiService.getCurrentUser();
  const tenantId = currentUser?.tenant_id || 1;

  const [syncs, setSyncs] = useState<ReverseEtlSync[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [executingId, setExecutingId] = useState<number | null>(null);
  const [testingDest, setTestingDest] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  // Logs drawer
  const [logsFor, setLogsFor] = useState<ReverseEtlSync | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [syncsRes, connsRes] = await Promise.all([
        apiService.get(`/reverse-etl/tenant/${tenantId}`).catch(() => []),
        apiService.getConnections(tenantId).catch(() => []),
      ]);
      setSyncs(Array.isArray(syncsRes) ? syncsRes : []);
      setConnections(Array.isArray(connsRes) ? connsRes : []);
    } catch (err: any) {
      toast.error('Failed to load syncs', err.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleCreate = async () => {
    setSaving(true);
    try {
      let destConfig: any, fieldMapping: any;
      try { destConfig = JSON.parse(form.destination_config_text); } catch { throw new Error('Destination config must be valid JSON'); }
      try { fieldMapping = JSON.parse(form.field_mapping_text); } catch { throw new Error('Field mapping must be valid JSON'); }

      await apiService.post('/reverse-etl/', {
        name: form.name,
        source_connection_id: Number(form.source_connection_id),
        source_query: form.source_query,
        destination_type: form.destination_type,
        destination_config: destConfig,
        sync_mode: form.sync_mode,
        primary_key_columns: form.primary_keys_text.split(',').map(s => s.trim()).filter(Boolean),
        cursor_field: form.cursor_field || undefined,
        field_mapping: fieldMapping,
      });
      toast.success('Sync created', `${form.name} is ready to run`);
      setShowCreate(false);
      setForm(EMPTY_FORM);
      fetchData();
    } catch (err: any) {
      toast.error('Creation failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleExecute = async (sync: ReverseEtlSync) => {
    setExecutingId(sync.id);
    try {
      const res = await apiService.post(`/reverse-etl/${sync.id}/execute`);
      if (res.success !== false) toast.success('Sync completed', `${res.records_succeeded ?? res.records_processed ?? 0} record(s) synced`);
      else toast.warning('Finished with errors', `${res.records_failed ?? 0} record(s) failed`);
      fetchData();
    } catch (err: any) {
      toast.error('Execution failed', err.message);
    } finally {
      setExecutingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiService.del(`/reverse-etl/${id}`);
      toast.success('Sync deleted');
      if (logsFor?.id === id) setLogsFor(null);
      fetchData();
    } catch (err: any) {
      toast.error('Delete failed', err.message);
    }
  };

  const openLogs = async (sync: ReverseEtlSync) => {
    setLogsFor(sync);
    setLogsLoading(true);
    try {
      const data = await apiService.get(`/reverse-etl/${sync.id}/logs`);
      setLogs(Array.isArray(data) ? data : []);
    } catch { setLogs([]); }
    finally { setLogsLoading(false); }
  };

  const testDestination = async () => {
    setTestingDest(true);
    try {
      let config: any;
      try { config = JSON.parse(form.destination_config_text); } catch { throw new Error('Destination config must be valid JSON'); }
      const res = await apiService.post('/reverse-etl/test-connection', { destination_type: form.destination_type, config });
      if (res.status === 'success') toast.success('Connection OK', res.message || 'Destination reachable');
      else toast.error('Connection failed', res.message || 'Check your configuration');
    } catch (err: any) {
      toast.error('Test failed', err.message);
    } finally {
      setTestingDest(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">

      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-600 rounded-xl shrink-0">
              <ArrowLeftRight size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Reverse ETL</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Activate warehouse data by syncing it into operational systems
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{syncs.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Syncs</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-blue-600">{syncs.reduce((s, x) => s + (x.last_run_records || 0), 0).toLocaleString()}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Records</p>
              </div>
            </div>
            <button onClick={() => { setForm(EMPTY_FORM); setShowCreate(true); }}
              className="bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95">
              <Plus size={15} /> New Sync
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Syncs</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{syncs.length}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 font-bold">{syncs.filter(s => s.enabled).length} enabled</span>
                <span>•</span>
                <span>{syncs.length - syncs.filter(s => s.enabled).length} paused</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <ArrowLeftRight size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Sync Health</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">
                {syncs.length > 0 ? `${Math.round((syncs.filter(s => s.last_run_status === 'success').length / Math.max(syncs.length, 1)) * 100)}%` : '100%'}
              </p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle size={12} />
                <span>Operational endpoints reachable</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <CheckCircle size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Records Activated</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">
                {syncs.reduce((s, x) => s + (x.last_run_records || 0), 0).toLocaleString()}
              </p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <Zap size={12} />
                <span>Synced to SaaS CRMs & webhooks</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <Zap size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Sync Architecture</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">Incremental</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <Clock size={12} className="text-purple-500" />
                <span>High-watermark cursor tracking</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Clock size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Sync list ── */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h2 className="font-bold text-slate-700 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-teal-500" /> Syncs ({syncs.length})
          </h2>
        </div>

        {syncs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6">
            <ArrowLeftRight className="h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No reverse ETL syncs yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-sm text-center">
              Push warehouse insights into Salesforce, HubSpot, S3 and more — where business teams operate.
            </p>
            <button onClick={() => setShowCreate(true)} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 transition-all active:scale-95">
              Create First Sync
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {syncs.map(sync => (
              <div key={sync.id} className="flex flex-col md:flex-row md:items-center gap-3 px-4 py-3.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors group">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap mb-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${RUN_STATUS_PILL[sync.last_run_status || sync.status]}`}>
                      {sync.last_run_status === 'failed' && <AlertTriangle size={10} />}
                      {(sync.last_run_status || sync.status).replace('_', ' ')}
                    </span>
                    <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">{sync.name}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>→ <span className="font-semibold">{DESTINATIONS.find(d => d.value === sync.destination_type)?.label || sync.destination_type}</span></span>
                    <span>{sync.sync_mode}</span>
                    {sync.cursor_field && <>cursor · <span className="font-mono">{sync.cursor_field}</span></>}
                    {sync.last_run_records > 0 && <span className="flex items-center gap-1"><Zap size={10} />{sync.last_run_records.toLocaleString()}</span>}
                    {sync.last_error && <span className="text-red-500 max-w-[220px] truncate" title={sync.last_error}>⚠ {sync.last_error.slice(0, 50)}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => openLogs(sync)} title="Run history"
                    className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors">
                    <History size={15} />
                  </button>
                  <button onClick={() => handleDelete(sync.id)} title="Delete"
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors">
                    <Trash2 size={15} />
                  </button>
                  <button onClick={() => handleExecute(sync)} disabled={executingId === sync.id}
                    className="ml-1 bg-blue-600 text-white px-3.5 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50">
                    {executingId === sync.id ? <Loader2 size={13} className="animate-spin" /> : <Play size={12} />}
                    Run Now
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
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400">
                  <ArrowLeftRight size={16} />
                </div>
                New Reverse ETL Sync
              </h2>
              <button onClick={() => setShowCreate(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={e => { e.preventDefault(); handleCreate(); }} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">1. Source</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Name *</label>
                    <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Users → Salesforce"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Warehouse Connection *</label>
                    <select required value={form.source_connection_id} onChange={e => setForm(f => ({ ...f, source_connection_id: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none appearance-none transition-all">
                      <option value="">Select a connection...</option>
                      {connections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Source Query *</label>
                  <textarea required rows={4} value={form.source_query} spellCheck={false}
                    onChange={e => setForm(f => ({ ...f, source_query: e.target.value }))}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 leading-relaxed focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Cursor Field</label>
                    <input value={form.cursor_field} onChange={e => setForm(f => ({ ...f, cursor_field: e.target.value }))} placeholder="updated_at"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Primary Keys</label>
                    <input value={form.primary_keys_text} onChange={e => setForm(f => ({ ...f, primary_keys_text: e.target.value }))} placeholder="id"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">2. Destination</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">System *</label>
                    <select value={form.destination_type} onChange={e => setForm(f => ({ ...f, destination_type: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none appearance-none transition-all">
                      {DESTINATIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Sync Mode</label>
                    <select value={form.sync_mode} onChange={e => setForm(f => ({ ...f, sync_mode: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none appearance-none transition-all">
                      <option value="upsert">Upsert</option><option value="insert">Insert</option>
                      <option value="update">Update</option><option value="delete">Delete</option>
                    </select>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300">Field Mapping (source → destination)</label>
                    <button type="button" onClick={testDestination} disabled={testingDest}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 disabled:opacity-50 flex items-center gap-1.5 transition-colors">
                      {testingDest ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
                      Test Destination
                    </button>
                  </div>
                  <textarea rows={6} value={form.field_mapping_text} spellCheck={false}
                    onChange={e => setForm(f => ({ ...f, field_mapping_text: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Destination Config (JSON)</label>
                  <textarea rows={6} value={form.destination_config_text} spellCheck={false}
                    onChange={e => setForm(f => ({ ...f, destination_config_text: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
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
                Create Sync
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Logs Drawer ── */}
      {logsFor && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setLogsFor(null)} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{logsFor.name}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Run history</p>
              </div>
              <button onClick={() => setLogsFor(null)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors shrink-0">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {logsLoading ? (
                <div className="flex justify-center py-14"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
              ) : logs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <History className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                  <p className="text-sm text-slate-500 dark:text-slate-400">No runs yet — hit "Run Now" to execute this sync.</p>
                </div>
              ) : logs.map(log => (
                <div key={log.id} className={`rounded-xl border p-4 ${log.status === 'success' ? 'border-emerald-200/60 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20' : 'border-red-200/60 dark:border-red-900/40 bg-red-50/60 dark:bg-red-950/20'}`}>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${log.status === 'success' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {log.status === 'success' ? <CheckCircle size={13} /> : <AlertTriangle size={13} />}
                      {String(log.status).toUpperCase()}
                    </span>
                    <span className="text-[10px] text-slate-400">{new Date(log.started_at).toLocaleString()}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[['Processed', log.records_processed], ['Succeeded', log.records_succeeded], ['Failed', log.records_failed]].map(([k, v]) => (
                      <div key={k as string}>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{Number(v).toLocaleString()}</p>
                        <p className="text-[9px] text-slate-400 uppercase tracking-wider">{k}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default ReverseEtlManager;