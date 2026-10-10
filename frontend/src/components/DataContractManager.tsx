import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FileText, Plus, Loader2, X, CheckCircle, AlertTriangle,
  ShieldCheck, ShieldAlert, Clock, User, GitBranch, Download, Play, FileCheck
} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface DataContract {
  id: number;
  name: string;
  dataset_name: string;
  version: number;
  description?: string;
  owner_email?: string;
  owner_team?: string;
  status: string;
  freshness_sla_hours?: number;
  quality_rules: any[];
  breaking_change_policy: string;
  created_at: string;
}

const STATUS_PILL: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  active: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',
  deprecated: 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400',
};

const DEFAULT_DEFINITION = `{
  "schema": [
    { "column": "id", "type": "integer", "nullable": false, "primary_key": true },
    { "column": "email", "type": "string", "nullable": false },
    { "column": "created_at", "type": "timestamp", "nullable": true }
  ]
}`;

const EMPTY_FORM = {
  name: '',
  dataset_name: '',
  description: '',
  owner_email: '',
  freshness_sla_hours: '24',
  breaking_change_policy: 'BLOCK',
  contract_definition: DEFAULT_DEFINITION,
  quality_rules_text: '[\n  { "type": "not_null", "column": "id" }\n]',
};

export const DataContractManager: React.FC = () => {
  const currentUser = apiService.getCurrentUser();
  const tenantId = currentUser?.tenant_id || 1;

  const [contracts, setContracts] = useState<DataContract[]>([]);
  const [, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  // Create drawer
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  // Detail drawer
  const [selected, setSelected] = useState<DataContract | null>(null);
  const [validationResult, setValidationResult] = useState<any>(null);
  const [validating, setValidating] = useState(false);
  const [connectionId, setConnectionId] = useState('');
  const [tableName, setTableName] = useState('');

  const fetchContracts = useCallback(async () => {
    setLoading(true);
    try {
      let path = `/data-contracts/tenant/${tenantId}`;
      if (statusFilter !== 'all') path += `?status=${statusFilter}`;
      const data = await apiService.get(path).catch(() => []);
      setContracts(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast.error('Failed to load contracts', err.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId, statusFilter]);

  useEffect(() => { fetchContracts(); }, [fetchContracts]);

  const handleCreate = async () => {
    setSaving(true);
    try {
      let definition: any, qualityRules: any[] = [];
      try { definition = JSON.parse(form.contract_definition); } catch { throw new Error('Contract definition must be valid JSON'); }
      try { qualityRules = form.quality_rules_text.trim() ? JSON.parse(form.quality_rules_text) : []; } catch { throw new Error('Quality rules must be valid JSON'); }

      await apiService.post('/data-contracts/', {
        name: form.name,
        dataset_name: form.dataset_name,
        description: form.description || undefined,
        owner_email: form.owner_email || undefined,
        freshness_sla_hours: form.freshness_sla_hours ? Number(form.freshness_sla_hours) : undefined,
        breaking_change_policy: form.breaking_change_policy,
        contract_definition: definition,
        quality_rules: qualityRules,
      });
      toast.success('Contract created', `${form.name} saved as draft`);
      setShowCreate(false);
      setForm(EMPTY_FORM);
      fetchContracts();
    } catch (err: any) {
      toast.error('Creation failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycle = async (c: DataContract) => {
    try {
      if (c.status === 'draft') {
        await apiService.post(`/data-contracts/${c.id}/activate`);
        toast.success('Activated', `${c.name} v${c.version} is now active`);
      } else if (c.status === 'active') {
        await apiService.post(`/data-contracts/${c.id}/deprecate?reason=${encodeURIComponent('Deprecated via UI')}`);
        toast.success('Deprecated', c.name);
      }
      fetchContracts();
      if (selected?.id === c.id) setSelected({ ...c });
    } catch (err: any) {
      toast.error('Action failed', err.message);
    }
  };

  const openDetail = (c: DataContract) => {
    setSelected(c);
    setValidationResult(null);
    setTableName(c.dataset_name.includes('.') ? c.dataset_name.split('.').pop() || '' : c.dataset_name);
  };

  const runValidation = async () => {
    if (!selected) return;
    setValidating(true);
    setValidationResult(null);
    try {
      const res = await apiService.post('/data-contracts/validate', {
        contract_id: selected.id,
        connection_id: connectionId ? Number(connectionId) : undefined,
        table_name: tableName || undefined,
      });
      setValidationResult(res);
    } catch (err: any) {
      toast.error('Validation failed', err.message);
    } finally {
      setValidating(false);
    }
  };

  const exportYaml = async (c: DataContract) => {
    try {
      const res = await apiService.get(`/data-contracts/${c.id}/export`);
      const blob = new Blob([res.yaml], { type: 'text/yaml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${c.dataset_name.replace(/[^\w.-]/g, '_')}_v${c.version}.yaml`; a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported', 'Contract YAML downloaded');
    } catch (err: any) {
      toast.error('Export failed', err.message);
    }
  };

  const filtered = contracts;

  return (
    <div className="space-y-5 animate-in fade-in duration-300">

      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-600 rounded-xl shrink-0">
              <FileText size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Data Contracts</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Versioned schema agreements with SLA enforcement and breaking-change policies
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Status filter pills */}
            <div className="hidden md:flex items-center gap-1 p-1 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              {['all', 'draft', 'active', 'deprecated'].map(s => (
                <button key={s} onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-all ${
                    statusFilter === s ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}>
                  {s}
                </button>
              ))}
            </div>
            <button
              onClick={() => { setForm(EMPTY_FORM); setShowCreate(true); }}
              className="bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95"
            >
              <Plus size={15} /> New Contract
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Contracts</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{contracts.length}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 font-bold">{contracts.filter(c => c.status === 'active').length} active</span>
                <span>•</span>
                <span>{contracts.filter(c => c.status === 'draft').length} drafts</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <FileText size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Active & Enforced</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">
                {contracts.filter(c => c.status === 'active').length}
              </p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle size={12} />
                <span>Zero unmonitored tables</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <ShieldCheck size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-red hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Breaking Change Policy</p>
              <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-1 leading-none">
                {contracts.filter(c => c.breaking_change_policy === 'BLOCK').length}
              </p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-red-600 dark:text-red-400 font-semibold">
                <ShieldAlert size={12} />
                <span>Strict PR & schema merge gate</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center icon-glow-red">
              <ShieldAlert size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Freshness SLA Target</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">&le; 24h</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <Clock size={12} className="text-purple-500" />
                <span>Producer delivery commitment</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Clock size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Contract cards ── */}
      {filtered.length === 0 ? (
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex flex-col items-center justify-center py-16 px-6">
            <FileText className="h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No data contracts yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-sm text-center">
              Formalise schema expectations between producers and consumers with versioned contracts.
            </p>
            <button onClick={() => setShowCreate(true)} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 transition-all active:scale-95">
              Create First Contract
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(c => (
            <button
              key={c.id}
              onClick={() => openDetail(c)}
              className="text-left bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-5 hover:border-teal-300 hover:shadow-md hover:-translate-y-0.5 transition-all group"
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${STATUS_PILL[c.status] || STATUS_PILL.draft}`}>
                  {c.status}
                </span>
                <span className="text-[11px] font-mono text-slate-400">v{c.version}</span>
              </div>
              <p className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">{c.name}</p>
              <p className="text-[11px] font-mono text-teal-600 dark:text-teal-400 mt-0.5 truncate">{c.dataset_name}</p>
              <div className="mt-4 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                {c.owner_email && <p className="flex items-center gap-1.5"><User size={11} />{c.owner_email}</p>}
                {c.freshness_sla_hours && <p className="flex items-center gap-1.5"><Clock size={11} />SLA · {c.freshness_sla_hours}h</p>}
                <p className="flex items-center gap-1.5">
                  {c.breaking_change_policy === 'BLOCK'
                    ? <><ShieldAlert size={11} className="text-red-500" />Blocks breaking changes</>
                    : c.breaking_change_policy === 'WARN'
                      ? <><AlertTriangle size={11} className="text-amber-500" />Warns on breaking changes</>
                      : <><GitBranch size={11} />Allows breaking changes</>}
                </p>
                {c.quality_rules?.length > 0 && <p className="flex items-center gap-1.5"><FileCheck size={11} />{c.quality_rules.length} quality rule(s)</p>}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* ── Create Drawer ── */}
      {showCreate && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setShowCreate(false)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400">
                  <FileText size={16} />
                </div>
                New Data Contract
              </h2>
              <button onClick={() => setShowCreate(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={e => { e.preventDefault(); handleCreate(); }} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Name *</label>
                  <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Users Table Contract"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Dataset Name *</label>
                  <input required value={form.dataset_name} onChange={e => setForm(f => ({ ...f, dataset_name: e.target.value }))} placeholder="public.users"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Owner Email</label>
                  <input type="email" value={form.owner_email} onChange={e => setForm(f => ({ ...f, owner_email: e.target.value }))} placeholder="team@company.com"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Freshness SLA (hrs)</label>
                  <input type="number" min="1" value={form.freshness_sla_hours} onChange={e => setForm(f => ({ ...f, freshness_sla_hours: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Breaking Policy</label>
                  <select value={form.breaking_change_policy} onChange={e => setForm(f => ({ ...f, breaking_change_policy: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none appearance-none transition-all">
                    <option value="BLOCK">Block</option>
                    <option value="WARN">Warn</option>
                    <option value="ALLOW">Allow</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Quality Rules (JSON array)</label>
                <textarea rows={4} value={form.quality_rules_text} spellCheck={false}
                  onChange={e => setForm(f => ({ ...f, quality_rules_text: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Contract Definition *</label>
                <textarea required rows={12} value={form.contract_definition} spellCheck={false}
                  onChange={e => setForm(f => ({ ...f, contract_definition: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 leading-relaxed focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
              </div>
            </form>
            <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setShowCreate(false)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all">
                Cancel
              </button>
              <button onClick={() => handleCreate()} disabled={saving}
                className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                Create Draft
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Detail Drawer ── */}
      {selected && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setSelected(null)} />
          <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS_PILL[selected.status] || STATUS_PILL.draft}`}>{selected.status}</span>
                  <span className="text-xs font-mono text-slate-400">v{selected.version}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{selected.name}</h2>
                <p className="text-xs font-mono text-teal-600 dark:text-teal-400 truncate">{selected.dataset_name}</p>
              </div>
              <button onClick={() => setSelected(null)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors shrink-0">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Lifecycle actions */}
              <div className="flex flex-wrap gap-2">
                {selected.status === 'draft' && (
                  <button onClick={() => handleLifecycle(selected)}
                    className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-emerald-700 shadow-sm shadow-emerald-500/20 flex items-center gap-2 transition-all active:scale-95">
                    <ShieldCheck size={14} /> Activate Contract
                  </button>
                )}
                {selected.status === 'active' && (
                  <button onClick={() => handleLifecycle(selected)}
                    className="bg-amber-500 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-amber-600 shadow-sm shadow-amber-500/20 flex items-center gap-2 transition-all active:scale-95">
                    <Clock size={14} /> Deprecate
                  </button>
                )}
                <button onClick={() => exportYaml(selected)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all">
                  <Download size={14} /> Export YAML
                </button>
              </div>

              {/* Metadata grid */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                {[
                  ['Owner Email', selected.owner_email || '—'],
                  ['Owner Team', selected.owner_team || '—'],
                  ['Freshness SLA', selected.freshness_sla_hours ? `${selected.freshness_sla_hours} hours` : '—'],
                  ['Breaking Policy', selected.breaking_change_policy],
                  ['Quality Rules', String(selected.quality_rules?.length ?? 0)],
                  ['Created', new Date(selected.created_at).toLocaleString()],
                ].map(([k, v]) => (
                  <div key={k as string} className="bg-slate-50 dark:bg-slate-950/40 rounded-lg p-3 border border-slate-100 dark:border-slate-800">
                    <p className="text-slate-400 dark:text-slate-500 font-semibold uppercase text-[9px] tracking-wider">{k}</p>
                    <p className="text-slate-800 dark:text-slate-200 font-semibold mt-1 break-all">{v}</p>
                  </div>
                ))}
              </div>

              {/* Live validation */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Validate Against Live Database</h3>
                <div className="grid grid-cols-2 gap-3">
                  <input value={connectionId} onChange={e => setConnectionId(e.target.value)} type="number" placeholder="Connection ID"
                    className="px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                  <input value={tableName} onChange={e => setTableName(e.target.value)} placeholder="Table name"
                    className="px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" />
                </div>
                <button onClick={runValidation} disabled={validating}
                  className="w-full bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50">
                  {validating ? <Loader2 size={15} className="animate-spin" /> : <Play size={14} />}
                  Run Validation
                </button>

                {validationResult && (
                  <div className={`rounded-xl border p-4 ${validationResult.is_valid ? 'border-emerald-200/60 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20' : 'border-red-200/60 dark:border-red-900/40 bg-red-50/60 dark:bg-red-950/20'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        {validationResult.is_valid
                          ? <><CheckCircle size={17} className="text-emerald-600" /><span className="font-bold text-sm text-emerald-700 dark:text-emerald-400">Passed</span></>
                          : <><AlertTriangle size={17} className="text-red-600" /><span className="font-bold text-sm text-red-700 dark:text-red-400">Failed</span></>}
                      </div>
                      <span className="text-xs font-mono text-slate-500">Score · {validationResult.quality_score.toFixed(0)}/100</span>
                    </div>
                    {validationResult.violations?.length > 0 && (
                      <ul className="space-y-2">
                        {validationResult.violations.map((v: any, i: number) => (
                          <li key={i} className="text-xs bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-slate-200/60 dark:border-slate-700/50">
                            <span className="font-mono font-bold text-red-600 dark:text-red-400">{v.issue || v.type}</span>
                            {v.column && <span className="ml-1.5 text-slate-500 font-mono">· {v.column}</span>}
                            <p className="mt-0.5 text-slate-600 dark:text-slate-400">{v.message}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                    {(validationResult.warnings?.length > 0 && validationResult.violations?.length === 0) && (
                      <ul className="space-y-2">
                        {validationResult.warnings.map((w: any, i: number) => (
                          <li key={i} className="text-xs bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-amber-200/60 dark:border-amber-900/40">
                            <span className="font-mono font-bold text-amber-600">{w.issue || w.type}</span>
                            <p className="mt-0.5 text-slate-600 dark:text-slate-400">{w.message}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                    {validationResult.freshness_check?.message && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3 italic">
                        Freshness · {validationResult.freshness_check.message}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default DataContractManager;