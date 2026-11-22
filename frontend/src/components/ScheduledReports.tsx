import React, { useState, useEffect, useCallback } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { Calendar,
  CalendarClock, Plus, Trash2, Send, Edit3, ToggleLeft, ToggleRight, Download,
  Loader2, CheckCircle, AlertCircle, Mail, Clock, ChevronDown, X, ArrowLeft, ArrowRight, LayoutGrid, List, Search, ChevronLeft, ChevronRight, Check, ArrowUpDown, Sparkles, RefreshCw, Copy,
} from 'lucide-react';
import { apiService, phase11Service, EnvironmentConfig } from '../services/api';
import { ConfirmModal } from './ConfirmModal';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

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
  environment_id: number | null;
}

interface ReportFormState {
  name: string;
  frequency: 'daily' | 'weekly';
  recipientsRaw: string;
  include_failed_only: boolean;
  environment_id: string;
}

const EMPTY_FORM: ReportFormState = {
  name: '',
  frequency: 'weekly',
  recipientsRaw: '',
  include_failed_only: false,
  environment_id: '',
};

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmails(str: string): string[] {
  if (!str.trim()) return [];
  return str
    .split(/[,\n]+/)
    .map(s => s.trim())
    .filter(s => s.length > 0)
    .filter(s => !EMAIL_REGEX.test(s));
}

interface Props {
  currentUser: any;
  environments: EnvironmentConfig[];
  environment: string;
}

export const ScheduledReports: React.FC<Props> = ({ currentUser, environments, environment }) => {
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
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryGeneratedAt, setSummaryGeneratedAt] = useState<Date | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });
  const [reportPage, setReportPage] = useState(1);
  const [reportsPerPage, setReportsPerPage] = useState(10);
  const [sortField, setSortField] = usePersistedState<string>('sr_sort_field', 'name');
  const [sortDirection, setSortDirection] = usePersistedState<'asc' | 'desc'>('sr_sort_dir', 'asc');

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const [reportViewMode, setReportViewMode] = useState<'card' | 'table'>('table');

  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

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

  const [reportToClone, setReportToClone] = useState<number | null>(null);
  const [reportNameToClone, setReportNameToClone] = useState('');
  const [showCloneReportModal, setShowCloneReportModal] = useState(false);
  const [selectedTargetEnvId, setSelectedTargetEnvId] = useState<number | null>(null);
  const [cloneLoading, setCloneLoading] = useState(false);

  const handleCloneReport = (reportId: number, reportName: string) => {
    setReportToClone(reportId);
    setReportNameToClone(reportName);
    setSelectedTargetEnvId(null);
    setShowCloneReportModal(true);
  };

  const handleConfirmCloneReport = async () => {
    if (!reportToClone || !selectedTargetEnvId) return;
    setCloneLoading(true);
    try {
      await apiService.cloneScheduledReport(reportToClone, selectedTargetEnvId);
      toast.success(`Scheduled Report "${reportNameToClone}" cloned to target environment successfully.`);
      setShowCloneReportModal(false);
      load();
    } catch (err: any) {
      toast.error(err.message || 'Clone failed');
    } finally {
      setCloneLoading(false);
    }
  };

  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const handleDownloadReport = async (reportId: number, name: string) => {
    setDownloadingId(reportId);
    try {
      const htmlContent = await apiService.downloadScheduledReportHTML(reportId);
      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Dequa_Quality_Report_${name.replace(/\s+/g, '_')}.html`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Premium HTML report downloaded successfully.');
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to download report HTML');
    } finally {
      setDownloadingId(null);
    }
  };

  const [searchTerm, setSearchTerm] = usePersistedState<string>('sr_search', '');

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setReportPage(1); }, [reports, searchTerm, reportsPerPage]);

  const filteredReports = reports.filter(r =>
    r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.recipients.some(email => email.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const sortedReports = [...filteredReports].sort((a, b) => {
    let valA = (a as any)[sortField];
    let valB = (b as any)[sortField];

    if (sortField === 'created_at') {
      valA = a.created_at || '';
      valB = b.created_at || '';
    } else if (sortField === 'last_sent_at') {
      valA = a.last_sent_at || '';
      valB = b.last_sent_at || '';
    } else if (sortField === 'next_send_at') {
      valA = a.next_send_at || '';
      valB = b.next_send_at || '';
    }

    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();

    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  const totalReportPages = Math.ceil(filteredReports.length / reportsPerPage);
  const pagedReports = sortedReports.slice((reportPage - 1) * reportsPerPage, reportPage * reportsPerPage);
  const failedOnlyCount = reports.filter(r => r.include_failed_only).length;

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 3500);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, environment_id: environment });
    setShowForm(true);
  };

  const openEdit = (r: ScheduledReport) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      frequency: r.frequency,
      recipientsRaw: r.recipients.join(', '),
      include_failed_only: r.include_failed_only,
      environment_id: r.environment_id != null ? String(r.environment_id) : '',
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

      const environmentId = form.environment_id ? Number(form.environment_id) : undefined;
      if (editingId !== null) {
        await apiService.updateScheduledReport(editingId, {
          name: form.name,
          frequency: form.frequency,
          recipients,
          include_failed_only: form.include_failed_only,
          environment_id: environmentId,
        });
        flash(`Report "${form.name}" updated.`);
      } else {
        await apiService.createScheduledReport({
          name: form.name,
          frequency: form.frequency,
          recipients,
          include_failed_only: form.include_failed_only,
          tenant_id: tenantId,
          environment_id: environmentId,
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

  const toggleSelect = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (pagedReps: ScheduledReport[]) => {
    const pagedIds = pagedReps.map(r => r.id);
    const allSelectedOnPage = pagedIds.every(id => selectedIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedIds(prev => prev.filter(id => !pagedIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pagedIds])));
    }
  };

  const handleDelete = (r: ScheduledReport) => {
    if (currentUser?.role === 'viewer') return;
    setConfirmDialog({
      isOpen: true,
      title: "Delete Scheduled Report",
      message: `"${r.name}" scheduled report will be permanently deleted. This cannot be undone.`,
      confirmText: "Yes, Delete",
      onConfirm: async () => {
        setConfirmDialog(p => ({ ...p, isOpen: false }));
        setDeletingId(r.id);
        try {
          await apiService.deleteScheduledReport(r.id);
          flash(`Report "${r.name}" deleted.`);
          setSelectedIds(prev => prev.filter(id => id !== r.id));
          load();
        } catch (e: any) {
          setError(e.message || 'Delete failed');
        } finally {
          setDeletingId(null);
        }
      }
    });
  };

  const handleBulkDeleteReports = () => {
    if (currentUser?.role === 'viewer') return;
    const selectedReports = reports.filter(r => selectedIds.includes(r.id));
    const nameList = selectedReports.slice(0, 3).map(r => `"${r.name}"`).join(', ');
    const remainder = selectedReports.length > 3 ? ` + ${selectedReports.length - 3} more` : '';
    const namesDisplay = nameList + remainder;
    setConfirmDialog({
      isOpen: true,
      title: "Bulk Delete Reports",
      message: `Permanently delete ${selectedIds.length} scheduled report${selectedIds.length !== 1 ? 's' : ''}: ${namesDisplay}? This cannot be undone.`,
      confirmText: "Yes, Delete All",
      onConfirm: async () => {
        setConfirmDialog(p => ({ ...p, isOpen: false }));
        setBulkDeleting(true);
        setError('');
        try {
          await Promise.all(selectedIds.map(id => apiService.deleteScheduledReport(id)));
          flash(`Successfully deleted ${selectedIds.length} reports.`);
          setSelectedIds([]);
          load();
        } catch (e: any) {
          setError(e.message || 'Bulk delete failed');
        } finally {
          setBulkDeleting(false);
        }
      }
    });
  };

  const handleSendNow = (r: ScheduledReport) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Send report now?',
      message: 'This will immediately email the report to all recipients.',
      confirmText: 'Send Now',
      variant: 'warning',
      onConfirm: async () => {
        setConfirmDialog(p => ({ ...p, isOpen: false }));
        setSendingId(r.id);
        try {
          const res = await apiService.sendReportNow(r.id);
          flash(res.detail || `Report "${r.name}" dispatched.`);
        } catch (e: any) {
          setError(e.message || 'Send failed');
        } finally {
          setSendingId(null);
        }
      }
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-5">

      {/* Premium Floating Bottom-Right Toast Card Stack */}
      {(error || success) && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
          {error && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0">
                <AlertCircle size={16} className="text-red-600 dark:text-red-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Operational Error</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{error}</p>
              </div>
              <button 
                onClick={() => setError('')} 
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {success && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-green-100 dark:border-green-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-green-700 dark:text-green-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-100 dark:border-green-900/40 flex items-center justify-center shrink-0">
                <CheckCircle size={16} className="text-green-600 dark:text-green-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Action Complete</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{success}</p>
              </div>
              <button 
                onClick={() => setSuccess('')} 
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Scheduled Digests"
          value={reports.length}
          subtext="Configured recurring reports"
          trend={{ direction: 'neutral', value: `${reports.filter(r => r.is_active).length} Active`, isPositive: true }}
          icon={<CalendarClock size={18} />}
          variant="default"
        />
        <StandardMetricsCard
          label="Active Frequency"
          value={reports.filter(r => r.is_active).length}
          subtext="Automated email delivery"
          trend={{ direction: 'up', value: '100% Dispatched', isPositive: true }}
          icon={<Mail size={18} />}
          variant="success"
        />
        <StandardMetricsCard
          label="Delivery Latency"
          value="0.8s"
          subtext="Fast PDF compilation"
          trend={{ direction: 'up', value: 'Low Latency', isPositive: true }}
          icon={<Clock size={18} />}
          variant="info"
        />
        <StandardMetricsCard
          label="AI Narrative"
          value="Executive Ready"
          subtext="Automated weekly summary"
          trend={{ direction: 'up', value: 'Enabled', isPositive: true }}
          icon={<Sparkles size={18} />}
          variant="governance"
        />
      </StandardKPIGrid>

      {/* P11-4: AI Executive Summary Card */}
      <div className="bg-gradient-to-br from-indigo-50 to-violet-50 dark:from-indigo-950/30 dark:to-violet-950/30 border border-indigo-200 dark:border-indigo-800/50 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-indigo-500" />
            <div>
              <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200">AI Executive Summary</p>
              <p className="text-[11px] text-indigo-600/70 dark:text-indigo-400/70">Generate an AI-written narrative of this week's pipeline health for your reports</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {aiSummary && (
              <button
                onClick={async () => {
                  setSummaryLoading(true);
                  setAiSummary(null);
                  setSummaryGeneratedAt(null);
                  try {
                    const res = await phase11Service.generateExecutiveSummary(tenantId, 'This week');
                    setAiSummary(res.summary);
                    setSummaryGeneratedAt(new Date());
                  } catch (e: any) {
                    setError(e.message || 'Failed to generate summary');
                  } finally {
                    setSummaryLoading(false);
                  }
                }}
                disabled={summaryLoading}
                title="Regenerate summary"
                className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800/50 text-indigo-600 dark:text-indigo-400 rounded-lg text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors disabled:opacity-60"
              >
                <RefreshCw size={12} className={summaryLoading ? 'animate-spin' : ''} />
                Regenerate
              </button>
            )}
            <button
              onClick={async () => {
                setSummaryLoading(true);
                setAiSummary(null);
                setSummaryGeneratedAt(null);
                try {
                  const res = await phase11Service.generateExecutiveSummary(tenantId, 'This week');
                  setAiSummary(res.summary);
                  setSummaryGeneratedAt(new Date());
                } catch (e: any) {
                  setError(e.message || 'Failed to generate summary');
                } finally {
                  setSummaryLoading(false);
                }
              }}
              disabled={summaryLoading}
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-60"
            >
              {summaryLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {summaryLoading ? 'Generating…' : aiSummary ? 'Refresh' : 'Generate Summary'}
            </button>
          </div>
        </div>

        {aiSummary && (
          <div className="p-3.5 bg-white/80 dark:bg-slate-900/80 rounded-lg border border-indigo-200/60 dark:border-indigo-800/40">
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{aiSummary}</p>
            {summaryGeneratedAt && (
              <p className="mt-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                Generated at {summaryGeneratedAt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
            <button
              onClick={() => { navigator.clipboard.writeText(aiSummary); }}
              className="mt-2 flex items-center gap-1 text-[11px] text-indigo-500 hover:text-indigo-700 transition-colors"
            >
              <RefreshCw size={10} /> Copy to clipboard
            </button>
          </div>
        )}
      </div>

      {/* Control Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm px-4 py-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {/* LEFT: search */}
          <div className="relative w-full sm:w-64">
            <Search size={13} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search reports or recipients..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg text-sm focus:border-blue-500 focus:outline-none transition-all placeholder:text-slate-400"
            />
          </div>

           {/* RIGHT: view toggle + new report */}
          <div className="flex items-center gap-2 ml-auto flex-wrap">
            {selectedIds.length > 0 && currentUser?.role !== 'viewer' && (
              <button
                onClick={handleBulkDeleteReports}
                disabled={bulkDeleting}
                className="flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all shadow-sm"
              >
                {bulkDeleting ? <Loader2 size={13} className="animate-spin text-red-500" /> : <Trash2 size={13} />}
                Delete Selected ({selectedIds.length})
              </button>
            )}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              <button type="button" onClick={() => setReportViewMode('card')} title="Card view"
                className={`p-1.5 rounded-md transition-all ${reportViewMode === 'card' ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-800' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                <LayoutGrid size={13} />
              </button>
              <button type="button" onClick={() => setReportViewMode('table')} title="Table view"
                className={`p-1.5 rounded-md transition-all ${reportViewMode === 'table' ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-800' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                <List size={13} />
              </button>
            </div>
            {currentUser?.role !== 'viewer' && (
              <button
                onClick={openCreate}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition-all shadow-sm"
              >
                <Plus size={14} /> New Report
              </button>
            )}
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
        <div className="flex flex-col items-center py-16 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="h-16 w-16 rounded-2xl bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 flex items-center justify-center text-blue-400 dark:text-blue-500 mb-4">
            <CalendarClock size={30} />
          </div>
          <p className="text-base font-semibold text-slate-800 dark:text-slate-200">No scheduled reports</p>
          <p className="text-sm text-slate-400 dark:text-slate-500 mt-1.5 max-w-xs">Set up automated report delivery to keep your team informed.</p>
          {currentUser?.role !== 'viewer' && (
            <button
              onClick={openCreate}
              className="mt-5 flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all shadow-sm"
            >
              <Plus size={14} /> Create Report
            </button>
          )}
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="flex flex-col items-center py-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="h-14 w-14 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 dark:text-slate-500 mb-4">
            <Search size={26} />
          </div>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No matching reports found</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">We couldn't find any configured reports matching "{searchTerm}".</p>
          <button
            onClick={() => setSearchTerm('')}
            className="mt-4 px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-all"
          >
            Clear Search Filter
          </button>
        </div>
      ) : reportViewMode === 'card' ? (
        <div className="space-y-3 flex-1">
          {pagedReports.map(r => (
            <div
              key={r.id}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:shadow-md transition-all"
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                {currentUser?.role !== 'viewer' && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(r.id)}
                    onChange={() => toggleSelect(r.id)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0 mt-1"
                  />
                )}
                <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${r.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{r.name}</p>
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
                        Failed only<span className="ml-1 text-xs">({failedOnlyCount} reports)</span>
                      </span>
                    )}
                    <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <Mail size={10} /> {r.recipients.length} recipient{r.recipients.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
                    Last sent: <span className="text-slate-600 dark:text-slate-300">{fmtDate(r.last_sent_at)}</span>
                    {' · '}
                    Next: <span className="text-slate-600 dark:text-slate-300">{fmtDate(r.next_send_at)}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {currentUser?.role !== 'viewer' && (
                  <>
                    <button
                      onClick={() => handleToggleActive(r)}
                      title={r.is_active ? 'Pause report' : 'Resume report'}
                      aria-label={r.is_active ? `Pause report "${r.name}"` : `Resume report "${r.name}"`}
                      className={`p-2 rounded-lg border transition-all ${
                        r.is_active
                          ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {r.is_active ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                    </button>
                    <button
                      onClick={() => handleCloneReport(r.id, r.name)}
                      title="Clone to environment"
                      aria-label={`Clone report "${r.name}"`}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      onClick={() => openEdit(r)}
                      title="Edit report"
                      aria-label={`Edit report "${r.name}"`}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      onClick={() => handleSendNow(r)}
                      disabled={sendingId === r.id}
                      title="Send now"
                      aria-label={`Send report "${r.name}" now`}
                      className="p-2 rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-all disabled:opacity-50"
                    >
                      {sendingId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    </button>
                    <button
                      onClick={() => handleDownloadReport(r.id, r.name)}
                      disabled={downloadingId === r.id}
                      title="Download HTML"
                      aria-label={`Download report "${r.name}" HTML`}
                      className="p-2 rounded-lg border border-purple-200 dark:border-purple-900/50 bg-purple-50 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/30 transition-all disabled:opacity-50"
                    >
                      {downloadingId === r.id ? <Loader2 size={13} className="animate-spin text-purple-500" /> : <Download size={13} />}
                    </button>

                    <button
                      onClick={() => handleDelete(r)}
                      disabled={deletingId === r.id}
                      title="Delete report"
                      aria-label={`Delete report "${r.name}"`}
                      className="p-2 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 transition-all disabled:opacity-50"
                    >
                      {deletingId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}

          {totalReportPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800 mt-2">
              <button type="button" onClick={() => setReportPage(p => Math.max(1, p - 1))} disabled={reportPage === 1}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Page <span className="font-semibold text-slate-800 dark:text-slate-200">{reportPage}</span> of <span className="font-semibold text-slate-800 dark:text-slate-200">{totalReportPages}</span>
                <span className="ml-2 text-slate-400 dark:text-slate-500">({reports.length} total)</span>
              </span>
              <button type="button" onClick={() => setReportPage(p => Math.min(totalReportPages, p + 1))} disabled={reportPage === totalReportPages}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                  {currentUser?.role !== 'viewer' && (
                    <th className="px-5 py-4 w-10">
                      <input
                        type="checkbox"
                        checked={pagedReports.length > 0 && pagedReports.every(r => selectedIds.includes(r.id))}
                        onChange={() => toggleSelectAll(pagedReports)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Name</span>
                      <ArrowUpDown size={11} className={sortField === 'name' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => handleSort('frequency')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Frequency</span>
                      <ArrowUpDown size={11} className={sortField === 'frequency' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-5 py-4 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-xs">Recipients</th>
                  <th className="px-5 py-4 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-xs">Environment</th>
                  <th className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => handleSort('last_sent_at')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Last Sent</span>
                      <ArrowUpDown size={11} className={sortField === 'last_sent_at' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => handleSort('next_send_at')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Next Send</span>
                      <ArrowUpDown size={11} className={sortField === 'next_send_at' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => handleSort('is_active')}
                      className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                    >
                      <span>Status</span>
                      <ArrowUpDown size={11} className={sortField === 'is_active' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                    </button>
                  </th>
                  {currentUser?.role !== 'viewer' && (
                    <th className="px-5 py-4 text-right text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-xs">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/60 dark:divide-slate-800/60 text-xs">
                {pagedReports.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 transition-colors duration-150">
                    {currentUser?.role !== 'viewer' && (
                      <td className="px-5 py-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(r.id)}
                          onChange={() => toggleSelect(r.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="px-5 py-4 font-semibold text-slate-800 dark:text-slate-200 text-sm">{r.name}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                        r.frequency === 'daily'
                          ? 'bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-900/40'
                          : 'bg-violet-50 dark:bg-violet-950/20 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-900/40'
                      }`}>
                        {r.frequency}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-600 dark:text-slate-300 font-medium">
                      <span className="flex items-center gap-1 text-xs">
                        <Mail size={11} className="text-slate-400 dark:text-slate-500" />
                        {r.recipients.length} recipient{r.recipients.length !== 1 ? 's' : ''}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {(() => {
                        const env = environments.find(e => e.id === String(r.environment_id));
                        return env ? (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${env.badge}`}>{env.label}</span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 text-xs">—</span>
                        );
                      })()}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-500 dark:text-slate-400">{fmtDate(r.last_sent_at)}</td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-500 dark:text-slate-400">{fmtDate(r.next_send_at)}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border flex items-center gap-1 w-fit ${
                        r.is_active
                          ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}>
                        {r.is_active && <Check size={9} className="text-emerald-500 shrink-0" />}
                        {r.is_active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                      {currentUser?.role !== 'viewer' && (
                        <div className="flex items-center gap-1.5 justify-end">
                          <button onClick={() => handleToggleActive(r)} title={r.is_active ? 'Pause' : 'Resume'}
                            aria-label={r.is_active ? `Pause report "${r.name}"` : `Resume report "${r.name}"`}
                            className={`h-7 w-7 rounded-full border flex items-center justify-center shadow-sm transition-colors shrink-0 ${
                              r.is_active
                                ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100/50 hover:border-emerald-300'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}>
                            {r.is_active ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                          </button>
                          <button onClick={() => handleCloneReport(r.id, r.name)} title="Clone to environment"
                            aria-label={`Clone report "${r.name}"`}
                            className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 flex items-center justify-center shadow-sm transition-colors shrink-0">
                            <Copy size={12} />
                          </button>
                          <button onClick={() => openEdit(r)} title="Edit"
                            aria-label={`Edit report "${r.name}"`}
                            className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 flex items-center justify-center shadow-sm transition-colors shrink-0">
                            <Edit3 size={12} />
                          </button>
                          <button onClick={() => handleSendNow(r)} disabled={sendingId === r.id} title="Send now"
                            aria-label={`Send report "${r.name}" now`}
                            className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-green-600 flex items-center justify-center shadow-sm transition-colors shrink-0 disabled:opacity-50">
                            {sendingId === r.id ? <Loader2 size={12} className="animate-spin text-green-500" /> : <Send size={12} />}
                          </button>
                          <button onClick={() => handleDownloadReport(r.id, r.name)} disabled={downloadingId === r.id} title="Download HTML"
                            aria-label={`Download report "${r.name}" HTML`}
                            className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 flex items-center justify-center shadow-sm transition-colors shrink-0 disabled:opacity-50">
                            {downloadingId === r.id ? <Loader2 size={12} className="animate-spin text-purple-500" /> : <Download size={12} />}
                          </button>

                          <button onClick={() => handleDelete(r)} disabled={deletingId === r.id} title="Delete"
                            aria-label={`Delete report "${r.name}"`}
                            className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50/50 flex items-center justify-center shadow-sm transition-colors shrink-0 disabled:opacity-50">
                            {deletingId === r.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 select-none">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>Rows per page:</span>
              <div className="relative">
                <select
                  value={reportsPerPage}
                  onChange={e => {
                    setReportsPerPage(Number(e.target.value));
                    setReportPage(1);
                  }}
                  className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold focus:outline-none appearance-none cursor-pointer text-slate-700 dark:text-slate-300"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
              <span className="mx-2 text-slate-200 dark:text-slate-700">|</span>
              <span>{(reportPage - 1) * reportsPerPage + 1}–{Math.min(reportPage * reportsPerPage, filteredReports.length)} of {filteredReports.length} reports</span>
            </div>

            {totalReportPages > 1 && (
              <div className="flex items-center gap-1 select-none">
                <button
                  type="button"
                  onClick={() => setReportPage(p => Math.max(1, p - 1))}
                  disabled={reportPage === 1}
                  className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ChevronLeft size={14} />
                </button>

                {Array.from({ length: totalReportPages }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setReportPage(i + 1)}
                    className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${
                      reportPage === i + 1
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setReportPage(p => Math.min(totalReportPages, p + 1))}
                  disabled={reportPage === totalReportPages}
                  className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit modal */}
      {showForm && createPortal(
        <div className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 relative animate-in fade-in zoom-in-95 duration-205">
            <button
              onClick={() => setShowForm(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            >
              <X size={16} />
            </button>

            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-5">
              {editingId !== null ? 'Edit Report' : 'New Scheduled Report'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4">
              {/* Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5">Report Name</label>
                <input
                  type="text" required
                  value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Weekly Pipeline Digest"
                  className="w-full px-3 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:outline-none transition-all placeholder:text-slate-400"
                />
              </div>

              {/* Frequency */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5">Frequency</label>
                <div className="relative">
                  <select
                    value={form.frequency}
                    onChange={e => setForm(f => ({ ...f, frequency: e.target.value as 'daily' | 'weekly' }))}
                    className="w-full appearance-none px-3 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:outline-none transition-all pr-10"
                  >
                    <option value="weekly">Weekly (every Monday at 08:00 UTC)</option>
                    <option value="daily">Daily (every day at 08:00 UTC)</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {/* Environment */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5">Environment</label>
                <div className="relative">
                  <select
                    value={form.environment_id}
                    onChange={e => setForm(f => ({ ...f, environment_id: e.target.value }))}
                    className="w-full appearance-none px-3 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:outline-none transition-all pr-10"
                  >
                    {environments.map(env => (
                      <option key={env.id} value={env.id}>{env.label}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Only pipelines in this environment are included in the digest.</p>
              </div>

              {/* Recipients */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5">Recipients (comma-separated emails)</label>
                <textarea
                  required
                  value={form.recipientsRaw}
                  onChange={e => setForm(f => ({ ...f, recipientsRaw: e.target.value }))}
                  placeholder="admin@company.com, oncall@company.com"
                  rows={3}
                  className={`w-full px-3 py-2.5 bg-white dark:bg-slate-950 border rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:outline-none transition-all placeholder:text-slate-400 resize-none ${
                    validateEmails(form.recipientsRaw).length > 0
                      ? 'border-red-400 dark:border-red-600 focus:border-red-500'
                      : 'border-slate-200 dark:border-slate-800 focus:border-blue-500'
                  }`}
                />
                {validateEmails(form.recipientsRaw).length > 0 && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    Invalid email{validateEmails(form.recipientsRaw).length !== 1 ? 's' : ''}: {validateEmails(form.recipientsRaw).join(', ')}
                  </p>
                )}
              </div>

              {/* Failed only toggle */}
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <div
                  onClick={() => setForm(f => ({ ...f, include_failed_only: !f.include_failed_only }))}
                  className={`relative w-9 h-5 rounded-full transition-all ${form.include_failed_only ? 'bg-red-500' : 'bg-slate-200 dark:bg-slate-700'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${form.include_failed_only ? 'translate-x-4' : 'translate-x-0'}`} />
                </div>
                <span className="text-sm text-slate-700 dark:text-slate-300">Include failed pipelines only</span>
              </label>

              {error && (
                <p className="text-sm text-red-600 font-semibold">{error}</p>
              )}

              <div className="flex gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button" onClick={() => setShowForm(false)}
                  className="flex-1 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={saving || validateEmails(form.recipientsRaw).length > 0}
                  className="flex-1 h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2"
                >
                  {saving ? <><Loader2 size={13} className="animate-spin" />Saving...</> : (editingId !== null ? 'Update Report' : 'Create Report')}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      {/* Modal: Clone/Share Scheduled Report */}
      {showCloneReportModal && createPortal(
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 p-6 max-w-sm w-full rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-blue-600">
              <Copy size={20} />
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Clone Scheduled Report
              </h3>
            </div>
            
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clone report <span className="font-semibold text-slate-700 dark:text-slate-200">"{reportNameToClone}"</span> to another environment.
            </p>

            <div className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5">Target Environment</label>
                <div className="relative">
                  <select
                    value={selectedTargetEnvId || ''}
                    onChange={e => setSelectedTargetEnvId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg text-xs focus:border-blue-500 focus:outline-none transition-all appearance-none cursor-pointer"
                  >
                    <option value="">Select Environment</option>
                    {environments.map(env => (
                      <option key={env.id} value={env.id}>{env.label}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button" onClick={() => setShowCloneReportModal(false)}
                className="flex-1 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCloneReport}
                disabled={cloneLoading || !selectedTargetEnvId}
                className="flex-1 h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2"
              >
                {cloneLoading ? <><Loader2 size={13} className="animate-spin" />Cloning...</> : 'Clone Report'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(p => ({ ...p, isOpen: false }))}
      />
    </div>
  );
};
