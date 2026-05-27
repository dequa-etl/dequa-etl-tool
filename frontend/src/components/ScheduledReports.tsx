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
    <div className="flex-1 flex flex-col min-h-0 space-y-5">

      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <CalendarClock size={20} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800">Scheduled Reports</h2>
              <p className="text-xs text-slate-500 mt-0.5">Automated pipeline health email digests</p>
            </div>
          </div>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all"
          >
            <Plus size={14} /> New Report
          </button>
        </div>
      </div>

      {/* Flash messages */}
      {success && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-semibold">
          <CheckCircle size={14} /> {success}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
          <AlertCircle size={14} /> {error}
          <button className="ml-auto text-red-500 hover:text-red-700 transition-colors" onClick={() => setError('')}>
            <X size={12} />
          </button>
        </div>
      )}

      {/* Catalog bar: search + view toggle */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
            <CalendarClock size={15} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-800">Reports Catalog</h3>
            <p className="text-xs text-slate-500">List of configured automated email digests</p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search size={13} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search reports or recipients..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:border-blue-500 focus:outline-none transition-all pl-9 placeholder:text-slate-400"
            />
          </div>
          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
            <button type="button" onClick={() => setReportViewMode('card')} title="Card view"
              className={`p-1.5 rounded-md transition-all ${reportViewMode === 'card' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
              <LayoutGrid size={13} />
            </button>
            <button type="button" onClick={() => setReportViewMode('table')} title="Table view"
              className={`p-1.5 rounded-md transition-all ${reportViewMode === 'table' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
              <List size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Report list */}
      {loading ? (
        <div className="space-y-3">
          {[0,1,2,3].map(i => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="skeleton mt-1.5 h-2.5 w-2.5 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-48" />
                  <div className="flex items-center gap-2">
                    <div className="skeleton h-5 w-16 rounded-full" />
                    <div className="skeleton h-4 w-24" />
                  </div>
                  <div className="skeleton h-3 w-56" />
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {[0,1,2,3].map(j => <div key={j} className="skeleton h-9 w-9 rounded-lg" />)}
              </div>
            </div>
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="flex flex-col items-center py-12 text-center bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="h-14 w-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-4">
            <CalendarClock size={26} />
          </div>
          <p className="text-sm font-semibold text-slate-800">No scheduled reports yet</p>
          <p className="text-xs text-slate-400 mt-1">Create a report to receive automatic pipeline health digests by email.</p>
          <button
            onClick={openCreate}
            className="mt-4 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-sm font-semibold hover:bg-blue-100 transition-all"
          >
            <Plus size={13} /> Create First Report
          </button>
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="flex flex-col items-center py-12 text-center bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="h-14 w-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-4">
            <Search size={26} />
          </div>
          <p className="text-sm font-semibold text-slate-800">No matching reports found</p>
          <p className="text-xs text-slate-400 mt-1">We couldn't find any configured reports matching "{searchTerm}".</p>
          <button
            onClick={() => setSearchTerm('')}
            className="mt-4 px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-all"
          >
            Clear Search Filter
          </button>
        </div>
      ) : reportViewMode === 'card' ? (
        <div className="space-y-3 flex-1">
          {pagedReports.map(r => (
            <div
              key={r.id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:shadow-md transition-all"
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${r.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">{r.name}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-1.5">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                      r.frequency === 'daily'
                        ? 'bg-blue-100 border-blue-200 text-blue-700'
                        : 'bg-violet-100 border-violet-200 text-violet-700'
                    }`}>
                      <Clock size={9} /> {r.frequency}
                    </span>
                    {r.include_failed_only && (
                      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-red-100 border border-red-200 text-red-700">
                        Failed only
                      </span>
                    )}
                    <span className="flex items-center gap-1 text-xs text-slate-500">
                      <Mail size={10} /> {r.recipients.length} recipient{r.recipients.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-2">
                    Last sent: <span className="text-slate-600">{fmtDate(r.last_sent_at)}</span>
                    {' · '}
                    Next: <span className="text-slate-600">{fmtDate(r.next_send_at)}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleToggleActive(r)}
                  title={r.is_active ? 'Pause report' : 'Resume report'}
                  aria-label={r.is_active ? `Pause report "${r.name}"` : `Resume report "${r.name}"`}
                  className={`p-2 rounded-lg border transition-all ${
                    r.is_active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100'
                      : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {r.is_active ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                </button>
                <button
                  onClick={() => openEdit(r)}
                  title="Edit report"
                  aria-label={`Edit report "${r.name}"`}
                  className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-all"
                >
                  <Edit3 size={13} />
                </button>
                <button
                  onClick={() => handleSendNow(r)}
                  disabled={sendingId === r.id}
                  title="Send now"
                  aria-label={`Send report "${r.name}" now`}
                  className="p-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 transition-all disabled:opacity-50"
                >
                  {sendingId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                </button>
                <button
                  onClick={() => handleDelete(r)}
                  disabled={deletingId === r.id}
                  title="Delete report"
                  aria-label={`Delete report "${r.name}"`}
                  className="p-2 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-all disabled:opacity-50"
                >
                  {deletingId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                </button>
              </div>
            </div>
          ))}

          {totalReportPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-200 mt-2">
              <button type="button" onClick={() => setReportPage(p => Math.max(1, p - 1))} disabled={reportPage === 1}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-xs text-slate-500">
                Page <span className="font-semibold text-slate-800">{reportPage}</span> of <span className="font-semibold text-slate-800">{totalReportPages}</span>
                <span className="ml-2 text-slate-400">({reports.length} total)</span>
              </span>
              <button type="button" onClick={() => setReportPage(p => Math.min(totalReportPages, p + 1))} disabled={reportPage === totalReportPages}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wide bg-slate-50">
                  <th className="px-5 py-3.5">Name</th>
                  <th className="px-5 py-3.5">Frequency</th>
                  <th className="px-5 py-3.5">Recipients</th>
                  <th className="px-5 py-3.5">Last Sent</th>
                  <th className="px-5 py-3.5">Next Send</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagedReports.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-slate-800">{r.name}</td>
                    <td className="px-5 py-3.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        r.frequency === 'daily'
                          ? 'bg-blue-100 text-blue-700 border border-blue-200'
                          : 'bg-violet-100 text-violet-700 border border-violet-200'
                      }`}>
                        {r.frequency}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <span className="flex items-center gap-1">
                        <Mail size={11} className="text-slate-400" />
                        {r.recipients.length} recipient{r.recipients.length !== 1 ? 's' : ''}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-400">{fmtDate(r.last_sent_at)}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-400">{fmtDate(r.next_send_at)}</td>
                    <td className="px-5 py-3.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        r.is_active
                          ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border border-slate-200'
                      }`}>
                        {r.is_active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5 justify-end">
                        <button onClick={() => handleToggleActive(r)} title={r.is_active ? 'Pause' : 'Resume'}
                          aria-label={r.is_active ? `Pause report "${r.name}"` : `Resume report "${r.name}"`}
                          className={`p-1.5 rounded-lg border transition-all ${
                            r.is_active
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100'
                              : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-50'
                          }`}>
                          {r.is_active ? <ToggleRight size={13} /> : <ToggleLeft size={13} />}
                        </button>
                        <button onClick={() => openEdit(r)} title="Edit"
                          aria-label={`Edit report "${r.name}"`}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-all">
                          <Edit3 size={11} />
                        </button>
                        <button onClick={() => handleSendNow(r)} disabled={sendingId === r.id} title="Send now"
                          aria-label={`Send report "${r.name}" now`}
                          className="p-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-600 hover:bg-blue-100 transition-all disabled:opacity-50">
                          {sendingId === r.id ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
                        </button>
                        <button onClick={() => handleDelete(r)} disabled={deletingId === r.id} title="Delete"
                          aria-label={`Delete report "${r.name}"`}
                          className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 transition-all disabled:opacity-50">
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
            <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200">
              <button type="button" onClick={() => setReportPage(p => Math.max(1, p - 1))} disabled={reportPage === 1}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-xs text-slate-500">
                Page <span className="font-semibold text-slate-800">{reportPage}</span> of <span className="font-semibold text-slate-800">{totalReportPages}</span>
              </span>
              <button type="button" onClick={() => setReportPage(p => Math.min(totalReportPages, p + 1))} disabled={reportPage === totalReportPages}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl p-6 relative">
            <button
              onClick={() => setShowForm(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all"
            >
              <X size={16} />
            </button>

            <h3 className="text-base font-semibold text-slate-800 mb-5">
              {editingId !== null ? 'Edit Report' : 'New Scheduled Report'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4">
              {/* Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Report Name</label>
                <input
                  type="text" required
                  value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Weekly Pipeline Digest"
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:border-blue-500 focus:outline-none transition-all placeholder:text-slate-400"
                />
              </div>

              {/* Frequency */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Frequency</label>
                <div className="relative">
                  <select
                    value={form.frequency}
                    onChange={e => setForm(f => ({ ...f, frequency: e.target.value as 'daily' | 'weekly' }))}
                    className="w-full appearance-none px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:border-blue-500 focus:outline-none transition-all pr-10"
                  >
                    <option value="weekly">Weekly (every Monday at 08:00 UTC)</option>
                    <option value="daily">Daily (every day at 08:00 UTC)</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {/* Recipients */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Recipients (comma-separated emails)</label>
                <textarea
                  required
                  value={form.recipientsRaw}
                  onChange={e => setForm(f => ({ ...f, recipientsRaw: e.target.value }))}
                  placeholder="admin@company.com, oncall@company.com"
                  rows={3}
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:border-blue-500 focus:outline-none transition-all placeholder:text-slate-400 resize-none"
                />
              </div>

              {/* Failed only toggle */}
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <div
                  onClick={() => setForm(f => ({ ...f, include_failed_only: !f.include_failed_only }))}
                  className={`relative w-9 h-5 rounded-full transition-all ${form.include_failed_only ? 'bg-red-500' : 'bg-slate-200'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${form.include_failed_only ? 'translate-x-4' : 'translate-x-0'}`} />
                </div>
                <span className="text-sm text-slate-700">Include failed pipelines only</span>
              </label>

              {error && (
                <p className="text-sm text-red-600 font-semibold">{error}</p>
              )}

              <div className="flex gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button" onClick={() => setShowForm(false)}
                  className="flex-1 h-10 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2"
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
