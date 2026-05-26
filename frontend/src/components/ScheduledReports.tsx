import React, { useState, useEffect, useCallback } from 'react';
import {
  CalendarClock, Plus, Trash2, Send, Edit3, ToggleLeft, ToggleRight,
  Loader2, CheckCircle, AlertCircle, Mail, Clock, ChevronDown, X, ArrowLeft, ArrowRight, LayoutGrid, List, Search,
} from 'lucide-react';
import { apiService } from '../services/api';

interface ScheduledReport {
  id: number;
  name: string;
  frequency: 'daily' | 'weekly';
  recipients: string[];
  is_active: boolean;
  include_failed_only: boolean;
  created_at: string;
  last_sent_at: string | null;
  next_send_at: string | null;
}

interface ReportFormState {
  name: string;
  frequency: 'daily' | 'weekly';
  recipientsRaw: string;
  include_failed_only: boolean;
}

const EMPTY_FORM: ReportFormState = {
  name: '',
  frequency: 'weekly',
  recipientsRaw: '',
  include_failed_only: false,
};

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

interface Props {
  currentUser: any;
}

export const ScheduledReports: React.FC<Props> = ({ currentUser }) => {
  const tenantId: number = currentUser?.tenant_id ?? 1;

  const [reports, setReports] = useState<ScheduledReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ReportFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [reportPage, setReportPage] = useState(1);
  const [reportViewMode, setReportViewMode] = useState<'card' | 'table'>('table');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getScheduledReports(tenantId);
      setReports(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load scheduled reports');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setReportPage(1); }, [reports, searchTerm]);

  const filteredReports = reports.filter(r =>
    r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.recipients.some(email => email.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const REPORTS_PER_PAGE = 10;
  const totalReportPages = Math.ceil(filteredReports.length / REPORTS_PER_PAGE);
  const pagedReports = filteredReports.slice((reportPage - 1) * REPORTS_PER_PAGE, reportPage * REPORTS_PER_PAGE);

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 3500);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (r: ScheduledReport) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      frequency: r.frequency,
      recipientsRaw: r.recipients.join(', '),
      include_failed_only: r.include_failed_only,
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const recipients = form.recipientsRaw
        .split(/[,\n]+/)
        .map(s => s.trim())
        .filter(s => s.includes('@'));

      if (!recipients.length) {
        setError('At least one valid recipient email is required.');
        setSaving(false);
        return;
      }

      if (editingId !== null) {
        await apiService.updateScheduledReport(editingId, {
          name: form.name,
          frequency: form.frequency,
          recipients,
          include_failed_only: form.include_failed_only,
        });
        flash(`Report "${form.name}" updated.`);
      } else {
        await apiService.createScheduledReport({
          name: form.name,
          frequency: form.frequency,
          recipients,
          include_failed_only: form.include_failed_only,
          tenant_id: tenantId,
        });
        flash(`Report "${form.name}" created.`);
      }
      setShowForm(false);
      load();
    } catch (e: any) {
      setError(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (r: ScheduledReport) => {
    try {
      await apiService.updateScheduledReport(r.id, { is_active: !r.is_active });
      flash(`Report "${r.name}" ${r.is_active ? 'paused' : 'resumed'}.`);
      load();
    } catch (e: any) {
      setError(e.message || 'Toggle failed');
    }
  };

  const handleDelete = async (r: ScheduledReport) => {
    setDeletingId(r.id);
    try {
      await apiService.deleteScheduledReport(r.id);
      flash(`Report "${r.name}" deleted.`);
      load();
    } catch (e: any) {
      setError(e.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSendNow = async (r: ScheduledReport) => {
    setSendingId(r.id);
    try {
      const res = await apiService.sendReportNow(r.id);
      flash(res.detail || `Report "${r.name}" dispatched.`);
    } catch (e: any) {
      setError(e.message || 'Send failed');
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <CalendarClock size={20} />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white uppercase tracking-wider">Scheduled Reports</h2>
            <p className="text-xs text-slate-500">Automated pipeline health email digests</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-indigo-500/20 active:scale-[0.97]"
          >
            <Plus size={14} /> New Report
          </button>
        </div>
      </div>

      {/* Flash messages */}
      {success && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-semibold">
          <CheckCircle size={14} /> {success}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-semibold">
          <AlertCircle size={14} /> {error}
          <button className="ml-auto" onClick={() => setError('')}><X size={12} /></button>
        </div>
      )}

      {/* Operations Panel */}
      <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
            <CalendarClock size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Reports Catalog</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">List of configured automated email digests</p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3.5 text-slate-500 pointer-events-none top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search reports or recipients..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white/5 border border-white/10 focus:border-indigo-500 focus:bg-indigo-500/5 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition-all"
            />
          </div>
          {/* View toggle */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0">
            <button type="button" onClick={() => setReportViewMode('card')} title="Card view"
              className={`p-1.5 rounded-lg transition-all ${reportViewMode === 'card' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <LayoutGrid size={13} />
            </button>
            <button type="button" onClick={() => setReportViewMode('table')} title="Table view"
              className={`p-1.5 rounded-lg transition-all ${reportViewMode === 'table' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <List size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Report list */}
      {loading ? (
        <div className="flex items-center justify-center flex-1 gap-2 text-slate-500 text-sm">
          <Loader2 size={18} className="animate-spin" /> Loading scheduled reports...
        </div>
      ) : reports.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
          <div className="h-16 w-16 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-center text-slate-600">
            <CalendarClock size={28} />
          </div>
          <div>
            <p className="text-white font-bold">No scheduled reports yet</p>
            <p className="text-slate-500 text-xs mt-1">Create a report to receive automatic pipeline health digests by email.</p>
          </div>
          <button
            onClick={openCreate}
            className="px-4 py-2.5 rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-400 text-xs font-bold uppercase tracking-wider hover:bg-indigo-500/20 transition-all"
          >
            <Plus size={12} className="inline mr-1.5" />Create First Report
          </button>
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center p-8">
          <div className="h-16 w-16 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-center text-slate-600">
            <Search size={28} className="animate-pulse" />
          </div>
          <div>
            <p className="text-white font-bold">No matching reports found</p>
            <p className="text-slate-500 text-xs mt-1">We couldn't find any configured reports matching "{searchTerm}".</p>
          </div>
          <button
            onClick={() => setSearchTerm('')}
            className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-xs font-bold uppercase tracking-wider hover:bg-white/10 transition-all"
          >
            Clear Search Filter
          </button>
        </div>
      ) : reportViewMode === 'card' ? (
        <div className="space-y-3 flex-1 pr-1">
          {pagedReports.map(r => (
            <div
              key={r.id}
              className="glass-panel rounded-2xl border border-white/8 bg-brand-dark/60 p-5 flex flex-col sm:flex-row sm:items-center gap-4"
            >
              {/* Left: status dot + info */}
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <span className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 ${r.is_active ? 'bg-emerald-500' : 'bg-slate-600'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{r.name}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${r.frequency === 'daily' ? 'bg-indigo-500/10 border-indigo-500/25 text-indigo-400' : 'bg-purple-500/10 border-purple-500/25 text-purple-400'}`}>
                      <Clock size={9} /> {r.frequency}
                    </span>
                    {r.include_failed_only && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-400">
                        Failed only
                      </span>
                    )}
                    <span className="flex items-center gap-1 text-[10px] text-slate-500">
                      <Mail size={9} /> {r.recipients.length} recipient{r.recipients.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-600 mt-1.5">
                    Last sent: <span className="text-slate-500">{fmtDate(r.last_sent_at)}</span>
                    {' · '}
                    Next: <span className="text-slate-500">{fmtDate(r.next_send_at)}</span>
                  </p>
                </div>
              </div>

              {/* Right: actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleToggleActive(r)}
                  title={r.is_active ? 'Pause report' : 'Resume report'}
                  className={`p-2 rounded-lg border transition-all ${r.is_active ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20' : 'bg-white/5 border-white/10 text-slate-500 hover:text-slate-300 hover:bg-white/10'}`}
                >
                  {r.is_active ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                </button>
                <button
                  onClick={() => openEdit(r)}
                  title="Edit report"
                  className="p-2 rounded-lg border border-white/10 bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                >
                  <Edit3 size={13} />
                </button>
                <button
                  onClick={() => handleSendNow(r)}
                  disabled={sendingId === r.id}
                  title="Send now"
                  className="p-2 rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 transition-all disabled:opacity-50"
                >
                  {sendingId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                </button>
                <button
                  onClick={() => handleDelete(r)}
                  disabled={deletingId === r.id}
                  title="Delete report"
                  className="p-2 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-all disabled:opacity-50"
                >
                  {deletingId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                </button>
              </div>
            </div>
          ))}

          {totalReportPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-white/5 mt-2 px-1">
              <button type="button" onClick={() => setReportPage(p => Math.max(1, p - 1))} disabled={reportPage === 1}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-[10px] text-slate-500 font-mono tracking-wider">
                Page <span className="text-white font-bold">{reportPage}</span> of <span className="text-white font-bold">{totalReportPages}</span>
                <span className="ml-2 text-slate-600">({reports.length} total)</span>
              </span>
              <button type="button" onClick={() => setReportPage(p => Math.min(totalReportPages, p + 1))} disabled={reportPage === totalReportPages}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-brand-dark/40">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02]">
                  <th className="px-5 py-3.5">Name</th>
                  <th className="px-5 py-3.5">Frequency</th>
                  <th className="px-5 py-3.5">Recipients</th>
                  <th className="px-5 py-3.5">Last Sent</th>
                  <th className="px-5 py-3.5">Next Send</th>
                  <th className="px-5 py-3.5">Active</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {pagedReports.map(r => (
                  <tr key={r.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3.5 font-bold text-white">{r.name}</td>
                    <td className="px-5 py-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${r.frequency === 'daily' ? 'bg-indigo-500/10 border-indigo-500/25 text-indigo-400' : 'bg-purple-500/10 border-purple-500/25 text-purple-400'}`}>
                        {r.frequency}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-400">
                      <span className="flex items-center gap-1"><Mail size={10} className="text-slate-500" />{r.recipients.length} recipient{r.recipients.length !== 1 ? 's' : ''}</span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[10px] text-slate-500">{fmtDate(r.last_sent_at)}</td>
                    <td className="px-5 py-3.5 font-mono text-[10px] text-slate-500">{fmtDate(r.next_send_at)}</td>
                    <td className="px-5 py-3.5">
                      <span className={`text-[9px] font-bold uppercase ${r.is_active ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {r.is_active ? '● Active' : '○ Paused'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5 justify-end">
                        <button onClick={() => handleToggleActive(r)} title={r.is_active ? 'Pause' : 'Resume'}
                          className={`p-1.5 rounded-lg border transition-all ${r.is_active ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-white/5 border-white/10 text-slate-500'}`}>
                          {r.is_active ? <ToggleRight size={13} /> : <ToggleLeft size={13} />}
                        </button>
                        <button onClick={() => openEdit(r)} title="Edit"
                          className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-400 hover:text-white transition-all">
                          <Edit3 size={11} />
                        </button>
                        <button onClick={() => handleSendNow(r)} disabled={sendingId === r.id} title="Send now"
                          className="p-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 hover:bg-indigo-500/20 transition-all disabled:opacity-50">
                          {sendingId === r.id ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
                        </button>
                        <button onClick={() => handleDelete(r)} disabled={deletingId === r.id} title="Delete"
                          className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 transition-all disabled:opacity-50">
                          {deletingId === r.id ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalReportPages > 1 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-white/5">
              <button type="button" onClick={() => setReportPage(p => Math.max(1, p - 1))} disabled={reportPage === 1}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-[10px] text-slate-500 font-mono">
                Page <span className="text-white font-bold">{reportPage}</span> of <span className="text-white font-bold">{totalReportPages}</span>
              </span>
              <button type="button" onClick={() => setReportPage(p => Math.min(totalReportPages, p + 1))} disabled={reportPage === totalReportPages}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-brand-deep/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-lg glass-panel rounded-3xl border border-white/10 bg-brand-dark/95 p-8 shadow-2xl relative">
            <button
              onClick={() => setShowForm(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/10 transition-all"
            >
              <X size={16} />
            </button>

            <h3 className="text-base font-extrabold text-white uppercase tracking-wider mb-6">
              {editingId !== null ? 'Edit Report' : 'New Scheduled Report'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4">
              {/* Name */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Report Name</label>
                <input
                  type="text" required
                  value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Weekly Pipeline Digest"
                  className="w-full bg-white/5 border border-white/10 focus:border-indigo-500/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none transition-all placeholder:text-slate-600"
                />
              </div>

              {/* Frequency */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Frequency</label>
                <div className="relative">
                  <select
                    value={form.frequency}
                    onChange={e => setForm(f => ({ ...f, frequency: e.target.value as 'daily' | 'weekly' }))}
                    className="w-full appearance-none bg-white/5 border border-white/10 focus:border-indigo-500/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none transition-all pr-10"
                  >
                    <option value="weekly">Weekly (every Monday at 08:00 UTC)</option>
                    <option value="daily">Daily (every day at 08:00 UTC)</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                </div>
              </div>

              {/* Recipients */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Recipients (comma-separated emails)</label>
                <textarea
                  required
                  value={form.recipientsRaw}
                  onChange={e => setForm(f => ({ ...f, recipientsRaw: e.target.value }))}
                  placeholder="admin@company.com, oncall@company.com"
                  rows={3}
                  className="w-full bg-white/5 border border-white/10 focus:border-indigo-500/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none transition-all placeholder:text-slate-600 resize-none"
                />
              </div>

              {/* Failed only toggle */}
              <label className="flex items-center gap-3 cursor-pointer select-none group">
                <div
                  onClick={() => setForm(f => ({ ...f, include_failed_only: !f.include_failed_only }))}
                  className={`relative w-9 h-5 rounded-full transition-all ${form.include_failed_only ? 'bg-rose-500' : 'bg-white/10'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${form.include_failed_only ? 'translate-x-4' : 'translate-x-0'}`} />
                </div>
                <span className="text-xs text-slate-300 group-hover:text-white transition-colors">
                  Include failed pipelines only
                </span>
              </label>

              {error && (
                <p className="text-xs text-rose-400 font-semibold">{error}</p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button" onClick={() => setShowForm(false)}
                  className="flex-1 h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-bold uppercase tracking-wider transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 h-11 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                >
                  {saving ? <><Loader2 size={13} className="animate-spin" />Saving...</> : (editingId !== null ? 'Update Report' : 'Create Report')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
