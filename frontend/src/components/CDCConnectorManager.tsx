import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Database, Play, Pause, Trash2, Plus, X,
  CheckCircle, Loader2, Search, Settings, Zap, AlertTriangle, Radio
} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';
import { ConfirmModal } from './ConfirmModal';

interface CdcConnector {
  id: number;
  name: string;
  source_connection_id: number;
  target_connection_id?: number;
  connector_type: string;
  status: string;
  database_host?: string;
  database_port?: number;
  database_user?: string;
  database_name?: string;
  database_server_name?: string;
  table_include_list?: string[];
  kafka_bootstrap_servers?: string;
  snapshot_mode: string;
  last_error?: string;
  events_processed: number;
}

const STATUS_PILL: Record<string, string> = {
  running: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',
  paused: 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400',
  error: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',
  created: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  stopped: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',
};

const EMPTY_FORM = {
  name: '',
  source_connection_id: '',
  database_host: '',
  database_port: '',
  database_name: '',
  database_server_name: '',
  table_include_list: '',
  kafka_bootstrap_servers: 'kafka:29092',
  kafka_schema_registry_url: 'http://schema-registry:8081',
  kafka_topic_prefix: '',
  snapshot_mode: 'initial',
};

export const CDCConnectorManager: React.FC = () => {
  const currentUser = apiService.getCurrentUser();
  const tenantId = currentUser?.tenant_id || 1;

  const [connectors, setConnectors] = useState<CdcConnector[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [, setLoading] = useState(true);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState<CdcConnector | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [connsRes, cdcRes] = await Promise.all([
        apiService.getConnections(tenantId).catch(() => []),
        apiService.get(`/cdc/tenant/${tenantId}?environment_id=1`).catch(() => []),
      ]);
      setConnections(Array.isArray(connsRes) ? connsRes : []);
      setConnectors(Array.isArray(cdcRes) ? cdcRes : []);
    } catch (err: any) {
      toast.error('Failed to load connectors', err.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openCreate = () => { setEditing(null); setForm(EMPTY_FORM); setShowDrawer(true); };
  const openEdit = (c: CdcConnector) => {
    setEditing(c);
    setForm({
      name: c.name,
      source_connection_id: String(c.source_connection_id),
      database_host: c.database_host || '',
      database_port: String(c.database_port || ''),
      database_name: c.database_name || '',
      database_server_name: c.database_server_name || '',
      table_include_list: c.table_include_list?.join(', ') || '',
      kafka_bootstrap_servers: c.kafka_bootstrap_servers || 'kafka:29092',
      kafka_schema_registry_url: 'http://schema-registry:8081',
      kafka_topic_prefix: '',
      snapshot_mode: c.snapshot_mode || 'initial',
    });
    setShowDrawer(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        source_connection_id: Number(form.source_connection_id),
        database_host: form.database_host || undefined,
        database_port: form.database_port ? Number(form.database_port) : undefined,
        database_name: form.database_name || undefined,
        database_server_name: form.database_server_name || undefined,
        table_include_list: form.table_include_list ? form.table_include_list.split(',').map(s => s.trim()).filter(Boolean) : undefined,
        kafka_bootstrap_servers: form.kafka_bootstrap_servers || undefined,
        kafka_schema_registry_url: form.kafka_schema_registry_url || undefined,
        snapshot_mode: form.snapshot_mode,
      };
      if (editing) {
        await apiService.put(`/cdc/${editing.id}`, payload);
        toast.success('Connector updated', `${form.name} saved`);
      } else {
        await apiService.post('/cdc/', payload);
        toast.success('Connector created', `${form.name} is ready to deploy`);
      }
      setShowDrawer(false);
      fetchData();
    } catch (err: any) {
      toast.error(editing ? 'Update failed' : 'Creation failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (c: CdcConnector, action: 'deploy' | 'pause' | 'resume') => {
    setActionLoading(c.id);
    try {
      await apiService.post(`/cdc/${c.id}/${action}`);
      toast.success(`${c.name} ${action === 'deploy' ? 'deployed' : action + 'd'}`);
      fetchData();
    } catch (err: any) {
      toast.error(`Action failed`, err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await apiService.del(`/cdc/${deletingId}`);
      toast.success('Connector deleted');
      fetchData();
    } catch (err: any) {
      toast.error('Delete failed', err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = connectors.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const runningCount = connectors.filter(c => c.status === 'running').length;
  const totalEvents = connectors.reduce((sum, c) => sum + (c.events_processed || 0), 0);

  return (
    <div className="space-y-5 animate-in fade-in duration-300">

      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-600 rounded-xl shrink-0">
              <Radio size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">CDC Connectors</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time change data capture from databases via Debezium &amp; Kafka Connect
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{connectors.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Total</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-emerald-600">{runningCount}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Running</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-blue-600">{totalEvents.toLocaleString()}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Events</p>
              </div>
            </div>
            <button
              onClick={openCreate}
              className="bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95"
            >
              <Plus size={15} /> New Connector
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Connectors</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{connectors.length}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 font-bold">{runningCount} active</span>
                <span>•</span>
                <span>{connectors.length - runningCount} idle</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <Database size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Live Streaming</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">{runningCount}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle size={12} />
                <span>Zero lag drift · healthy</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <Play size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Captured Events</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">{totalEvents.toLocaleString()}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <Zap size={12} />
                <span>Live WAL & binlog ingestion</span>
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
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Engine Protocol</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">Debezium</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <Radio size={12} className="text-purple-500" />
                <span>Kafka Connect distributed</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Radio size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Connector list ── */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        {/* Search bar & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 gap-2">
          <h2 className="font-bold text-slate-700 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-teal-500" /> Connectors ({filtered.length})
          </h2>
          <div className="relative">
            <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search connectors…"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-48 pl-7 pr-3 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-1 focus:ring-blue-500 outline-none placeholder-slate-400"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6">
            <Database className="h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {searchTerm ? 'No connectors match your search' : 'No CDC connectors yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-sm text-center">
              {searchTerm ? 'Try a different search term' : 'Create your first connector to replicate database changes in real-time'}
            </p>
            {!searchTerm && (
              <button onClick={openCreate} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 transition-all active:scale-95">
                Create Connector
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map(c => (
              <div key={c.id} className="flex flex-col md:flex-row md:items-center gap-3 px-4 py-3.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors group">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${STATUS_PILL[c.status] || STATUS_PILL.created}`}>
                      {c.status === 'running' && <CheckCircle size={10} />}
                      {c.status === 'error' && <AlertTriangle size={10} />}
                      {c.status}
                    </span>
                    <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">{c.name}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{connections.find(x => x.id === c.source_connection_id)?.name || `Connection #${c.source_connection_id}`}</span>
                    {c.database_name && <span className="font-mono">{c.database_name}</span>}
                    <span>{c.snapshot_mode} snapshot</span>
                    <span>{c.table_include_list?.length || 0} table(s)</span>
                    <span className="flex items-center gap-1"><Zap size={10} />{c.events_processed.toLocaleString()} events</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                  {c.last_error && (
                    <span className="hidden lg:inline text-[10px] text-red-500 max-w-[180px] truncate mr-2" title={c.last_error}>
                      ⚠ {c.last_error}
                    </span>
                  )}
                  {(c.status === 'created' || c.status === 'stopped' || c.status === 'error') && (
                    <button
                      onClick={() => handleAction(c, 'deploy')}
                      disabled={actionLoading === c.id}
                      title="Deploy to Kafka Connect"
                      className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors disabled:opacity-40"
                    >
                      {actionLoading === c.id ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
                    </button>
                  )}
                  {c.status === 'running' && (
                    <button onClick={() => handleAction(c, 'pause')} disabled={actionLoading === c.id} title="Pause"
                      className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors disabled:opacity-40">
                      <Pause size={15} />
                    </button>
                  )}
                  {c.status === 'paused' && (
                    <button onClick={() => handleAction(c, 'resume')} disabled={actionLoading === c.id} title="Resume"
                      className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors disabled:opacity-40">
                      <Play size={15} />
                    </button>
                  )}
                  <button onClick={() => openEdit(c)} title="Edit"
                    className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors">
                    <Settings size={15} />
                  </button>
                  <button onClick={() => setDeletingId(c.id)} title="Delete"
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Create/Edit Drawer ── */}
      {showDrawer && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm transition-opacity" onClick={() => setShowDrawer(false)} />
          <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400">
                  <Radio size={16} />
                </div>
                {editing ? 'Edit CDC Connector' : 'New CDC Connector'}
              </h2>
              <button onClick={() => setShowDrawer(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Name *</label>
                  <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="orders-cdc"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Source Connection *</label>
                  <select required value={form.source_connection_id} onChange={e => setForm(f => ({ ...f, source_connection_id: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none appearance-none">
                    <option value="">Select a connection...</option>
                    {connections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">Database Overrides</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Host</label>
                    <input value={form.database_host} onChange={e => setForm(f => ({ ...f, database_host: e.target.value }))} placeholder="from connection"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Port</label>
                    <input type="number" value={form.database_port} onChange={e => setForm(f => ({ ...f, database_port: e.target.value }))} placeholder="5432"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Database Name</label>
                    <input value={form.database_name} onChange={e => setForm(f => ({ ...f, database_name: e.target.value }))} placeholder="mydb"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Logical Server Name</label>
                    <input value={form.database_server_name} onChange={e => setForm(f => ({ ...f, database_server_name: e.target.value }))} placeholder="auto-generated"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">Tables &amp; Snapshot</h3>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Table Include List</label>
                  <input value={form.table_include_list} onChange={e => setForm(f => ({ ...f, table_include_list: e.target.value }))} placeholder="public.users, public.orders (comma-separated)"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Snapshot Mode</label>
                    <select value={form.snapshot_mode} onChange={e => setForm(f => ({ ...f, snapshot_mode: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none appearance-none">
                      <option value="initial">Initial — full snapshot then stream</option>
                      <option value="never">Never — stream only</option>
                      <option value="schema_only">Schema Only</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">Kafka Infrastructure</h3>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Bootstrap Servers</label>
                  <input value={form.kafka_bootstrap_servers} onChange={e => setForm(f => ({ ...f, kafka_bootstrap_servers: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Schema Registry URL</label>
                  <input value={form.kafka_schema_registry_url} onChange={e => setForm(f => ({ ...f, kafka_schema_registry_url: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                </div>
              </div>
            </form>

            <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setShowDrawer(false)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all">
                Cancel
              </button>
              <button type="submit" onClick={handleSubmit as any} disabled={saving}
                className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle size={15} />}
                {editing ? 'Save Changes' : 'Create Connector'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete confirmation */}
      <ConfirmModal
        isOpen={deletingId !== null}
        onCancel={() => setDeletingId(null)}
        onConfirm={handleDelete}
        title="Delete Connector"
        message="This will stop replication and remove the connector configuration. This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />
    </div>
  );
};

export default CDCConnectorManager;